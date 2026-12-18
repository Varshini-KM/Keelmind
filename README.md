# Keelmind

**Audited, Versioned Context Memory for Long-Running Agentic AI**  
Built for **TECHgium 10** — *"Efficient and User-Controllable Context Memory for Long-Running Agentic AI."*

## Live Links
- **App (Frontend):** https://keelmind-omega.vercel.app
- **API (Backend):** https://keelmind.onrender.com
- **Health Check:** https://keelmind.onrender.com/health

> **Note:** The backend runs on Render's free tier and typically sleeps after ~15 minutes of inactivity. The first request after sleeping can take ~30–60 seconds to wake up. All visitors share the same live demo workspace—please click **Reset** when you're done testing.

## What Keelmind Does
Long-running AI chats often drop critical rules silently when context gets truncated or summarized. Keelmind sits between the user and the LLM as a versioned memory layer:

- **Constraint Ledger (`CONSTRAINT LEDGER`):** Tracks critical user rules separately from compressed chat summaries and links them back to their original source messages.
- **Selective Compression:** Classifies memory into `Kept Verbatim` (pinnable/trimmable), `Summarized` (expandable back to raw source messages), and `Discarded` (with reason).
- **Constraint Audit & Loss Report:** With **Audit Mode ON**, dropped constraints are detected and auto-restored verbatim. With **Audit Mode OFF**, silent drops are logged so drift can be inspected, traced, and recovered.
- **Git-Style Version Commit Rail (`VERSION COMMIT RAIL`):** Supports version snapshots (`v1`–`v4` preloaded), **Rollback**, **Branch**, and **Merge** (with overlapping edit conflict detection).
- **Model-Agnostic Provider Switching:** Switch live between **Gemini** (via `google-genai`) and **Groq** (`openai/gpt-oss-20b`, `openai/gpt-oss-120b`).
- **Evaluation Benchmarks:** Compares 4 memory strategies — Full History, Sliding Window, Rolling Summary (No Audit), and Keelmind — using precomputed results from `backend/benchmark_results.json`.
- **Collapsible Studio UI:** Both side panels open by default and can collapse for a cleaner chat view while keeping drift alert indicators visible.

## Preloaded Demo Story
To avoid typing dozens of messages live during a demo, the workspace starts preloaded with a 36-message cloud architecture conversation across 3 sessions and 5 constraints planted in Session 1:
1. No Redis
2. Deploy only in the EU
3. Postgres only
4. Monthly infrastructure budget under $200
5. No third-party auth providers

Snapshots `v3` and `v4` start with Audit OFF where **No Redis** was silently dropped so you can test live drift, inspect the Loss Report, restore the rule, and verify recovery. You can also ask any custom question live.

## Key API Endpoints
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/health` | Service health check |
| `GET` | `/api/state` | Returns version tree, active version, raw message log, and constraint ledger |
| `POST` | `/api/chat` | Sends prompt rebuilt from active version and returns reply, token stats, and latency |
| `POST` | `/api/compact` | Runs compression + audit (`audit_enabled`) to create a new version |
| `POST` | `/api/version/rollback` | Moves active pointer to an earlier snapshot |
| `POST` | `/api/version/branch` | Forks a new named branch from any version |
| `POST` | `/api/version/merge` | Merges branches and flags overlapping conflicts |
| `POST` | `/api/context/edit` | Supports `pin`, `trim`, `expand`, and `restore_constraint` actions |
| `POST` | `/api/reset` | Resets workspace back to the preloaded demo state |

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
```

Create a `.env` file in the project root:
```env
GEMINI_API_KEY=your_gemini_api_key
GROQ_API_KEY=your_groq_api_key
ALLOWED_ORIGINS=http://localhost:5173
```

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. For custom deployments, set `VITE_API_URL` in the frontend environment to your backend URL (no trailing slash).
