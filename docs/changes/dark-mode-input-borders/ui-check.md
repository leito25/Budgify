# UI check: dark-mode input borders

Report from the `ui-check` subagent, run against `npm run serve:test`, signed in.

**Follow-up:** no code changed. The one finding caused by this change (1) is the plan's "faint state borders" risk, and the intent keeps the hover and error colors.

## Summary

Nothing broken. Dark fields show the moss fill with a subtle dark resting border and light text, and the light-mode fields checked have no resting border. Colors were judged by eye: computed styles and rendered contrast were not measured.

Screenshots are in `.playwright-mcp/` on the machine that ran the check.

## Caused by this change

**1. Hover and error borders are very faint on the new fill (minor, a known risk in the plan)**

- **Pages:** loan editor, income editor and Business settings in Dark.
- **Steps:** click Save with empty or invalid values, or hover a field.
- **Expected:** a field with an error is clearly different from a resting one (intent success criterion 6).
- **Actual:** the only border change is from the dark edge to `#5E8A77`, about 1.3:1 against the fill (calculated from the hex values). The error text is what really marks the field. Focus is still clear because of the Cerulean outline.
- **Exception:** Email and Phone on Settings have a 2px danger border that is easy to see.
- **Screenshots:** `loan-editor-dark-desktop-errors.png`, `business-settings-dark-desktop-errors.png`.

## Existed before

These come from rules or content this change does not alter, according to the source and the plan. `main` was not run to compare.

| Page and steps                                            | Expected                             | Actual                                                              | Severity  | Screenshot                           |
| --------------------------------------------------------- | ------------------------------------ | ------------------------------------------------------------------- | --------- | ------------------------------------ |
| Settings, focus the Address text area                     | Cerulean focus outline               | Browser default ring; `global.css` focus rule leaves out `textarea` | off-brand | `settings-dark-desktop-errors.png`   |
| Settings, enter more than 300 characters in Address, save | Danger border like Email and Phone   | No danger border, only the error text (noted in the plan)           | minor     | `settings-dark-desktop-errors.png`   |
| Loans, open Add loan                                      | Whole focus outline around Loan name | Left edge of the outline is clipped                                 | minor     | `loan-editor-dark-desktop.png`       |
| Reports, Loan summary                                     | Note shown once                      | "The CSV includes the complete schedule." appears twice             | minor     | `reports-dark-desktop.png`           |
| Loans, search "micro"                                     | "1 record"                           | "1 records"                                                         | minor     | `loans-dark-desktop-focus-hover.png` |

## Checked

- **Dark, desktop:**
  - Personal: sign-in, Dashboard, Loans, Payment Calendar, Money Mastery, Reports, Settings and the loan editor.
  - Small Business: Loans and Business settings.
- **Dark, mobile:** sign-in with a wrong password, workspace setup, Income, both editors, Settings and Business settings.
- **System with a dark device:** sign-in and workspace setup were dark. With a light device, the app was light.
- **Light:**
  - Desktop: sign-in, workspace setup, Small Business Loans and Business settings.
  - Mobile: the loan editor with errors and Settings.
  - None of these fields had a resting border, and the fills looked as expected.
- **States:** typed text, placeholders, the top-bar search dropdown, focus, hover and field errors.
- **Print (emulated, from Dark):** the Loan summary report and Settings printed with no moss fills.
- **Unchanged elements:** buttons, panels, tables and charts looked normal. No checkboxes or radio buttons seen.
- **Console:** one error, the expected 400 from the wrong-password attempt.

## Not checked

- Light mode on Dashboard, Income, Payment Calendar, Money Mastery and Reports.
- Rate Helper, delete confirmations, the membership upgrade dialog and the Small Business editors.
- The Loans & Income report, the Spanish UI, browser autofill and disabled fields.
- Open select lists and date pickers.
- `npm run check` and the end-to-end tests.
