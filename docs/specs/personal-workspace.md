# Personal workspace

This area covers where Personal loans, income and payments are kept, who can see them, sample records, Reset, and copying records that a device saved before they were kept with the account. It works the same on the web, in the Android app and in the Windows app. The rest of the product is in [spec.md](../spec.md).

A **device** here is one browser, one Android install or one Windows install.

## Records on the account

- Each account has its own private Personal workspace: its loans, income entries and payments, stored in Postgres on Supabase and read and written through the app's API.
- The same records, schedules, statuses and totals appear on every device the person signs in on. A new browser, a reinstalled Android app or a new Windows install shows them.
- Changes made on one device appear on another the next time it loads. There is no live update. If two devices edit the same record, the last save wins. An installment can be settled only once.
- Personal records show no "added by" or "changed by" labels.
- The workspace has one base currency, COP or USD, taken from the region of the device that first creates it. Every device uses it for stored amounts. The display currency is still the account's, as in [workspace-preferences.md](./workspace-preferences.md).
- Theme, region and exchange rates stay on the device.
- The device keeps no copy of the account's records once the app is closed or the person signs out.

## Privacy

- A person can read, search, change and delete only their own Personal records. The API takes the person from the verified session token, never from the request body or URL.
- A request for another person's record gets the same answer as a request for one that does not exist.
- Row Level Security repeats the rule in the database.
- Personal records never appear in Small Business pages, search, reports, exports or the list of people.
- Signed out, the Personal routes refuse every request.

## Checking values

- The app and the API both check every record. The API does not rely on the app.
- A loan's financial terms and first payment date cannot change after a payment. The API refuses such a change, including one sent by a device that has not loaded the payment yet.

## Sample records

- An account with no Personal workspace starts with the Personal sample records. They are created once per account, when Personal is first loaded, not once per device.
- Adding or copying a record does not remove the samples. Deleting every record does not bring them back.
- `npm run seed`, `npm run empty` and the steps for clearing sample data in Supabase leave Personal records unchanged.

## Loading and saving

- Loading and changing Personal records needs a connection.
- While they load, the app shows a loading message. If they cannot be loaded, it says "Your records could not be loaded", with **Try again**.
- A record is shown as saved only after the API confirms it. A failed save says so and keeps what was typed.
- An answer that arrives after a sign-out, a new sign-in or a workspace change is ignored.
- A page that is already open keeps showing what it loaded without a connection. Saves fail until the connection returns.

## Reset

- **Reset** is in the footer of Personal sessions only. It replaces the account's Personal records with the samples, on every device.
- The confirmation says: "Reset replaces your Personal records with the samples on all your devices. Continue?"
- It needs a connection. If it fails, the records are unchanged and the app says so.
- It keeps the base currency, saved preferences, theme and the reminder choice. It changes no other account and no Small Business record.
- It does not touch records on any device that have not been copied.

## Records saved on a device

Earlier versions kept Personal records on the device. Updating an app or opening the updated web app does not change or delete them.

- Only records the person entered or changed count. A sample counts as changed if it was edited or has a settled installment. Untouched samples are never offered or uploaded, and are removed from the device.
- Until they are copied, these records are not shown in the ledgers, totals, search, reports, exports or reminders.
- Anyone who signs in on the device can copy them to their own account.

### The offer

- It appears after sign-in, in a Personal session, once the account's records have loaded, and only when the device has records to copy. A Small Business session never shows it.
- It is a dialog titled "Copy your records to your account". It says how many loans and income entries will be copied and to which account's email, and that they stay on this device until copied. For example: "This phone has 2 loans and 1 income entry. Copy them to ana@example.ng?"
- The word for the device is "browser", "phone" or "computer".
- The choices are **Copy to my account** and **Not now**. Nothing is uploaded without **Copy to my account**.
- **Not now**, or closing the dialog in any way (including Escape and the Android Back button), uploads nothing. The device does not ask again at sign-in, whichever account signs in.
- While records remain on the device, the Settings page has a section in Personal sessions, titled **Records on this phone** (or browser, or computer), with the same counts and **Copy to my account**.

### Copying

- Copying adds to the account's records. It never replaces or deletes any, including records copied from another device. Records that look alike are kept as separate records.
- Loans, income entries and payments are copied in one transaction: all or none.
- Retrying after a lost answer creates no duplicates. This holds even if the copied records were since deleted or reset.
- The device's records, including older backups of them, are removed only after the server confirms the copy. After a failure they are unchanged, and the app says "Your records could not be copied. They are still on this phone." (or browser, or computer).
- While copying, both buttons are disabled.
- A record is checked by the rules of the app that saved it. If one cannot be accepted, nothing is copied and the message names it.

### A different currency

- If the device's records use a different base currency from the account, amounts, including payments, are converted once at the current rate. The offer says so, for example: "Amounts will be converted from COP to USD at the current rate." Converted amounts and schedules may differ from the originals by rounding.
- With no exchange rate, **Copy to my account** is unavailable, the offer says a connection is needed to get a rate, and the records stay on the device.

### Damaged data

If the data saved on a device cannot be read, the recovery screen offers Reset. It clears the device's data only, and its confirmation says that records not yet copied will be lost.

## Text and design

- The workspace screen says "Personal records are saved to your account. Only you can see them." and that Small Business data is shared with the team. In Spanish: "Los registros personales se guardan en tu cuenta. Solo tú puedes verlos."
- No screen says that Personal records stay only on a device, except about records not yet copied.
- Messages and controls are in English and Spanish. Spanish for the choices: **Copiar a mi cuenta** and **Ahora no**.
- The dialog and Settings section follow the [brand skill](../../.github/skills/brand/SKILL.md): rounded panels with no outline, Instrument Sans, Midnight ink on light and Mint Frost ink on dark. **Copy to my account** is Sea Green with Midnight text (Vibrant Emerald in dark mode).
- Messages are written in text, not shown by color alone, are announced to screen readers and meet 4.5:1 contrast. All controls work by keyboard.
- They fit without sideways scrolling at 375 pixels wide, and in the smallest Windows window (375 by 600), with peso amounts and Spanish text.

## Verification

- API tests cover access by a second person for every Personal route. Unit tests run in under one second each. Tests never contact Supabase.
- The Android and Windows manual checklists cover this area, and their results are recorded, including anything not run.

## Not included

Opening Personal without a connection, keeping a copy of the account's records on a device, saving changes offline to send later, live updates, sharing Personal records with another person, and moving records between Personal and Small Business.
