# CricInsight Frontend (Next.js App Router)

Interactive DWBI cricket analytics and Playing XI selection console powered by the CricInsight FastAPI backend.

## Quick Start

1. Start the **CricInsight FastAPI backend** on port `8000` (e.g. `docker compose up --build` or `uvicorn api.main:app --host 0.0.0.0 --port 8000`).
2. Configure environment variables (already pre-configured in `.env.local`, or copy `.env.example`):

   ```bash
   cp .env.example .env.local
   ```

   - `API_INTERNAL_URL`: FastAPI backend URL (`http://localhost:8000` by default). Next.js proxies `/backend/*` to this URL to avoid browser CORS issues.
   - `NEXT_PUBLIC_API_BASE_URL`: `/backend` (uses the built-in Next.js rewrite proxy).
   - `NEXT_PUBLIC_API_KEY`: `dev-analyst` (must match `ANALYST_API_KEY` or `ADMIN_API_KEY` in the backend).

3. Install dependencies and run:

   ```bash
   npm install
   npm run dev
   ```

   Open `http://localhost:3000`.

## Routes

- `/` — Role-Fit Rankings, Situational Splits & SCD Type 2 History
- `/venues` — Venue Almanac & Par Score Analysis
- `/xi-builder` — Playing XI Builder, Balance Warnings & Bench Swaps
- `/dwbi` — Kimball Bus Matrix, Warehouse Lineage, ETL Run Inspector & DQ Checks
