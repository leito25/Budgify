# Manual checklist

Run on a phone or emulator with a debug build ([build steps](../../wrap-capacitor.md)). Numbers are the intent's success criteria.

Device, Android version, WebView version and build date: _not recorded_

| #   | Check                                                                                                                                     | Result  | Date |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------- | ---- |
| 2   | The Windows steps produce a debug build that installs and opens, with Budgify's icon and launch screen.                                   | Not run |      |
| 3   | Sign in, close the app, reopen it: still signed in.                                                                                       | Not run |      |
| 4   | Every page, both Settings pages and Reports work at 375 pixels, light and dark, English and Spanish.                                      | Not run |      |
| 4   | System bar icons are readable in each theme; no content is hidden by the bars, cutout or keyboard, including in dialogs and in landscape. | Not run |      |
| 4   | TalkBack reads the reminder switch, notices and blocked message.                                                                          | Not run |      |
| 4   | The workspace screen and Settings say Personal data is the phone's own; the Dashboard notice stays closed.                                | Not run |      |
| 4   | Sign-in and currency conversion work (Supabase and the rate service accept the app).                                                      | Not run |      |
| 5   | A Small Business loan added in the app appears on the web with the same schedule and totals.                                              | Not run |      |
| 6   | A Personal loan shows the same schedule and totals as on the web, and adding it sends no loan data.                                       | Not run |      |
| 7   | Both CSVs share and match the web's; closing the sheet shows no error; the receiving app can read the file.                               | Not run |      |
| 7   | Both reports open Android's print dialog from light and dark mode, with a white sheet and sensible page breaks.                           | Not run |      |
| 8   | Back closes a dialog, menu or search, then goes to the previous page, then leaves; never to a signed-out or earlier-workspace page.       | Not run |      |
| 9   | Permission is asked only when reminders are turned on; refusing shows the blocked message; blocking later does too.                       | Not run |      |
| 9   | Turning off only the "Payment reminders" category in Android shows the blocked message; turning it back on restores the reminders.        | Not run |      |
| 9   | An installment due in more than 3 days has reminders at 9:00, 3 days before and on the day; settling it removes both.                     | Not run |      |
| 10  | A delivered reminder shows the loan name and due date, no amount; tapping it opens the app. Record the delay.                             | Not run |      |
| 10  | With the lock screen set to hide private content, the reminder's details are hidden.                                                      | Not run |      |
| 10  | Reminders still arrive after restarting the phone.                                                                                        | Not run |      |
| 11  | Turning reminders off, signing out or changing workspace leaves none scheduled.                                                           | Not run |      |
| 12  | With no connection, opening the app shows a Budgify message with a retry.                                                                 | Not run |      |
| -   | After a device-to-device transfer or backup restore, no Budgify data comes across.                                                        | Not run |      |
| -   | Uninstalling and reinstalling starts with the Personal sample records.                                                                    | Not run |      |

Scheduled alarms can be listed with `adb shell dumpsys alarm` (look for `com.budgify.app`).
