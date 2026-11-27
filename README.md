# shortlist

A clean, multi-agent workspace that evaluates resumes, scores job fit deterministically, suggests honest resume edits, and builds tailored interview prep using **CrewAI**, **FastAPI**, and **React**.

## How It Works

1. **Resume Analysis** (`Resume Analyzer`) — Extracts verified skills, education, projects, and flags missing information (links, dates, metrics).
2. **Weighted Job Match** (`Job Matching Specialist`) — Evaluates roles with a deterministic Python scoring tool (`Match Score Calculator`):
   - `50%` Required skills
   - `15%` Preferred skills
   - `15%` Experience fit
   - `10%` Education fit
   - `10%` Location & work arrangement
3. **Honest Resume Polish** (`Resume Improvement Consultant`) — Generates before/after project bullet improvements using placeholders instead of fabricated metrics, plus truthful ATS keywords and an honesty checklist.
4. **Interview Prep** (`Interview Preparation Coach`) — Produces technical and behavioral Q&A hints tied to your projects, study topics, and a 7-day preparation plan.

## Project Structure

```text
.
├── agents.py          # CrewAI agents + deterministic Match Score Calculator tool
├── tasks.py           # Sequential task definitions (analyze -> match -> improve -> interview)
├── main.py            # Original interactive CLI runner
├── server.py          # FastAPI backend + background job runner + static SPA serving
├── Jobs.json          # Sample job listings schema
├── requirements.txt   # Python dependencies
├── .env.example       # Environment variable template
└── frontend/          # React + TypeScript + Vite + Tailwind CSS workspace
```

## Quick Start

### 1. Configure Python & API Keys

```bash
pip install -r requirements.txt
cp .env.example .env
```

Edit `.env` and set `GEMINI_API_KEY` and/or `GROQ_API_KEY` (`PROVIDER` controls which runs first; the other acts as automatic fallback).

### 2. Run in Development

Start the FastAPI backend:

```bash
uvicorn server:app --reload --port 8000
```

In a second terminal, start the React dev server:

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. Vite proxies `/api` requests to `http://127.0.0.1:8000`.

### 3. Single-Server Production Mode

```bash
cd frontend && npm run build
cd .. && uvicorn server:app --port 8000
```

When `frontend/dist` exists, FastAPI serves the built React app directly at `http://localhost:8000`.

### 4. CLI Mode

```bash
python main.py
python main.py --jobs Jobs.json
```
