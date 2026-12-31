# UI check: `personal-in-the-cloud`, signed in

Below is `ui-check`'s last report, as written, followed by what happened after it.

## Last report

**Both fixes work, and I found no broken or off-brand problem in the changed pages I checked.** There are three minor points below, and only the first is clearly from this change.

| Fix                                                       | Result                                                                                                                                                                                                                                           |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| (a) `set=refused` gave a blank page                       | **Fixed.** The app loads and offers the copy. Copy shows a failure naming "Sewing machine". After Not now (or Escape) the records are still offered, and Settings keeps the section. Checked in English and Spanish, light and dark, at 375x600. |
| (b) "Copy to my account" stretched full width in Settings | **Fixed** at 375 wide and on desktop.                                                                                                                                                                                                            |

Screenshots are in `.playwright-mcp/` (not committed).

### Problems

1. **Settings "Records on this browser" text is tightly packed** (minor, caused by this change). At all widths checked: seed `refused`, choose Not now, open Settings, press Copy. Expected spacing between the paragraphs and the error, as in the dialog. Actual: they run together with almost no gap, still readable. `settings-failed-es-light-375.png`
2. **Dashboard subtitle joins the name to the disclaimer** (minor, probably pre-existing). Sign in and open the Dashboard. Expected separate phrases. Actual: "Ana Test, Estimates only. Not a contractual amount." `dashboard-es-light-desktop.png`
3. **Reports shows the same sentence twice** (minor, probably pre-existing). Open Reports, Loan summary. "The CSV includes the complete schedule." appears inside the report card and again below it. `reports-es-light-desktop.png`

Also seen, known pre-existing: the paid date in Calendar shows raw (`2026-11-20`) with its row line out of alignment (`calendar-en-dark-desktop.png`); row amounts have no currency code; the dialog's close button was announced as "Close dialog" in English (its name in Spanish was not inspected).

### What was checked

- **Workspace choice:** the new privacy wording matches the spec in English and Spanish.
- **Copy dialog:** counts, account email and "stay on this browser" line correct. `cop` added the COP to USD conversion line. Copying `usd` from the dialog and `cop` from Settings both succeeded and the records appeared; the section then disappeared.
- **`samples`:** no records section in Settings.
- **Reset confirmation:** English and Spanish text correct; not accepted.
- **Pages loading from the server:** Dashboard, Loans, Income, Calendar, Reports (including Loans & Income in Spanish, dark, 375) and header search showed the copied records.
- **Coverage:** light and dark, English and Spanish, desktop and 375 wide were sampled, not every combination on every page.
- **Layout:** no sideways page scrolling in the screenshots.
- **Console:** only the expected 422 responses from the refused copy.

### Not reached or not exercised

- The loading message, "Your records could not be loaded" with Try again, and a failed save.
- The offer with no exchange rate, and the damaged-data recovery screen.
- Accepting Reset; adding, editing, deleting or settling records; CSV download and printing.
- COP as the display currency, so layout with peso amounts was not checked.
- The Android and Windows apps, including the "phone" and "computer" wording.

## After the last report

- **Problem 1 fixed.** Measured in a browser at 375x600: 10px between the paragraphs in both the dialog and Settings (`settings-section-spacing-375.png`, which also happens to show the no-exchange-rate state). `ui-check` was not run again, and the spacing of the error message itself was not re-measured.
- **Problems 2 and 3 not changed:** this branch does not touch the code behind them.

## First run

It found the two problems the last report confirms as fixed. It also covered what the last run did not: adding and editing a loan and an income entry, settling an installment, and layout with peso amounts in Spanish (no sideways scrolling). It saw no failed or slow loads either.

## How records from an earlier version were simulated

`ui-check` cannot write browser storage, so a temporary `seed.html` in the ignored `dist/` build wrote records made from `tests/fixtures/device-records.ts`. It was removed afterwards. The `refused` set gives one loan a 200000-month term, which the server rejects.
