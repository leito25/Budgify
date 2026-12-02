# Plan: Personal Backend & Settings

Builds the Settings page, the per-person settings record and its change history, as described in `docs/spec.md` and `docs/specs/personal-settings.md`. No new dependencies: validation uses Pydantic on the API and plain TypeScript in the browser, and the page uses React as the rest of the app does.

## Files that change

### Backend (`api/`)

| File                                                     | Change                                                                                                                                                                                                                                                                      |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `api/shared/tables.py`                                   | Add `profiles` (person id as primary key and foreign key to `people`, name, address, email, phone, `updated_at`) and `profile_history` (id, person id, `changed_at`, `changes` as JSON text of `{field: {from, to}}`). An index on person id and time.                      |
| `api/migrations/m0002_create_profiles.py`, `__init__.py` | New migration that creates both tables. On Postgres only, it turns on Row Level Security and adds a policy per table that allows `auth.uid()::text = person_id`. SQLite skips the policy statements.                                                                        |
| `api/shared/schemas.py`                                  | Add `ProfileIn` (strict, unknown fields refused, trimmed, length and format rules), `ProfileOut`, `HistoryEntryOut` and `HistoryPageOut`. Limits are named constants in one place.                                                                                          |
| `api/shared/queries.py`                                  | Add `get_profile`, `save_profile` (diff against the stored row and write the row and one history entry in one transaction) and `list_history` (newest first, `limit` and `offset`).                                                                                         |
| `api/routes/profile.py`                                  | New: `GET /api/profile`, `PUT /api/profile`, `GET /api/profile/history`. The person comes from `CurrentPerson` only. Picked up automatically by `include_routes`.                                                                                                           |
| `api/sample_data.py`                                     | Add a fictional sample profile and a short history, and `ensure_sample_profile(engine, person_id, now)`. `ensure_sample_data` also writes it for the sample person.                                                                                                         |
| `api/maintenance.py`                                     | New: `seed` (restores the sample person's profile and history, and the Small Business sample records if missing) and `empty` (deletes payments, loans and income; never touches `profiles` or `profile_history`). Runs with `uv run python -m api.maintenance seed\|empty`. |
| `api/testing.py`                                         | Test-only: a reset route that restores one test person's profile to the sample state, so end-to-end tests don't leak into each other. The Docker image already leaves this file out.                                                                                        |
| `tests/e2e/server.py`                                    | Seed a sample profile for the test person Ana (name stays "Ana T…" so her initials stay AT) and leave Sam without one.                                                                                                                                                      |
| `package.json`                                           | Add `seed` and `empty` scripts that call `api.maintenance`.                                                                                                                                                                                                                 |

### Frontend (`shared/` and `src/`)

| File                                                         | Change                                                                                                                                                                                                                                                                                        |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shared/domain/profile.ts`                                   | New: the `Profile` types, the same limits as the API, and `validateProfile` returning a message key per field. Pure, no React.                                                                                                                                                                |
| `shared/api/profile-store.ts`                                | New: `getProfile`, `saveProfile`, `getHistory` over the existing `ApiClient`, mapping 422 field messages to the form's fields.                                                                                                                                                                |
| `shared/api/use-profile.ts`                                  | New hook: loads the profile for the signed-in person, exposes `loaded`, `profile`, `save`, and drops any result that arrives after a sign-out or a change of person.                                                                                                                          |
| `shared/components/UserMenu.tsx`                             | Add a **Settings** menu item before Sign out, with an `onSettings` prop. Initials come from the saved name first, then the sign-in name, then the email.                                                                                                                                      |
| `shared/components/NameNotice.tsx`                           | New: the "Add your name in Settings" notice with a link to `#settings`.                                                                                                                                                                                                                       |
| `shared/styles/menu.css`                                     | Style the new menu item the same as Sign out.                                                                                                                                                                                                                                                 |
| `src/settings/SettingsPage.tsx`, `src/settings/settings.css` | New: the form (Name, Address, Email, Phone, Save), field errors in text with focus on the first error, **Last updated**, and the History list with **Show more**. Brand: Sea Green Save with Midnight text, rounded panels without outlines, JetBrains Mono for email and phone, both themes. |
| `src/App.tsx`                                                | Add the `settings` hash view (outside the navigation rail, like `reports`), call `useProfile`, pass the saved name to `UserMenu`, and show `NameNotice` only after the profile has loaded and the name is blank. Keep the additions small: the page lives in `src/settings/`.                 |
| `shared/i18n/en.ts`, `shared/i18n/es.ts`                     | Keys for the page, field labels, errors, "Not saved yet", "blank", history text, notice and menu entry. `npm run check:i18n` already requires parity.                                                                                                                                         |

### Tests

| File                                                                                                    | Change                                                                                                                                |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/fixtures/profile-cases.json`                                                                     | New: valid and invalid values with the expected message key, read by both suites so the browser and the API rules cannot drift apart. |
| `tests/api/test_profile.py`, `test_maintenance.py`                                                      | New (see Proof).                                                                                                                      |
| `tests/api/test_migrations.py`, `test_sample_data.py`, `test_layout.py`                                 | Extended for the new migration, sample profile and layout rules.                                                                      |
| `tests/unit/profile.test.ts`, `profile-store.test.ts`, `use-profile.test.tsx`, `settings-page.test.tsx` | New (see Proof).                                                                                                                      |
| `tests/unit/user-menu.test.tsx`, `app.test.tsx`, `tests/unit/fake-backend.ts`                           | Extended: the Settings item, the notice, and a fake profile API.                                                                      |
| `tests/e2e/settings.spec.ts`, `tests/e2e/menu.spec.ts`                                                  | New spec; the menu spec gets the Settings item.                                                                                       |

### Docs

`docs/Status.md` (progress, plus the steps for clearing sample data in Supabase that leave settings alone), `README.md` (the `seed` and `empty` commands), `docs/TechStack.md` (the two new tables) and `docs/spec.md` / `docs/specs/personal-settings.md` if the build changes anything they say.

## Order of work

Each step ends with its tests passing and `npm run check:quick` clean before the next begins.

1. **Tables and migration.** Add `profiles` and `profile_history`, `m0002`, and the migration tests. Postgres-only RLS statements are guarded by the dialect.
2. **API validation.** `ProfileIn` and the shared case file, with tests for every rule.
3. **Save and history.** `save_profile` computes the diff inside one transaction against the stored row. A first-save race (two requests inserting the same person) retries as an update. A save with no change writes nothing and leaves `updated_at` alone. Then the three routes.
4. **Isolation tests.** Ana, Sam and signed-out cases, before any frontend work, so the rule is proven early.
5. **Sample data, seed and empty.** Sample profile for the sample person and for Ana in the e2e server, `api.maintenance`, the npm scripts, the test-only reset route.
6. **Browser rules and store.** `shared/domain/profile.ts` against the same case file, `profile-store.ts`, `use-profile.ts`.
7. **Menu and notice.** The Settings menu item, initials from the saved name, the name notice, strings in English and Spanish.
8. **Settings page.** The form, errors, last updated, history, route and theme styling.
9. **End-to-end tests** against the running test server, in the four existing Playwright projects.
10. **Docs.** `Status.md` steps for Supabase, README, TechStack, spec corrections.
11. **Build.** Run `npm run check` (format, lint, complexity, types, secrets, unit and end-to-end tests) and fix anything it finds. The plan ends here: `ui-check`, the review and `docs/IMPROVE.md` come after.

## Risks

1. **Row Level Security does not protect the API's own queries.** The API connects with the pooler's database role from `DATABASE_URL`, which is likely to bypass RLS. The API scoping by the token's person id is the real protection, and the policies cover direct access. Mitigation: every query in `queries.py` for these tables takes the person id as a required argument and has no query without it; tests prove isolation through the API. The RLS policies cannot run on SQLite, so they are checked by hand against the real Supabase project in the remaining release validation, and the plan says so rather than claiming a test.
2. **Which sample person owns the seeded settings.** The `.ng` sample person cannot sign in, so seeded settings would be invisible. For local and test databases Ana (test sign-in) gets the sample profile. In Supabase, `npm run seed -- --email <address>` attaches it to an account that has already signed in; without that option it seeds the sample person only. Existing real accounts are never filled automatically, as the intent requires.
3. **Concurrent saves.** Two saves at once could write history out of order or lose one. The diff is computed inside the same transaction as the write, so each history entry describes the real before and after, and the last save wins as elsewhere in the app. The first-save insert race returns the intended result, not a 500. Tests cover an intervening write.
4. **Late answers in the browser.** A profile load or save that finishes after a sign-out or after another person signs in must not show or save under the wrong person. The hook ties each request to the person and drops results that no longer match. The name notice waits for a fresh load and never shows from a pending or failed load.
5. **Rules written twice can drift.** Limits live in Python and TypeScript. Both suites read `profile-cases.json`, and constants are named once per side.
6. **Limits are my proposal.** Name 1 to 100, address 300, email 254, phone 7 to 15 digits. If they change, only the constants and the case file change.
7. **Existing tests.** Menu and sign-in tests rely on Ana's initials (AT) and on Sam having no name. The sample profile name keeps AT. End-to-end saves use Sam or the reset route, so state does not leak across tests that share one in-memory database.
8. **Personal data in history.** History holds old values of address, email and phone. Nothing logs these values, error messages never echo them, and sample data uses only made-up `.ng` addresses and phone numbers that cannot be dialled (STANDARDS 8).
9. **Time.** History and **Last updated** times come from the server clock (`app.state.now`), and the page formats them in local time. Tests fix the clock and the browser time zone (STANDARDS 9).
10. **`App.tsx` is already 2,700 lines.** The page lives in its own module; the file gets only the route, the hook and the notice.
11. **Seed and Supabase clearing steps are new.** The `seed` and `empty` scripts and the `Status.md` steps do not exist yet. `empty` is guarded to delete only loans, payments and income, and its test checks that profile rows survive.
12. **Not verifiable here:** the real Supabase project (RLS policies, pooler role, JSON column behavior on Postgres). It stays in "Remaining release validation" in `docs/Status.md`.

## Proof

Every unit test runs in under a second (CPU time for pytest, as the existing conftest enforces; vitest's own limit for TypeScript). Nothing contacts the network or Supabase.

### Unit tests: backend (pytest)

- `test_profile.py`
  - A person with no saved profile gets blank fields and `updatedAt` empty.
  - PUT with a name saves, returns the record, and sets `updatedAt` from the fixed clock.
  - Every case in `profile-cases.json` is accepted or refused with the expected field message and status 422: missing, blank and over-long name; over-long address; bad and over-long email; bad characters, too few and too many digits in phone; unknown fields.
  - Blank address, email and phone are accepted.
  - Name and values are trimmed; line breaks in the address are kept.
  - A save that changes values writes exactly one history entry holding only the changed fields with old and new values; the first save lists every filled field as changed from blank.
  - A save with identical values writes no entry and leaves `updatedAt` unchanged.
  - History is newest first, and `limit` and `offset` page it; an oversized `limit` is refused or capped.
  - Isolation: Sam cannot read Ana's profile or history; a body containing Ana's id saves to the caller; nothing in the routes accepts a person id; two people saving at once keep separate records.
  - Signed out, an invalid token and an expired token get 401 on all three routes.
  - A first-save race, and a save between read and write, leave one profile row and a correct history.
  - Error messages do not echo the submitted values.
- `test_migrations.py`: `m0002` creates both tables, runs once, and runs on SQLite without the RLS statements.
- `test_sample_data.py`: the sample profile and history are written once and never overwrite a changed profile.
- `test_maintenance.py`: `seed` restores sample settings and history after they were changed; `empty` removes loans, payments and income and leaves profiles and history untouched; both are safe to run twice.
- `test_layout.py`: the new files respect the shared and feature folder rules.

### Unit tests: frontend (vitest)

- `profile.test.ts`: `validateProfile` against `profile-cases.json`, with the same expectations as the API tests.
- `profile-store.test.ts`: requests and paths, camel-case mapping, 422 field messages mapped to fields, network failure reported.
- `use-profile.test.tsx`: loads once per person; a load or save that finishes after sign-out, or after another person signs in, is dropped; a failed save keeps the typed values; `loaded` is false while pending and after a failed load.
- `settings-page.test.tsx`: fields and labels, Name required message and focus on the first error, API field errors shown in text, Save disabled while saving, **Last updated** and "Not saved yet", history list order and **Show more**, "blank" for empty old values, Spanish strings.
- `user-menu.test.tsx`: the Settings item exists, opens from keyboard (Enter and Space), Escape returns focus to the initials, and initials come from the saved name, then the sign-in name, then the email.
- `app.test.tsx`: the notice shows after a fresh load with a blank name, not while loading or after a failed load, and goes away after a save; the `#settings` route renders the page.
- `i18n.test.ts` and `npm run check:i18n`: English and Spanish keys match.

### End-to-end tests (Playwright, in all four existing projects)

`tests/e2e/settings.spec.ts`:

- Ana signs in, opens **Settings** from the menu under her initials, and sees her seeded details, **Last updated** and history.
- Sam (no saved profile) sees blank fields, the "Add your name in Settings" notice on every page, and the Name field focused on the Settings page.
- Saving without a name shows the message in text next to the field, focuses it, and saves nothing; invalid email and phone show their messages; nothing is saved until all are valid.
- Sam saves a name; the notice goes away, the initials change, **Last updated** appears and a history entry lists the change; a reload keeps all of it.
- Saving unchanged values adds no history entry.
- Editing one field adds an entry showing only that field's old and new value.
- Isolation: Sam signs out and Ana signs in and sees only her own details and history; calling the API with Sam's token never returns Ana's data.
- Settings work in the Small Business workspace and in Spanish.
- Dark mode: axe accessibility scan on the page in both themes, Save button colors (Sea Green with Midnight text) and contrast, no browser console errors.
- Keyboard-only run: menu to Settings, fill, save, and read the result.

`tests/e2e/menu.spec.ts` keeps its existing initials, menu keyboard and theme tests, extended for the Settings item. The existing sign-in and search specs must pass unchanged.

### The build

`npm run check` passes: formatting, lint, complexity limits, types (`tsc` and `ty`), secret scan, translation parity, the full vitest and pytest suites, and the end-to-end suites. Real-Supabase checks (RLS policies, pooler role) are listed under "Remaining release validation" in `docs/Status.md`, not claimed as passed.
