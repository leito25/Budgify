# Workspace choice and lock

This area covers choosing a workspace after sign-in, how it stays locked until sign-out, and the indicator that shows it. The rest of the product is in [spec.md](../spec.md). Sign-in and the user menu are in [sign-in-and-sharing.md](./sign-in-and-sharing.md).

## Choosing

- After each sign-in, the person chooses Personal or Small Business and a display currency, then selects **Continue**.
- The currency field starts with the one remembered for the selected workspace and changes with the workspace selection. The currency chosen is saved for that workspace.
- Region is asked only the first time a browser is set up, and after a recovery reset. Later sign-ins keep each workspace's region.
- Any account can choose either workspace.

## The lock

- The choice holds until sign-out. Reloading or reopening the app while still signed in keeps it, without asking again.
- No control, keyboard shortcut or address changes it. To use the other workspace, the person signs out from the user menu, signs in and chooses it.
- Signing out, or being signed out because the session expired (the API answers `401`), clears the lock. The Personal data and each workspace's display currency stay.
- A request or token refresh that finishes after a sign-out or a new sign-in never brings back the earlier workspace.
- Someone already signed in with a chosen workspace but no recorded lock is locked to the one they last used, without being asked.
- If the browser cannot keep data (memory-only storage), the choice lasts only while the page stays open.

## What each session can reach

| Session        | Does not                                                                                     |
| -------------- | -------------------------------------------------------------------------------------------- |
| Personal       | Write Small Business data, or open Small Business pages.                                     |
| Small Business | Show, search, export or change Personal loans, income, payments or Financial Quest progress. |

- Both sessions use the person's own settings and Money Mastery progress, which belong to the account.
- Language and theme belong to the browser and can be changed in either session.
- Opening `#business-settings` in a Personal session goes to the Dashboard.

## Open tabs

- The lock applies to every tab signed in to the app in the same browser.
- When one tab signs out, the others go to the sign-in screen. When one tab signs in and chooses a workspace, the others move to it. Neither needs a reload.
- A tab that moves closes any open form and discards what was not saved. It never saves to the earlier workspace.

## Reset

- **Reset** is in the footer of Personal sessions only.
- It asks for confirmation, clears the local Personal data and local settings (including both display currencies), restores the Personal sample records and stays in Personal.
- If the saved browser data is damaged, the recovery screen still offers Reset, because the app cannot read which workspace was chosen.

## Indicator

- The top bar shows the active workspace as text, **Personal** or **Small Business**, where the switcher used to be. It is not a button or a list, and does not look like one.
- It is labelled **Workspace** for screen readers. The hint "Sign out to switch workspace" is available on hover, on touch screens and to screen readers.
- It is a rounded label with no outline, in the current theme's surface color, with Instrument Sans in Midnight ink on light and Sea Mist ink on dark. It meets the 4.5:1 contrast ratio in Light, Dark and System.
- It stays readable on a phone.
- The label and hint are in English and Spanish.

## Not in this area

Limiting which accounts can use a workspace, roles or permissions, more than one Small Business workspace, changes to sign-in itself, and sign-up.
