## Review of `android-app` against `main` (merge base `1939915`)

All findings come from the committed branch diff. There were no staged or unstaged changes. I found no security problem that needs fixing before merge.

### Important

**1. Blocking only the "Payment reminders" category goes undetected**
`/home/runner/work/Budgify/Budgify/shared/reminders/notifications.ts:53-57`

- **Impact:** the switch in Settings stays on and reminders are still scheduled, but none are shown.
- **Cause:** `canRemind()` checks only the app's permission and app-wide setting. Android also lets a person turn off a single category, here `payment-reminders`.
- **Spec:** `docs/specs/android-app.md` says that if notifications are "later blocked in Android's settings", the section says so and the switch shows off.
- **Possible fix:** also treat that channel as blocked when `listChannels()` reports importance 0, and add a test.
- **Confidence:** this comes from reading the code and the plugin source. It was not tried on a device.

### Nits

**1. A resume refresh can duplicate a payment in memory**
`/home/runner/work/Budgify/Budgify/shared/api/use-business-data.ts:52-64`, `/home/runner/work/Budgify/Budgify/src/App.tsx:1997`

- If the app returns to the front while a Small Business settle is pending, the refresh can return the saved payment before the settle response does. `markPaid` then appends it again.
- Totals and statuses are unaffected. The loan delete confirmation can count one payment too many until the next load.
- Replacing by id, as loans and income do, would fix it.

**2. Some changes are not explained in the plan (scope pass)**
`/home/runner/work/Budgify/Budgify/docs/changes/android-app/plan.md`

- The plan has no line for the corrections to other areas' specs: `loans-and-income-report.md`, `personal-settings.md`, `sign-in-and-sharing.md`, `workspace-lock.md` and `workspace-preferences.md` under `docs/specs/`.
- It has none for the reminder switch fix made after the UI check (`src/settings/settings.css:126-169`).
- It also omits `src/main.tsx` and `src/reports/ReportsPage.tsx`.
- `docs/REVIEW.md` asks for a plan line or a revert for each.

**3. A reminder can be lost across a restart**
`/home/runner/work/Budgify/Budgify/shared/reminders/notifications.ts:80-85`

- The plugin does not re-arm a one-off alarm whose time has passed. A reminder that was due but not yet delivered when the phone restarted, or that fell due while it was off, never appears.
- The app also does not reschedule it, because it skips past times. The spec only says reminders "remain after the phone restarts", so record this as a limit or check it on a device.

**4. Unused push-notification build dependency**
`/home/runner/work/Budgify/Budgify/android/build.gradle:11`, `/home/runner/work/Budgify/Budgify/android/app/build.gradle:46-53`

- The `google-services` plugin is left over from the Capacitor template. Push is out of scope, and the intent limits new dependencies to what the features need.

### Limitations

- **Not run:** no tests, checks or builds, as instructed. I did not verify the `check:quick` result, the debug APK or the merged manifest permissions.
- **Not run by the author either:** `docs/Status.md` says the end-to-end tests (including `android-app.spec.ts`), the Windows build steps and all phone or emulator checks were not run.
- **Manual checklist:** every row in `manual-checklist.md` is "Not run", so success criteria 2 to 12 are unconfirmed. That includes real Back behavior, sharing, printing, reminder delivery, lock-screen privacy, safe areas, the on-screen keyboard and TalkBack.
- **Partial coverage:** I did not read most of the new test files line by line, or check `package-lock.json`, the Gradle wrapper binary and scripts, or `android/.gitignore`.
- **Database:** the branch changes no database locking.
