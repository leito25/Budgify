# Workspace lock

This area covers how a session stays locked to one workspace and the indicator that shows it. Choosing, saving and restoring the workspace are in [workspace-preferences.md](./workspace-preferences.md). The rest of the product is in [spec.md](../spec.md). Sign-in and the user menu are in [sign-in-and-sharing.md](./sign-in-and-sharing.md).

## The lock

- A session uses one workspace: the account's saved one, or the one chosen on the workspace screen.
- The lock holds across reloads and open tabs.
- It changes only when the person saves a different workspace in **Workspace preferences** on the Settings page, or when a reload finds that it was changed on another device. No other control, keyboard shortcut or address changes it, and neither does the Android Back button.
- Signing out, or being signed out because the session expired (the API answers `401`), clears the lock. In the Android app it also removes scheduled reminders. The saved workspace stays with the account for the next sign-in, and the Personal data stays in the browser.
- A request or token refresh that finishes after a sign-out, a new sign-in or a workspace change never brings back the earlier workspace.
- Any account can choose either workspace.

## What each session can reach

| Session        | Does not                                                                                     |
| -------------- | -------------------------------------------------------------------------------------------- |
| Personal       | Write Small Business data, or open Small Business pages.                                     |
| Small Business | Show, search, export or change Personal loans, income, payments or Financial Quest progress. |

- Both sessions use the person's own settings and Money Mastery progress, which belong to the account.
- Language and display currency belong to the account, theme belongs to the browser, and all three can be changed in either session.
- Opening `#business-settings` in a Personal session goes to the Dashboard.

## Open tabs

- The lock applies to every tab signed in to the app in the same browser.
- When one tab signs out, the others go to the sign-in screen. When one tab signs in and opens a workspace, or changes it in Workspace preferences, the others move to it. None of these needs a reload.
- A tab that moves closes any open form and discards what was not saved. It never saves to the earlier workspace.

## Reset

- **Reset** is in the footer of Personal sessions only. In the [Windows app](./windows-desktop-app.md), that footer also says that Personal records entered on the web do not appear in it, and Reset clears the app's data only.
- It asks for confirmation, clears the local Personal data and local settings, restores the Personal sample records and stays in Personal. The account's saved workspace, currency and language are kept and applied again.
- If the saved browser data is damaged, the recovery screen still offers Reset, because the app cannot read the Personal data.

## Indicator

- The top bar shows the active workspace as text, **Personal** or **Small Business**, where the switcher used to be. It is not a button or a list, and does not look like one.
- It is labelled **Workspace** for screen readers. The hint "Change workspace in Settings" is available on hover, on touch screens and to screen readers.
- It is a rounded label with no outline, in the current theme's surface color, with Instrument Sans in Midnight ink on light and Mint Frost ink on dark. It meets the 4.5:1 contrast ratio in Light, Dark and System.
- It stays readable on a phone.
- The label and hint are in English and Spanish.

## Not in this area

Limiting which accounts can use a workspace, roles or permissions, more than one Small Business workspace, changes to sign-in itself, and sign-up.
