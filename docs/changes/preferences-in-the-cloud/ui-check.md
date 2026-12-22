# UI check: preferences-in-the-cloud (2026-12-22)

## Result

I found no problems in what this branch adds or changes, within the coverage below. Earlier findings a to e all pass. The problems listed further down appear to be older or outside the branch.

## Earlier findings, checked again

| Item                                                          | Result | What was done                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| a) Settings section follows the top bar                       | Pass   | Tested with Currency and Language. I chose a value in the section without saving, chose the same value in the top bar, then changed it back, and the section followed. I also changed away and back in the section, then changed in the top bar, and the section followed. Save preferences did not revert the top bar choice (Save was pressed after the first Currency case and after the Language cases). |
| b) Settings opens at its top at 320px with no saved name      | Pass   | Opened by page load and from the "Add your name in Settings" link at the top of the Dashboard. Name takes focus without scrolling, so at 320x640 the focused field starts below the visible area.                                                                                                                                                                                                            |
| c) "Your own details" subtitle placement                      | Pass   | It sits below Workspace preferences, directly above the personal details, in English and Spanish.                                                                                                                                                                                                                                                                                                            |
| d) Language names match                                       | Pass   | Both the top bar and the section show "English / Spanish" in English and "Inglés / Español" in Spanish.                                                                                                                                                                                                                                                                                                      |
| e) Dashboard opens at its top after a workspace save at 320px | Pass   | At 320x380, with the page scrolled to the bottom of the section, saving opened the Dashboard at its top.                                                                                                                                                                                                                                                                                                     |

Screenshots:

- `.playwright-mcp/final-settings-es-light-desktop.png`
- `.playwright-mcp/final-settings-from-reminder-mobile.png`
- `.playwright-mcp/final-e-before-scrolled.png`
- `.playwright-mcp/final-e-after-save-dashboard.png`

## Flows and behavior that passed

- A new account gets the workspace screen, and Continue opens the Dashboard.
- On a browser last used by another account, the workspace screen started at Personal and USD, with no region question.
  - Language was Spanish when I had picked Spanish on the sign-in screen.
  - It was English when Spanish was only remembered from the previous account, which matches the spec.
- Signing out and back in skipped the workspace screen and kept the choices.
- Reloading kept workspace, currency and language.
- A currency or language change stayed on the same page. A workspace change opened the Dashboard.
- A second tab moved to the new workspace without a reload and discarded an unsaved name. It stayed on Settings, which I read as allowed because only the saving tab is expected to open the Dashboard.
- `#business-settings` in a Personal session went to the Dashboard.
- The console showed no errors or warnings in the main test tab. I did not check the second tab's console.

## Remaining problems

None of these looks caused by this branch. That view rests on the screens and some source reading, not on a diff against `main`, which I could not run.

| Page                          | Steps                                                                                   | Expected                         | Actual                                                                         | Severity | Screenshot                                                    | Caused by this branch?                                              |
| ----------------------------- | --------------------------------------------------------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------ | -------- | ------------------------------------------------------------- | ------------------------------------------------------------------- |
| Any page reached by address   | At 320px, scroll to the bottom of the Dashboard, then change the address to `#settings` | Page opens at its top            | Settings opened at the bottom, on History                                      | Minor    | `.playwright-mcp/final-scroll-kept-by-address.png`            | Unlikely. The branch's scroll-to-top applies to a workspace change. |
| Sign-in and workspace screens | Open either screen and look at the language list                                        | Same names as inside the app     | Lists "English / Español" in both languages                                    | Minor    | `.playwright-mcp/final-workspace-es-light-mobile.png`         | Probably not                                                        |
| Top bar                       | 320px, Spanish, Small Business                                                          | Controls fit on one row          | The initials button wraps to a second row                                      | Minor    | `.playwright-mcp/final-dashboard-business-es-dark-mobile.png` | Probably not                                                        |
| Reports                       | 320px, Spanish, Personal                                                                | No sideways scrolling            | Page is about 343px wide; the two download and print buttons run past the edge | Minor    | `.playwright-mcp/final-reports-es-dark-mobile.png`            | Probably not                                                        |
| Dashboard (new observation)   | Sign in as an `ana` account in Spanish                                                  | "Ana Test, solo estimaciones..." | "Ana Test, Solo estimaciones...", with a capital after the comma               | Minor    | `.playwright-mcp/final-reload-business-es-dark-desktop.png`   | Probably not                                                        |

The old scroll position after Continue, also noted earlier, did not happen this time. At 320x480 the Dashboard opened at its top (`.playwright-mcp/final-after-continue-business-es-dark-mobile.png`).

## Coverage

| Screen                                          | Seen in                                                                                |
| ----------------------------------------------- | -------------------------------------------------------------------------------------- |
| Sign-in                                         | English light desktop, Spanish light 320px, Spanish dark desktop                       |
| Workspace screen                                | English light desktop, English dark desktop, Spanish light 320px                       |
| Settings                                        | English light desktop and 320px, Spanish light desktop, Spanish dark desktop and 320px |
| Dashboard                                       | English light desktop, Spanish light 320px, Spanish dark desktop and 320px             |
| Loans, Income, Calendar, Money Mastery, Reports | Spanish dark 320px only, first screenful except Reports (full page)                    |

Two screenshots have "dark" in their names but show light mode, because Light had been chosen in the user menu. They are `.playwright-mcp/final-workspace-es-dark-mobile.png` and `.playwright-mcp/final-after-continue-business-es-dark-mobile.png`.

## Not reached

- **Loading, load-failure and save-failure states:** my tools cannot delay or block requests. The disabled controls during a save were too brief to see.
- **Touch version of the workspace hint:** I could not emulate a device without hover.
- **Keyboard-only operation and screen reader announcements:** not tested.
- **Changes made on another device:** not tested.
- **Dark workspace screen at 320px:** not captured.

The test accounts used were `sam.f1`, `ana.f2` and `sam.f4`, all `@budgify.ng`. Their saved choices remain on the in-memory test server until it restarts. I changed no code or project files.
