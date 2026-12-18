# Keelmind

**Audited, Versioned Context Memory for Long-Running Agentic AI**  
Built for **TECHgium 10** — *"Efficient and User-Controllable Context Memory for Long-Running Agentic AI."*

## Live Links
- **App (Frontend):** https://keelmind-omega.vercel.app
- **API (Backend):** https://keelmind.onrender.com
- **Health Check:** https://keelmind.onrender.com/health

> **Note:** The backend runs on Render's free tier and typically sleeps after ~15 minutes of inactivity. The first request after sleeping can take ~30–60 seconds to wake up. All visitors share the same live demo workspace—please click **Reset** after testing.

## What Keelmind Does
Long-running AI chats often drop critical rules silently when context gets truncated or summarized. Keelmind sits between the user and the LLM as a versioned memory layer:
- **Constraint Ledger:** Tracks critical user rules separately from compressed chat summaries and links them back to their original source messages.
- **Selective Compression:** Classifies memory into `Kept Verbatim`, `Summarized` (expandable back to raw messages), and `Discarded` (with reason).
- **Constraint Audit & Loss Report:** With **Audit Mode ON**, dropped constraints are detected and auto-restored verbatim. With **Audit Mode OFF**, silent drops are logged so drift can be inspected, traced, and recovered.
- **Git-Style Version Commit Rail:** Supports version snapshots (`v1`–`v4` preloaded), **Rollback**, **Branch**, and **Merge** (with overlapping edit conflict detection).
- **Model-Agnostic Provider Switching:** Switch live between **Gemini** (via `google-genai`) and **Groq** (`openai/gpt-oss-20b`, `openai/gpt-oss-120b`).
- **Evaluation Benchmarks:** Compares 4 memory strategies — Full History, Sliding Window, Rolling Summary (No Audit), and Keelmind — using precomputed results from `backend/benchmark_results.json`.
- **Collapsible Studio UI:** Side panels (`VERSION COMMIT RAIL` and `CONSTRAINT LEDGER`) open by default and can collapse for a cleaner reading view, keeping drift alerts visible.

## Preloaded Demo Story
To avoid typing dozens of messages live, the workspace starts preloaded with a 36-message cloud architecture conversation across 3 sessions and 5 constraints planted in Session 1 (*No Redis*, *Deploy only in the EU*, *Postgres only*, *Monthly infrastructure budget under $200*, *No third-party auth providers*). Snapshots `v3` and `v4` start with Audit OFF where *No Redis* was silently dropped so you can test live drift, restore it, and verify recovery. You can also ask any custom question live.

## Tech Stack
- **Backend:** Python, FastAPI, Uvicorn, Pydantic, `google-genai`, `httpx`, `python-dotenv`
- **Frontend:** React, Vite, Tailwind CSS, Recharts
- **Hosting:** Render (backend) + Vercel (frontend)

## Running Locally

### 1. Backend
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate  |  macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
