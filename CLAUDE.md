# CLAUDE.md

This file provides guidance to AI coding agents when working in this repository.

## Project Status & Scope

- **Active application code:** `backend/`, `frontend/`, `data-pipeline/`, `docker-compose.yml`
- **Outdated / Do Not Use:** `infrastructure/` (Terraform configs for AWS ECS/RDS/VPC/ALB/etc.) is **outdated and slated for a full rebuild later**. Do not rely on it for current runtime behavior or modify it unless explicitly asked.
- **Empty / Legacy directories & files:**
  - `backend/src/models/` — empty; controllers run parameterized SQL directly via `src/config/database.js`.
  - `database/init/` — empty; schema is initialized via `backend/migrations/*.sql` using `npm run setup-db`.
  - `frontend/src/data/mockData.js` and `frontend/src/components/utils/reportUtils.js` — unused legacy files.
  - `frontend/src/App.test.js` — stale CRA boilerplate that fails; ignore it.

---

## Commands

### Local Development (Native — no Docker)

Requires local PostgreSQL running on port `5432` (e.g., Homebrew `postgresql@14`).

```bash
# Install all Node dependencies (root, frontend, backend)
npm run install:all

# Initialize database schema (runs backend/migrations/001..007 sequentially)
cd backend && npm run setup-db

# Reset & re-initialize schema (001-004 are not idempotent)
cd backend && node src/utils/setupDatabase.js --clean && npm run setup-db

# Start both frontend (3000) and backend (3001) concurrently
npm run dev

# Start individually
npm run dev:frontend   # React SPA on http://localhost:3000
npm run dev:backend    # Express API on http://localhost:3001

# Build frontend for production
npm run build
```

> **Note:** `backend/package.json` defines `"migrate": "node src/utils/runMigrations.js"`, which is **broken** (`runMigrations.js` does not exist). Always use `npm run setup-db` instead.

### Local ETL Pipeline (Python)

A pre-configured virtual environment lives at `data-pipeline/venv/`.

```bash
cd data-pipeline

# Note: nba_pipeline.py reads DB_* env vars directly (does NOT auto-load .env).
# Defaults: DB_HOST=localhost, DB_PORT=5432, DB_NAME=nba_analytics, DB_USER=postgres, DB_PASSWORD=postgres

# 1. Seed teams and active players for the current NBA season (clears all NBA tables first!)
./venv/bin/python nba_pipeline.py setup
# Optional: override season with --season 2026-27 or NBA_SEASON=2026-27

# 2. Load traditional + advanced game stats chronologically
./venv/bin/python nba_pipeline.py load 2026-10-20 to 2026-12-18

# 3. Load hustle, misc, tracking & scoring/four-factors stats
./venv/bin/python nba_pipeline.py load-hustle 2026-10-20 to 2026-12-18
./venv/bin/python nba_pipeline.py load-scoring 2026-10-20 to 2026-12-18

# 4. Load career stats (optional, powers PlayerCareerModal)
./venv/bin/python nba_pipeline.py load-career-active
# Or a subset: ./venv/bin/python nba_pipeline.py load-career-all --max-players 50
```

### Docker Compose

```bash
# Start database only
docker-compose up -d postgres

# Initialize schema (run once)
docker-compose --profile setup run --rm backend-setup

# Full app stack
docker-compose up backend frontend

# ETL: initial data load
docker-compose --profile etl run --rm etl python nba_pipeline.py setup
docker-compose --profile etl run --rm etl python nba_pipeline.py load 2026-10-20 to 2026-12-18

# Monitoring stack (Prometheus on 9090 + Grafana on 3003)
docker-compose --profile monitoring up
```

### Backend Tests

```bash
cd backend
npm test                                    # Run all 372 Jest unit tests
npx jest tests/utils/queryBuilder.test.js   # Run a single test file
npm run test:watch                          # Watch mode
npm run test:coverage                       # With coverage
```

Tests live in `backend/tests/utils/` and mock the DB. Jest config at `backend/jest.config.js` covers only `src/utils/**/*.js` (excluding `setupDatabase.js` and `seedData.js`).

---

## Validation After Every Code Change

Run both checks before considering work done:

```bash
# 1. Frontend compile check — catches bad imports, JSX syntax errors, missing exports
cd frontend && npm run build

# 2. Backend unit tests — covers query builders, filters, metadata, organizers
cd backend && npm test
```

Both must pass cleanly. Neither check covers live DB integration — if you modify a controller, route, migration, or SQL query, verify the affected endpoint against a running Postgres + Express instance.

---

## Architecture

### Overview

Three-tier full-stack app: Python ETL pipeline (`nba_api`) -> PostgreSQL -> Node/Express REST API -> React SPA.

```
data-pipeline/   Python ETL: extracts NBA data from stats.nba.com via nba_api -> PostgreSQL
backend/         Express REST API (port 3001) with JWT auth + raw pg queries
frontend/        React 19 CRA + Tailwind CSS SPA (port 3000) with custom report builder
database/        Empty (schema is managed by backend/migrations/001..006)
infrastructure/  OUTDATED Terraform configs (scheduled for rebuild; ignore)
```

### Database Schema (`backend/migrations/`)

20 tables and 9 views created by 8 sequential SQL migrations:
- `001_create_tables.sql` — 7 core tables: `teams`, `players`, `games` (with `season`, `game_type`, and per-team game numbering), `player_game_stats`, `player_advanced_stats`, `team_game_stats`, `team_advanced_stats` + 4 views.
- `002_create_indexes.sql` — indexes on core tables (including game-numbering indexes).
- `003_create_career_stats_tables.sql` — 6 career tables: `player_season_totals_regular/playoffs`, `player_career_totals_regular/playoffs`, `player_season_rankings_regular/playoffs` + 2 views (`player_career_overview`, `player_season_progression`).
- `004_create_auth_tables.sql` — 5 auth/app tables: `users`, `user_sessions`, `dashboards`, `saved_reports`, `report_shares` + 3 views + seeded dev accounts (`demo_user` and `admin_user`, both password `password123`).
- `005_add_organizer_column.sql` — adds `organizer JSONB` + validation constraint/functions to `saved_reports`.
- `006_update_organizer_validation.sql` — adds `last_period` and `date_range` organizers + `get_season_status()`.
- `007_create_hustle_misc_tables.sql` — 2 tables: `player_hustle_misc_stats` and `team_hustle_misc_stats` combining `BoxScoreMiscV3`, `BoxScoreHustleV2`, and `BoxScorePlayerTrackV3` per game for single-`LEFT JOIN` unified queries.
- `008_add_scoring_four_factors.sql` — extends `player_hustle_misc_stats` & `team_hustle_misc_stats` in-place with 16 `BoxScoreScoringV3` + `BoxScoreFourFactorsV3` columns (`%FGA 3PT`, `%PTS Paint/Midrange/3PT`, `%UAST FGM`, `FTA Rate`, `Opp eFG%/FTA Rate/TOV%/OREB%`).

### Data Pipeline (`data-pipeline/`)

`nba_pipeline.py` orchestrates:
- `initialize_teams.py` — loads 30 current NBA teams from `nba_api.stats.static.teams`.
- `initialize_active_players.py` — fetches rosters via `CommonTeamRoster` for the target season.
- `extractors/traditionalExtractor.py` — fetches `ScoreboardV2` + `BoxScoreTraditionalV2` -> `games`, `team_game_stats`, `player_game_stats`. Unknown players encountered in boxscores are auto-inserted via `utils/playerUtils.py` (`CommonPlayerInfo`).
- `extractors/advancedExtractor.py` — fetches `BoxScoreAdvancedV3` for `status = 'completed'` games -> `team_advanced_stats`, `player_advanced_stats`.
- `extractors/hustleMiscExtractor.py` — fetches `BoxScoreMiscV3` + `BoxScoreHustleV2` + `BoxScorePlayerTrackV3` per completed game -> `team_hustle_misc_stats`, `player_hustle_misc_stats` (idempotent `ON CONFLICT DO UPDATE`).
- `extractors/careerExtractor.py` — fetches `PlayerCareerStats` -> 6 career tables.

**Pipeline gotchas:**
- **Chronological loading required:** `DatabaseManager.calculate_game_numbers` computes sequential game numbers from existing rows in `games`. Always load date ranges in chronological order, and avoid re-loading already-loaded dates without clearing first (re-running increments game numbers).
- **Rate limits:** Sleeps 0.5s–1.0s between `nba_api` calls (none before `ScoreboardV2`). No exponential backoff.
- **Env vars:** `nba_pipeline.py` reads `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, and `NBA_SEASON` from the process environment (does not call `load_dotenv()`).
- **Dependencies:** `data-pipeline/venv` and `requirements.txt` require `nba-api>=1.12.0` (older versions send legacy Firefox 72 headers that `stats.nba.com` tarpits, and `BoxScoreAdvancedV2`/`BoxScoreTraditionalV2` are deprecated). `utils/nbaApiUtils.py` uses `BoxScoreTraditionalV3` and `BoxScoreAdvancedV3` normalized to the V2 `resultSets` dict format, deduplicates `ScoreboardV2` `GameHeader` rows by `GAME_ID`, and retries transient failures with backoff.

### Backend (`backend/src/`)

**Entry point:** `server.js` (default port `3001`). Health check at `GET /health`.

**Env vars (`backend/.env`):** `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `PORT`, `NODE_ENV`, `FRONTEND_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`.

**Route -> Controller mapping:**

| Route file | Controller(s) | Path prefix | Auth |
|---|---|---|---|
| `routes/reports.js` | `reportController`, `dataController`, `healthController` | `/api/reports` | `optionalAuth` |
| `routes/career.js` | `careerController` | `/api/career` | Public |
| `routes/auth.js` | `authController` | `/api/auth` | Public + `verifyAccessToken` + `authRateLimit` (5 POSTs/15m) |
| `routes/dashboards.js` | `dashboardController`, `savedReportsController` | `/api/dashboards` | `verifyAccessToken` |
| `routes/saved-reports.js` | `savedReportsController` | `/api/saved-reports` | `verifyAccessToken` |

**Query building pipeline (`backend/src/utils/`):**
1. `metadata.js` — `PLAYER_COLUMNS` and `TEAM_COLUMNS`: single source of truth mapping stat keys to `{ where, sort, select, type, category }`.
2. `filterValidation.js` — classifies filters as traditional vs. advanced using `metadata.js`.
3. `whereClauseBuilder.js` — converts `{ column, operator, value }` filters into parameterized SQL `WHERE` fragments.
4. `organizerBuilder.js` — builds a CTE/subquery constraining which regular-season games are included (`all_games`, `last_games`, `game_range`, `home_away`, `last_period`, `date_range`).
5. `unifiedQueryBuilder.js` — fetches traditional + advanced stats in one query; returns `queryMetadata.recommendedViewType`.
6. `queryBuilder.js` — wraps the above: applies organizer CTE -> aggregates (`AVG`/`COUNT`) -> applies filters **after aggregation**.
7. `sortingUtils.js`, `valueConverter.js` — `ORDER BY` and type coercion helpers.

### Frontend (`frontend/src/`)

**Routing (`App.js`):**
- `/` — `SmartRedirect` (authenticated -> `/dashboard`, else inline `LandingPage`)
- `/reports` — `CustomReportsBuilder` (public, no login required)
- `/dashboard` — `DashboardPage` (`ProtectedRoute`)
- `/dashboard/:dashboardId` — `CustomReportsBuilder` in dashboard mode (`ProtectedRoute`)
- `/login`, `/signup` — `PublicRoute` auth pages

**API URL resolution (`getApiUrl()` in `services/api.js`, `services/careerApi.js`, `contexts/AuthContext.js`):**
`window.runtimeConfig?.API_URL` -> `process.env.REACT_APP_API_URL` -> `'http://localhost:3001'` on localhost -> `''` in prod. `REACT_APP_API_URL` must be origin-only (e.g. `http://localhost:3001`, no `/api` suffix).

**Main UI (`CustomReportsBuilder.jsx`):**
- State slices: `reportState` (measure, filters, organizer, sortConfig, viewType), `dataCache`, `uiState`, `saveState`.
- Clicking a player in `DataTable` opens `PlayerCareerModal` (fetches `/api/career/player/:playerId` + NBA CDN headshots).
- Helpers in `components/utils/`: `viewDetection.js`, `dataFormatting.js`, `columnManager.js`, `filterOptions.js`.

---

## Known Limitations & Gotchas

1. **Single-season report queries:** `queryBuilder.js` and `organizerBuilder.js` filter `WHERE g.game_type = 'regular'` and do **not** filter by `g.season`. Keep only one regular season in `games` (or add season filtering before loading multiple seasons).
2. **Traded players' team attribution:** `queryBuilder.js` joins `p.team_id = t.id` rather than `pgs.team_id = t.id`, so a player's stats are grouped under their current team in `players`.
3. **Auth rate limit:** `authRateLimit` in `authMiddleware.js` limits `/api/auth/*` to 5 `POST` requests per 15 minutes per IP in-memory.
4. **Known backend edge-case bugs:**
   - `dashboardController.js` `deleteDashboard` uses `UPDATE ... ORDER BY ... LIMIT 1` (invalid Postgres syntax when deleting a user's default dashboard).
   - `savedReportsController.js` wraps `reportController.generateReport` with a mock response that does not resolve/reject on error status codes.
   - `authMiddleware.js` `verifyRefreshToken` checks `is_active = true` by `user_id` without matching `refresh_token_hash`.
5. **Career stats FK constraint:** `player_season_totals_*` / `player_season_rankings_*` have `FOREIGN KEY (team_id) REFERENCES teams(id)`. Players with historical rows for defunct/non-current team IDs may fail batch inserts unless handled.
