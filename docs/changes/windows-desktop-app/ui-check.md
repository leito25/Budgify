# UI check: `windows-desktop-app` (separate-data notice and desktop privacy note)

## Result

I found no problems caused by this change. Two minor issues appear on both servers, so this change is unlikely to have caused them.

All screenshot paths below are in `/home/runner/work/Budgify/Budgify/.playwright-mcp/`.

## What the change does, as observed

- **Workspace choice screen, desktop build (4174):** shows the desktop privacy note ("this computer", "the app's data") and the notice, in English and Spanish.
- **Workspace choice screen, web (4173):** shows the browser privacy note and no notice.
- **Personal pages, desktop build:** the notice is in the footer of Dashboard, Loans & Installments, Income & Balance, Payment Calendar, Money Mastery, both report tabs and Settings.
- **Personal pages, web:** none of the same pages shows the notice.
- **Small Business, desktop build:** no page shows the notice, including Business settings.
- **Print:** the notice is hidden on the Dashboard, both reports and the workspace screen under print emulation.
- **360x560:** none of the pages captured at this width scrolled sideways. Wide tables in Loans, Income and Calendar scrolled inside their panel to Edit, Delete and "Mark paid in full", in both Personal and Small Business.
- **Style:** the notice is plain supporting text with no border. Calculated from the CSS color tokens, contrast is about 5.2:1 or better in light and 6.1:1 or better in dark.
- **Console:** no errors or warnings.

## Problems

### 1. Reports, Loan summary: the CSV sentence appears twice (minor, both servers)

- **Steps:** open Reports and stay on Loan summary.
- **Expected:** "The CSV includes the complete schedule." appears once.
- **Actual:** it appears inside the summary sheet and again below it, in English and Spanish.
- **Screenshots:** `desk-reports-summary-light-en-desktop.png`, `web-reports-summary-light-en-desktop.png`

### 2. Tables and summary cards: amounts without a currency code (minor, off-brand, both servers)

- **Steps:** open Loans, Income, Calendar or Loan summary.
- **Expected:** the brand skill says money is always shown with its currency.
- **Actual:** amounts show as "$940.50". The Dashboard and the Loans & Income report show "$940.50 USD". Some of these pages name the currency once in a heading.
- **Screenshots:** `desk-loans-light-en-desktop.png`, `web-loans-light-en-desktop.png`

## One observation I did not reproduce

On the desktop build I chose Light, signed out and signed in with a fresh email. A 1280px capture of the workspace screen taken right away was dark (`desk-workspace-light-en-desktop.png`, despite its name). Later captures of the same screen were light (`desk-workspace-light-en-desktop-2.png`). I don't know the cause and did not retry the sequence.

## What I checked

| Area                            | Light                                                    | Dark                                                                                                     |
| ------------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Desktop build, workspace screen | English 1280 and 360, Spanish 1280                       | English 1280, Spanish 360                                                                                |
| Desktop build, Personal         | All pages: English 1280, Spanish 360                     | Dashboard (Spanish 1280, English 360), Loans (English 360), Loans & Income report (English 1280 and 360) |
| Desktop build, Small Business   | All pages: English 360                                   | All pages: Spanish 1280; Business settings also Spanish 360                                              |
| Web, workspace screen           | English 360, Spanish 1280                                | English 360                                                                                              |
| Web, Personal                   | All pages: English 1280; Dashboard and Settings also 360 | Spanish 360: Dashboard, Loans, Loan summary                                                              |

## Not checked

- **Dark theme:** Personal Income, Calendar, Money Mastery, Settings and Loan summary on the desktop build.
- **Small Business:** light theme at 1280.
- **Table scrolling:** I scrolled to the row actions by automated hover, not with a scrollbar, mouse wheel or touch. I did not click the actions.
- **Print:** emulation only, mostly at 360px. At that width the Loans & Income report tables break words mid-word (`desk-reports-income-print-es.png`). I did not check it at paper width or compare it with the web.
- **Desktop shell:** Electron, its print dialog and its window limits were outside this check.

## Notes on the screenshots

- The `desk-sb-*-light-es-360.png` files are mislabeled. The workspace selection failed on that attempt, so they show Personal pages. The Small Business evidence is in `desk-sb-*-light-en-360.png` and `desk-sb-*-dark-es-desktop.png`.
- In some full-page captures the sticky header or sidebar sits mid-page or stops short. This looks like a capture effect, and I did not count it as a problem.
