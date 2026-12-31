# Manual checklist: Personal records on the account

Run on a phone (debug build, [build steps](../../wrap-capacitor.md)) and a Windows computer ([build steps](../../wrap-electron.md)). Numbers are the intent's success criteria. Record every result, including anything not run.

Android device, version and build date:

Windows version and build date:

| #   | Check                                                                                                                                                                        | Android | Windows        | Date |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | -------------- | ---- |
| 2   | A new account's Personal records open with the samples; a loan added on web, Android or Windows appears on the other two after reopening, with the same schedule and totals. | Not run | Not run        |      |
| 3   | Editing, deleting and settling on one platform shows on the other two.                                                                                                       | Not run | Not run        |      |
| 4   | A new browser, a reinstalled app and a new Windows install show the account's records.                                                                                       | Not run | Not run        |      |
| 5   | A second account sees none of the first account's Personal records, including in search.                                                                                     | Not run | Not run        |      |
| 6   | A browser, a phone and a Windows computer holding records each offer the copy once; after all three, the account has every record once.                                      | Not run | Not run        |      |
| 7   | Turn the connection off during a copy: the records stay, and copying again adds no duplicates.                                                                               | Not run | Not run        |      |
| 8   | **Not now** (also Back on Android, Escape on Windows) copies nothing; Settings keeps the copy action.                                                                        | Not run | Not run        |      |
| 9   | A device with only untouched samples shows no offer.                                                                                                                         | Not run | Not run        |      |
| 10  | Reset shows the samples on every platform and leaves Small Business unchanged.                                                                                               | Not run | Not run        |      |
| 11  | With no connection, Personal shows the message and **Try again**; a failed save keeps what was typed.                                                                        | Not run | Not run        |      |
| 12  | An installment settled on the web has no reminders after the Android app next opens with a connection (Android).                                                             | Not run | Not applicable |      |
| 13  | Both CSVs and printed reports match across the three platforms.                                                                                                              | Not run | Not run        |      |
| 14  | Install the version from before this change, add Personal records, then open the updated service and update the app: records are unchanged until copied.                     | Not run | Not run        |      |
| -   | Offer and Settings section: light and dark, English and Spanish with pesos, 375 wide (Windows also 375 by 600), no sideways scrolling; TalkBack or Narrator reads them.      | Not run | Not run        |      |
| 16  | The workspace screen, offer and Settings say "phone" or "computer", and nothing says Personal records stay only on the device.                                               | Not run | Not run        |      |

## Once, on Supabase

| Check                                                                                      | Result  | Date |
| ------------------------------------------------------------------------------------------ | ------- | ---- |
| As one signed-in user, another's rows in each `personal_` table cannot be read or changed. | Not run |      |
