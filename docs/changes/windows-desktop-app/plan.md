# Plan: Windows desktop app

## Files that change

### Desktop app (new, `desktop/`, TypeScript compiled by `tsc` to `dist-desktop/`)

Only `main.ts` imports Electron, so unit tests cover the rest without it.

- `main.ts`: registers `app://budgify`, creates the window (`nodeIntegration` off, `contextIsolation` and sandbox on, no preload), single-instance lock, hidden menu (reload with Ctrl+R and F5, zoom, editing), external links, saving the window position. Sets the data folder to `%APPDATA%\Budgify` (`Budgify-dev` unpackaged, so development never touches real data). Developer tools only unpackaged.
- `service-address.ts`: accepts an HTTPS origin only (no credentials, path, query or fragment).
- `requests.ts`: maps an `app://budgify` request to a bundled file inside `dist/`, a forward to `/config.json` or `/api/*`, or a refusal. Forwards keep method, body, `Authorization` and `Content-Type`, drop `Origin`, and do not follow redirects. A failed forward is a network error, so the existing messages appear.
- `links.ts`: stay in the app, open in the browser (`http`, `https`) or block.
- `window-state.ts`: size and position rules (375 by 600 minimum, maximized, off-screen, larger than the screen, damaged file).
- `tsconfig.json`: build output settings.
- `icon.ico`: Midnight "B" on a Sea Green rounded square, 256 px and smaller.
- `electron-builder.yml`: NSIS, x64, per-user, unsigned, fixed `appId`, Start menu shortcut, app data kept on uninstall, output in `release/`, no `node_modules` (Vite bundles the frontend).

`scripts/desktop.mjs` (new): `start` and `package`. Reads `BUDGIFY_SERVICE_URL`, validates it, builds the web app and `desktop/`, writes the address into `dist-desktop/`, then runs Electron or electron-builder. Stops if the address is missing or not HTTPS.

### Frontend

- `shared/platform.ts` (new): the desktop app is the page served from `app:`. No function is exposed to the page.
- `shared/components/DesktopDataNotice.tsx` (new): the separate-data line; renders nothing on the web.
- `src/auth/WorkspaceSetup.tsx`: shows the notice.
- `src/App.tsx`: shows the notice once, below the page content, in Personal. This covers Settings, which has no `AppFooter`.
- `shared/i18n/en.ts`, `es.ts`: the notice.
- `shared/styles/global.css`, `print.css`: notice style; hidden in print so reports match the web.

### Tooling and docs

- `package.json`, `package-lock.json`: `electron` and `electron-builder` as dev dependencies, `main`, `desktop:start`, `desktop:package`, `format` covers `desktop/`. No other new dependency.
- `tsconfig.json` (include `desktop`), `eslint.config.js` and `.gitignore` (ignore `dist-desktop/`, `release/`), `scripts/check.mjs` (Prettier covers `desktop/`).
- `docs/wrap-electron.md`: Windows setup, run and package commands, setting the address in PowerShell, unsigned warning, data location and deletion.
- `docs/changes/windows-desktop-app/checklist.md` (new): the manual checklist and its results.
- `docs/TechStack.md`, `AGENTS.md`, `README.md`, `docs/Status.md`.

`docs/spec.md` and `docs/specs/` are already updated. The API does not change.

## Order of work

1. Add the two dependencies and tooling changes; confirm `npm run check:quick` still passes.
2. Write `service-address`, `links`, `window-state` and `requests` with their unit tests.
3. Write `main.ts`, `scripts/desktop.mjs` and the two commands.
4. Add the platform check and notice, with unit tests.
5. Add the API test and end-to-end tests.
6. Add the icon and packaging settings.
7. Update the docs and write the checklist, marking what was not run.
8. Build: `npm run build`, compile `desktop/`, and `npm run check:quick`.

## Risks

- **Factory is Linux.** The installer and app cannot be verified there, so criteria 2 to 12 and 15 wait for a person on Windows.
- **Custom origin.** Module scripts, fonts, IndexedDB, `localStorage`, Supabase and exchange-rate requests must all work from `app://budgify`. The scheme must be registered as standard and secure with fetch and CORS support, and files served with correct types.
- **Data loss.** Changing the origin, `appId` or data folder later would hide saved Personal data and the session. All three are fixed from the first build.
- **Forwarding.** It carries the session token, so only the two paths go to the one fixed address. Request bodies and error behavior need checking against the real service.
- **CSV.** `downloadCsvFile` revokes its URL at once. Electron's Save As may need that delayed; change it only if the manual check fails.
- **Smallest window.** 375 by 600 includes the frame, leaving about 360 by 560 for the page. An end-to-end test covers that size; fix any overflow in CSS.
- **Windows behavior.** Zoom shortcuts with a hidden menu, bringing the window to the front, and the print dialog vary and need the manual check.
- **Packaging.** electron-builder downloads tools on first use and may need Developer Mode to create symbolic links. Electron's binary is also downloaded separately from `npm ci`.
- **Cold start.** The hosted service can take a while to answer after idling; the loading screen stays up.

## Proof

### Unit tests (each under one second)

- `tests/unit/desktop-service-address.test.ts`: HTTPS accepted; missing, `http`, malformed, credentials, path and query refused.
- `tests/unit/desktop-window-state.test.ts`: first opening, restore, maximized, minimum size, disconnected screen, barely visible window, oversized window, damaged file.
- `tests/unit/desktop-links.test.ts`: app address stays; `http` and `https` open outside; `file`, `javascript`, `data`, other schemes and look-alike hosts are blocked.
- `tests/unit/desktop-requests.test.ts`: bundled files; path traversal refused; only `/config.json` and `/api/*` forwarded; other hosts refused; headers filtered; redirects not followed; a failed forward is a network error.
- `tests/unit/desktop-notice.test.tsx`: shown from `app:` in English and Spanish; absent from `http:` and `https:`.
- `tests/api/test_cross_origin.py`: preflight and ordinary requests from an unlisted origin, including `app://budgify`, get no `Access-Control-Allow-Origin`.

### End-to-end tests (web)

No automated test drives the desktop app. Existing tests pass with no changed expectations. New, in `tests/e2e/desktop-readiness.spec.ts`:

- The web app shows no separate-data notice on the workspace screen or Personal pages.
- Adding a Personal loan sends no write request to `/api`.
- At 360 by 560, every page has no horizontal page scroll.

These run on the lead's computer with `npm run check`; the factory runs `npm run check:quick` only.

### Manual checklist (Windows)

Covers success criteria 2 to 12: install and Start menu, staying signed in, every page in both themes and languages, loans against the web, CSV and print, window position, second launch, offline, upgrade and reinstall, and external links (tried from the developer tools of `desktop:start`, as the app has no external link today). Also reload, the smallest window and the unsigned warning. Each result is recorded, including anything not run.
