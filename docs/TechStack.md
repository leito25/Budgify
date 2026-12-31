# Tech Stack: Budgify MVP

## Core Architecture

Budgify is a React single-page app served, together with its API, by one **FastAPI** service. Each person's Personal records and Money Mastery progress, and the shared Small Business workspace, live in **Postgres on Supabase**, reached only through the API. The service runs on **Render's free plan**. An unsigned Windows app is available through **Electron** (see [wrap-electron.md](./wrap-electron.md)), and an Android test build through **Capacitor**; no iOS app is shipped. A wrapped app still needs the hosted service.

- **Application Shell:** React with TypeScript, built by Vite into `dist/`, which FastAPI serves.
- **Routing:** Client-side hash routing (in-app view state), so deep links work without server rewrite rules. Search results open a ledger through the hash.
- **Backend:** FastAPI with SQLAlchemy Core and a small migration runner (`api/migrations/`) that runs at startup. Routes in `api/routes/` are found automatically. Reusable backend code (auth, database, tables, schemas, queries, settings) lives in `api/shared/`, and reusable frontend code lives in the top-level `shared/` folder; features import from them and they never import from features (checked by the layout tests). Settings are `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`, read from `.env` only by `api/main.py`.
- **Personal settings:** two tables, `profiles` (one row per person: name, address, email, phone, updated time) and `profile_history` (one row per save that changed something, with `{field: {from, to}}` as JSON text). Both are keyed by the person id from the sign-in token; on Postgres, migration `m0002` also turns on Row Level Security with a policy per table that allows `auth.uid()::text = person_id` (history can be read and added to, not changed). The API's own database role bypasses Row Level Security, so every settings query takes the person id and the API is the real protection.
- **Sign-in:** Supabase Auth with email and password. The browser calls Supabase with `fetch` and holds only the publishable key and its session. The backend checks the token against the project's public keys (PyJWT) on every request and takes the person from it. There is no sign-up page; people are added in Supabase's dashboard.
- **Database:** Postgres on Supabase in production (through the session pooler, with prepared statements off), SQLite in memory in tests. Search is case-insensitive on both; `api/shared/db.py` gives SQLite a Unicode-aware `lower()`.
- **Runtime & Build Tooling:** Vite with relative asset paths (`./`), so the same build is bundled into the Windows and Android apps. Python is managed with `uv`.
- **Windows app:** `desktop/` holds the Electron main process (TypeScript, compiled to `dist-desktop/`). It serves the same `dist/` from `app://budgify` and forwards `/api` and `/config.json` to the hosted service. `electron-builder` makes a per-user NSIS installer. Both are development dependencies.
- **Internationalization:** Full English/Spanish UI toggle covering every UI string; user-entered content is never translated or rewritten. All fonts are bundled locally.
- **Currency Model:** Each workspace has a base currency and a separately chosen display currency, converted with a live rate cached locally.

## UI, Styling & Data Visualization

- **Styling:** Utility-first CSS or component styling with a light mode (the default), a dark mode and a System option that follows the device, chosen in the user menu, and responsive breakpoints covering mobile, laptop, and desktop viewports, honoring Budgify brand tokens/guidelines.
- **Charts & Calendar:**
  - Principal vs. interest breakdown chart and monthly payment timeline chart on the **Dashboard**.
  - Interactive **Payment Calendar** view highlighting due dates, grace periods, overdue items, and payment status updates.
- **Accessibility & Ergonomics:** Keyboard-navigable tables (search filter, column header sorting, row edit/delete with confirmation modals explaining downstream balance/schedule impact) and clear visual badges for overdue obligations and the Small Business 3-loan membership threshold. Paid/Active/Overdue status and overdue badges are derived automatically from dates and payment state, never entered manually.

## Domain Logic & Financial Engine

- **Amortization & Interest Module:** Pure, deterministic TypeScript/JavaScript functions (unit-testable without DOM) handling:
  - Simple interest and compound interest calculations, including conversions/handling between monthly rates and effective rates (such as Colombian _Efectivo Anual_ / _Tasa de Usura_ context and US APR conventions).
  - Credit card installment schedules (e.g., 3-month grocery purchases) and standard/micro/small-business loans. The due date is the first payment date, and the full monthly schedule is generated forward from it.
  - Overdue detection and late-payment interest: payments settle whole installments only; after a 5-day grace period, unpaid installments accrue simple interest at the penalty rate, with no compounding.
  - Net monthly cash flow from recurring income only; one-time income is tracked separately in a balance snapshot.
- **Reference Rate Presets & Rate Helper:** Bundled static data containing Colombian and US reference rate presets and step-by-step guidance on how users can verify or request exact rates and late-fee terms from their bank. Presets are dated reference values labeled "reference only, verify with your bank"; no runtime rate fetching.
- **Money Mastery:** 10 fixed multiple-choice challenges shown as a path of 5 levels with 2 challenges each, and an "X/10" score. The backend (`api/challenges.py`, `api/routes/challenges.py`) holds the correct options and the two-attempt rule, and progress is stored per person in the `challenge_progress` table, so it is the same in Personal and Small Business. The question text is in the English and Spanish translations, and the UI is in `src/quest/`.
- **Report Export:** Client-side generator producing a downloadable amortization CSV plus a print-styled one-page summary of loans, payments, and totals.

## Persistence, Session & Sample Data

- **Device storage:** Browser-native **`IndexedDB`** with a `localStorage` and memory fallback. It holds each workspace's display currency and language, the theme, cached exchange rates, and any Personal records from earlier versions that are not yet copied to the account. Schema 5 removed the name-only profile, and schema 6 removed the scenario game's progress, from migration backups too; each migration keeps a backup of the rest of the earlier data.
- **Shared Persistence (Small Business):** Loans, income entries and payments in Postgres, each with who added it, who last changed it and when, and for a payment who settled it. The backend sets these from the signed-in person. Last save wins; there are no live updates.
- **Money Mastery progress:** One row per person and challenge in `challenge_progress` (wrong attempts, finished, revealed, finished time, and an `is_sample` flag). The score is counted from finished rows. `npm run seed -- --email <email>` adds sample progress for an account that has signed in, and `npm run empty -- --yes` removes sample progress and the other sample records.
- **Personal records:** Tables `personal_workspaces`, `personal_loans`, `personal_payments`, `personal_income` and `personal_copies` (migration `m0004`), each row keyed by the person id and, on Postgres, protected by Row Level Security. `/api/personal` takes the person from the sign-in only, and its responses are not cached. `POST /api/personal/copies` adds the records a device saved under earlier versions, once per copy id.
- **Session:** Supabase's session is kept in the browser's `localStorage`, restored when the app reopens and refreshed before it expires. A 401 from the API signs the person out.
- **Sample Data & Reset:** Personal sample records are written on the server when a person first opens Personal, and restored by a confirmed reset. Small Business sample records are written once on the server at first start, with a made-up `.ng` sample person.
- **Storage Limits:** Browser profiles, the Windows app and the Android app use separate local storage. Clearing site data, private browsing or memory-only fallback can lose settings and records not yet copied; make storage failures visible.

## Android app

- **Capacitor 9**, application ID `com.budgify.app`, with the web build bundled in the APK. Plugins: app (Back button and resume), local notifications (reminders), filesystem and share (CSV), and a small print plugin of our own. See [wrap-capacitor.md](wrap-capacitor.md).
- **Code:** Android-only behavior is in `shared/native/` and `shared/reminders/`; the reminder schedule is in `shared/domain/reminders.ts`. The API allows cross-origin requests only from `https://localhost`.
- **Build:** `npm run android:build` needs Node 24, a JDK and the Android SDK. The checks and CI need none of them and stay on Node 22.
- **Not shipped:** an iOS app, a signed release, Play Store publishing and server push.

## Hosting

- **Render (free plan):** One web service built from the `Dockerfile` and described by `render.yaml`; the three settings are entered in Render. The image leaves out `api/testing.py` and `tests/`. The service sleeps when idle and Supabase pauses an inactive project, so the first request can take a minute.

## Local Development & Verification

- **Run:** `npm run serve` builds the frontend and runs the app as Render does, against Supabase. `npm run dev:api` and `npm run dev` give hot reload. `npm run serve:test` runs the test app with a test sign-in and no Supabase.
- **Tests:** Vitest (jsdom) and pytest (SQLite in memory, network blocked) via `npm run test:unit`, each test under one second; Playwright end-to-end across four projects, each with its own test server and database, with zero console errors and axe checks. CI needs no secrets.
- **Reset Command:** A reset action (confirmed in the app) replaces the account's Personal records with the samples; `npm run reset` opens the app to do it.
- **Quality:** `npm run check` runs formatting, lint, complexity, types, secret scanning and the tests.
