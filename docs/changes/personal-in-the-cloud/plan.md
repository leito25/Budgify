# Plan: Personal in the cloud

Behaviour is in `docs/specs/personal-workspace.md` and the other updated specs. No new dependencies.

Approach:

- Personal gets its own tables and `/api/personal` routes. Small Business tables and routes stay as they are, so installed apps keep working and Personal rows cannot reach Small Business queries.
- The app uses one records store and hook for both workspaces. Browser storage keeps settings, plus any records not yet copied.

## Files that change

### Backend

| File                                                                          | Change                                                                                                                                                                                                                                                                                                                            |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `api/shared/tables.py`                                                        | `personal_workspaces` (`person_id` key, `base_currency`), `personal_loans`, `personal_payments`, `personal_income`, `personal_copies` (`person_id`, `copy_id`). Every row has `person_id`. A payment refers to its loan by id and owner. Loans keep `created_at`; loans and income keep a `position`, so order is stable.         |
| `api/migrations/m0004_create_personal.py` (new), `api/migrations/__init__.py` | Create the tables. On Postgres, enable Row Level Security with an own-row policy on each.                                                                                                                                                                                                                                         |
| `api/shared/schemas.py`                                                       | Personal outputs without "added by". `PersonalWorkspaceIn` (`baseCurrency`). `CopyIn`: copy id, currency, loans, payments and income, checked by the rules of `shared/domain/validation.ts`, with limits on list size and numbers. Edits reuse `LoanIn`, `IncomeIn` and `PaymentIn`.                                              |
| `api/shared/personal_queries.py` (new)                                        | Every query takes the person id and has no form without it.                                                                                                                                                                                                                                                                       |
| `api/routes/personal.py` (new)                                                | `GET /api/personal` (`null` until created), `POST /api/personal` (create once, with samples), loan, payment and income routes, `GET /search`, `POST /reset`. Another person's id answers 404. Changing the terms of a paid loan answers 409; that update and settling lock the loan row. Responses are `Cache-Control: no-store`. |
| `api/routes/personal_copy.py` (new)                                           | `POST /api/personal/copies`, one transaction. It records the copy id first, so a repeat adds nothing and returns success. New server ids; payments are remapped. A currency other than the account's answers 409.                                                                                                                 |
| `api/personal_sample.py` (new)                                                | The samples now in `shared/storage/seed.ts`, dated from the server clock.                                                                                                                                                                                                                                                         |
| `api/search.py`                                                               | Search either set of tables; the Personal one filters by owner.                                                                                                                                                                                                                                                                   |

`api/maintenance.py` should need no change; tests prove `seed` and `empty` leave Personal alone.

### Frontend

| File                                                                                                         | Change                                                                                                                                                                                                                        |
| ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shared/api/business-store.ts` → `records-store.ts`; `use-business-data.ts` → `use-records-data.ts`          | One store and hook, given the workspace's paths. Personal creates the workspace on first load with the device's base currency, and adds reset and copy. The overlay replaces either workspace's records.                      |
| `shared/domain/device-records.ts` (new)                                                                      | Which device records count (entered or changed), which are untouched samples, counts, currency conversion, the copy payload, and removing exactly what was copied.                                                            |
| `shared/api/use-device-copy.ts` (new)                                                                        | Offer state, exchange rate for the pair, saving the pending copy (id, owner and payload) before sending, retry, **Not now**, and dropping late answers.                                                                       |
| `shared/storage/model.ts`                                                                                    | Optional `pendingCopy` and `copyOfferClosed`. No schema version change.                                                                                                                                                       |
| `shared/storage/repository.ts`                                                                               | Remove copied records from every backend and backup, leaving the rest of each backup.                                                                                                                                         |
| `shared/storage/seed.ts`                                                                                     | No Personal samples in new device state.                                                                                                                                                                                      |
| `src/App.tsx`                                                                                                | Remove the local Personal write branches; load, save, search and Reset go through the API. Loading and retry screen for both. Reminders wait for loaded records. Drop untouched device samples after load. New recovery text. |
| `src/reports/use-business-report-data.ts` → `use-report-data.ts`, `ReportsPage.tsx`, `LoansIncomeReport.tsx` | Load either workspace's records when the report opens; the company name stays Small Business only.                                                                                                                            |
| `src/personal/CopyOffer.tsx` (new), `src/personal/personal.css` (new)                                        | The offer dialog.                                                                                                                                                                                                             |
| `src/settings/DeviceRecordsSection.tsx` (new), `SettingsPage.tsx`                                            | **Records on this phone / browser / computer**.                                                                                                                                                                               |
| `src/auth/WorkspaceSetup.tsx`                                                                                | The new privacy line.                                                                                                                                                                                                         |
| `shared/i18n/en.ts`, `es.ts`, `shared/native/wording.ts`, `shared/styles/global.css`                         | New and corrected text, including Reset confirmations and the storage banner, which now speaks of settings.                                                                                                                   |

Deleted: `shared/components/PhoneDataNotice.tsx`, `DesktopDataNotice.tsx`, `src/settings/ThisPhoneSection.tsx`, `shared/search/local-search.ts` (its `SearchResult` type moves to `remote-search.ts`), their styles and tests.

### Tests and docs

- Tests are listed under Proof. `tests/unit/fake-backend.ts` gains the Personal routes and failure switches.
- `README.md`, `docs/TechStack.md`, `docs/wrap-capacitor.md`, `docs/wrap-electron.md`: remove the device-only statements.
- `docs/changes/personal-in-the-cloud/manual-checklist.md` (new): the Android and Windows rows for this change. Other change folders are not edited.
- `docs/specs/android-app.md`, `windows-desktop-app.md`: point to that checklist.
- `docs/Status.md`.

## Order of work

1. **Timing baseline.** Note unit tests near or over 1 second (`npx vitest run --reporter=verbose`, `uv run pytest --durations=15`).
2. **API.** Tests, then tables, migration, samples, queries, routes, search and copy.
3. **Domain and storage.** Tests, then `device-records.ts`, the model fields and removal from storage. Check the sample values against the history of `seed.ts`, so samples from earlier versions are recognised.
4. **Store and hook.** Tests, then generalise them. Small Business tests keep passing.
5. **App wiring.** Extend the fake backend. In this order:
   1. Load Personal from the API, with loading and retry.
   2. Saves, settling, delete, search, reports, reminders and Reset.
   3. Stop seeding Personal in the browser and delete the local branches.
   4. Offer, Settings section and recovery reset.
   5. Wording, and delete the old notices.
6. **End-to-end tests.** Change the existing specs and write the new one.
7. **Finish.** Docs and manual checklist. Speed up any unit test over 1 second without dropping what it checks. Run `npm run check:quick` and `npm run check:i18n`. In `docs/Status.md`, say that end-to-end tests and the manual checklists were not run.

## Risks

| Risk                                                                                                    | Handling                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Device records are lost: removed too early, or more removed than was sent.                              | Remove only after success, and only records still equal to those in the pending copy.                                                                        |
| A lost answer, a second tab or a changed rate copies twice.                                             | The pending copy is saved first and resent unchanged; the server's unique copy id settles repeats. A refused copy (4xx) clears it.                           |
| Server records get written to browser storage through the overlay.                                      | The overlay is for display only; writes start from saved state. Test that storage holds no account record.                                                   |
| An edited sample is taken for untouched and removed.                                                    | A loan keeps `createdAt` through edits, which gives the seeding day. An income entry whose date alone changed, with no sample loan left, cannot be detected. |
| A copied record outside the edit limits (rate over 100, term over 600) cannot be edited, even its name. | Accepted under the intent's decision. It can be viewed, settled and deleted; the save says why it failed.                                                    |
| One query forgets the owner.                                                                            | One query module that requires the person id. A test walks every `/api/personal` route as a second person and fails on an uncovered route.                   |
| SQLite cannot prove Row Level Security or row locks.                                                    | Test the statements issued; check once on Supabase.                                                                                                          |
| A late load or save lands after sign-out or a workspace change.                                         | Reuse the hook's version counter and `isCurrent()`. Test each.                                                                                               |
| Sample dates differ from the person's local day.                                                        | Both use the UTC day, as the app does now.                                                                                                                   |
| Old web tabs keep saving to the browser after deployment.                                               | Records stay on the device and are offered at the next load, unless the offer was closed; then Settings has them.                                            |
| Personal now waits for a sleeping service and fails offline.                                            | Intended. Loading message and retry.                                                                                                                         |
| Existing tests rely on local Personal data, and `app.test.tsx` is already large and slow.               | Seed through the fake backend; test rules in the small modules and keep few full-app cases.                                                                  |

## Proof

Numbers in brackets are the intent's success criteria.

### Unit tests (pytest)

- `tests/api/test_personal.py` (new):
  - `null` before creation; samples created once, in the currency sent, and not again after deleting everything.
  - Loan, income and payment create, edit, delete and settle; a second settle gets 409. [2, 3]
  - Invalid values and unknown currency get 422 and change nothing.
  - Paid-loan terms get 409; name and description still save.
  - A failed write leaves records as they were.
  - Reset restores samples, keeps the currency, and leaves another account, Small Business and preferences unchanged. [10]
- `tests/api/test_personal_privacy.py` (new): every route signed out gets 401; a second person gets 404 or only their own, including search and a payment on another's loan; a forged `person_id` changes nothing; nothing shows in Small Business workspace, search or people. [5, 15]
- `tests/api/test_personal_copy.py` (new): adds beside existing records; copies from three devices all present; repeat adds nothing, also after reset; one bad record copies nothing and is named; a failure part way rolls back; wrong currency gets 409; values past the edit limits are accepted. [6, 7]
- `tests/api/test_migrations.py`: tables added to an existing database with Small Business data unchanged; Row Level Security statements on a stand-in Postgres connection.
- `tests/api/test_maintenance.py`: `seed` and `empty` leave Personal unchanged.
- `tests/api/test_cors.py`: no new allowed origin.

### Unit tests (vitest)

- `device-records.test.ts` (new): untouched samples from earlier days are ignored; edited, settled and added records count; conversion both ways, payments included, totals adding up; removal keeps records added or changed since. [6, 9]
- `use-device-copy.test.tsx` (new): pending copy saved before sending and reused on retry; failure keeps records; no rate disables copying; **Not now** sends nothing; a late answer after sign-out changes nothing. [7, 8]
- `copy-offer.test.tsx`, `device-records-section.test.tsx` (new): counts, email, device word, conversion line, disabled while sending, Escape means **Not now**, error is announced.
- `records-store.test.ts`, `use-records-data.test.tsx` (renamed): both paths; create on first load; late answers dropped.
- `storage.test.ts`, `seed.test.ts`: new fields load; new state has no Personal records; removal cleans backups and the other backends.
- `app.test.tsx`:
  - Personal shows server records; load failure shows retry. [4, 11]
  - A failed save keeps the form and typed values. [11]
  - Sign-out during a save or load shows and stores nothing.
  - Offer only in Personal, only with records, closed one stays closed. [8, 9]
  - Reset calls the API, keeps device records and reports failure.
  - The recovery reset warns about uncopied records.
- `use-reminders.test.tsx`: account records; a settled installment drops its reminders; a failed load keeps them. [12]
- `loans-income-page.test.tsx`, `loans-income-privacy.test.tsx`, `loans-income-csv.test.ts`: Personal loads on open; same content as before for the same records. [13]
- `i18n.test.ts`: languages match, and no string says Personal records stay only on the device. [16]
- `desktop-requests.test.ts`: `/api/personal` is forwarded with the token.

### End-to-end tests (Playwright)

`tests/e2e/personal.spec.ts` (new):

- A loan added in one browser context shows in another after reload, with the same schedule and totals; edit, settle and delete follow. [2, 3, 4]
- A second account sees none of it, on screen, in search or with direct requests. [5]
- Contexts seeded with earlier-version data are each offered the copy; after all accept, all records are there once. [6]
- Interrupted copy (request reaches the server, answer dropped), then retry. [7]
- **Not now**, then copy from Settings; untouched samples give no offer. [8, 9]
- Updated app with stored data keeps it until copied. [14]
- Reset in one context shows in the other. [10]
- Failed load and failed save with intercepted requests. [11]
- Dialog and section by keyboard, axe in Light and Dark, Spanish with peso amounts at 375 wide and 375 by 600.

Changed: `app`, `reports`, `search`, `workspace-lock`, `preferences`, `menu`, `android-app` and `desktop-readiness` specs, for server records, offline behaviour and wording; `support.ts` gains a helper to seed earlier-version browser data.

### Run by the lead

- `npm run check`, including end-to-end and speed tests. [1]
- `manual-checklist.md` on a phone and a Windows computer: the offer, cross-platform records, reinstall and upgrade, reminders, CSV and print, offline, wording, and an app installed before this change. Record every result, including anything not run. [2–4, 11–14, 16, 17]
- Once on Supabase: as one signed-in user, another's rows in each `personal_` table cannot be read or changed.
