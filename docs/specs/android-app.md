# Android app

This area covers the Android app: how it differs from the web app, and payment reminders. Everything else works as on the web. The rest of the product is in [spec.md](../spec.md).

## What it is

- Budgify runs on Android phones as an app, built with Capacitor, with the application ID `com.budgify.app`.
- It is a test build that the team builds and installs itself. It is not on the Play Store, has no signed release and does not update itself. A newer version is installed by building it again.
- It uses the same frontend code, financial rules and responsive layout as the web app, with the same pages, workspaces, themes and languages.
- Its screens ship inside the app. They are not loaded from the hosted site.
- It has its own icon and launch screen, using the Budgify "b." mark in Midnight on Sea Green, with no gradient.
- There is no iOS app.

## Connection and service

- Sign-in, Small Business, personal and business settings, preferences and Money Mastery use the same hosted service as the web app.
- The app connects only over HTTPS: to the hosted service, to Supabase for sign-in and to the exchange-rate service. It gets the Supabase address and publishable key from the hosted service.
- The hosted service's address is set when the app is built. The build fails if it is missing or not HTTPS.
- The API accepts cross-origin requests only from the app's origin, `https://localhost`, and still checks the sign-in on every request where the web does. Other Capacitor apps can use the same origin, so the origin does not prove which app is calling.
- The app and the repository hold no secret, signing key or database setting.

## Without a connection

- The app opens its own screens, never a browser error page.
- The same features need a connection as on the web.
- Starting the app without a connection shows a Budgify screen with a plain message and **Try again**, because the saved preferences must load first. This applies to Personal too.
- An app that is already open keeps the Personal workspace working, as an open web page does.

## Data on the phone

- The app's data is separate from the browser's. Personal records entered on the web do not appear in the app, and records entered in the app do not appear on the web. A new install starts with the Personal sample records.
- Personal loans, income and payments stay on the phone and are never sent to the server.
- Android backup and device transfer are off for all app data, including the sign-in session.
- Uninstalling the app, or clearing its storage in Android, deletes its Personal data. It cannot be recovered.
- The app says this in two places: on the workspace screen, and under **This phone** on the Settings page. In a Personal session the Dashboard also shows it as a notice until the person closes it.
- Text that says "this browser" on the web says "this phone" in the app.

## Sharing, printing and Back

- **CSV:** an export opens Android's share sheet, where the person can send the file or save it with an app on the phone. The content and file name match the web. Closing the sheet is not an error. A failure is reported. The app keeps no lasting copy of the file.
- **Print:** printing a report opens Android's print dialog, which can also save a PDF. The content and white sheet match the web.
- **Back:** the Android Back button or gesture does the first of these that applies:
  1. Closes an open dialog or menu. Anything not saved in it is discarded.
  2. Goes to the previous page.
  3. Leaves the app.
- Back never returns to a signed-in page after sign-out, or to a page of the earlier workspace after a workspace change.

## Screen and accessibility

- Content and controls are not hidden by the status bar, navigation bar, camera cutout or on-screen keyboard.
- Pages can be used at 375 pixels wide.
- The status and navigation bars follow the selected theme.
- Controls have labels for TalkBack, and messages are announced.

## Payment reminders

### Turning them on

- The Settings page has a **Payment reminders** section, shown only in the Android app. It has one switch, off by default.
- Android's notification permission is requested only when the person turns the switch on.
- If permission is refused, or later blocked in Android's settings, the section says that notifications are blocked and how to allow them. The switch shows off, and everything else keeps working.
- The choice is stored on the phone, separately for each account. It is not saved to the server. Personal **Reset** keeps it.
- In Small Business the section says that reminders can be out of date until the app is opened.

### What is scheduled

- Each unpaid installment in the active workspace gets a reminder at 9:00 local time 3 days before its due date, and another at 9:00 on the due date. Times already past are skipped. There are no reminders after the due date.
- Only the soonest 400 reminders are scheduled. Later ones are added when reminders next update.
- Android may deliver a reminder late to save battery.
- A reminder shows the loan name and due date, never an amount, in the account's language. The loan name stays as entered. Its details are hidden on the lock screen when Android is set to hide private content.
- Opening a reminder opens the app.
- Reminders are scheduled on the phone, with no push service. No loan data leaves the phone for them. They remain after the phone restarts.

### Keeping them current

- Reminders update when a loan or payment changes in the app, when the account's language changes, and when the app is started or brought back to the front. Settling an installment or deleting a loan removes its reminders.
- In Small Business, changes made by others or on the web reach the reminders only when the app is next started or brought back to the front with a connection.
- If the loans cannot be loaded, the reminders already scheduled stay.
- A change of time zone takes effect at the next update.

### When they are removed

- Turning reminders off removes all of them.
- Signing out, including when the session has ended, removes all of them. The choice is kept, and reminders are scheduled again at the next sign-in.
- A workspace change removes the earlier workspace's reminders and schedules the new workspace's.
- A sign-out or workspace change made elsewhere takes effect on the phone when the app is next opened with a connection. Until then, reminders already scheduled can still arrive.

## Design

- New screens, sections and notices follow the [brand skill](../../.github/skills/brand/SKILL.md): rounded panels with no outline, Instrument Sans, Midnight ink on light and Mint Frost ink on dark, in both themes.
- Normal text meets 4.5:1 contrast. Large text and controls meet 3:1.
- The blocked-permission message has an icon and words, not color alone.
- Labels and messages are short, in plain English and Spanish.

## Building and checking

- The Android build has its own command. `npm run check` does not need the Android SDK. Build steps for Windows are in [wrap-capacitor.md](../wrap-capacitor.md).
- Unit tests cover the reminder schedule, Back order, the choice of share and print actions and the service address. API tests cover allowed and refused origins.
- Behavior on a phone or emulator is checked by hand with a checklist, and the results are recorded, including anything not run. There are no automated device tests and no Android build in CI. The latest results are in [test-results.md](../changes/android-app/test-results.md).

## Not included

An iOS or Electron app, Play Store publishing, server push, email or SMS notifications, fingerprint or face unlock, moving or syncing Personal data between the browser and the app, and automatic updates.
