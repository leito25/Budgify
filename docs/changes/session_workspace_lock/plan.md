# Plan: session workspace lock

Behaviour is defined in [intent.md](./intent.md) and [workspace-lock.md](../../specs/workspace-lock.md). No new dependencies, no API or database change, and no storage schema change.

## Approach

- **The lock lives in the saved session** (`budgify-session` in localStorage), as two optional fields: `signInId`, new at each sign-in, and `workspace`. Signing out and a `401` already remove that record, so they clear the lock too. A token refresh keeps both fields.
- **The session decides the active workspace.** `AppState.activeMode` stays in storage as the last used workspace, but the app overrides it with the locked one, both when rendering and inside every local update.
- **Already signed in at release:** a saved session with no `signInId` takes `activeMode` when `hasChosenWorkspace` is true. A new sign-in has a `signInId` and no `workspace`, so it gets the picker.
- **Tabs follow through the `storage` event** on the session key. A tab that sees a different `signInId` or `workspace` reloads the local data, drops open dialogs, errors and pending results, and renders the new state.
- **Work belongs to one sign-in.** API clients, stores and local writes are tied to the `signInId` they started with, and do nothing once it is no longer current.

## Files that change

| File                                                                                     | Change                                                                                                                                                                                                                                                                |
| ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shared/auth/supabase-auth.ts`                                                           | Add `signInId` and `workspace` to `Session`.                                                                                                                                                                                                                          |
| `shared/auth/session.ts`                                                                 | Set `signInId` at sign-in; add `chooseWorkspace` (refused once set) and the legacy adoption; re-read the saved session before using or writing it; keep the lock through refresh; let the app subscribe to changes from other tabs.                                   |
| `shared/storage/repository.ts`                                                           | `update` re-reads the saved data before applying a change, inside a Web Lock (`navigator.locks`) where the browser has one. Add a `refresh` method for a following tab.                                                                                               |
| `shared/hooks/use-live-exchange-rate.ts`                                                 | Pass results through the guarded write, so a late rate cannot set an earlier workspace's state.                                                                                                                                                                       |
| `shared/api/client.ts`                                                                   | Only if needed: a request from an earlier sign-in must fail without calling `onSignedOut` for the current one. Prefer doing this in the options `App.tsx` passes in.                                                                                                  |
| `src/App.tsx`                                                                            | Take the workspace from the session; show the picker after each sign-in; delete `switchMode` and the switcher; add the indicator; guard local and server saves by `signInId`; reset per-session screen state; show Reset in Personal only and keep the lock after it. |
| `shared/styles/global.css`                                                               | Indicator styles from existing tokens, phone layout, and the visible hint on touch screens (`hover: none`).                                                                                                                                                           |
| `shared/i18n/en.ts`, `es.ts`                                                             | Reuse `signin.mode` and `workspace.switchHint`; add text only if the build needs it.                                                                                                                                                                                  |
| `README.md`                                                                              | Say that Reset is Personal only and that changing workspace needs a sign-out.                                                                                                                                                                                         |
| `docs/Status.md`                                                                         | Record the build and its results.                                                                                                                                                                                                                                     |
| `tests/unit/auth.test.ts`, `storage.test.ts`, `app.test.tsx`, `fake-backend.ts`          | New tests below, and replace the uses of the switcher.                                                                                                                                                                                                                |
| `tests/e2e/support.ts`, `app.spec.ts`, `challenges.spec.ts`, `business-settings.spec.ts` | Add a `changeWorkspace` helper (sign out, sign in, choose) and replace the uses of the switcher.                                                                                                                                                                      |
| `tests/e2e/workspace-lock.spec.ts` (new)                                                 | End-to-end tests below.                                                                                                                                                                                                                                               |

`docs/spec.md` and `docs/specs/` already describe the change.

## Order of work

Each step starts with its tests and ends with `npm run check:quick` passing.

1. **Session:** the new fields, `chooseWorkspace`, legacy adoption, refresh and cross-tab re-reading.
2. **Storage:** re-read before write, and `refresh`.
3. **App lock:** workspace from the session, picker after each sign-in (currency prefilled per workspace, region only at first setup), switcher and `switchMode` deleted. Move existing tests off the switcher in this step.
4. **Late work and tabs:** guard saves, API calls, exchange rates and errors by `signInId`; follow other tabs.
5. **Reset:** Personal only, stays locked.
6. **Indicator:** markup, hint, styles, English and Spanish.
7. **Finish the build:** end-to-end tests, README, `docs/Status.md`, the timing check and the full `npm run check`.

## Risks

1. **A stale tab restores the old session.** A refresh in one tab can currently overwrite what another tab saved. The manager must compare with the saved record, not only its own copy, before writing. A write between that comparison and the save is very unlikely but not impossible without a lock; use the same Web Lock if tests show a gap.
2. **A stale tab overwrites local data.** Re-reading before each write changes behaviour for every local save. Storage failure and fallback tests must still pass. Browsers without Web Locks, and jsdom, get the re-read without the lock.
3. **A late `401` or `SignedOutError` from an old sign-in signs out the new one.** `ApiClient` calls `onSignedOut` with no token when `getToken` fails, which today ends whatever session is current.
4. **A save already sent cannot be recalled.** A Small Business request in flight at sign-out may still be saved on the server. It must not change the screen or the new session.
5. **First-time setup replaces local data.** `chooseWorkspace` seeds new data when `hasChosenWorkspace` is false. Later sign-ins must only set the workspace and its display currency.
6. **Existing tests depend on the switcher.** Several unit and end-to-end tests change workspace mid-session. Each keeps its assertions and changes workspace by signing out.
7. **Top bar space on a phone.** The indicator and touch hint must fit at 320px in Spanish.
8. **Test time.** All unit tests pass today; the slowest took 0.88s (`hooks.test.ts`), then 0.58s (`app.test.tsx` loan editor), and `Status.md` records timeouts under load. `vite.config.ts` allows 5s, so `npm run check` does not enforce the one-second constraint. New app tests should start from a seeded session instead of walking through sign-in.
9. **`src/App.tsx` is large.** Put session rules in `shared/auth/`, so the app only wires them up and the layout and complexity checks still pass.

## Proof

### Unit tests

`auth.test.ts`:

- Sign-in sets a new `signInId` with no workspace; `chooseWorkspace` saves it and refuses a second choice.
- Sign-out and a refused refresh remove the lock.
- A refresh keeps the lock, including a workspace chosen while it was pending.
- A refresh that finishes after a sign-out or a new sign-in, in this tab or another, does not restore the old session or workspace.
- A legacy session adopts the last used workspace; a legacy session with no choice does not.
- A change saved by another tab is picked up and reported.

`storage.test.ts`:

- Two repositories on one backend: a write from the stale one keeps the other's changes.
- `refresh` returns what another repository saved.

`app.test.tsx`:

- No workspace control after choosing, in each workspace; the indicator names it in English and Spanish and carries the hint.
- Reload keeps the workspace without the picker.
- Sign-out and an API `401` lead to the picker, with Personal records and both display currencies unchanged.
- The picker prefills the remembered currency, saves a change and does not ask for region again.
- `#business-settings` in Personal shows the Dashboard.
- A Personal session sends no request to Small Business routes; a Small Business session leaves the stored Personal data unchanged after a create, edit, delete, settle and currency change.
- A late save, load error, `401` or exchange rate from an earlier sign-in changes nothing.
- A `storage` event from another tab moves the app to sign-in or to the new workspace and closes an open form.
- Reset appears in Personal only and stays in Personal.

### End-to-end tests

`workspace-lock.spec.ts`:

- For each workspace: choose it, find no switcher, reload and stay in it.
- Sign out, choose the other workspace, return, and find Personal records and both currencies as they were.
- An expired session (`401`) leads to sign-in and then the picker.
- `#business-settings` typed in a Personal session lands on the Dashboard.
- Two tabs: sign-out in one moves the other to sign-in; a new choice moves the other to it; a form left open in the old workspace is gone and nothing is saved.
- Reset in Personal stays in Personal; Small Business has no Reset.
- Indicator: axe contrast scan in Light, Dark and System, and readable at 320px in Spanish, with the hint visible on a touch screen.

Existing suites pass with `changeWorkspace` in place of the switcher.

### Final checks

- `npm run check` passes.
- Every unit test is under one second on this computer: run `npx vitest run --reporter=verbose` and `uv run pytest --durations=5`, and record the slowest in `docs/Status.md`.
