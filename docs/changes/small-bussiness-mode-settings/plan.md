# Plan: Small Business Mode Settings

Implements [intent.md](./intent.md) and the product described in [docs/spec.md](../../spec.md) and [docs/specs/small-business-settings.md](../../specs/small-business-settings.md). This plan ends with the build. The UI check, the review and `docs/IMPROVE.md` come after it.

## Files that change

### Backend (`api/`)

| File                                              | Change                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `api/shared/tables.py`                            | Add `business_settings` (one row, `id = 1`: company name, address, email, phone, tax rate, tax label, payment terms, quote prefix, invoice prefix, and nullable `changed_by` and `changed_at`) and `business_settings_changes` (an auto-numbered id, `changed_by`, `changed_at`, `field`, `old_value`, `new_value`; one row per changed field).                                            |
| `api/migrations/m0002_business_settings.py` (new) | Create the two tables if missing, and insert the blank row: empty company details, tax rate `0`, payment terms `30`, prefixes `QUO-` and `INV-`, and no editor. Register it in `api/migrations/__init__.py`. Existing databases get the blank row and nothing else. It never writes the fictional company.                                                                                 |
| `api/migrations/__init__.py`                      | Add `m0002` to `MIGRATIONS`.                                                                                                                                                                                                                                                                                                                                                               |
| `api/shared/schemas.py`                           | Add `BusinessSettingsIn` (every rule from the spec, strict types, no NaN or infinity, prefix pattern and clash check as a model validator), `BusinessSettingsOut` (the values, `changed_by`, `changed_at`, both null until the first save) and `BusinessSettingsResponse` (the settings plus the people list). Input has no audit fields, so a forged one is ignored.                      |
| `api/shared/queries.py`                           | Add `load_business_settings` and `load_attached_people` (everyone in `people` except the sample person, ordered by name then email). Hold `SAMPLE_PERSON_ID` here, because shared code may not import `api/sample_data.py`; `sample_data.py` imports it from here.                                                                                                                         |
| `api/routes/business_settings.py` (new)           | `GET /api/business-settings` and `PUT /api/business-settings`, both behind `CurrentPerson`. The PUT runs in one transaction: lock and read the row, compare field by field, and return unchanged when nothing differs. Otherwise update the row with the person and the server time, and insert one change record per changed field. There is no delete route and no route for the record. |
| `api/sample_data.py`                              | In the first-run branch, fill the blank settings row with the fictional company (a `.ng` email, an unreachable phone number, no real company name), changed by the sample person. It writes no change records. It still does nothing on a database that already has data, so existing databases stay blank.                                                                                |
| `tests/e2e/server.py`                             | No code change expected. It builds a new in-memory database, so it gets the fictional company.                                                                                                                                                                                                                                                                                             |

### Frontend (`shared/`, `src/`)

| File                                          | Change                                                                                                                                                                                                                                                             |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `shared/domain/business-settings.ts` (new)    | The settings type, the blank defaults, `validateBusinessSettings` returning per-field issue codes (the same rules as the API, including the prefix clash), and helpers that normalize typed text to the number types.                                              |
| `shared/ui/validation-message.ts`             | Map the new issue codes to translated messages.                                                                                                                                                                                                                    |
| `shared/api/client.ts`                        | Read the API's field-level 422 errors into `ApiError` (a `fieldErrors` map), so a server rejection can show next to its field. Other failures keep their current messages.                                                                                         |
| `shared/api/business-settings-store.ts` (new) | `load()` and `save()` through `ApiClient`. Each returns what the server stored. Kept apart from `business-store.ts`, which is about loans and income.                                                                                                              |
| `shared/components/UserMenu.tsx`              | Add an optional `onSettings` prop. The **Settings** item renders only when it is given, sits between Theme and Sign out, and takes part in the existing arrow-key movement.                                                                                        |
| `src/settings/SettingsPage.tsx` (new)         | The page: a fresh load each time it opens, the form with `Field` and `validationMessage`, the Save button, the last-changed line, the read-only people list, a loading state and an error state with retry. It holds no copy of the stored values beyond the load. |
| `src/settings/settings.css` (new)             | Layout and styles using the existing tokens: rounded panels without outlines, JetBrains Mono for tax rate, terms and prefixes, one column on a phone.                                                                                                              |
| `src/App.tsx`                                 | Add a `settings` view that is not in the navigation rail. Pass `onSettings` to `UserMenu` only while Small Business is active. When the mode changes to Personal while on the page, go to the Dashboard. Keep the page's code out of this file.                    |
| `shared/i18n/en.ts`, `shared/i18n/es.ts`      | Keys for the menu item, headings, labels, hints, messages, last-changed line, prompt for a company name and save results. `npm run check:i18n` keeps the two files equal.                                                                                          |

### Tests and docs

| File                                                                                                      | Change                                                                                                                                               |
| --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/fixtures/business-settings-cases.json` (new)                                                       | One list of valid and invalid inputs with the field each should fail on. Both vitest and pytest read it, so the page and the API cannot drift apart. |
| `tests/api/test_business_settings.py` (new)                                                               | Backend tests listed under Proof.                                                                                                                    |
| `tests/api/test_migrations.py`                                                                            | Expect the two new tables.                                                                                                                           |
| `tests/api/test_layout.py`                                                                                | No change expected; it must keep passing with `SAMPLE_PERSON_ID` moved into `api/shared/`.                                                           |
| `tests/unit/business-settings.test.ts`, `business-settings-store.test.ts`, `settings-page.test.tsx` (new) | Frontend tests listed under Proof.                                                                                                                   |
| `tests/unit/fake-backend.ts`                                                                              | Serve `/api/business-settings` in memory, with the same rules, so page tests never contact a server.                                                 |
| `tests/unit/user-menu.test.tsx`, `app.test.tsx`, `api-client.test.ts`                                     | Extend for the Settings item, the page opening and closing, and field errors.                                                                        |
| `tests/unit/layout.test.ts`                                                                               | Add `settings` to the allowed folders in `src/`.                                                                                                     |
| `tests/e2e/settings.spec.ts` (new)                                                                        | End-to-end tests listed under Proof.                                                                                                                 |
| `docs/spec.md`                                                                                            | One line in "Code layout": `src/` also holds the settings page. Also correct the seed and empty wording if the decision under Risks changes it.      |
| `docs/Status.md`                                                                                          | Record the change when finished, as `AGENTS.md` requires.                                                                                            |

## Order of work

Each step leaves the suite green. Write a step's tests first, then its code.

1. **Decide the open items under Risks** (the `seed` and `empty` commands, field length limits). They change the code, so settle them before step 2.
2. **Tables and migration.** Add the two tables and `m0002`. Update `test_migrations.py`, and add the test that an existing database ends up with the blank row and no fictional company.
3. **Schema and rules.** Add `BusinessSettingsIn` and its rules. Write the shared cases file, and a pytest that runs every case against the schema. This is the check on the intent's constraints.
4. **Queries and sample person.** Move `SAMPLE_PERSON_ID` to `api/shared/queries.py`. Add the two loaders. Confirm `test_layout.py` still passes.
5. **Routes.** Add `GET` and `PUT` with the change record. Tests: shared values between two people, last changed, change record contents, no-change save, rejected save leaves everything unchanged, no audit forgery, sign-in required.
6. **Seed.** Fill the row with the fictional company on the first run only. Tests: new database is pre-filled, existing database stays blank, a restart never overwrites a saved change.
7. **Frontend rules.** Add `business-settings.ts` and messages in both languages, run against the same shared cases file.
8. **Store, client and fake backend.** Add the store and field-error parsing in the client. Extend `fake-backend.ts`.
9. **User menu.** Add the optional Settings item, with keyboard behavior and tests.
10. **Settings page.** Build `SettingsPage.tsx` and `settings.css`: load, blank state, form, validation before sending, save, server errors, last-changed line, people list.
11. **App wiring.** Add the `settings` view, show the menu item only in Small Business, return to the Dashboard when switching to Personal, and update `layout.test.ts`.
12. **End-to-end tests.** Write `settings.spec.ts`, including the accessibility, contrast and phone-width checks in both themes.
13. **Docs.** Update the `docs/spec.md` code-layout line.
14. **Build.** Run `npm run check` and fix everything it reports: formatting, lint, complexity, types, secrets, unit tests, backend tests and end-to-end tests. Then run `npm run build`. Finish with a green `npm run check`. Update `docs/Status.md` with the result.

## Risks

Items 1 and 2 need your decision before step 2.

1. **`npm run seed` and `npm run empty` do not exist.** `package.json` has no such scripts. Sample data is written once at startup by `ensure_sample_data`, and nothing in the repository clears it. `docs/Status.md` has no steps for clearing Supabase either; the intent and the spec point to both. Options: (a) build both scripts here, which is new scope; (b) drop the two commands from the intent and spec and state the behavior that matters: the settings survive any clearing of loans and income, and only a brand new database gets the fictional company. This plan assumes (b). Say if you want (a).
2. **Field length limits.** The intent sets none for name, address, email, phone and tax label. Without them the API accepts megabytes of text. The plan proposes name 120, address 500, email 254, phone 40 and tax label 20 characters, checked on both sides. Confirm or change them. They would also be added to the spec.
3. **The people list will show only people who have used the app.** Nothing new records them, because the existing sign-in check already adds each person to `people` on their first request. The list may look short on day one. The sample person is left out, so a made-up "Sample Team" never shows up as a member of a real business.
4. **Two copies of the rules.** The page and the API each implement validation, as the intent requires. They can drift. The shared cases file, read by both test suites, is the guard. Any rule change must be made in that file first.
5. **Migrations and the fictional company.** `m0001` builds tables from the current metadata, so a brand new database already has the new tables before `m0002` runs. `m0002` must therefore be safe to run on top of them (create only what is missing, insert the blank row only if absent). Test both paths: a database created fresh, and one that stopped at `m0001`. A mistake here is the one way a made-up name could reach a real database.
6. **Concurrent saves.** Last save wins, as in the spec. The change record is built from the row as it is when the save runs, so the PUT must read and write in one transaction (locking the row on Postgres), or two saves could record the same old value. SQLite ignores the lock; the tests run there, so the Postgres path is checked by reading the code and, after deploy, with the real Supabase project.
7. **Stale and cached data.** Standards rule 7 applies. The page loads fresh on every open and never fills the form from an earlier visit. A save reports its own result, and the last-changed line comes from the server's reply, not from the browser's clock.
8. **Time-dependent tests.** Standards rule 9 applies. The change record and last-changed line use the server clock passed into `create_app`, which tests already fix. The end-to-end tests freeze the browser clock as `signIn` does, except the accessibility tests, which need real timers.
9. **Shared end-to-end server.** Each Playwright project has one server and one in-memory database for all its tests. A test that saves settings changes what later tests see. Tests must set the values they need, use `unique()` names, and restore the seeded values at the end.
10. **`src/App.tsx` is already 2,700 lines.** The page and its logic go in `src/settings/`. App.tsx gets only the view, the menu prop and the redirect.
11. **Raspberry error text contrast.** Raspberry on white or black may fall under 4.5:1. The existing `.field-error` style and the axe checks in both themes will show it. If it fails, use a darker or lighter shade of the same hue for text, as the brand skill allows for small text, and keep the color alone from carrying the message.
12. **Tests under one second.** The page tests render a form with nine fields and use the fake backend. Keep user-event typing to short values and avoid timers, so each test stays well under the limit on the CI machine. pytest already fails any test over one second of CPU time.
13. **Rejected save keeps the typed text.** On a server rejection the form state must stay as typed and the stored values must not be touched. This is easy to break when a reload follows a failed save, so the page never reloads after a failure.
14. **No new dependencies.** Nothing here needs one: Pydantic, SQLAlchemy and React already cover validation, storage and forms.

## Proof

### Backend tests (pytest, `tests/api/test_business_settings.py`)

Each runs in under a second, enforced by `conftest.py`.

- A new database returns the fictional company, with the sample person as last editor, and the people list leaves that person out.
- A database that stopped at `m0001` and already has data returns blank company details, tax rate `0`, payment terms `30`, prefixes `QUO-` and `INV-`, no editor and no time. The fictional company never appears.
- Every case in the shared cases file: tax rate `-1`, `150`, text and infinity; payment terms `-1`, `400`, `30.5` and text; prefixes of `0` or `11` characters, with an underscore, a space or a non-ASCII letter; a blank or whitespace-only company name; a missing required field; the clash cases `INV-` with `inv-`, `INV` with `INV-` and `INV-` with `INV-2`; and the valid cases at the edges (`0`, `100`, `0`, `365`, ten characters, mixed case). Each invalid case gets a 422 that names its field, and a rejected save leaves stored settings and change record untouched.
- Prefixes are stored exactly as typed.
- Blank address, email, phone and tax label save as blank.
- A valid save returns the stored values, with `changedBy` the signed-in person and `changedAt` the fixed server time. A second person reads the same values.
- A request that carries `changedBy`, `changedAt` or a person id is ignored, as in `test_audit.py`.
- A save that changes two fields writes exactly two change records, each with the person, the time and the old and new value. A save that changes nothing writes none and leaves last changed as it was.
- A first save on a blank database records the change from the blank values.
- A person with no name is listed by email, and a person who has not yet used the API is not listed. After their first request they are.
- Without a token, `GET` and `PUT` answer 401.
- The API has no delete route and no route that reads or writes the change record.
- Restarting the app on a database with saved settings leaves them unchanged.
- `test_migrations.py` finds the two new tables, and running again applies nothing. `test_layout.py` passes.

### Unit tests (vitest)

- `business-settings.test.ts`: every case in the shared cases file gives the same answer as the API, for each field. Also the default values, and number typing from text such as `"7.5"`, `""` and `"abc"`.
- `business-settings-store.test.ts` and `api-client.test.ts`: `load` and `save` use the right method, path and body. A 422 becomes field errors. A network failure and a 500 are reported and not shown as saved.
- `settings-page.test.tsx`, with the fake backend:
  - Shows the saved values and the last-changed line with the person's name, or email without a name.
  - On a blank database it asks for a company name and shows no last-changed line.
  - Invalid input shows a message next to each field, in text, and sends no request.
  - The prefix clash message appears for `INV-` and `inv-`, and for `INV` and `INV-`.
  - A valid save shows the server's reply, including the new last editor.
  - A server rejection keeps the typed text and shows the field message. A failed save says so and does not show the new values as saved.
  - The people list is read-only, with no controls to add or remove.
  - The page shows its loading state, and an error with a retry when the load fails.
  - The same page shows in Spanish.
- `user-menu.test.tsx`: Settings is absent without `onSettings`, present with it, reachable with the arrow keys, activated by Enter, Space and click, and the menu closes after it is chosen.
- `app.test.tsx`: no Settings item in Personal. The item opens the page in Small Business. Switching to Personal while on the page returns to the Dashboard. The page is not in the navigation rail.
- `layout.test.ts`: `src/` may hold `settings`, and shared code still imports nothing from `src/`.
- `i18n.test.ts` and `npm run check:i18n`: English and Spanish have the same keys.

### End-to-end tests (Playwright, `tests/e2e/settings.spec.ts`, all four projects)

- In Personal the menu has Theme and Sign out and no Settings. In Small Business it also has Settings.
- Settings opens from the menu, with the seeded fictional company, the last-changed line and the people list.
- Change the company name, tax rate, terms and prefixes, save, reload, and see the new values. Sign out, sign in as the second test person, and see the same values with the first person as last editor.
- A tax rate of `150`, payment terms of `400`, and the prefixes `INV-` with `inv-` and `INV` with `INV-` each show a clear message, and after a reload nothing has changed.
- The page has no accessibility violations (axe) in light and dark, error text meets 4.5:1 in both, every field has a visible label, and the page works with the keyboard alone, from the menu to Save.
- At 320 px wide the form is one column, nothing overflows sideways, and the user menu stays inside the screen.
- The page works in Spanish.
- Switching the workspace to Personal while on the page returns to the Dashboard.
- No browser console errors during any of the above (`watchBrowserErrors`).

### Build

`npm run check` passes (formatting, lint, complexity, types, secret scan, vitest, pytest, Playwright), and `npm run build` succeeds. Success criterion 1 of the intent is met only by this step.
