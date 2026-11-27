"""
AI Job Assistant - CrewAI + Gemini
Analyzes a resume, matches it to jobs, suggests resume improvements and
prepares the candidate for interviews. Writes job_search_report.md.

Files:
    main.py    - inputs, crew, report writing
    agents.py  - the four agents + match score tool
    tasks.py   - the four task definitions

Usage:
    python main.py                      # interactive prompts
    python main.py --jobs jobs.json     # match against your own job list
"""

import argparse
import json
import os
import re
import sys
from datetime import date
from pathlib import Path

from dotenv import load_dotenv
from pypdf import PdfReader
from crewai import Crew, LLM, Process

from agents import build_agents
from tasks import build_tasks

REPORT_FILE = "job_search_report.md"
MAX_RESUME_CHARS = 12000  # keeps prompts small and cheap

EXPERIENCE_LEVELS = ["Fresher", "Junior (1-3 yrs)", "Mid (3-6 yrs)", "Senior (6+ yrs)"]
WORK_ARRANGEMENTS = ["Remote", "Hybrid", "On-site", "Any"]

# --------------------------------------------------------------------------
# LLM providers (Gemini + optional Groq fallback)
# --------------------------------------------------------------------------
def _with_prefix(model: str, prefix: str) -> str:
    """LiteLLM/CrewAI expects 'gemini/<model>' and 'groq/<model>'."""
    model = model.strip()
    return model if model.startswith(prefix + "/") else f"{prefix}/{model}"


def get_llm_candidates() -> list:
    """Return [(provider, model, api_key), ...] in the order they should be tried.
    PROVIDER in .env picks which one goes first (default: gemini)."""
    available = {}
    gemini_key = os.getenv("GEMINI_API_KEY")
    if gemini_key:
        available["gemini"] = (
            "gemini",
            _with_prefix(os.getenv("GEMINI_MODEL", "gemini-2.5-flash"), "gemini"),
            gemini_key,
        )
    groq_key = os.getenv("GROQ_API_KEY")
    if groq_key:
        available["groq"] = (
            "groq",
            _with_prefix(os.getenv("GROQ_MODEL", "openai/gpt-oss-20b"), "groq"),
            groq_key,
        )

    first = os.getenv("PROVIDER", "gemini").strip().lower()
    if first not in ("gemini", "groq"):
        print(f"Warning: PROVIDER='{first}' is not valid, using gemini first.")
        first = "gemini"
    order = [first] + [p for p in ("gemini", "groq") if p != first]
    return [available[p] for p in order if p in available]


# --------------------------------------------------------------------------
# Input helpers
# --------------------------------------------------------------------------
def ask_text(prompt: str, required: bool = True, default: str = "") -> str:
    while True:
        suffix = f" [{default}]" if default else ""
        value = input(f"{prompt}{suffix}: ").strip().strip('"').strip("'")
        if not value and default:
            return default
        if value or not required:
            return value
        print("  -> This field is required, please try again.")


def ask_choice(prompt: str, options: list) -> str:
    print(f"\n{prompt}")
    for i, opt in enumerate(options, 1):
        print(f"  {i}. {opt}")
    while True:
        raw = input("Choose a number: ").strip()
        if raw.isdigit() and 1 <= int(raw) <= len(options):
            return options[int(raw) - 1]
        print(f"  -> Enter a number between 1 and {len(options)}.")


def read_resume_pdf(path_str: str) -> str:
    path = Path(path_str).expanduser()
    if not path.is_file():
        raise FileNotFoundError(f"Resume file not found: {path}")
    if path.suffix.lower() != ".pdf":
        raise ValueError("Resume must be a .pdf file.")
    try:
        reader = PdfReader(str(path))
        if reader.is_encrypted:
            reader.decrypt("")
        pages = [(page.extract_text() or "") for page in reader.pages]
    except Exception as exc:
        raise ValueError(f"Could not read the PDF: {exc}") from exc

    text = re.sub(r"\n{3,}", "\n\n", "\n".join(pages)).strip()
    if len(text) < 100:
        raise ValueError(
            "Very little text could be extracted. The PDF may be a scanned "
            "image - please use a text-based PDF."
        )
    if len(text) > MAX_RESUME_CHARS:
        print(f"  (Resume is long, using the first {MAX_RESUME_CHARS} characters.)")
        text = text[:MAX_RESUME_CHARS]
    return text


def load_jobs(path_str: str) -> str:
    """Optional jobs file: a JSON list of job objects."""
    path = Path(path_str).expanduser()
    if not path.is_file():
        raise FileNotFoundError(f"Jobs file not found: {path}")
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise ValueError(f"Jobs file is not valid JSON: {exc}") from exc
    if not isinstance(data, list) or not data:
        raise ValueError("Jobs file must contain a non-empty JSON list.")
    return json.dumps(data, indent=2)[:15000]


# --------------------------------------------------------------------------
# Crew
# --------------------------------------------------------------------------
def build_crew(llm: LLM) -> Crew:
    agents = build_agents(llm)   # agents.py
    tasks = build_tasks(*agents)  # tasks.py

    return Crew(
        agents=list(agents),
        tasks=tasks,
        process=Process.sequential,
        verbose=False,
    )


# --------------------------------------------------------------------------
# Report
# --------------------------------------------------------------------------
def clean_md(text: str) -> str:
    """Strip code fences the LLM sometimes wraps around markdown."""
    text = (text or "").strip()
    text = re.sub(r"^```(?:markdown|md)?\s*\n", "", text)
    text = re.sub(r"\n```\s*$", "", text)
    return text.strip()


def write_report(inputs: dict, task_outputs: list) -> Path:
    header = (
        "# Job Search Report\n\n"
        f"_Generated on {date.today().isoformat()}_\n\n"
        "| Preference | Value |\n|---|---|\n"
        f"| Preferred role | {inputs['job_role']} |\n"
        f"| Location | {inputs['location']} |\n"
        f"| Experience level | {inputs['experience_level']} |\n"
        f"| Work arrangement | {inputs['work_arrangement']} |\n"
        f"| LLM used | {inputs['llm_used']} |\n"
    )
    notes = ""
    if not inputs["jobs_from_file"]:
        notes = (
            "\n> **Note:** No live job listings were supplied, so the job "
            "matches are AI-generated representative role profiles, not real "
            "openings. Provide a `jobs.json` file to match against real "
            "postings.\n"
        )
    body = "\n\n---\n\n".join(clean_md(o) for o in task_outputs)
    path = Path(REPORT_FILE)
    path.write_text(f"{header}{notes}\n---\n\n{body}\n", encoding="utf-8")
    return path


# --------------------------------------------------------------------------
# Main
# --------------------------------------------------------------------------
def main() -> int:
    load_dotenv()
    parser = argparse.ArgumentParser(description="AI Job Assistant")
    parser.add_argument("--jobs", help="Optional JSON file with job listings")
    args = parser.parse_args()

    candidates = get_llm_candidates()
    if not candidates:
        print("Error: no API key found. Add GEMINI_API_KEY (and optionally "
              "GROQ_API_KEY) to a .env file (see .env.example).")
        return 1

    print("=== AI Job Assistant ===\n")
    try:
        resume_path = ask_text("Path to your resume PDF")
        resume_text = read_resume_pdf(resume_path)
        job_role = ask_text("Preferred job role (e.g. Embedded Systems Engineer)")
        location = ask_text("Location preference (e.g. Pune, India)")
        experience_level = ask_choice("Experience level:", EXPERIENCE_LEVELS)
        work_arrangement = ask_choice("Preferred work arrangement:", WORK_ARRANGEMENTS)

        if args.jobs:
            jobs_info = ("Match against ONLY these real job listings (JSON):\n"
                         + load_jobs(args.jobs))
        else:
            jobs_info = (
                "No real listings were supplied. Create 5 realistic, "
                "representative job profiles for the preferred role and "
                "nearby roles (title, typical company type, required skills, "
                "preferred skills, experience, education). Label them as "
                "representative, not real openings."
            )
    except (FileNotFoundError, ValueError) as exc:
        print(f"\nInput error: {exc}")
        return 1
    except (KeyboardInterrupt, EOFError):
        print("\nCancelled.")
        return 1

    inputs = {
        "resume_text": resume_text,
        "job_role": job_role,
        "location": location,
        "experience_level": experience_level,
        "work_arrangement": work_arrangement,
        "jobs_info": jobs_info,
    }

    outputs = None
    llm_used = ""
    for i, (provider, model, api_key) in enumerate(candidates):
        print(f"\nRunning agents with {provider} ({model}), "
              "this can take a few minutes...\n")
        try:
            llm = LLM(model=model, api_key=api_key, temperature=0.3)
            crew = build_crew(llm)
            crew.kickoff(inputs=inputs)
            outputs = [t.output.raw if t.output else "" for t in crew.tasks]
            llm_used = f"{provider} ({model})"
            break
        except Exception as exc:  # API errors, rate limits, bad model name
            print(f"\n{provider} failed: {exc}")
            if i < len(candidates) - 1:
                print(f"Falling back to {candidates[i + 1][0]}...")

    if outputs is None:
        print("\nAll providers failed. Check your API keys, model names, "
              "internet connection and rate limits, then retry.")
        return 1
    if not all(o.strip() for o in outputs):
        print("Warning: one or more agents returned empty output.")

    try:
        report = write_report(
            {**inputs, "jobs_from_file": bool(args.jobs), "llm_used": llm_used},
            outputs,
        )
    except OSError as exc:
        print(f"Could not write {REPORT_FILE}: {exc}")
        return 1

    print(f"\nDone! Report saved to: {report.resolve()}")
    return 0


if __name__ == "__main__":
    sys.exit(main())