# Global Cloud Deployment Guide (Step-by-Step for Beginners)

Follow these steps to host **AetherPulse** 24/7 on the public internet with HTTPS so anyone on mobile (4G/5G) or desktop can access it worldwide — even when your laptop is switched off.

> **Important Security Note**: Never commit `.env` files, `OPENAI_API_KEY`, `SECRET_KEY`, or `DATABASE_URL` passwords to GitHub.

---

## Step 1: Push Code to GitHub
1. Create a new repository on GitHub (e.g., `llm-observability-dashboard`).
2. Run in your project root:
   ```bash
   git add .
   git commit -m "Initial AetherPulse Global LLM Observability Dashboard"
   git branch -M main
   git remote add origin https://github.com/<your-username>/llm-observability-dashboard.git
   git push -u origin main
   ```

## Step 2: Deploy PostgreSQL + FastAPI Backend on Render
1. Log in to [Render](https://render.com) with your GitHub account.
2. Click **New +** -> **Blueprint** (uses `render.yaml`), or create services manually:
   - **PostgreSQL**: New PostgreSQL database (`llm_observability`). Copy the **Internal Database URL** for Render backend.
   - **Web Service (`aetherpulse-api`)**:
     - Root Directory: `backend`
     - Build Command: `pip install -r requirements.txt && alembic upgrade head`
     - Start Command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
     - Health Check Path: `/api/v1/health`
3. Set Backend Environment Variables in Render:
   - `ENVIRONMENT`: `production`
   - `SECRET_KEY`: (Generate a 64-char random string)
   - `DATABASE_URL`: (From your Render PostgreSQL database)
   - `CORS_ORIGINS`: Your deployed frontend URL (e.g., `https://aetherpulse.vercel.app`) — update this right after Step 3!
   - `OPENAI_API_KEY`: (Optional — add your OpenAI key to enable live OpenAI calls & AI judge)
   - `SEED_DEMO_DATA`: `true` (or `false` for an empty production workspace)
4. Copy your live backend URL, e.g. `https://aetherpulse-api.onrender.com`, and verify `https://aetherpulse-api.onrender.com/api/v1/health` returns `{"status": "ok", "database": "connected"}`.

## Step 3: Deploy Frontend on Vercel (Recommended) or Render
1. Log in to [Vercel](https://vercel.com) -> **Add New Project** -> Import your GitHub repo.
2. Set **Root Directory** to `frontend`.
3. Framework Preset: **Vite** (`npm run build`, Output Directory: `dist`).
4. Add Frontend Environment Variables:
   - `VITE_API_BASE_URL`: `https://aetherpulse-api.onrender.com` (no trailing slash)
   - `VITE_WS_BASE_URL`: `wss://aetherpulse-api.onrender.com` (note `wss://` for HTTPS!)
5. Click **Deploy**. Copy your live Vercel URL (e.g., `https://aetherpulse-web.vercel.app`).
6. Go back to Render -> `aetherpulse-api` -> Environment -> set `CORS_ORIGINS=https://aetherpulse-web.vercel.app` and save.

## Step 4: Verify Worldwide Access
1. Open your public Vercel/Render URL on your smartphone over 4G/5G (Wi-Fi off).
2. Confirm the landing page loads, shows `API Operational`, and **Share Website** opens your phone's share sheet or copies the link.
3. Log in or register a new user, run a trace in **LLM Monitoring**, and verify it persists in PostgreSQL.

## Environment Variables Reference
See root [`.env.example`](../.env.example), [`backend/.env.example`](../backend/.env.example), and [`frontend/.env.example`](../frontend/.env.example).
