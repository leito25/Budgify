# Small Business settings

This area covers the Small Business settings page: the business's own details and billing defaults, who last changed them, and the record of changes. The rest of the product is in [spec.md](../spec.md). Sign-in and the user menu are in [sign-in-and-sharing.md](./sign-in-and-sharing.md).

## Purpose

Loans, income entries and future business documents need the small business's own details. The settings page is the one place the team keeps them. The company name appears on the [Loans & Income report](./loans-and-income-report.md). The other settings do not yet appear on any document.

## Opening the page

- **Business settings** is an item in the user menu under the person's initials, after the person's own **Settings** item. It appears only while the Small Business workspace is active. The Personal workspace does not show it. The page's address is `#business-settings`.
- Opening `#business-settings` in a Personal session goes to the Personal Dashboard and does not change the workspace.
- The page needs an internet connection, like the rest of Small Business.

## Fields

| Field          | Required | Rule                                                   |
| -------------- | -------- | ------------------------------------------------------ |
| Company name   | Yes      | Not blank. Up to 120 characters.                       |
| Address        | No       | One multi-line free-text field, up to 500 characters.  |
| Email          | No       | Up to 254 characters.                                  |
| Phone          | No       | Up to 40 characters.                                   |
| Tax rate       | Yes      | A number from `0` to `100`, shown as a percentage.     |
| Tax label      | No       | Free text up to 20 characters, such as "IVA" or "VAT". |
| Payment terms  | Yes      | A whole number of days from `0` to `365`.              |
| Quote prefix   | Yes      | `1` to `10` characters.                                |
| Invoice prefix | Yes      | `1` to `10` characters.                                |

- Prefixes use only ASCII letters (`A-Z`, `a-z`), digits (`0-9`) and hyphens (`-`). They are kept exactly as typed, so `Inv-` stays `Inv-`.
- The quote and invoice prefixes must differ when letter case is ignored, and neither may start with the other, so a quote and an invoice can never share a number. `INV-` and `inv-` clash, and so do `INV` and `INV-`.
- Blank optional fields are saved as blank.

## Validation

- The page and the API both check every value. The API does not rely on the page.
- A value that breaks a rule is not saved. Each message sits next to its field, says in plain words what is wrong and what is allowed (for example, "Tax rate must be a number from 0 to 100"), and is written in text, not shown by color alone. Messages are available in English and Spanish.
- A rejected save leaves the stored settings unchanged and keeps what the person typed in the form.
- The API refuses an invalid request with an error that names each field at fault.

## Sharing and editing

- There is one set of settings for the whole team. It is stored in the database, not in `.env`.
- Everyone who signs in can read and change it. There are no roles.
- Changes show for other people the next time they load the page. There is no live update. If two people save at once, the last save wins, as for loans and income.
- A failed save is reported, never shown as saved.

## Last changed

- The page shows who last changed the settings and when. A person is shown by name, or by email when they have no name.
- The backend takes the person and the time from the sign-in and the server clock. They cannot be edited.

## People

- The page lists the people attached to the business, read-only. A person is listed by name, or by email when they have no name.
- The list holds the people who have signed in to the shared workspace. The backend records a person the first time they use the API. Someone who has been added in Supabase's dashboard but has not signed in yet is not listed.
- People are still added and removed in Supabase's dashboard. The app has no screen for it and holds no secret service key.

## Change record

- Each save that changes at least one value records who made it, when, and every changed field with its old and new value, in the database. A save that changes nothing records nothing.
- Records are only added. The app cannot edit or delete them.
- The app has no screen for browsing the record. The page shows only the last change.

## Starting state

- A new database starts with settings for a fictional small business that fits the sample data. Its last editor is the sample person with a made-up `.ng` email.
- An existing database, including the team's Supabase database and local copies, does not get the fictional company. Its company details are blank, with these defaults: tax rate `0`, payment terms `30` days, quote prefix `QUO-` and invoice prefix `INV-`. Until someone saves a company name, the page asks for one and shows no last editor.
- Only a brand new database gets the fictional company. Clearing loans and income, including the steps in `Status.md` for clearing sample data in Supabase, leaves the settings, the people list and the change record as they are, because they are business configuration, not transactional records. The `seed` and `empty` commands leave them alone too.

## Design

- The page uses the same panels as the rest of the app: rounded, no outline, in the current theme's surface colors, with Instrument Sans for labels and text and JetBrains Mono for the tax rate, payment terms and prefixes.
- Fields are grouped under short headings: Company, Billing defaults, People. Labels are short and in plain business English, with no exclamation marks.
- One Sea Green **Save** button with Midnight text saves the form. The last-changed line sits beside or under it in muted ink.
- Error messages use Raspberry with an icon and text, and meet the 4.5:1 contrast ratio in both light and dark modes.
- Every field has a visible label and is reachable and operable by keyboard. On a phone the form is one column.

## Not in this area

Showing the settings on quotes and invoices, a next-number counter for quotes and invoices, company logo uploads, personal preferences such as the theme, a screen for browsing the change record, and adding or removing people in the app.
