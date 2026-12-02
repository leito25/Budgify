# Status

- Added repository-wide GitHub Copilot instructions.
- Added the `commit-last-changes` skill for updating status, committing changes, and pushing them to GitHub.
- Documented the MVP intent, proposed tech stack, and brand guidelines.
- Added guidance for concise responses and Playwright MCP testing.
- Recorded MVP interview decisions in `docs/changes/mvp/intent.md` and aligned `docs/TechStack.md`.
- Reorganized change intent and plan under `docs/changes/mvp/`, and made `docs/spec.md` the description of the product as it exists today.
- Linked `docs/STANDARDS.md` from `AGENTS.md` and added it to the review checklist.
- Drafted the MVP requirements and design specification, including concerns requiring decisions.
- Converted the brand guidelines into a project skill for user-facing work.
- Created three dashboard and loan-pipeline mockup concepts with screenshots.
- Selected the Planning Board mockup as the approved dashboard and loan-pipeline design direction.
- Added and reviewed the phased MVP implementation plan, with file scope, risks, unit/end-to-end proof, and a per-phase AI token/credit budget and usage ledger.
- Resolved the MVP's financial, schedule, workspace, storage, reference-rate, and delivery assumptions in `docs/decisions.md`; added reference-rate maintenance guidance and an observed-demo script.
- Implemented the Vite/React/TypeScript app, financial engine, fallback persistence, seeded workspaces, English/Spanish UI, loan and income ledgers, calendar, dashboard, reports, and deterministic Financial Quest.
- Added unit and Playwright coverage for the financial rules, storage, workspaces, CRUD, reference-rate helper, payment flow, exports, reset, keyboard focus, responsive widths, and automated accessibility checks.
- Added translation-key parity validation, GitHub Actions CI and Pages workflows, a cross-platform browser-opening reset helper, project README, and Electron/Capacitor wrapper guidance.
- Updated muted text contrast and modal focus handling in response to automated accessibility testing.
- Validation completed locally: 36 unit tests pass; desktop and mobile-width Chromium E2E suites pass; Firefox and WebKit suites pass after stabilizing the print action; production dependency audit reports no vulnerabilities.
- Deployed to GitHub Pages with GitHub Actions; verified the live sign-in and dashboard in Chromium.
- Made `npm test` run both unit and end-to-end suites; updated CI, setup guidance, and shared agent instructions for the planned Electron and Capacitor targets.
- Implemented the persistent local name and separate session, legacy migration, confirmed reset, storage warnings, and focused unit and browser tests.
- Profile-change validation: 42 unit tests and 58 browser tests pass; the browser-restart test is Chromium-only and skipped in Firefox and WebKit. Build and translation parity pass.
- Compared the dashboard with the selected Planning Board mockup; aligned summary cards, six-month timeline, loan lanes, and payment-date cards while retaining accessible details and mobile reflow.
- Dashboard validation: 42 unit tests and 62 browser tests pass; 2 Chromium-only restart cases are skipped in Firefox and WebKit. Build and translation parity pass.
- Added a review policy covering bugs, security, and conformance to the specification and plan.
- Added a Deploy-stage harness improvement checklist.
- Added full and quick quality checks, formatting, complexity limits, type and secret scanning, and 80% unit coverage thresholds across the app.
- Added Lefthook staged formatting and pre-commit checks, plus Copilot quick-check and `.env` edit safeguards.
- Normalized the Copilot stop hook's working directory to avoid Windows Vitest runner failures.
- Updated CI to scan for secrets first and run the full check with the runner's Chrome, Firefox and WebKit.
- Prepared the dark-mode intent, clarifying WCAG AA contrast, existing mobile-layout support, and screenshot targets.
- Updated the product specification to describe the intended post-change dark-mode behavior and brand palette.
- Added the phased dark-mode implementation plan with migration, accessibility, persistence, and screenshot proof.
- Implemented persistent light/dark mode with schema-v2 migration, localized toggles, centralized accessible theme tokens, dark-mode UI coverage, and light-mode printing. Full `npm run check` passes: 61 unit tests and 67 E2E tests pass (5 expected skips); captured dashboard and loan-ledger screenshots in both themes.
- Stabilized ledger screenshot capture by waiting for navigation; reran the full check and captured all four screenshots.
- Addressed dark-mode review findings with serialized saves, contrast-visible controls, and a narrow-screen toolbar; added storage and cross-browser regression tests.
- Added the Deploy-stage recurring async-state review rule and recorded a clean full-check result.
- Implemented workspace-independent base/display currencies with schema-v4 migration, persistent live-rate caching, display-only conversion, localized fallback messaging, setup and toolbar controls, and cross-workspace reload coverage.
- Fixed offline currency editing, queued exchange-rate writes, and converted CSV exports; added regression coverage.
- Deployment harness review: strengthened async review guidance for request identity and intervening writes. Full `npm run check` passed: 76 unit and 83 E2E tests, with 5 expected skips. Gitleaks found no issues; `ty` warned that no Python files were found.
- Added the GitHub Pages app link to the README.
- Added Sonnet reviewer and Playwright UI-check subagents, with a project Playwright MCP configuration and ignored screenshots.
- Changed CI to run the quick check without end-to-end tests, and removed its Playwright browser install, Chrome channel setting and report upload.
- Implemented the multi-user change (`docs/changes/multi-user/`): Supabase email and password sign-in replaces the name-only profile (storage schema 5, with a backup of the old data); a FastAPI and SQLAlchemy Core backend (`api/`) with migrations at startup, token checks on every request and audit fields (added, changed, settled by) holds the shared Small Business workspace in Postgres, while Personal stays in the browser.
- Added the top-bar search (server-side for Small Business, local for Personal; a result opens its ledger with the record highlighted) and the user menu (initials, Light, Dark or System theme, Sign out) in place of the theme and Sign out buttons.
- Added the Dockerfile, `render.yaml` and `.env.example`; removed the GitHub Pages workflow; rewrote the README, TechStack and wrapper notes. Unit tests now run vitest then pytest, each test under one second; Playwright runs four projects, each with its own test server, in-memory database and test sign-in, so nothing contacts Supabase. The staged-format test that runs real Git and Lefthook moved from the unit suite to `tests/e2e/precommit-hook.spec.ts` because it took 6.7 seconds.
- Multi-user validation: full `npm run check` passes with 148 unit tests (vitest), 76 backend tests (pytest) and 156 end-to-end tests, with 8 expected skips (browser restart, screenshots and the pre-commit hook run in one project only). Gitleaks reports nothing; `ty` and Ruff are clean. pytest warns that Starlette's test client prefers `httpx2` to `httpx`.
- Multi-user review fixes: a token refresh that finishes after a sign-out or sign-in no longer restores the old session, and a concurrent settle of one installment returns 409 instead of 500; both have regression tests. The review policy now says how to catch both.
- Multi-user deploy check: full `npm run check` passes with 153 unit tests (vitest), 84 backend tests (pytest) and 164 end-to-end tests, with 8 expected skips (browser restart, screenshots and the pre-commit hook run in one project only). Gitleaks scanned 189 files and found nothing; `ty` and Ruff are clean. pytest still warns that Starlette's test client prefers `httpx2` to `httpx`. The Firefox search accessibility test crashed the page in two earlier full runs and passed alone and in this run.
- Render with Supabase is now the only deployment. Removed the Vercel setup (`.vercelignore`, which Vercel's Python detection and `uv sync` on Python 3.12 had broken against `requires-python >=3.15`); no GitHub Pages workflow remains in the repository. Disconnect the repository from Vercel and turn off Pages in the GitHub settings, as neither can be done from the code.
- Fixed the Ruff lint failure in CI, which installs the latest Ruff: removed quotes from the `Settings` return annotation (with `from __future__ import annotations`, so older Ruff still passes), sorted a test import and dropped four unused `noqa: E402` comments. Ruff 0.8.4 and 0.17.6 and the 84 backend tests pass.
- Moved reusable code into shared top-level folders: `shared/` (frontend: domain, storage, API client, auth session, i18n, theme, search, components, styles, assets, plus helpers pulled out of `src/App.tsx` such as `Field`, `Dialog`, validation messages and pure workspace updaters) and `api/shared/` (backend: auth, db, tables, schemas, queries, settings). `src/` keeps the app shell, sign-in screen and the Financial Quest engine. No behaviour change; added layout tests (`tests/unit/layout.test.ts`, `tests/api/test_layout.py`).
- Implemented the personal-backend change (`docs/changes/personal-backend/`): a Settings page (Name, Address, Email, Phone, **Last updated** and a History list with **Show more**) opened from the user menu, with the "Add your name in Settings" notice while the saved name is blank. Settings and change history live in two new tables (`profiles`, `profile_history`, migration `m0002`) behind `GET` and `PUT /api/profile` and `GET /api/profile/history`, which take the person from the token only. The browser and the API apply the same limits, checked against one shared case file (`tests/fixtures/profile-cases.json`). Added `npm run seed` and `npm run empty` (`api/maintenance.py`) and a test-only reset route for the end-to-end tests.
- Personal-backend validation: unit suites pass (243 vitest, 164 pytest) and 204 end-to-end tests pass with 8 expected skips; formatting, lint, types, `ty` and Gitleaks are clean. In the one full `npm run check` run, two unit tests (a hooks test and a loan-editor test) timed out at 1 s while the machine was busy; both pass alone (about 0.5 s) and in a rerun of `npm run test:unit`. Row Level Security and Postgres behaviour are not covered (see Remaining release validation).
- Personal-backend review fixes: a settings save no longer overwrites what was typed while it was pending, and `npm run seed -- --email` refuses an account that already has settings unless `--force` is added (both have tests; spec and README updated). The review policy now says how to catch the first. Deploy check: the full `npm run check` passed once with 243 unit tests (vitest), 165 backend tests (pytest) and 204 end-to-end tests, with 8 expected skips (browser restart, screenshots and the pre-commit hook run in one project only). Four later full runs each failed on one different timing test and passed alone: Firefox sign-in at 320px, the Firefox menu contrast check, the Firefox sign-in reload (a JetBrains Mono font download reset), and the 1 s loan-editor unit test. No failure touched code from this change. Ruff, `ty` and Gitleaks (227 files) are clean; pytest still warns that Starlette's test client prefers `httpx2`.
- Implemented the finance minigame change (`docs/changes/finance-minigame/`): ten Money Mastery challenges in the Financial Quest tab with a Crisis to Success bar, an "X/10" score, and a Dashboard widget with a call to action. The backend holds the correct options, applies the two-attempt reveal under a row lock, enforces order and refuses changes to finished challenges; progress is stored per person in a new `challenge_progress` table (migration `m0002`), for Personal and Small Business alike. Added English and Spanish challenge text, backend, unit and end-to-end tests including an accessibility scan in Light and Dark.
- To clear sample Money Mastery progress in Supabase, run `npm run empty` with `DATABASE_URL` in `.env`, or in the SQL editor run `delete from challenge_progress where is_sample;`. Real progress has `is_sample` false and is never touched.
- Finance minigame review fix: a Money Mastery save that finished after a sign-out, a store change or a reload could put the previous person's progress back on screen. `useChallengeProgress` now drops such a result and merges a kept one into the latest progress; a unit test covers sign-out during a pending save. `docs/REVIEW.md` now says to check every `await` that sets state, and to say when SQLite tests cannot prove row locking.
- Finance minigame deploy check: full `npm run check` passes with 201 unit tests (vitest), 111 backend tests (pytest) and 204 end-to-end tests, with 8 expected skips (browser restart, screenshots and the pre-commit hook run in one project only). Gitleaks scanned 229 files and found nothing; Ruff and `ty` are clean. pytest still warns that Starlette's test client prefers `httpx2` to `httpx`. The screenshot test rewrote `docs/changes/dark-mode/loans-light.png`; it was restored.

## Clearing sample data in Supabase

Settings and their history are never part of the sample records. To clear the Small Business sample data and keep every person's settings, run `npm run empty`, or in the Supabase SQL editor delete only these tables, in this order:

```sql
delete from payments;
delete from loans;
delete from income;
```

Do not delete from `profiles`, `profile_history` or `people`. `npm run seed` brings the sample records back.

Money Mastery challenge progress is separate: `npm run empty` also removes sample progress (rows with `is_sample` true), or in the SQL editor run `delete from challenge_progress where is_sample;`. Real progress has `is_sample` false and is never touched.

## Remaining release validation

- Run the built app against the real Supabase project (`npm run serve` with a person added in the dashboard), check the token keys (plan risk 3) and Postgres behaviour, then deploy on Render from `render.yaml`. These need the project's credentials and were not run in the coding session.
- Check Row Level Security by hand on the real Supabase project: SQLite cannot run the policies from `m0002`, so no test covers them. Confirm that `profiles` and `profile_history` have Row Level Security on with their policies, that a signed-in person querying them directly sees only their own rows, and that the pooler role in `DATABASE_URL` bypasses them (so the API's person scoping is what protects the data). Also confirm that saving settings works on Postgres (row locking and the JSON text column), and run `npm run seed -- --email <your sign-in email>` to see the sample settings on a real account.
- The observed non-technical demo in `docs/demo-script.md` still requires a participant and must be completed outside this coding session.
- Linked the Colombian preset to the SFC's official interest-certification listing. Recheck the dated values when updating them; never treat them as current offers or legal limits.

## Ideas for later

- Use a dark border for the workspace-type control in dark mode instead of white.
- Use a dark border for the currency control in dark mode instead of white.
- Use a dark border for the language control in dark mode instead of white.
