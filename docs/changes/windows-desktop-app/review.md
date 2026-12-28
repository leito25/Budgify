**Review of `windows-desktop-app` against `main`** (merge-base `1939915`). All findings come from the committed branch diff; there are no staged or unstaged changes.

## Important

**1. `/home/runner/work/Budgify/Budgify/desktop/window-state.ts:107` (with lines 84 and 111): a window can reopen shrunk and on the wrong screen.**

- **Cause:** `screens.find` takes the first screen that shows at least 100 px of the title bar, not the screen holding most of the window. The window is then shrunk to fit that screen and moved onto it.
- **Example:** a 1366 px laptop screen is listed first, with a 1920 px monitor to its right. A 1600 px window saved at `x=1256` sits almost entirely on the monitor, with 110 px on the laptop. It reopens on the laptop at `x=0`, 1366 px wide.
- **Impact:** this breaks success criterion 8 (reopen at the last size and position) with both screens still connected.
- **Fix direction:** choose the screen with the largest overlap, and add a unit test for a window that spans two screens. I traced this from the code and did not run it.

I found no security problems in the link handling, service address check, request forwarding, bundled-file path handling or window settings.

## Nit

1. **Scope, files and hunks the plan does not list** (`/home/runner/work/Budgify/Budgify/docs/changes/windows-desktop-app/plan.md`). Each needs a line in the plan or a revert.
   - `desktop/before-build.mjs`: the plan states the "no `node_modules`" behaviour but does not name the file.
   - `docs/changes/windows-desktop-app/ui-check.md`: not listed.
   - `eslint.config.js:26`: an unrelated line was reformatted.
2. **Scope, fix made during testing** (`/home/runner/work/Budgify/Budgify/src/auth/WorkspaceSetup.tsx:117`). The `desktop.privacy` wording was added in the "Test: checks and ui-check" commit. The spec describes it, but the plan lists only the separate-data notice. `REVIEW.md` requires a plan line for fixes like this.
3. **Desktop wording** (`/home/runner/work/Budgify/Budgify/shared/i18n/en.ts:100`, `es.ts:103`). If IndexedDB fails in the Windows app, the storage status still says "Using browser fallback storage".

## Limitations

- **Not run:** I ran no tests, checks, build or app. `docs/Status.md` says the end-to-end tests, app, installer and manual checklist have not been run. `npm run check` (success criterion 1) still needs to pass before merge.
- **Unverified on Windows:** all 17 checklist rows are "Not run". The riskiest areas are:
  - loading from `app://budgify`, including Supabase and exchange-rate requests;
  - Save As for CSV, given that `downloadCsvFile` revokes its URL immediately;
  - the print dialog;
  - packaging with `before-build.mjs`.
- **Possible window-state issue to check:** if a maximized window is minimized and then closed from the taskbar, `isMaximized()` may return false. It would then reopen unmaximized (`desktop/main.ts:61`). Add this case to checklist row 10.
- **Electron behaviour:** the Electron binary is not installed here, so I did not confirm how `net.fetch` handles manual redirects or how `protocol.handle` handles `Response.error()`.
- **Database locking:** the change touches no database code, so there is nothing to verify against Postgres.
