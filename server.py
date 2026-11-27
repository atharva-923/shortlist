"""
FastAPI backend for the Jobseeker React UI.

Exposes endpoints to inspect configured LLM providers, read the latest
job_search_report.md, load/edit sample job listings, and execute the
4-agent CrewAI pipeline asynchronously with live step progress.
"""

import io
import json
import os
import re
import threading
import time
import uuid
from datetime import date
from pathlib import Path
from typing import Any, Optional

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pypdf import PdfReader

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent
REPORT_PATH = BASE_DIR / "job_search_report.md"
SAMPLE_JOBS_PATH = BASE_DIR / "Jobs.json"
FRONTEND_DIST = BASE_DIR / "frontend" / "dist"

MAX_RESUME_CHARS = 12000
EXPERIENCE_LEVELS = ["Fresher", "Junior (1-3 yrs)", "Mid (3-6 yrs)", "Senior (6+ yrs)"]
WORK_ARRANGEMENTS = ["Remote", "Hybrid", "On-site", "Any"]

STAGE_LABELS = [
    {"key": "analyze", "label": "Resume Analysis", "agent": "Resume Analyzer"},
    {"key": "match", "label": "Job Matching", "agent": "Job Matching Specialist"},
    {"key": "improve", "label": "Resume Polish", "agent": "Resume Improvement Consultant"},
    {"key": "interview", "label": "Interview Prep", "agent": "Interview Preparation Coach"},
]

app = FastAPI(title="Jobseeker API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# In-memory job store protected by a lock
_JOBS_LOCK = threading.Lock()
_JOBS: dict[str, dict[str, Any]] = {}


def _configured_providers() -> list[dict[str, str]]:
    """Return configured LLM provider metadata without exposing secret keys."""
    providers = []
    if os.getenv("GEMINI_API_KEY"):
        providers.append(
            {
                "provider": "gemini",
                "model": os.getenv("GEMINI_MODEL", "gemini-2.5-flash"),
            }
        )
    if os.getenv("GROQ_API_KEY"):
        providers.append(
            {
                "provider": "groq",
                "model": os.getenv("GROQ_MODEL", "openai/gpt-oss-20b"),
            }
        )
    preferred = os.getenv("PROVIDER", "gemini").strip().lower()
    providers.sort(key=lambda item: 0 if item["provider"] == preferred else 1)
    return providers


def _extract_pdf_text(raw_bytes: bytes) -> str:
    """Extract and validate text from uploaded PDF bytes."""
    try:
        reader = PdfReader(io.BytesIO(raw_bytes))
        if reader.is_encrypted:
            reader.decrypt("")
        pages = [(page.extract_text() or "") for page in reader.pages]
    except Exception as exc:
        raise ValueError(f"Could not read the PDF: {exc}") from exc

    text = re.sub(r"\n{3,}", "\n\n", "\n".join(pages)).strip()
    if len(text) < 100:
        raise ValueError(
            "Very little text could be extracted. The PDF may be a scanned "
            "image — please use a text-based PDF or paste your resume text."
        )
    if len(text) > MAX_RESUME_CHARS:
        text = text[:MAX_RESUME_CHARS]
    return text


def _split_report_sections(markdown: str) -> dict[str, str]:
    """Group top-level ## markdown sections into the 4 pipeline stages."""
    buckets = {
        "analyze": [],
        "match": [],
        "improve": [],
        "interview": [],
    }

    # Split into chunks starting with `## `
    parts = re.split(r"(?m)^(?=##\s+)", markdown)
    for chunk in parts:
        stripped = chunk.strip()
        if not stripped.startswith("## "):
            continue
        heading_line = stripped.splitlines()[0].lower()
        # Strip trailing horizontal rules inside a chunk
        cleaned_chunk = re.sub(r"(?:\n---\s*)+\Z", "", stripped).strip()

        if "candidate profile" in heading_line or "resume analysis" in heading_line:
            buckets["analyze"].append(cleaned_chunk)
        elif (
            "skill gap" in heading_line
            or "job match" in heading_line
        ):
            buckets["match"].append(cleaned_chunk)
        elif "resume improvement" in heading_line:
            buckets["improve"].append(cleaned_chunk)
        elif "interview preparation" in heading_line:
            buckets["interview"].append(cleaned_chunk)

    return {k: "\n\n".join(v) for k, v in buckets.items()}


def _parse_report_markdown(markdown: str) -> dict[str, Any]:
    """Extract metadata and structured sections from job_search_report.md."""
    meta: dict[str, Any] = {
        "job_role": "",
        "location": "",
        "experience_level": "",
        "work_arrangement": "",
        "llm_used": "",
        "generated_at": "",
        "jobs_from_file": "No live job listings were supplied" not in markdown,
    }

    gen_match = re.search(r"_Generated on ([^_]+)_", markdown)
    if gen_match:
        meta["generated_at"] = gen_match.group(1).strip()

    table_map = {
        "preferred role": "job_role",
        "location": "location",
        "experience level": "experience_level",
        "work arrangement": "work_arrangement",
        "llm used": "llm_used",
    }
    for line in markdown.splitlines():
        if line.startswith("|"):
            cols = [c.strip() for c in line.strip("|").split("|")]
            if len(cols) >= 2:
                key = table_map.get(cols[0].lower())
                if key:
                    meta[key] = cols[1]

    return {
        "meta": meta,
        "sections": _split_report_sections(markdown),
        "markdown": markdown,
    }


def _update_job(job_id: str, **fields: Any) -> None:
    with _JOBS_LOCK:
        if job_id in _JOBS:
            _JOBS[job_id].update(fields)


def _run_crew_job(
    job_id: str,
    inputs: dict[str, str],
    jobs_from_file: bool,
) -> None:
    """Execute the 4-agent CrewAI pipeline in a background thread."""
    # Lazy import so API startup and report reads stay instantaneous
    from crewai import Crew, LLM, Process
    from agents import build_agents
    from tasks import build_tasks
    from main import clean_md, get_llm_candidates, write_report

    _update_job(job_id, status="running", current_stage=0)

    candidates = get_llm_candidates()
    if not candidates:
        _update_job(
            job_id,
            status="failed",
            error="No API key configured. Add GEMINI_API_KEY or GROQ_API_KEY to .env.",
            finished_at=time.time(),
        )
        return

    outputs: Optional[list[str]] = None
    llm_used = ""
    errors: list[str] = []

    for provider, model, api_key in candidates:
        completed_count = 0

        def on_task_complete(_output: Any) -> None:
            nonlocal completed_count
            completed_count += 1
            next_stage = min(completed_count, len(STAGE_LABELS) - 1)
            _update_job(
                job_id,
                completed_stages=completed_count,
                current_stage=next_stage,
                active_provider=f"{provider} ({model})",
            )

        _update_job(
            job_id,
            completed_stages=0,
            current_stage=0,
            active_provider=f"{provider} ({model})",
        )
        try:
            llm = LLM(model=model, api_key=api_key, temperature=0.3)
            agents = build_agents(llm)
            tasks = build_tasks(*agents)
            crew = Crew(
                agents=list(agents),
                tasks=tasks,
                process=Process.sequential,
                verbose=False,
                task_callback=on_task_complete,
            )
            crew.kickoff(inputs=inputs)
            outputs = [t.output.raw if t.output else "" for t in crew.tasks]
            llm_used = f"{provider} ({model})"
            break
        except Exception as exc:
            errors.append(f"{provider}: {exc}")

    if outputs is None:
        _update_job(
            job_id,
            status="failed",
            error=" | ".join(errors) or "All LLM providers failed.",
            finished_at=time.time(),
        )
        return

    cleaned_outputs = [clean_md(o) for o in outputs]
    try:
        write_report(
            {
                **inputs,
                "jobs_from_file": jobs_from_file,
                "llm_used": llm_used,
            },
            cleaned_outputs,
        )
    except OSError:
        pass

    markdown = REPORT_PATH.read_text(encoding="utf-8") if REPORT_PATH.is_file() else "\n\n---\n\n".join(cleaned_outputs)
    sections = {
        "analyze": cleaned_outputs[0] if len(cleaned_outputs) > 0 else "",
        "match": cleaned_outputs[1] if len(cleaned_outputs) > 1 else "",
        "improve": cleaned_outputs[2] if len(cleaned_outputs) > 2 else "",
        "interview": cleaned_outputs[3] if len(cleaned_outputs) > 3 else "",
    }

    _update_job(
        job_id,
        status="completed",
        completed_stages=len(STAGE_LABELS),
        current_stage=len(STAGE_LABELS) - 1,
        finished_at=time.time(),
        result={
            "meta": {
                "job_role": inputs["job_role"],
                "location": inputs["location"],
                "experience_level": inputs["experience_level"],
                "work_arrangement": inputs["work_arrangement"],
                "llm_used": llm_used,
                "generated_at": date.today().isoformat(),
                "jobs_from_file": jobs_from_file,
            },
            "sections": sections,
            "markdown": markdown,
        },
    )


@app.get("/api/health")
def health() -> dict[str, Any]:
    providers = _configured_providers()
    return {
        "ok": True,
        "providers": providers,
        "has_api_key": len(providers) > 0,
        "has_saved_report": REPORT_PATH.is_file(),
        "experience_levels": EXPERIENCE_LEVELS,
        "work_arrangements": WORK_ARRANGEMENTS,
        "stages": STAGE_LABELS,
    }


@app.get("/api/jobs/sample")
def get_sample_jobs() -> dict[str, Any]:
    if not SAMPLE_JOBS_PATH.is_file():
        return {"jobs": []}
    try:
        data = json.loads(SAMPLE_JOBS_PATH.read_text(encoding="utf-8"))
        return {"jobs": data if isinstance(data, list) else []}
    except (json.JSONDecodeError, OSError):
        return {"jobs": []}


@app.get("/api/report/latest")
def get_latest_report() -> dict[str, Any]:
    if not REPORT_PATH.is_file():
        return {"exists": False, "report": None}
    markdown = REPORT_PATH.read_text(encoding="utf-8")
    return {"exists": True, "report": _parse_report_markdown(markdown)}


@app.post("/api/analyze")
async def start_analysis(
    job_role: str = Form(...),
    location: str = Form(...),
    experience_level: str = Form(...),
    work_arrangement: str = Form(...),
    resume_file: Optional[UploadFile] = File(None),
    resume_text: str = Form(""),
    jobs_json: str = Form(""),
) -> dict[str, str]:
    role = job_role.strip()
    loc = location.strip()
    if not role or not loc:
        raise HTTPException(status_code=400, detail="Preferred role and location are required.")

    extracted_resume = ""
    if resume_file is not None and resume_file.filename:
        if not resume_file.filename.lower().endswith(".pdf"):
            raise HTTPException(status_code=400, detail="Resume file must be a .pdf.")
        raw_bytes = await resume_file.read()
        try:
            extracted_resume = _extract_pdf_text(raw_bytes)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
    elif resume_text.strip():
        extracted_resume = resume_text.strip()[:MAX_RESUME_CHARS]
        if len(extracted_resume) < 80:
            raise HTTPException(
                status_code=400,
                detail="Resume text is too short. Please upload a PDF or paste your full resume.",
            )
    else:
        raise HTTPException(status_code=400, detail="Please upload a resume PDF or paste your resume text.")

    jobs_from_file = False
    if jobs_json.strip():
        try:
            parsed_jobs = json.loads(jobs_json)
        except json.JSONDecodeError as exc:
            raise HTTPException(status_code=400, detail=f"Job listings JSON is invalid: {exc}") from exc
        if not isinstance(parsed_jobs, list) or not parsed_jobs:
            raise HTTPException(status_code=400, detail="Job listings must be a non-empty JSON array.")
        jobs_info = "Match against ONLY these real job listings (JSON):\n" + json.dumps(parsed_jobs, indent=2)[:15000]
        jobs_from_file = True
    else:
        jobs_info = (
            "No real listings were supplied. Create 5 realistic, "
            "representative job profiles for the preferred role and "
            "nearby roles (title, typical company type, required skills, "
            "preferred skills, experience, education). Label them as "
            "representative, not real openings."
        )

    if not _configured_providers():
        raise HTTPException(
            status_code=400,
            detail="No API key found in .env. Add GEMINI_API_KEY or GROQ_API_KEY before running.",
        )

    inputs = {
        "resume_text": extracted_resume,
        "job_role": role,
        "location": loc,
        "experience_level": experience_level,
        "work_arrangement": work_arrangement,
        "jobs_info": jobs_info,
    }

    job_id = uuid.uuid4().hex[:12]
    with _JOBS_LOCK:
        _JOBS[job_id] = {
            "job_id": job_id,
            "status": "queued",
            "current_stage": 0,
            "completed_stages": 0,
            "stages": STAGE_LABELS,
            "started_at": time.time(),
            "finished_at": None,
            "active_provider": "",
            "error": None,
            "result": None,
        }

    thread = threading.Thread(
        target=_run_crew_job,
        args=(job_id, inputs, jobs_from_file),
        daemon=True,
    )
    thread.start()

    return {"job_id": job_id}


@app.get("/api/jobs/{job_id}")
def get_job_status(job_id: str) -> dict[str, Any]:
    with _JOBS_LOCK:
        job = _JOBS.get(job_id)
        if not job:
            raise HTTPException(status_code=404, detail="Job not found.")
        payload = dict(job)
    now = payload["finished_at"] or time.time()
    payload["elapsed_seconds"] = round(now - payload["started_at"], 1)
    return payload


if FRONTEND_DIST.is_dir():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str) -> FileResponse:
        candidate = FRONTEND_DIST / full_path
        if full_path and candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(FRONTEND_DIST / "index.html"))
