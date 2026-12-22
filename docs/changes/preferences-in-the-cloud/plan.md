# Plan: Preferences in the cloud

Behaviour is in `docs/specs/workspace-preferences.md`, already written with the other spec updates. No new dependencies.

## Files that change

### Backend

| File                                                                             | Change                                                                                                                                                                                       |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `api/shared/tables.py`                                                           | `preferences`: `person_id` (primary key, references `people`), `workspace`, `currency`, `language`, `updated_at`. CHECK constraints hold the three value lists.                              |
| `api/migrations/m0003_create_preferences.py` (new), `api/migrations/__init__.py` | Create the table. On Postgres, enable Row Level Security with an own-row policy for read and write, as for `profiles`.                                                                       |
| `api/shared/schemas.py`                                                          | `PreferencesIn`: each choice optional, strict, unknown fields and `null` refused, at least one choice. `PreferencesOut`.                                                                     |
| `api/shared/queries.py`                                                          | Read and save by person id. A first save needs all three; a later one updates only the columns sent. Retry if two first saves collide.                                                       |
| `api/routes/preferences.py` (new)                                                | `GET /api/preferences` returns `{"preferences": null}` or the record, so "nothing saved" differs from a failure. `PATCH` saves and returns the record. The person comes from the token only. |
| `api/testing.py`                                                                 | Accept test accounts of the form `ana.<suffix>` and `sam.<suffix>`, each a separate person. An `ana` account gets the sample personal settings on its first sign-in.                         |

### Frontend

| File                                                                                  | Change                                                                                                                                                                                                                                            |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shared/domain/preferences.ts` (new)                                                  | Types, value lists, guards, the changed choices between two sets, and the workspace screen's starting values.                                                                                                                                     |
| `shared/storage/preferences-memory.ts` (new)                                          | Copy saved choices into browser state: both currencies, language, owner. Seed a browser that is not set up, with region and base currency from the saved currency.                                                                                |
| `shared/storage/model.ts`                                                             | Optional `preferencesOwner` and `signedOutLanguage`. No schema version change, so existing data loads as "no owner".                                                                                                                              |
| `shared/domain/workspace-updates.ts`                                                  | Lay the session's choices over browser state for display.                                                                                                                                                                                         |
| `shared/api/preferences-store.ts`, `shared/api/use-preferences.ts` (new)              | Load and save. States: loading, failed, none, ready, saving. Refuse invalid values before sending and on receipt. Drop answers from an earlier sign-in.                                                                                           |
| `shared/auth/session.ts`                                                              | `switchWorkspace` sets a new lock and a new `signInId`. A token refresh survives that. `adoptLegacySession` no longer picks a workspace.                                                                                                          |
| `src/App.tsx`                                                                         | Loading and failure screens; restore and reconcile the lock; workspace screen (Language, prefill, save on Continue); top bar saves; reapply after both resets; open the Dashboard after a switch. Move the workspace screen out to the next file. |
| `src/auth/WorkspaceSetup.tsx`, `src/auth/PreferencesGate.tsx` (new)                   | The workspace screen, and the loading and failure screens.                                                                                                                                                                                        |
| `src/settings/WorkspacePreferencesSection.tsx` (new), `src/settings/SettingsPage.tsx` | The section with its **Save preferences** button. It works even if personal settings fail to load.                                                                                                                                                |
| `shared/i18n/en.ts`, `es.ts`                                                          | New labels and messages; new text for `workspace.switchHint`.                                                                                                                                                                                     |
| `shared/styles/global.css`                                                            | Styles for the section and screens, using existing tokens.                                                                                                                                                                                        |

### Tests and docs

- New and changed tests are listed under Proof.
- `tests/unit/fake-backend.ts`: preferences routes and failure switches. It starts with a saved Personal, USD, English record so unrelated tests still open the app.
- `tests/e2e/support.ts`: one account per browser context; sign in again without the workspace screen; switch workspace through Settings.
- `docs/Status.md`: what was built and what was checked.

## Order of work

1. **Timing baseline.** Run `npx vitest run --reporter=verbose` and `uv run pytest --durations=15`. Note every unit test near or over 1 second (`hooks.test.ts` has been at 1.05 s).
2. **API.** Write the pytest tests, then the table, migration, schemas, queries and route. Update the migration tests that assume the newest migration is Business settings (`MIGRATIONS[-1]`, `MIGRATIONS[:-1]`).
3. **Domain and browser memory.** Tests, then the two pure modules and the model fields.
4. **Store, hook and session.** Tests, then `use-preferences` and `switchWorkspace`.
5. **App wiring.** Update the fake backend. Move the workspace screen out of `App.tsx` with its current behaviour and keep tests passing. Then add, in this order:
   1. Load and restore. There is one rule, applied to each fresh load: with a record, copy it to browser memory, then make the lock match it; with none, clear the lock and show the workspace screen. Nothing from the workspace renders or fetches before this finishes.
   2. The workspace screen's save and prefill.
   3. Top bar saves. After a save, apply only the choices that were sent.
   4. Settings section and workspace switch.
   5. Both resets, and tabs following (another tab's change to the session loads the choices again).
6. **End-to-end tests.** Test accounts first, then the helpers, the existing specs and the new spec. Write them here; the lead runs them.
7. **Finish.** Speed up any unit test over 1 second without dropping what it checks. Run `npm run check:quick` and `npm run check:i18n`. Update `docs/Status.md`, saying that end-to-end tests were not run here.

## Risks

| Risk                                                                                                       | Handling                                                                                 |
| ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| A write started before a switch lands in the new workspace, because `writeLocal` follows the current lock. | A switch issues a new `signInId`, so earlier work fails `isCurrent()`.                   |
| A new `signInId` during a token refresh drops the rotated refresh token and later signs the person out.    | Match a refresh by refresh token only. Test it.                                          |
| A switch changes `signInId`, so the hook would reload and flash the loading screen.                        | Carry the just-saved record over to the new `signInId`.                                  |
| A tab that has not loaded the new record clears a lock another tab just set.                               | Change the lock only from a fresh load, and reload when another tab changes the session. |
| A language or currency save returns a workspace changed on another device and moves the session early.     | Apply only the fields sent; the rest waits for reload.                                   |
| Another account's choices show through browser memory.                                                     | A signed-in session renders from its loaded record. Prefill checks the owner.            |
| End-to-end tests share one server per browser, so saved choices leak between tests and parallel workers.   | One account per browser context. Serial files use one account per file.                  |
| Extra account names and repeated labels (Currency, Language) on Settings make existing locators ambiguous. | Scope locators to the top bar or the section.                                            |
| The preferences request fails on reload, so Personal cannot be opened either.                              | Intended. **Retry** and **Sign out** are offered.                                        |
| A sleeping Render service makes the loading screen last a while.                                           | The loading message says what is happening.                                              |
| SQLite tests cannot prove Row Level Security.                                                              | Test the statements the migration issues, and check once on Supabase (below).            |
| The extra request slows `app.test.tsx` past 1 second.                                                      | Test preference rules in the small modules; keep few full-app cases.                     |

## Proof

Numbers in brackets are the intent's success criteria.

### Unit tests (pytest)

- `tests/api/test_preferences.py` (new):
  - No record returns `null`; a first save needs all three.
  - Both workspaces save and read back. [9]
  - A partial save keeps the other choices; a later save of the same choice wins.
  - Bad values, `null`, an empty body and unknown fields get 422 and change nothing.
  - Signed out gets 401.
  - Ana and Sam see only their own record, and a forged `person_id` is refused. [7]
  - The database itself refuses a bad value.
  - A failed write leaves the record as it was. [8]
- `tests/api/test_migrations.py`: the table is added to an existing database; on a stand-in Postgres connection the migration enables Row Level Security with the own-row rule. [7]
- `tests/api/test_maintenance.py`: `seed` and `empty` leave preferences unchanged.
- `tests/api/test_auth.py`: suffixed test accounts are separate people, and the production verifier still rejects test tokens.

### Unit tests (vitest)

- `preferences.test.ts` (new): guards; changed choices; prefill for unowned, own and another account's memory, with and without a language picked when signed out.
- `preferences-memory.test.ts` (new): seeding from COP and from USD; a set-up browser keeps region, records and theme.
- `preferences-store.test.ts`, `use-preferences.test.tsx` (new): none differs from failure; retry; only changed choices are sent; a failed save keeps the old value; late answers are dropped. [8]
- `auth.test.ts`: `switchWorkspace`; a refresh that finishes after a switch keeps the new token and lock.
- `workspace-preferences-section.test.tsx` (new): in-use values shown; disabled while saving; error keeps the selection. [6, 8]
- `app.test.tsx`:
  - Saved choices skip the workspace screen, for both workspaces. [2, 3, 9]
  - Loading and failed load show no workspace screen. [8]
  - **Continue** saves; a failed save stays on the screen. [5, 8]
  - Customer 2 after customer 1 gets nothing of customer 1's. [4]
  - Reload follows a changed record, or clears a lock that has no record.
  - A top bar failure keeps the old value. [8]
  - A switch closes forms and opens the Dashboard.
  - A recovery reset and a Personal Reset reapply the record.
  - Existing lock tests that expect the workspace screen after sign-out are rewritten.
- `storage.test.ts`, `i18n.test.ts`: the new fields load; English and Spanish match.

### End-to-end tests (Playwright)

`tests/e2e/preferences.spec.ts` (new), run for Personal and Small Business where it applies:

- Choose, sign out, sign in on a new browser context: home page, same choices, no workspace screen. [2, 3, 5, 9]
- Two accounts in one browser, one after the other, each get their own. [4]
- An account with none, on a browser with pre-change data, is prefilled and asked once. [5]
- Changes from the Settings section and the top bar survive signing out and in. [6]
- A change on one device applies on the other's reload, not before.
- Failed load and failed save (intercepted requests) show errors, and nothing shows as saved. [8]
- A request with another person's token or a forged id cannot reach Ana's record. [7]
- The section works by keyboard, passes axe in Light and Dark, and fits 320 px in Spanish.

Changed:

- `workspace-lock.spec.ts`: switching goes through Settings; other tabs follow; the hint text is new.
- `app`, `business-settings`, `challenges`, `menu`, `reports`, `search`, `settings` and `sign-in` specs: per-test accounts and scoped locators.

### Run by the lead

- `npm run check`, including end-to-end and speed tests. [1]
- Once on Supabase after the migration, in the SQL editor, with two real user ids. As user A, the select shows only A's row and the update changes no rows:

```sql
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub": "<user A id>", "role": "authenticated"}';
select * from preferences;
update preferences set language = 'es' where person_id = '<user B id>';
rollback;
```

Criterion 10 is met by the spec files already updated and by `docs/Status.md`.
