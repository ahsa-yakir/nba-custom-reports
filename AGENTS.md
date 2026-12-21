# AGENTS.md

Quick orientation for AI coding agents working in `nba-custom-reports`. For full architectural details, SQL pipeline invariants, and known gotchas, see [CLAUDE.md](CLAUDE.md).

## What This Repo Is

A three-tier NBA analytics web application:
1. **`data-pipeline/`** — Python ETL (`nba_api`) pulling teams, rosters, traditional & advanced box scores, and career stats into PostgreSQL.
2. **`backend/`** — Node.js / Express REST API (port `3001`) with JWT auth and a dynamic SQL report builder (`backend/src/utils/`).
3. **`frontend/`** — React 19 (Vite + Vitest) + Tailwind CSS SPA (port `3000`) with a custom report builder, NL Prompt Engine, saved dashboards, and player career modal.
4. **`infrastructure/`** — **OUTDATED** Terraform configs slated for rebuild. Ignore unless explicitly asked to work on infrastructure.

## Fast Start (Local Dev)

```bash
# 1. Ensure PostgreSQL is running on localhost:5432 with database `nba_analytics`
# 2. Initialize schema (runs backend/migrations/001..006)
cd backend && npm run setup-db

# 3. Load current NBA regular season data via Python venv
cd ../data-pipeline
./venv/bin/python nba_pipeline.py setup
./venv/bin/python nba_pipeline.py load <START_YYYY-MM-DD> to <END_YYYY-MM-DD>

# 4. Run backend (3001) + frontend (3000)
cd .. && npm run dev
```

Seeded dev login accounts (from migration `004`): `demo_user` / `password123` and `admin_user` / `password123`. Public report builder is also accessible without login at `http://localhost:3000/reports`.

## Required Verification After Code Changes

```bash
cd frontend && npm run build   # Vite production build (dist/)
cd frontend && npm test        # Vitest component test suite
cd backend && npm test         # Backend unit tests (npm run test:integration for live DB tests)
```
