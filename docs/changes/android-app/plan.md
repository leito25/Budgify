# Plan: Android app

Behavior is defined in [the intent](intent.md) and [specs/android-app.md](../../specs/android-app.md).

## Files that change

### Dependencies

Capacitor 9. Its command line needs Node 24 or newer, so only the Android build does; the web build and checks stay on Node 22. Confirm versions and APIs against the installed packages.

| Package                                                         | Why                                                           | Android permissions                                                                                                                                         |
| --------------------------------------------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@capacitor/core`, `@capacitor/android`, `@capacitor/cli` (dev) | The app shell and build. Core also handles system bar insets. | `INTERNET`                                                                                                                                                  |
| `@capacitor/app`                                                | Back button and return to the front.                          | None                                                                                                                                                        |
| `@capacitor/local-notifications`                                | Reminders.                                                    | `POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED` (restore after restart), `WAKE_LOCK`. Its `SCHEDULE_EXACT_ALARM` is removed, since late delivery is allowed. |
| `@capacitor/filesystem`                                         | Writes the CSV to the app's cache for sharing.                | None expected; check the merged manifest                                                                                                                    |
| `@capacitor/share`                                              | Share sheet.                                                  | None                                                                                                                                                        |

Printing is a small plugin of our own (Android `PrintManager` on the current page), with no permissions. The reminder choice and notice dismissal use `localStorage`, and the icon and launch screen are vector resources, so none of these needs a package.

### Backend

- `api/app.py`: CORS for the single origin `https://localhost`, methods `GET, POST, PUT, PATCH, DELETE`, headers `Authorization, Content-Type`, no wildcard and no cookies. It covers `/config.json` too.

### Shared frontend

- `shared/native/` (new):
  - `platform.ts`: whether this is the Android app.
  - `service-url.ts`: validates the HTTPS address and prefixes service paths in the app. Web paths stay relative.
  - `back.ts`: closer stack, page history and the Back order.
  - `export.ts`: chooses browser download or share, and browser print or Android print. Clears the cache folder of exports before a new one, at start and on sign-out.
  - `system-bars.ts`: bar style follows the theme.
- `shared/domain/reminders.ts` (new): which reminders are owed, from loans, payments and the time. Uses `generateSchedule`, so no financial rule is copied.
- `shared/reminders/` (new): per-account setting, notification plugin adapter, and `use-reminders.ts`, which keeps the phone in step.
- `shared/api/client.ts`, `shared/auth/config.ts`: use the service address.
- `shared/api/use-business-data.ts`: a quiet `refresh()` that keeps the shown data on failure.
- `shared/ui/download-csv.ts`, `shared/ui/Dialog.tsx`, `shared/components/UserMenu.tsx`, `shared/search/SearchBox.tsx`: use the export choice and register with Back.
- `shared/components/PhoneDataNotice.tsx` (new).
- `shared/i18n/en.ts`, `es.ts`: new text, and "this phone" versions of "this browser" text.
- `shared/styles/global.css`, `print.css`: safe-area padding in the app only; keep the printed sheet white in the Android print view.

### Feature code

- `src/App.tsx`: wire Back, reminders, the notice, app wording, print and export errors. Put the logic in hooks to stay within the complexity limit.
- `src/settings/PaymentRemindersSection.tsx`, `ThisPhoneSection.tsx` (new), `SettingsPage.tsx`: the two app-only sections.
- `src/auth/WorkspaceSetup.tsx`: the separate-data notice.
- `src/reports/LoanSummary.tsx`, `LoansIncomeReport.tsx`: print and export through `export.ts`.

### Android and build

- `android/` (new, from `cap add android`), then:
  - Manifest and XML rules: backup and device transfer off (`allowBackup="false"`, data extraction rules), cleartext off, exact-alarm permission removed.
  - `MainActivity` and the print plugin.
  - Icon and launch screen: the "b." mark, Midnight on Sea Green. Remove the template images.
- `capacitor.config.ts` (new): `com.budgify.app`, `webDir: dist`, no `server.url`.
- `scripts/android-build.mjs` (new), `package.json` `android:build`: check Node and `BUDGIFY_SERVICE_URL`, build the web app in `android` mode, `cap sync`, then `gradlew assembleDebug` (`gradlew.bat` on Windows).
- `vite.config.ts`: `android` mode sets the address and adds `viewport-fit=cover`. The web build is unchanged.
- `eslint.config.js`, `.gitignore`, `.dockerignore`, `tsconfig.json`: leave out Android build output and copied assets; type-check the Capacitor config.

### Docs

- `docs/wrap-capacitor.md`: Windows setup (Node 24, JDK, Android Studio and SDK), build, install, and the limits.
- `docs/TechStack.md`, `AGENTS.md`, `README.md`, `docs/Status.md`.
- `docs/changes/android-app/manual-checklist.md` (new): one row per success criterion needing a phone, with result and date.

## Order of work

1. Add the packages, config, Android project and ignore rules. Run `npm run check:quick` to confirm the new folder does not disturb it.
2. API: CORS with its tests.
3. Service address, build mode and build script, with tests. Try a first debug build now, to find toolchain problems early.
4. Back: stack and page history, then dialogs, menu and search.
5. CSV share and Android print.
6. Reminders: domain schedule, then setting and adapter, then the hook. The hook follows these rules:
   - Runs one update at a time.
   - Does nothing while sign-in or loans are loading or have failed.
   - Removes everything on sign-out or when turned off, including reminders already shown.
   - Removes the earlier owner's reminders as soon as the account or workspace differs.
   - On return to the front, with reminders on, refreshes Small Business data and checks for a saved workspace change.
7. App-only UI: Settings sections, notice, wording, insets and system bars, in both themes and languages.
8. Android resources: backup rules, permissions, icon and launch screen.
9. Docs and the manual checklist.
10. Run `npm run check:quick` until it passes. Run `npm run android:build` with a placeholder HTTPS address if the machine has the JDK and SDK, check the merged manifest's permissions, and report the result.

## Risks

| Risk                                                                                                          | Response                                                                                              |
| ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Opening the app after 9:00 cancels a reminder Android has not delivered yet.                                  | Do not cancel a due reminder whose installment is still unpaid; only replace future or unwanted ones. |
| Reminder IDs collide or change, leaving duplicates or orphans.                                                | Stable ID from loan, installment and kind; compare with the pending list, and test for collisions.    |
| Exact alarms are the plugin's default.                                                                        | Schedule inexact, allowed while idle.                                                                 |
| A late load or save schedules reminders after sign-out or a workspace change.                                 | Tag each reminder with account and workspace, and check the sign-in again before writing.             |
| Phone makers limit or delay alarms.                                                                           | Cap at 400; the checklist records the device and delay.                                               |
| Lock-screen privacy set on the channel may be ignored by Android.                                             | Check on a device and record it. If it fails, say so and change the spec or plugin approach.          |
| WebView history would return to signed-out or other-workspace pages.                                          | Keep our own page history and clear it on sign-in or workspace change.                                |
| The print view differs from browser print: dark colors, page breaks, paper size.                              | Print styles force light; check both reports in dark mode on a device.                                |
| Deleting a shared CSV too soon breaks the receiving app.                                                      | Delete at the next export, start or sign-out, not when the sheet closes.                              |
| Keyboard or system bars cover content; older WebViews report insets wrongly.                                  | Use Capacitor's inset values with `env()` fallback; check forms and dialogs on a device.              |
| `npm ci` on Node 22 warns about the Capacitor command line's Node 24 requirement, in CI and the Docker build. | Nothing there runs it. If install fails, use Capacitor 8.                                             |
| Supabase or the rate service refuses the app's origin.                                                        | Check sign-in and currency conversion early on a device.                                              |
| Render's free service is asleep, so the first start is slow.                                                  | Existing loading and retry screens; note it in the docs.                                              |
| The factory has no phone or Windows machine.                                                                  | Mark those checks "not run" in the checklist and `Status.md`.                                         |

## Proof

Each unit and API test runs in under one second. Plugins are mocked, and no test needs the Android SDK.

### Unit tests (`tests/unit/`)

| File                                 | Covers                                                                                                                                                                                                                                            |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `reminders.test.ts`                  | 9:00 local, 3 days before and due date; across month, year and daylight saving changes; past times skipped; paid and paid-off skipped; soonest 400; stable unique IDs; loan name and date with no amount, in English and Spanish.                 |
| `reminder-setting.test.ts`           | Off by default, kept per account, kept through sign-out and Reset.                                                                                                                                                                                |
| `use-reminders.test.tsx`             | Permission asked only on turning on; refused or later blocked; settle and delete remove; language change; turn off, sign-out and workspace change remove; failed load keeps them; due but undelivered kept; stale result ignored; resume refresh. |
| `payment-reminders-section.test.tsx` | Shown only in the app; blocked message; Small Business note; both languages.                                                                                                                                                                      |
| `back.test.ts`                       | Dialog or menu, then previous page, then exit; history cleared on sign-out and workspace change.                                                                                                                                                  |
| `export.test.ts`                     | Web downloads and calls `window.print`; app shares and calls the print plugin; same CSV text and file name; cancel is silent; failure is reported; cache cleared.                                                                                 |
| `service-url.test.ts`                | Missing, `http:` and malformed addresses refused; trailing slash; web paths stay relative; client and config use it in the app.                                                                                                                   |
| `system-bars.test.ts`                | Style follows Light, Dark and System.                                                                                                                                                                                                             |
| `phone-data-notice.test.tsx`         | Shown only in the app and in Personal where specified; stays closed; "this phone" wording.                                                                                                                                                        |
| `android-config.test.ts`             | Application ID, no `server.url`, backup and cleartext off, exact-alarm permission removed.                                                                                                                                                        |
| `use-business-data` cases            | Quiet refresh keeps data on failure and does not overwrite a newer change.                                                                                                                                                                        |

Existing tests, including `layout.test.ts`, keep passing, and coverage stays at 80% or more.

### API tests (`tests/api/test_cors.py`)

- Preflight from `https://localhost` is allowed with `Authorization`, for each method used.
- Other origins, including `http://localhost`, `https://localhost:8080` and `null`, are refused and get no allow header, on API routes and `/config.json`.
- An allowed origin with no or a bad token still gets `401`, with the allow header so the app can read it.

### End-to-end tests

- Existing tests run with unchanged expectations.
- New `tests/e2e/android-app.spec.ts`: the web shows no reminder or phone sections or notice; CSV still downloads; the running server allows the app's origin and refuses another.

These need the lead's computer. The factory does not run them, and no test runs on a device or emulator. Success criteria 2 to 12 are confirmed by hand with the manual checklist.
