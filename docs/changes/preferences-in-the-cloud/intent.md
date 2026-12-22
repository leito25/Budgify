# Intent: Preferences in the cloud

## Problem

Budgify signs people in with Supabase, but everything they choose afterwards lives in the browser. After every sign-in the app asks again for a workspace (Personal or Small Business) and a currency. The currency and the language are remembered only by the browser that was used. A person who signs in on another device, or in a browser whose data was cleared, starts over. Someone else who signs in on the same browser inherits the previous person's currency and language. The app has no record of who chose what.

## Proposed outcome

Each account's choices are saved with the account in Supabase: the **workspace type** (Personal or Small Business), the **display currency** (COP or USD) and the **language** (English or Spanish). They are saved the first time the person chooses them and restored on every later sign-in, on any device.

When the person signs in and has saved choices, the app opens straight to the home page in that workspace, currency and language. It does not show the workspace screen again.

For example:

- Customer 1, signed in as customer1@gmail.com, chooses Personal, COP and Spanish. The choice is saved in the cloud. Next time they open the hosted app (https://budgify-ylh4.onrender.com/) and sign in, from any browser, they land in the Personal home in COP and Spanish and are not asked again.
- Customer 2 chooses Small Business, USD and English. That is saved in the cloud for their account only, and restored the same way.

Personal and Small Business behave the same: the same screen, the same saving, the same restoring. The workspaces still differ in where their records live, and that does not change here.

A person who wants different choices changes them in a **Workspace preferences** section on the Settings page. The change is saved to the cloud and takes effect straight away.

An account with no saved choices, such as every existing account on the first sign-in after this change, sees the workspace screen once. It starts with what that browser last remembered, and the saved choices are created when the person selects **Continue**.

## Constraints

- One preferences record per account, stored in Postgres on Supabase: workspace type, display currency and language. Values outside those lists are refused by the browser and again by the API.
- A person can read and change only their own record. The API takes the person from the verified session token, never from the request body or URL. Row Level Security repeats the rule in the database, as it does for personal settings.
- A person's choices never carry over to someone else who signs in on the same browser. Customer 2 signing in after customer 1 on one browser gets customer 2's saved choices, or the workspace screen if there are none, and never customer 1's.
- Restoring the saved workspace keeps the workspace lock as it works today: the workspace holds across reloads and open tabs, shows in the top bar as a read-only indicator, and a Personal session still cannot reach Small Business data or the other way round. Signing out clears the lock. The saved choice is still there for the next sign-in.
- Changing workspace is done only through **Workspace preferences** on the Settings page. No other control, shortcut or address changes it. A change closes forms with unsaved data in the same way the lock rules do today, and it never saves to the earlier workspace.
- The language control in the top bar also saves the new language to the account. The display currency is saved when the person changes it.
- Nothing is silently defaulted. While the saved choices are loading the app shows a loading state, not the workspace screen. If they cannot be loaded or saved, the app says so plainly. It does not fall back to asking again as if nothing were saved, and does not show a choice as saved when it was not.
- Signing in and saving choices need an internet connection, as sign-in does today.
- Personal records (loans, income, payments) stay in the browser, as the spec describes. Moving them to the cloud is a separate change.
- Theme (Light, Dark, System) is a property of the device and stays in the browser.
- Two sessions of one account in different tabs or devices end up with the latest saved choice at the next sign-in or reload. No live syncing.
- The new section and messages are available in English and Spanish, follow the app's design in light and dark mode, and are usable by keyboard.
- Every unit test, old and new, runs in under a second on this computer, because CI runs on a much slower machine.
- No new dependencies unless the plan makes the case for one.
- The shared code stays compatible with Windows, Electron and Capacitor packaging.

## Not in this change

- Moving Personal loans, income or payments to Supabase.
- Sign-up, password reset, changing the sign-in email, or other sign-in methods.
- Currencies or languages beyond COP, USD, English and Spanish.
- A different currency for each workspace within one account. An account has one saved currency.
- Saving the theme in the cloud.
- Roles, permissions, or limiting which accounts can use which workspace.
- Live updates of the choices between devices.
- Changes to Small Business settings or to personal settings other than adding the new section.

## Success criteria

1. `npm run check` passes.
2. Customer 1 signs in, chooses Personal, COP and Spanish, signs out and signs in again, on a fresh browser profile. The app opens the Personal home in COP and Spanish, with no workspace screen.
3. Customer 2 does the same with Small Business, USD and English, and gets the Small Business home in USD and English.
4. On one browser, customer 1 and then customer 2 sign in one after the other. Each gets their own saved choices, and neither sees the other's.
5. A new account, or an existing account with no saved choices, sees the workspace screen once. After **Continue** they do not see it again.
6. Changing the workspace, currency or language in Workspace preferences is saved and is still in effect after signing out and in again. Changing the language from the top bar is saved the same way.
7. A request for another person's choices, or with a forged id in the body, cannot read or change them, through the API or directly in the database.
8. When saving or loading fails, the person sees an error, and the app does not claim the choices were saved.
9. Personal and Small Business pass the same tests for saving and restoring.
10. `docs/spec.md`, `docs/specs/workspace-lock.md` and `docs/specs/sign-in-and-sharing.md` describe the new behaviour, and `docs/Status.md` is updated.

## Decisions

- Region is not saved to the account: a browser keeps the region it has, and one never set up takes it from the saved currency (COP is Colombia, USD is US), which is also the base currency of its new Personal sample data.
- The workspace screen is prefilled from browser memory only if that memory belongs to no recorded account (from before this change) or to this account; otherwise it starts as on a new browser.
- A reload reads the saved choices again and applies all three, so a workspace changed on another device replaces this session's lock (other tabs follow, unsaved forms close).
- A choice from any control (Continue, top bar, or the Settings section's Save button) takes effect only after the cloud save succeeds; on failure the earlier choice stays with an error, and a failed load offers Retry and Sign out.
- Personal Reset clears browser data only; the account's saved workspace, currency and language stay and are applied again straight after.
- A save sends only the choices the person changed, so an out-of-date tab or device cannot undo another choice; when two saves change the same choice, the later one wins.
- A saved workspace change opens the new workspace's Dashboard and discards unsaved forms, including personal details; a currency or language change stays on the page.
- A session already signed in when this ships, with a lock but no saved choices, gets the workspace screen on its next reload instead of having its lock saved for it.
- The indicator hint "Sign out to switch workspace" becomes "Change workspace in Settings", since the old text would be wrong.
- The signed-out screen keeps the last used language; another account with no saved choices starts in English unless it picks a language on that screen.
