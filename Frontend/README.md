# CricInsight Frontend

The **CricInsight Frontend** is a **Next.js (App Router)** web application that provides an interactive interface for cricket analytics, Playing XI construction, venue evaluation, and DWBI governance monitoring powered by the CricInsight FastAPI backend.

---

## Tech Stack

- **Framework:** Next.js (App Router)
- **Language:** TypeScript
- **Data Visualization:** Recharts
- **Styling:** CSS Modules / Global CSS (`app/globals.css`, PostCSS)
- **Linting:** ESLint (`eslint.config.mjs`)

---

## Application Routes

| Route | File | Purpose |
| :--- | :--- | :--- |
| `/` | `app/page.tsx` | Primary overview dashboard and analytics entry view. |
| `/xi-builder` | `app/xi-builder/page.tsx` | Interactive Playing XI builder and balance evaluator. |
| `/venues` | `app/venues/page.tsx` | Venue-level insights and contextual splits. |
| `/dwbi` | `app/dwbi/page.tsx` | DWBI audit view covering ETL runs, DQ checks, bus matrix, and SCD Type 2 history. |

---

## Directory Structure

```text
Frontend/
├── app/
│   ├── layout.tsx               # Root layout and typography setup
│   ├── globals.css              # Global styles and design tokens
│   ├── page.tsx                 # Overview dashboard
│   ├── dwbi/page.tsx            # DWBI governance & audit view
│   ├── venues/page.tsx          # Venues analytics view
│   └── xi-builder/page.tsx      # Playing XI builder view
├── components/
│   ├── Badge.tsx                # Status and metric badge
│   ├── Modal.tsx                # Reusable modal dialog
│   ├── PageHeader.tsx           # Page title and action header
│   ├── RoleFitChart.tsx         # Recharts role-fit visualization
│   ├── Scd2Timeline.tsx         # SCD Type 2 player version timeline
│   ├── ScoreboardCard.tsx       # Summary KPI card
│   ├── SidebarNav.tsx           # App navigation sidebar
│   ├── SplitsPanel.tsx          # Situational player splits panel
│   └── StateFeedback.tsx        # Loading, empty, and error states
├── lib/
│   ├── cricinsight.ts           # Typed API client for FastAPI endpoints
│   └── format.ts                # Number, date, and label formatters
├── public/                      # Static assets
├── .env.example                 # Frontend environment template
├── eslint.config.mjs
├── next.config.ts
├── postcss.config.mjs
├── package.json
└── tsconfig.json
```

---

## Setup & Scripts

### 1. Configure Environment

Copy the example environment file and point it to the running FastAPI backend (default `http://localhost:8000`):

```bash
cp .env.example .env.local
```

### 2. Install & Run

```bash
npm install
npm run dev
```

The application will be available at `http://localhost:3000`.

### 3. Build & Lint

```bash
npm run build      # Create a production build
npm run start      # Serve the production build
npm run lint       # Run ESLint checks
```

---

## Backend Integration

This frontend expects the **CricInsight Backend** (`uvicorn api.main:app --port 8000`) to be running with seeded rosters and at least one projected ETL batch in the `mart` schema. All API requests and types are centralized in `lib/cricinsight.ts`.