# Intent: Personal in the cloud

## Problem

Personal loans, income and payments exist only on the device where they were entered. A person who uses Budgify on the web, in the Android app and in the Windows app has three separate sets of records, and can lose one when they clear a browser, uninstall the Android app or change computer. Small Business records do not have this problem, because they are stored on the server.

## Proposed outcome

Each account has its own private Personal workspace, stored on the server. A person sees the same Personal loans, income, payments and totals on the web, in the Android app and in the Windows app. Reinstalling an app or changing phone or computer loses nothing that was saved to the account.

The change ships for all three platforms, with the same behavior on each. A person with Personal records already in a browser, on a phone or in the Windows app is asked once on each of them, after signing in there, whether to copy them to their account. Nothing is uploaded without that choice.

Personal then behaves as Small Business does: changes are saved through the API, and appear on another device the next time it loads. The two differ in who can see the data: Small Business is shared by the team, and Personal is visible only to its owner.

## Constraints

- **Platforms**
  - The change covers the web app, the Android app and the Windows desktop app. It is not complete until all three meet the success criteria.
  - All three use the same screens, the same API and the same financial rules. There is no separate version of this feature for any platform.
  - "Device" below means one browser, one Android install or one Windows install. Each holds its own records and gets its own copy offer.
  - An Android or Windows app installed before this change keeps working with the updated service, and its local Personal records are not changed or deleted. After it is updated, it makes the copy offer.
- **Privacy**
  - A person can read and change only their own Personal records. The API takes the person from the verified session token, never from the request body or URL.
  - A request for another person's record gets the same answer as for one that does not exist.
  - Row Level Security repeats the rule in the database.
  - Personal records never appear in Small Business pages, search, reports, exports or the list of people.
- **Same rules and results**
  - Schedules, statuses, totals, currency conversion, CSV files and printed reports give the same values as today for the same records, on every platform.
  - The app and the API both validate every record. The API does not rely on the app having checked.
  - The workspace lock and the saved workspace, currency and language work as they do today.
- **Copying existing records**
  - The offer appears only when the device holds Personal records the person entered or changed. Untouched sample records are not offered or uploaded.
  - It says how many loans and income entries will be copied, and to which account's email. The choices are **Copy to my account** and **Not now**.
  - Copying adds to the account's records. It never replaces or deletes any, including records already copied from another device.
  - Loans, income and payments are copied in one transaction: all or none. Retrying after a lost answer creates no duplicates.
  - The device's records are removed only after the server confirms the copy. After a failure they are unchanged.
  - After **Not now**, the records stay on the device and are not asked about again at sign-in. The Settings page keeps the copy action while they exist.
- **New accounts and Reset**
  - An account with no Personal records starts with the Personal sample records, created once per account, not once per device.
  - The first copied or added record does not remove the samples.
  - **Reset** replaces that account's Personal records with the samples, on every device. The confirmation says so. It changes no other account, no Small Business record and no saved preference.
- **Connection**
  - Loading or changing Personal records needs a connection on every platform. If they cannot be loaded at startup, the app shows a plain message with a retry, as Small Business does.
  - A failed save says so, keeps what was typed and does not show the record as saved.
  - An answer that arrives after a sign-out, a new sign-in or a workspace change is ignored.
  - No Personal record stays on any device after sign-out, except records not yet copied.
- **Web:** open tabs follow a sign-out, a new sign-in or a workspace change, as they do today.
- **Android:** payment reminders keep their current rules, and use the account's Personal records.
- **Windows**
  - Personal requests go through the app's existing forwarding to the hosted service. The API allows no new cross-origin access.
  - Upgrading over an installed version keeps the sign-in session, the theme, the window position and any records not yet copied.
- **Existing data:** the migration does not change or delete Small Business records, settings, preferences or Money Mastery progress. `npm run seed` and `npm run empty` leave Personal records unchanged.
- **Wording:** all text saying that Personal data stays in the browser, on the phone or on the computer is corrected, in English and Spanish. This includes the Android notices and the Windows line "Personal records entered on the web do not appear in this app."
- **Design:** new messages follow the brand skill in light and dark mode, work by keyboard, are announced to screen readers and meet 4.5:1 text contrast. They fit without sideways scrolling at 375 pixels wide on the web and Android, and in the smallest Windows window (375 by 600), with peso amounts and Spanish text.
- **Tests:** API tests cover access by a second person for every Personal route. Each unit test runs in under one second. Tests never contact Supabase. The Android and Windows manual checklists gain rows for this change, and their results are recorded, including anything not run.
- **Dependencies:** none new.

## Not in this change

- Opening Personal without a connection, or keeping a copy of cloud records on the device.
- Adding or editing offline and sending changes later.
- Live updates between devices.
- Sharing Personal records with another person.
- Moving records between Personal and Small Business.
- iOS, macOS or Linux apps, store publishing, or automatic app updates.
- Payment reminders on the web or Windows.
- Changes to hosting, or to how long the service takes to wake.
- Saving theme or region to the account.

## Success criteria

1. `npm run check` passes.
2. A Personal loan added on any one of web, Android and Windows appears on the other two after they are reopened or reloaded, with the same schedule and totals.
3. Editing or deleting a Personal loan, and settling an installment, on one platform shows on the other two in the same way.
4. Signing in from a new browser, a reinstalled Android app or a new Windows install shows the account's Personal records.
5. A second account cannot read, change, delete or search the first account's Personal records, on screen or through the API, on any platform.
6. A browser, a phone and a Windows install that each hold Personal records each offer the copy once. After all three are accepted, the account holds the records from all three, with no duplicates and none missing.
7. An interrupted copy leaves the device's records intact, and retrying it creates no duplicates.
8. Choosing **Not now** uploads nothing, and the copy action is available in Settings, on every platform.
9. A device with only untouched sample records shows no offer.
10. Reset in one account restores its samples on every platform and leaves other accounts and Small Business unchanged.
11. With the service unavailable, Personal shows the message and retry on every platform, and a failed save keeps what was typed.
12. Settling a Personal installment on the web or Windows removes its reminders the next time the Android app opens with a connection.
13. CSV exports and printed reports of the same Personal records have the same content on all three platforms.
14. Updating an installed Android or Windows app keeps its local Personal records until they are copied.
15. Small Business pages, totals and exports are unchanged.
16. No screen on any platform, in either language, says that Personal records stay only on the device.
17. The Android and Windows manual checklists are completed for this change, and the results are recorded.

## Decisions

- Each account's Personal workspace has one base currency, COP or USD, set from the region of the device that first creates it; later devices use it for stored amounts.
- Records copied from a device with a different base currency are converted once at the app's current rate, and the offer says so; with no rate, they stay on the device.
- Only entered or changed records are copied and counted; a sample counts as changed if it was edited or has a settled installment, and its untouched neighbors are left out.
- The offer appears only in a Personal session, and **Not now** is remembered for the device, whichever account signs in next; each can still copy from Settings.
- **Reset** leaves a device's not-yet-copied records where they are, since it replaces only the account's records.
- Records not yet copied are not shown, searched, exported or reminded, since the app now shows the account's records; the offer says they stay on the device until copied.
- Closing the offer in any way (Escape, Android Back) counts as **Not now**.
- A record is copied under the rules of the app that saved it, because the current form allows some values the API refuses (such as a term over 600 months) and one such record would otherwise block the whole copy; later edits follow the API's rules.
- The API refuses changes to the financial terms of a Personal loan with a payment, so a device with old data cannot overwrite them.
- A retried copy adds nothing even if the copied records were since deleted or reset.
- **Reset** also keeps the base currency, theme and reminder choice; the recovery reset clears only the device and warns that uncopied records are lost.
- After a confirmed copy the device's older backups of those records are removed too, and untouched samples are removed from the device.
- The device-only notices (Android Dashboard and **This phone**, Windows line) are removed, and the workspace screen says Personal records are saved to the account.
