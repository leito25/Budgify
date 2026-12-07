# Intent: session workspace lock

## Problem

Right now, a signed-in user can switch between Personal and Small Business workspaces at any time during a session. This makes it easy to accidentally enter or edit records in the wrong workspace and mixes local browser flows with shared team flows inside the same session.

## Proposed outcome

Once a user signs in and chooses either Personal or Small Business, that workspace is locked for the rest of the session. The interactive workspace switcher is removed from the top bar and replaced with a read-only indicator showing the active workspace. To use the other workspace, the user signs out and signs back in to choose it.

## Constraints

- After signing in, the user still chooses their workspace type (Personal or Small Business) and display currency.
- The chosen workspace is remembered for the active session so reloading the page keeps the user in the same workspace without prompting again.
- No UI control, keyboard shortcut, or hash route (such as `#business-settings` while in Personal mode) can switch the active workspace mid-session.
- A session locked to Personal never triggers Small Business API writes or opens Small Business-only pages; a session locked to Small Business never reads or mutates local Personal records.
- Signing out—or being signed out by an expired session (`401` from the API)—clears the session's workspace lock while preserving local Personal data in the browser and each workspace's remembered display currency.
- Unused workspace-switching code is deleted rather than commented out.
- Pending async requests or token refreshes that finish after a sign-out or sign-in must never restore the previous session's workspace.
- The read-only workspace indicator meets WCAG AA contrast in Light, Dark, and System themes and is translated into English and Spanish.
- Every unit test, old and new, runs in under a second on this computer, because CI runs on a much slower machine.
- No new dependencies unless the plan makes the case for one.

## Decisions

- **Switching workspaces:** Users switch between Personal and Small Business by signing out from the user menu and signing back in. A short tooltip or helper label on the workspace indicator may explain this without adding a mid-session switch button.
- **Data separation unchanged:** Personal data remains local in the browser and Small Business data remains shared on the server; locking the session workspace does not move or clear either store.
- **Direct hash navigation:** Visiting `#business-settings` while locked in a Personal session redirects or falls back cleanly to the Personal dashboard without changing workspaces.
- **Reset:** The footer's Reset button appears only in a Personal session. It still asks for confirmation, clears the local Personal data and local settings, and restores the Personal sample records, but keeps the session locked to Personal instead of returning to the workspace picker. A Small Business session has no Reset button.
- **Multiple tabs:** The lock applies to the whole browser sign-in. When one tab signs out, or signs in and chooses a workspace, the other open tabs follow to the sign-in screen or the new workspace without a reload. A tab never keeps writing to the previous session's workspace.
- **Already signed in at release:** A person who is signed in and has already chosen a workspace, but has no lock recorded, is locked to the workspace they were last using, without a prompt.

## Not in this change

- Restricting which accounts can choose Personal or Small Business at sign-in.
- Roles, permissions, or multiple Small Business workspaces.
- Changing Supabase Auth or adding sign-up.

## Success criteria

1. `npm run check` passes.
2. After signing in and choosing Personal or Small Business, there is no control to switch to the other workspace.
3. Reloading the page during an active session keeps the user locked in the chosen workspace.
4. Visiting `#business-settings` while locked in a Personal session does not switch workspaces or open Small Business settings.
5. Signing out (or hitting an expired session) and signing back in allows choosing the other workspace, with local Personal data and per-workspace display currencies preserved.
