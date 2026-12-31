# Test results: Android app

Run on 2026-12-31 at commit `0b7cc7b`, on Windows 11 with Node 26.8.1. Behavior is specified in [android-app.md](../../specs/android-app.md); device rows are in the [manual checklist](manual-checklist.md).

**The app builds, installs and opens on a phone, but cannot get past its first screen: the hosted service does not accept the app's origin yet.** Everything after sign-in is untested on a device.

## Automated tests (`npm test`)

The command failed because of the end-to-end suite.

| Suite            | Passed | Failed | Other                 |
| ---------------- | ------ | ------ | --------------------- |
| Unit (Vitest)    | 580    | 0      |                       |
| Backend (pytest) | 318    | 0      | 1 warning             |
| End-to-end       | 393    | 14     | 9 skipped, 44 not run |

`android-app.spec.ts` passed in all four browser projects.

| Failing test                                         | Projects     | Notes                                                                                                             |
| ---------------------------------------------------- | ------------ | ----------------------------------------------------------------------------------------------------------------- |
| `challenges.spec.ts:99`                              | All four     | `docs/Status.md` records failures in this file on `main`. Not rerun on `main`.                                    |
| `preferences.spec.ts:140`, `preferences.spec.ts:162` | All four     | The same.                                                                                                         |
| `preferences.spec.ts:294`                            | Firefox only | Failed again when rerun, with "Page crashed" inside axe. Matches the known Firefox axe crash in `docs/Status.md`. |
| `workspace-lock.spec.ts:24` (Personal)               | Firefox only | Passed when rerun.                                                                                                |

`npm run check` was not run, so formatting, lint and secret scanning were not checked.

## Build

- A debug APK was built for `https://budgify-ylh4.onrender.com`.
- **JDK 25 fails, JDK 21 works.** Android Studio's bundled JDK 25.0.4 stops with "Cannot find a Java installation ... languageVersion=21". JDK 21.0.8 built it.
- `npm run android:build` has not completed in one run. It stopped at `gradlew.bat` because the shell used had `NoDefaultCurrentDirectoryInExePath` set, which stops Windows running programs from the current folder. `gradlew.bat assembleDebug` was then run directly.

## Phone

nubia (ZTE) Z2464N, Android 15, WebView 159.0.8154.107, 900 x 2030 at 400 dpi (360 dp wide), phone in dark mode.

| Check                 | Result                                                                                                                         |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Install and open      | Passed. Cold start took 1.7 s.                                                                                                 |
| Icon                  | Passed: Midnight "b." on Sea Green.                                                                                            |
| Launch screen         | **Differs from the spec**: white "b." on dark green (finding 2).                                                               |
| Requested permissions | Passed: only the five listed in [wrap-capacitor.md](../../wrap-capacitor.md). Notifications not granted, as nothing had asked. |
| First screen          | **Blocked** (finding 1). Shows "Budgify could not load its settings. Check your connection and try again." and **Try again**.  |
| Try again             | Sends the request again; it is blocked the same way.                                                                           |
| Back                  | Leaves the app from the first screen. Other Back steps not tested.                                                             |

## Findings

1. **Blocker: the hosted service refuses the app.** Loading `/config.json` fails with "No 'Access-Control-Allow-Origin' header is present". The fix is in this branch (`api/`) but not deployed. The deploy workflow runs from `main`, so it needs a merge or a manual deploy.
2. **Launch screen colors in dark mode.** The app sets Sea Green and Midnight, with no dark variant. The likely cause is the phone's own forced dark mode recoloring them. Not confirmed in light mode or on another phone.
3. **The setup steps named an unsuitable JDK.** Corrected in [wrap-capacitor.md](../../wrap-capacitor.md).

## Not tested

Sign-in and staying signed in, all pages, themes and languages in the app, Small Business and Personal data, CSV sharing, printing, payment reminders, a start with no connection, TalkBack, landscape, the on-screen keyboard, restart, backup and reinstall.
