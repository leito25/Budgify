# Intent: Android app

## Problem

Budgify is only available in a browser. Individuals and small business teams who manage loans on their phone have no app to install or open from the home screen, and nothing tells them a payment is coming unless they open the site and look.

## Proposed outcome

People can install Budgify on an Android phone and use the product they already know from the web: the same pages, Personal and Small Business workspaces, light and dark modes, and English and Spanish. It has Budgify's own icon and launch screen. The screens ship inside the app. Sign-in, Small Business, settings, preferences and Money Mastery use the existing hosted service.

Actions that depend on a browser work the phone's way. CSV exports open the share and save sheet, reports open Android's print dialog, and the Back button moves through the app as people expect.

People can turn on payment reminders. The phone then notifies them before an unpaid installment is due and on the due day. The web app stays as it is today.

## Constraints

- Android only, using Capacitor and the application ID `com.budgify.app`.
- The app uses the same frontend code and responsive layout as the web app. There is no second UI and no copy of the financial rules.
- The web build is bundled in the app. The app does not load its screens from the hosted site.
- The app reaches the hosted service over HTTPS only. The API accepts cross-origin requests only from the app's own origin, and still checks the sign-in on every request.
- No secret, signing key or database setting is in the app or the repo. The Supabase publishable key is allowed.
- Personal loans, income and payments stay on the phone and are never sent to the server.
- Android backup and device transfer are off for app data, including the sign-in session.
- The app's data is separate from the browser's. The app says that Personal records entered on the web do not appear in it, and that uninstalling deletes the app's Personal data.
- Without a connection, the app opens to its own screen with a plain message where a connection is needed, never a browser error page.
- CSV files have the same content as the web export. Printed reports have the same content and white sheet as on the web.
- Back closes an open dialog or menu first, then goes to the previous page, then leaves the app.
- Reminders:
  - Are scheduled on the phone. No push service is used, and no loan data leaves the phone for them.
  - Are off until the person turns them on in Settings. Android's notification permission is requested only then. If it is refused, the app says so and everything else keeps working.
  - Are set for 9:00 local time, 3 days before the due date and on the due date, for unpaid installments only. Android may deliver them later to save battery. Times already past are skipped.
  - Cover only the active workspace.
  - Show the loan name and due date, never an amount, in the account's language.
  - Are updated when a loan or payment changes in the app, and when the app opens. Small Business reminders can be out of date until then, and the setting says so.
  - Are removed on sign-out, on a workspace change and when turned off.
- The reminder setting is stored on the phone and appears only in the Android app.
- New UI follows the brand skill in light and dark mode, meets the spec's contrast rules, has English and Spanish text, and works with TalkBack.
- Content is not hidden by the status bar, navigation bar, camera cutout or on-screen keyboard.
- New dependencies are limited to Capacitor and the plugins needed for the behavior above. The plan justifies each one and its permissions.
- `npm run check` does not need the Android SDK. The Android build has its own command, and its steps for Windows are documented.
- Unit tests cover the reminder schedule, Back button order, share and print selection, and service address. API tests cover allowed and refused origins. Each test takes under one second.
- The docs are updated to match this change:
  - `docs/spec.md` allows payment reminders scheduled on the phone, and keeps server push, email and SMS notifications out of scope.
  - `docs/spec.md`, `docs/TechStack.md` and `AGENTS.md` say that an Android test build is available through Capacitor, and that iOS and Electron apps are not shipped.
  - `docs/spec.md` says that the Android app opens its own screens without a connection. The existing offline limits still apply to the web app, and the same features need a connection in both.
  - `docs/spec.md` says that Personal data in the Android app is separate from the browser's, is not backed up, and is deleted when the app is uninstalled.
  - `docs/wrap-capacitor.md` describes the real Android setup and build steps instead of a possible future wrapper.

## Not in this change

- An iOS or Electron app.
- Play Store publishing, a store listing or a signed release build.
- Server push, email or SMS notifications.
- Fingerprint or face unlock.
- Moving or syncing Personal data between the browser and the app.
- Working offline beyond what the web app supports, apart from the app opening its own screens.
- Automatic app updates.
- A phone-specific redesign, or new financial features.
- Automated tests on a device or emulator, or an Android build in CI.

## Success criteria

1. `npm run check` passes.
2. The documented steps produce a debug build on Windows that installs and opens on an Android phone or emulator, with Budgify's icon and launch screen.
3. A person can sign in, close the app, reopen it and still be signed in.
4. Every page in the web navigation, both Settings pages and Reports open in the app and can be used at 375 pixels wide, in light and dark mode and in English and Spanish.
5. A Small Business loan added in the app appears on the web after a refresh, with the same schedule and totals.
6. The same Personal loan entered in the app and on the web shows the same schedule and totals. Adding it in the app sends no loan data to the server.
7. A CSV shared from the app matches the web export of the same data, and each report opens in Android's print dialog.
8. Back closes an open dialog, then returns to the previous page, then leaves the app.
9. With reminders on, an unpaid installment due in more than 3 days has two reminders set at the stated times. Settling it removes both.
10. A delivered reminder shows the loan name and due date and no amount.
11. Turning reminders off, signing out or changing workspace leaves none scheduled from before.
12. With no connection, opening the app shows a Budgify screen with a plain message.
13. The API refuses cross-origin requests from an origin that is not the app's.
14. The web app's existing end-to-end tests pass without changes to their expectations.
15. The manual checklist is completed on a phone or emulator, and the results are recorded, including anything not run.

## Decisions

- Opening the app offline shows the message with a retry, even for Personal, because preferences must load first; no new offline entry is added.
- The reminder setting is kept per account on the phone: sign-out keeps the choice but removes reminders, and a workspace change reschedules for the new workspace.
- Only the soonest 400 reminders are scheduled, to stay under Android alarm limits; later ones are added when reminders next update.
- The app's allowed origin is Capacitor's Android default, `https://localhost`, with no wildcard; it does not prove which app is calling, so sign-in checks remain the protection.
- The hosted service's HTTPS address is set when the Android app is built, and the build fails if it is missing or not HTTPS.
- "HTTPS only" covers the hosted service, Supabase sign-in and the exchange-rate service; the app gets its Supabase settings from the hosted service.
- The separate-data notice is on the workspace screen, on Settings and, until closed, on the Personal Dashboard, so people with saved preferences see it too.
- "When the app opens" includes returning to the front, and a language change also updates reminders.
- Reminder details are private on the lock screen, and tapping one only opens the app.
- Sign-out or workspace changes made elsewhere reach reminders at the next connected opening; without push, they cannot be removed sooner.
- Personal Reset keeps the reminder choice and reschedules from the restored sample records.
- Back discards unsaved dialog input, like closing the dialog, and never returns to signed-out or earlier-workspace pages.
- The icon and launch screen use the existing "b." mark, Midnight on Sea Green.
