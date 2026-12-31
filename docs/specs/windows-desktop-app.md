# Windows desktop app

This area covers Budgify installed on a Windows computer: what differs from the web app. Everything else works as described in [spec.md](../spec.md) and the other area files.

## What it is

- An Electron app for Windows with the same pages, layout, Personal and Small Business workspaces, Light, Dark and System themes, and English and Spanish as the web app. There is no second UI and no copy of the financial rules.
- The screens are built into the app. It does not load them from the hosted site.
- It is built from this repository with the steps in [wrap-electron.md](../wrap-electron.md). The installer is unsigned, so Windows shows an "unknown publisher" warning.

## Install, upgrade and uninstall

- The installer installs Budgify for the current Windows user, without administrator rights, and adds it to the Start menu with Budgify's icon.
- The icon is a Midnight "B" on a Sea Green rounded square.
- Installing a newer build keeps the Personal data, the sign-in session, the theme and the window position.
- Uninstalling keeps the app's data in `%APPDATA%\Budgify`. To delete it, close Budgify and delete that folder.
- There are no automatic updates.

## Window

- Budgify opens in its own window with the standard Windows title bar, and has no menu bar.
- Ctrl+R or F5 reloads, which picks up changes made by other people or on another device. Copy, paste and zoom keyboard shortcuts work.
- It reopens at the size and position it was last closed at, maximized if it was closed maximized.
- It cannot be made smaller than 375 by 600 pixels.
- On first opening, or if the saved position is no longer on a connected screen, it opens centered on the main screen.
- One copy runs at a time. Opening Budgify again restores the existing window and brings it to the front.
- Closing the window ends the app. There is no tray icon and there are no notifications.
- The window shows only Budgify's own screens. An `http` or `https` link to anywhere else opens in the default browser. Other kinds of link are not opened.

## The hosted service

- Sign-in, Small Business, personal and business settings, preferences and Money Mastery use the same hosted service and database as the web app. A change made in one appears in the other after a reload.
- The service address is set when the app is run or packaged, and must use HTTPS. Without a valid address the app is not built.
- The app forwards only `/api` and `/config.json` to the service. The API checks the sign-in on every request and accepts no cross-origin requests from this app; the only allowed origin is the [Android app's](./android-app.md).
- Supabase sign-in and exchange rates are reached over HTTPS, as on the web.
- No secret, certificate or database setting is in the app. It holds the Supabase publishable key and the sign-in session.
- Page code cannot use Node.js or the file system: `nodeIntegration` is off, and `contextIsolation` and the sandbox are on.

## Personal data

- Personal loans, income and payments stay on the computer and are never sent to the server.
- The app's data is separate from any browser's. Records are not moved or synced between them.
- The privacy note on the workspace screen speaks of this computer and the app's data, not of a browser.
- The app says "Personal records entered on the web do not appear in this app." on the workspace screen and in the footer of every Personal page. In Spanish: "Los registros personales ingresados en la web no aparecen en esta aplicación." The web app does not show it.
- The line is plain text in the current theme's supporting ink, with no border, and meets the 4.5:1 contrast ratio.
- Anyone using the same Windows account may access the Personal data, whoever is signed in.

## Without a connection

- The window opens without waiting for the service. Sign-in waits for it, which can be slow after the service has been idle.
- Opened without a connection, the app shows "Budgify could not load its settings. Check your connection and try again." with **Try again**, in Budgify's own screen. It never shows a browser error page.
- Personal records cannot be opened from a fresh start without a connection. An app already open behaves as an already-open web page does.

## Printing and CSV

- Printing a report opens the Windows print dialog, with the same content as on the web.
- Exporting a CSV opens a Save As dialog with the same file name as on the web. The file has the same content as the web export. Canceling saves nothing.

## Verification

- Unit tests cover the service address, the window size and position rules, and external link handling. API tests cover refused cross-origin requests. Each test takes under one second.
- `npm run check` does not build or start the desktop app. Running and packaging it have their own commands.
- There are no automated tests that drive the app and no installer build in CI. A manual checklist is completed on a Windows computer, and its results are recorded, including anything not run.

## Not included

macOS or Linux apps, a signed installer, the Microsoft Store, automatic updates, notifications, a tray icon, moving or syncing Personal data, and more offline support than the web app has.
