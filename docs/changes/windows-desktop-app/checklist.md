# Manual checklist: Windows desktop app

Follow [wrap-electron.md](../../wrap-electron.md). Record Pass, Fail or Not run for each, with notes. "SC" is the success criterion in [intent.md](./intent.md).

Tester: — · Date: — · Windows version: — · Commit: —

Nothing has been run yet: the change was built on Linux, where the installer and app cannot be verified.

| #   | SC  | Check                                                                                                                                              | Result  |
| --- | --- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| 1   | 2   | `npm run desktop:package` produces an installer. It installs without administrator rights, adds Budgify to the Start menu with its icon and opens. | Not run |
| 2   | —   | Windows shows the "unknown publisher" warning, as documented.                                                                                      | Not run |
| 3   | 3   | Sign in, close, reopen: still signed in.                                                                                                           | Not run |
| 4   | 4   | Every navigation page, both Settings pages and Reports match the web, in light and dark, English and Spanish. Fonts and exchange rates load.       | Not run |
| 5   | 4   | The separate-data line is on the workspace screen and every Personal page, and on no Small Business page.                                          | Not run |
| 6   | 5   | A Small Business loan added in the app shows on the web after a refresh, with the same schedule and totals. Edit and delete also save.             | Not run |
| 7   | 6   | The same Personal loan in the app and on the web has the same schedule and totals. No loan data reaches the server (Network tab, `desktop:start`). | Not run |
| 8   | 7   | Each CSV export opens Save As with the web's file name, and the file matches the web's. Cancel saves nothing.                                      | Not run |
| 9   | 7   | Each report opens the Windows print dialog with the web's content, without the separate-data line.                                                 | Not run |
| 10  | 8   | Move and resize, close, reopen: same place. Repeat maximized. With a second screen: close on it, disconnect, reopen on the main screen.            | Not run |
| 11  | —   | The window cannot be made smaller than 375 by 600, and no page scrolls sideways at that size.                                                      | Not run |
| 12  | 9   | With Budgify minimized, open it again: the same window comes to the front, and there is no second one.                                             | Not run |
| 13  | 10  | Disconnected, open the app: "Budgify could not load its settings…" with **Try again**, which works after reconnecting.                             | Not run |
| 14  | 11  | Raise the version in `package.json`, package and install over the old one: Personal records, session, theme and window position remain.            | Not run |
| 15  | 11  | Uninstall and reinstall: Personal records remain.                                                                                                  | Not run |
| 16  | 12  | In the developer tools of `desktop:start`, run `window.open("https://example.com")` and `location.href = "https://example.com"`: browser opens.    | Not run |
| 17  | —   | Ctrl+R and F5 reload. Zoom in, out and reset, and copy and paste, work. No menu bar, also after pressing Alt.                                      | Not run |
