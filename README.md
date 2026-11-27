# shortlist

Multi-agent resume analyzer, weighted job matcher, resume improvement advisor, and interview preparation workspace built with **CrewAI**, **FastAPI**, and **React**.

## Architecture

- **Agents (`agents.py`) & Tasks (`tasks.py`)**: Four sequential CrewAI agents (`Resume Analyzer` → `Job Matching Specialist` → `Resume Improvement Consultant` → `Interview Preparation Coach`) with a deterministic Python `Match Score Calculator` tool.
- **API (`server.py`)**: FastAPI service exposing `/api/health`, `/api/report/latest`, `/api/jobs/sample`, `/api/analyze`, and `/api/jobs/{job_id}` with live stage progress and automatic Gemini → Groq fallback.
- **Frontend (`frontend/`)**: Minimalist React + TypeScript + Vite workspace for uploading resumes, running the pipeline, inspecting weighted job scores, copying keywords, and tracking interview preparation.
- **CLI (`main.py`)**: Original interactive terminal runner (`python main.py` or `python main.py --jobs Jobs.json`).

## Setup

### 1. Python environment

```bash
pip install -r requirements.txt
cp .env.example .env
# Add GEMINI_API_KEY and/or GROQ_API_KEY to .env
```

### 2. Run the API server

```bash
uvicorn server:app --reload --port 8000
```

### 3. Run the React UI

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. Vite proxies `/api` requests to `http://127.0.0.1:8000`.

### Production build

```bash
cd frontend && npm run build
uvicorn server:app --port 8000
```

When `frontend/dist` exists, FastAPI serves the built React app directly at `http://localhost:8000`.
