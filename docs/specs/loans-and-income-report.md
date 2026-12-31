# Reports and the Loans & Income report

This area covers the Reports page and its two reports. The rest of the product is in [spec.md](../spec.md).

## Reports page

The page holds two reports, chosen with a control at the top. Preview, print and CSV export always act on the chosen report.

- **Loan summary:** a one-page printout with totals and the next five installments, and an amortization CSV with the complete schedule.
- **Loans & Income:** the report described below.

Both are available in Personal and Small Business, and each covers the active workspace only.

## Contents

The header holds the report title, the date, the workspace mode, the currency and the note that amounts are estimates. In Small Business it also holds the company name from [Business settings](./small-business-settings.md), if one is saved. Personal settings (name, address, email, phone) never appear.

- **Summary:** total active debt and its three parts, monthly obligations, recurring income, monthly net balance, debt-to-income and one-time income.
- **Active loans:** every loan that is not paid off, with name, description, status, original principal, remaining principal and next due date.
- **Paid-off loans:** name, description and original principal.
- **Recurring income** and **one-time income:** listed separately, with source, description, date received and amount.

An empty section says there is nothing to show.

## Figures

- Total active debt is remaining principal plus remaining scheduled interest plus estimated late interest on unpaid installments. The three parts are shown separately.
- Monthly obligations are unpaid installments due in the current calendar month plus overdue unpaid installments. They exclude late interest.
- Monthly net balance is recurring income minus monthly obligations. It can be negative.
- Debt-to-income is monthly obligations divided by recurring income. With no recurring income it is an em dash (`—`).
- One-time income is not part of the net balance or debt-to-income.
- Figures are calculated by domain logic in `shared/`, and match the Dashboard for the same data and date.
- Only saved data counts. The report loads the workspace's data, and in Small Business the company name, when it opens. Until they have loaded, or if loading fails, it says so and offers no print or export. Records on a device that have not been copied are not included.

## Currency

- The preview, printout and CSV use the account's display currency and the cached exchange rate. Stored amounts are not changed.
- With no rate, they use the base currency and say that conversion is unavailable.
- Totals are calculated in the base currency and then converted, so converted rows may differ from a total by rounding.

## Preview and print

- The preview is one continuous sheet that grows with the data. Printing, or saving as PDF in the browser, breaks it into pages. App navigation and buttons are not printed. In the [Windows app](./windows-desktop-app.md), printing opens the Windows print dialog.
- The sheet is white with Midnight ink (`#073B4C`) in both Light and Dark modes. The page around it follows the theme.
- Headings and text use Instrument Sans, and amounts, dates and percentages use JetBrains Mono. Sections have no outlines or single-edge borders.
- Loan status is written in words, not shown by color alone. Money is always shown with its currency.
- On a phone the sheet fits the screen width.
- In the Android app, printing opens Android's print dialog, and CSV export, for both reports, opens the share sheet. The content is the same as on the web. See [android-app.md](./android-app.md).

## CSV

- The CSV holds the same header details, summary and four sections as the preview.
- Column headings name the currency of their amounts.
- In the Windows app, both reports' CSV exports open a Save As dialog. Content and file names match the web.

## Text and language

- Labels are in English and Spanish. User-entered text stays as entered.
- Percentages on screen and in print use the language's decimal mark. CSV numbers use a decimal point.\n- On a phone, empty values are left out.\n- Names, descriptions, income sources and the company name are plain text. They are never read as markup, and in the CSV they cannot run as spreadsheet formulas. Calculated amounts, including negative ones, stay numbers.

## Not in this area

Server-side PDF generation, emailing reports, one report combining both workspaces, historical or per-transaction exchange rates, and personal settings on generated documents.
