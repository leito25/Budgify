# Workspace preferences

This area covers the choices saved with each account: workspace type, display currency and language. It covers when they are saved, how they are restored and where they are changed. The rest of the product is in [spec.md](../spec.md). The lock that holds the workspace is in [workspace-lock.md](./workspace-lock.md).

## What is saved

- Each account has one preferences record with three choices:
  - **Workspace:** Personal or Small Business.
  - **Currency:** COP or USD.
  - **Language:** English or Spanish.
- The record is stored in Postgres on Supabase. It is used on every device and browser the person signs in on.
- The account has one display currency, used in both workspaces.
- Theme and region are not part of the record. They stay in the browser.
- The browser and the API both refuse any value outside these lists, and the API also refuses unknown fields. The API never relies on the browser having checked.

## After sign-in

- While the saved choices are loading, the app shows a loading message. It does not show the workspace screen or a home page yet.
- With saved choices, the app opens the home page (the Dashboard) in that workspace, currency and language. The workspace screen is not shown.
- With no saved choices, the app shows the workspace screen. The choices are saved when the person selects **Continue**.
- If the choices cannot be loaded, the app says "Your preferences could not be loaded", with **Retry** and **Sign out**. It does not show the workspace screen or use what the browser remembers.
- A reload, or reopening the app while still signed in, reads the saved choices again and applies all three. A workspace changed on another device replaces the one this session was using. An account with no saved choices gets the workspace screen.

## Workspace screen

- It has Workspace, Currency and Language, and **Continue**. It also asks for the region when the browser has not been set up.
- It starts with what the browser last remembered, if that memory is this account's or is not recorded as any account's. A browser used before preferences were saved to accounts has memory of the second kind. The currency shown then follows the selected workspace's remembered currency.
- If the browser's memory is another account's, the screen starts as on a new browser: Personal, US and USD. The language is English, unless the person picked one on the sign-in screen.
- In the [Windows app](./windows-desktop-app.md), the screen also says that Personal records entered on the web do not appear in it.
- Nothing is saved until **Continue**. If the save fails, the person stays on the screen, their selections stay, and the app says "Your preferences could not be saved".

## Changing the choices

- The Settings page has a **Workspace preferences** section, separate from the person's own details. It has three labeled fields (Workspace, Currency, Language) showing the choices in use, and a **Save preferences** button.
- This section is the only place to change the workspace.
- The language control and the currency control in the top bar also save to the account.
- A choice takes effect once the cloud save succeeds. While a save is in progress, the controls that save are disabled.
- If a save fails, the app says "Your preferences could not be saved" and keeps the earlier choice in use. In the Settings section the selected values stay, so the person can try again.
- A save sends only the choices the person changed, so an out-of-date tab or device does not undo another choice. When two saves change the same choice, the later one wins.
- After a workspace change, the app opens the Dashboard of the new workspace. Open forms and anything not saved are discarded, including unsaved personal details, and nothing is saved to the earlier workspace.
- A currency or language change keeps the person on the same page.
- In the Android app, reminders follow the saved workspace and language. See [android-app.md](./android-app.md#payment-reminders).
- A save or load that finishes after a sign-out or a new sign-in is ignored.

## Other sessions

- There is no live update between devices. Another device gets the latest saved choices at its next sign-in or reload.
- Other tabs in the same browser move to a new workspace straight away, as described in [workspace-lock.md](./workspace-lock.md). They pick up the new currency and language when they move or reload.

## The browser's memory

The [Windows app](./windows-desktop-app.md) and the Android app each keep their own memory, separate from any browser's, which works the same way.

- The browser keeps a copy of the choices last used and which account they belong to. A signed-in session with saved choices always uses the saved ones.
- The sign-in screen uses the language last used in the browser. After sign-in, the account's saved language replaces it.
- One account's choices are never applied to, or offered to, another account.
- Region stays with the browser. A browser that has not been set up takes it from the saved currency (COP is Colombia, USD is United States). That currency is also the base currency of the new Personal sample data.
- Personal **Reset** and the recovery reset clear browser data only. The saved choices are kept and applied again straight after.

## Isolation

- A person can read and change only their own record. The API takes the person from the verified session token, never from the request body or URL, and no route can name another person.
- Row Level Security repeats the rule in the database.
- Signed out, the preferences routes refuse every request.
- `npm run seed`, `npm run empty` and the steps for clearing sample data in Supabase leave preferences unchanged.

## Design

- The section and the workspace screen follow the current theme: rounded panels with no outline, Instrument Sans, and Midnight ink on light or Mint Frost ink on dark.
- **Save preferences** and **Continue** are Sea Green with Midnight text.
- Loading and error messages are written in text, not shown by color alone, and are announced to screen readers.
- All controls work by keyboard. Labels and messages are in English and Spanish.

## Not included

A currency per workspace, saving the theme or region to the account, live updates between devices, roles or limits on who can use a workspace, and moving Personal records to the cloud.
