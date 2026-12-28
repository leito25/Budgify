# Intent: Windows desktop app

## Problem

Budgify is only available in a browser tab. Individuals and small business teams who work at a Windows computer cannot install it, open it from the Start menu or keep it in its own window. The repo has notes on a desktop wrapper but no working one.

## Proposed outcome

People can install Budgify on Windows and use the product they already know from the web: the same pages, Personal and Small Business workspaces, light and dark modes, and English and Spanish. It opens in its own window with Budgify's icon, and reopens at the size and position it was last closed at.

The screens ship inside the app, so it opens without waiting for the server. Sign-in, Small Business, settings, preferences and Money Mastery use the existing hosted service. Reports print through the Windows print dialog, and CSV exports are saved as files. The web app stays as it is today.

## Constraints

- Windows only, using Electron.
- The app uses the same frontend code and layout as the web app. There is no second UI and no copy of the financial rules.
- The web build is bundled in the app. The app does not load its screens from the hosted site.
- The app reaches the hosted service over HTTPS only. The API still checks the sign-in on every request. If the API must accept cross-origin requests, it accepts them only from named app origins, never from any origin.
- This change does not depend on the Android app. If shared work for reaching the hosted service is already merged, it is reused, not duplicated.
- No secret, certificate or database setting is in the app or the repo. The Supabase publishable key is allowed.
- Page code has no direct access to Node.js or the file system: `nodeIntegration` is off, and `contextIsolation` and the sandbox are on. Anything exposed to the page is limited to a named function the plan justifies.
- The app window shows only Budgify's own screens. Any external link opens in the default browser.
- Personal loans, income and payments stay on the computer and are never sent to the server.
- The app's data is separate from the browser's. The app says that Personal records entered on the web do not appear in it.
- Personal data and the sign-in session survive closing the app and installing a newer version.
- Uninstalling keeps the Personal data on the computer. The docs say where it is and how to delete it.
- Without a connection, the app opens to its own screen with a plain message where a connection is needed, never a browser error page.
- CSV files and printed reports have the same content as on the web.
- The window cannot be made smaller than 375 by 600 pixels. If the saved position is no longer on a connected screen, the window opens on the main screen.
- Only one copy runs at a time. Opening Budgify again brings the existing window to the front.
- The installer is unsigned. The docs say that Windows shows an "unknown publisher" warning.
- New UI follows the brand skill in light and dark mode, meets the spec's contrast rules, works by keyboard, and has English and Spanish text.
- New dependencies are limited to Electron and one packaging tool, both development-only. The plan justifies any other.
- `npm run check` does not build or start the desktop app. Running and packaging it have their own commands, documented for Windows.
- Unit tests cover the service address, window size and position rules, and external link handling. If the API's accepted origins change, API tests cover allowed and refused origins. Each test takes under one second.
- `docs/spec.md`, `docs/TechStack.md` and `AGENTS.md` say that an unsigned Windows app is available through Electron. `docs/spec.md` also describes its separate Personal data and offline opening. `docs/wrap-electron.md` describes the real setup and build steps.

## Not in this change

- macOS or Linux apps.
- The Android app.
- A signed installer, or publishing in the Microsoft Store.
- Automatic updates.
- Payment reminders or any other notifications.
- A system tray icon, or running after the window is closed.
- Moving or syncing Personal data between the browser and the app.
- Working offline beyond what the web app supports, apart from the app opening its own screens.
- A desktop-specific redesign, or new financial features.
- Automated tests that drive the desktop app, or an installer build in CI.

## Success criteria

1. `npm run check` passes.
2. The documented steps produce an installer on Windows. It installs Budgify, adds it to the Start menu with its icon, and the app opens.
3. A person can sign in, close the app, reopen it and still be signed in.
4. Every page in the web navigation, both Settings pages and Reports open in the app and match the web app, in light and dark mode and in English and Spanish.
5. A Small Business loan added in the app appears on the web after a refresh, with the same schedule and totals.
6. The same Personal loan entered in the app and on the web shows the same schedule and totals. Adding it in the app sends no loan data to the server.
7. A CSV saved from the app matches the web export of the same data, and each report opens in the print dialog with the same content as on the web.
8. The window reopens at its last size and position, and opens on the main screen if that position is no longer available.
9. Opening Budgify while it is running shows the existing window and does not open a second one.
10. With no connection, opening the app shows a Budgify screen with a plain message.
11. Personal records are still there after installing a newer build, and after uninstalling and reinstalling.
12. An external link opens in the default browser, and the app window stays on Budgify.
13. The API refuses cross-origin requests from an origin that is not on its list.
14. The web app's existing end-to-end tests pass without changes to their expectations.
15. The manual checklist is completed on a Windows computer, and the results are recorded, including anything not run.

## Decisions

- Service address: the repo records none, so it is set by an environment variable when running or packaging, built into the app, and refused unless HTTPS; it is not a secret.
- Connection: the app serves its bundled screens from one fixed app origin and its main process forwards only `/api` and `/config.json` to the service, so the API accepts no cross-origin requests and criterion 13 gets a test proving it.
- Offline opening: reuse the existing "Check your connection" screens in English and Spanish; opening Personal records from a fresh start without a connection is not added.
- Separate-data notice: a short line shown only in the desktop app, on the workspace choice screen and in the Personal workspace.
- Files and install: each CSV export opens a Save As dialog, and the installer is per-user (no administrator rights), keeping data in `%APPDATA%\Budgify` through upgrades and uninstall.
- Reload: the window has no menu bar, but Ctrl+R and F5 reload, because shared data and preferences from elsewhere arrive on reload.
- Icon: the repo has none, so the app gets a Midnight "B" on a Sea Green rounded square.
- Notice placement: in the Personal workspace the separate-data line sits in the footer of every page.
- Window edge cases: a maximized window reopens maximized, and the first opening is centered on the main screen.
- External links: only `http` and `https` open in the default browser; other schemes are not opened.
- Startup: the window opens at once, but sign-in waits for the hosted service, which can be slow after it has been idle.
