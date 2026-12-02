# Intent: Small Business Mode Settings

## Problem

Loans, incomes, and future business documents need the small business's own details (such as its name, address, and billing defaults). Currently, Budgify has nowhere to store this small business information.

## Proposed outcome

A **Settings** page, opened from the menu under the user's initials, holds the small business's details:

- Company name, address, email, and phone
- Tax rate, tax label, payment terms, and quote/invoice number prefixes
- A read-only list of the people attached to that small business

The Settings item appears in the user menu only while the Small Business workspace is active; Personal does not show it. Anyone on the team can update these settings. The page displays who last changed them and when, and the system keeps an audit log (history) of changes made by users so the business has a detailed record of modifications.

## Constraints

- There is one set of settings for the whole team, stored in the database (not in `.env`).
- Tax rate is a number from `0` to `100` (percentage).
- Payment terms are a whole number of days from `0` to `365`.
- Number prefixes are `1` to `10` characters, using only ASCII letters (`A-Z`, `a-z`), digits (`0-9`), and hyphens (`-`), and are preserved exactly as typed.
- The quote and invoice prefixes must differ (case-insensitive), and neither can start with the other, so a quote and an invoice can never share a number.
- Every save requires the small business name, tax rate, payment terms, and both prefixes. The address, email, phone, and tax label may be blank.
- The address is a single multi-line free-text field.
- A new database starts with settings pre-filled for a fictional small business that fits the sample data.
- Both the backend API and the frontend page validate every value.
- Every unit test (existing and new) runs in under a second locally, because CI runs on a much slower machine.
- No new dependencies unless the implementation plan makes a clear case for one.

## Decisions

- **Existing databases:** The team's existing Supabase database and local database copies do not receive the fictional company defaults, so a made-up name can never end up on real invoices. Until someone saves a company name, the page prompts for one and shows no prior editor.
- **Clearing data:** The repository has no `seed` or `empty` commands. Only a brand new database gets the fictional company, and clearing loans and income (including the steps in `docs/Status.md` for Supabase) leaves the settings intact, as they represent business configuration rather than transactional records.

- **User list:** The list shows the people who have signed in to the shared workspace, by name or by email when they have no name. The backend records each signed-in person the first time they use the API. The list is read-only; people are still added in Supabase's dashboard, and no secret service key is introduced.
- **Audit log:** Each save records who made it, when, and every changed field with its old and new value, in the database. This change has no screen for browsing the log; the Settings page shows only who last changed the settings and when.

## Not in this change

- A screen for browsing the audit log.
- Adding or removing people from the app.
- Rendering the settings on documents (quotes and invoices come later).
- A next-number counter for quotes and invoices (comes with document generation).
- Company logo uploads.
- Personal preferences (theme settings stay where they are).

## Success criteria

1. `npm run check` passes.
2. Settings can be edited and saved, and every signed-in team member sees the same values.
3. Out-of-range values (e.g., a tax rate of `150%` or payment terms of `400` days) and clashing prefixes (e.g., `INV-` and `inv-`, or `INV` and `INV-`) are rejected with a clear error message on both the UI and the API.
4. The page displays who last changed the settings and when, and an audit trail of changes is recorded.
5. An existing database starts with blank company details and safe defaults, prompting for the company name until one is saved.
