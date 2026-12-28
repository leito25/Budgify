# UI check: Android app

## How it was run

A phone was not available. The app (`http://127.0.0.1:4174` below) was an `android`-mode web build in a desktop browser, with a temporary stand-in for Capacitor's native bridge that logged plugin calls, let Alt+B act as Back and drew safe-area strips. The stand-in is not in the repository. The web app (`:4173`) was the normal build. Both used the test server.

This is the second and last pass. The first found that the reminder switch looked like a plain checkbox, with a faint checked state in light mode; this was fixed before this pass. The first pass also noted the Add loan focus ring clipped at its sides at 375 pixels, on web and app; this change does not remove or alter any existing style, so it was left.

The duplicate line in problem 1 is already on `main` (`LoanSummary.tsx` is unchanged), so it was left. Deleting a loan with reminders on, which the pass could not do, is covered by `tests/unit/use-reminders.test.tsx`, not in a browser.

## ui-check's report

**No broken or off-brand problems found, and one minor one. Deleting a loan with reminders on could not be checked.**

Signed in as the sample user.

### Problems

#### 1. Loan summary shows "The CSV includes the complete schedule." twice (minor)

- **Where:** app and web.
- **Page:** Reports, Loan summary.
- **Steps:** open Reports and scroll to the bottom of the sheet.
- **Expected:** the sentence appears once.
- **Actual:** it appears inside the sheet and again directly below it, in English and Spanish. `src/reports/LoanSummary.tsx` renders it at lines 131 and 133.
- **Note:** I did not check whether this predates the change.
- **Screenshots:** `.playwright-mcp/web-reports-desktop-light.png`, `.playwright-mcp/app-reports-es-light-375.png`

### What passed

**App, 375px**

- **Wording:** the workspace screen says "this phone" and shows the notice, in English and Spanish.
- **Dashboard notice:** it closes, stays closed after reload and is absent in Small Business.
- **Reminders switch:** it turns on and off by click and Space. Keyboard focus and both states are clearly visible in light and dark.
- **Blocked permission:** with `?permission=deny`, the switch stays off and an icon and message appear. With `?permission=allow`, it turns on.
- **Settings:** "This phone" is present, and Small Business shows the out-of-date note.
- **Reminder updates, from the console log:**
  - Settling an installment cancelled its 2 reminders.
  - Changing language rescheduled them in Spanish.
  - Changing workspace cancelled the old set and scheduled the new one.
  - Signing out cancelled all, and signing in again scheduled them with the switch choice kept.
- **Reports:** CSV and print on both reports logged the share sheet and print dialog lines.
- **Back (Alt+b):**
  - It closed the user menu, the Add loan dialog and the search results before changing page.
  - It then went to the previous page, and logged "app left" when there was none.
  - After sign-out or a workspace change it did not return to an earlier page.
- **Insets:** nothing was permanently hidden behind the strips on the pages, user menu, search results or Add loan dialog. Strips across the middle of full-page screenshots come from the capture, not the app.
- **Themes and languages:** Settings, Dashboard and both reports looked correct in light and dark and in English and Spanish.

**App, desktop width:** Dashboard and Settings looked correct.

**Web, 375px and desktop:** Dashboard, Settings and Reports show no reminder section, phone section or phone notice. The workspace screen says "this browser".

No console errors or warnings appeared in the messages I reviewed.

### Not checked

- **Deleting a loan with reminders on:** the delete confirmation is a browser dialog that my tools could not answer. I closed the tab without deleting, so reminder cancellation on delete, Back on that confirmation and its placement with insets are unchecked.
- **Workspace screen in light theme (app):** I saw it in dark only.
- **Other app views:** reports at desktop width and `?insets=0` were not specifically checked.
- **Web:** checked in light theme and English only.
- **Real Android behavior**, which the simulation cannot show:
  - System bar icons and real safe areas
  - On-screen keyboard
  - Share sheet and print dialog
  - Notification permission prompt, delivery, lock screen and opening the app from a reminder
  - Hardware or gesture Back
  - TalkBack

### Notes

- `src/settings/settings.css` had an uncommitted edit when this check started. I could not confirm whether the running servers were built with it. (They were: both were rebuilt after the edit.)
- The test servers' saved preferences were changed during the check. The last choice on each was Personal and USD.
