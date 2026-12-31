# Personal settings and change history

This area covers the Settings page, where a signed-in person keeps their own details, and the history of changes to them. The rest of the product is in [spec.md](../spec.md). Sign-in and the user menu are in [sign-in-and-sharing.md](./sign-in-and-sharing.md).

## What is stored

- Each person has one settings record: **name**, **address**, **email** and **phone**.
- The record belongs to the signed-in account. It is stored in Postgres on Supabase, not in `.env` and not in the browser.
- The settings email is a contact email. It is separate from the sign-in email, may differ from it or be blank, and changing it does not change the sign-in.
- The address is one multi-line free-text field.
- Personal loans, income and payments are stored separately, as described in [personal-workspace.md](./personal-workspace.md).

## Settings page

- It opens from the user menu, under the person's initials, with a **Settings** entry. It is reachable from both workspaces, because the settings belong to the account and not to a workspace.
- The page has a **Workspace preferences** section with its own fields and button, described in [workspace-preferences.md](./workspace-preferences.md). In a Personal session on a device with records not yet copied, it has a section for copying them, described in [personal-workspace.md](./personal-workspace.md#the-offer). In the Android app it also has a **Payment reminders** section, described in [android-app.md](./android-app.md). The rest of this file covers the person's own details.
- The details have four labeled fields (Name, Address, Email, Phone) and one Sea Green **Save** button with Midnight text. The address is a multi-line text box. Phone and email are shown in JetBrains Mono.
- Panels are rounded with no outline and follow the light or dark theme.
- Under the fields the page shows **Last updated** with the date and time of the latest save, in the person's local time. Before the first save it says "Not saved yet".
- Below that is the **History** list, described below.
- The page and its messages are available in English and Spanish. Values the person types are kept as entered.
- Saving and viewing need an internet connection. A failed save is reported and the typed values stay on screen.

## Validation

The browser page and the API apply the same rules to every value. The API never relies on the page having checked.

- **Name:** required on every save. Leading and trailing spaces are removed; what remains must be 1 to 100 characters.
- **Address:** may be blank. Up to 300 characters, including line breaks.
- **Email:** may be blank. When given, it must look like an email address (one `@`, text on both sides, a dot in the domain) and be at most 254 characters.
- **Phone:** may be blank. When given, it may contain digits, spaces, `+`, `-`, `(`, `)` and `.`, must contain at least 7 digits and at most 15, and be at most 30 characters.
- An invalid value is refused with a plain message that names the field and the problem, such as "Name is required." The page shows the message next to the field, in text and not by color alone, and moves focus to the first field with an error. The API answers with status 422 and the same field messages.
- Unknown fields in a request are refused.

## Change history

- Every save that changes at least one value adds one history entry. A save that changes nothing adds no entry and does not move **Last updated**.
- An entry records when the save happened and, for each field that changed, the old and the new value. A blank value is shown as "blank".
- The first save of a new record is an entry with every filled field changed from "blank".
- The History list shows entries newest first, with the time and the changed fields. The page loads the latest 50 entries and offers **Show more** for older ones.
- History is kept for as long as the account exists. It cannot be edited or deleted through the app or the API.
- The time is set by the server, not by the browser.
- History entries hold the typed values, so they follow the same privacy rules as the settings themselves.

## Isolation

- A person can read and change only their own settings and history. The backend takes the person from the verified session token on every request, never from the request body or URL. The settings routes have no way to name another person.
- The tables also have Row Level Security turned on, with policies that allow a signed-in person to see only rows with their own id. This protects the data if it is ever reached without the API.
- Another person's record is never visible, including its existence. Requests for it are not possible, and a forged id in a body is ignored.
- Signed out, the settings routes refuse every request, like all other API routes.

## First use and existing accounts

- An account that has no saved settings starts with every field blank. Nothing is created until the person saves.
- While the name is blank, the app shows a notice at the top of every page except Settings itself, "Add your name in Settings", with a link to the Settings page. The notice appears only after the settings have loaded successfully; it never shows while they are loading or if they could not be loaded. The Settings page opens with the Name field focused. The notice does not block other pages. It goes away after a save with a name.
- Initials in the user menu come from the saved name. With no name they come from the sign-in email, as before.
- Small Business "added by" labels keep showing the person's name or email as in [sign-in-and-sharing.md](./sign-in-and-sharing.md); this change does not alter them.

## Sample data

- A new local or seeded database starts with settings and a short history filled in for a fictional person who fits the sample data, with a made-up `.ng` email address, so the page is not empty in demos.
- `npm run seed` restores those sample settings and their history for the sample person only, and puts the Small Business sample records back if none remain. It does not touch the settings of real accounts unless `--email <address>` names an account that has already signed in. Even then, an account that already has settings is refused unless `--force` is added, which replaces its settings and history.
- `npm run empty`, and the steps in `docs/Status.md` for clearing sample data in Supabase, remove loans, income entries and payments and leave all settings and history intact.
- Resetting the Personal workspace does not affect settings.

## Not included

- Small Business billing fields such as tax rates, payment terms, and quote or invoice prefixes.
- Using the settings on generated documents, reports or exports.
- Avatar or logo uploads.
- Workspace type, display currency and language in the settings record or its history. They are a separate record, described in [workspace-preferences.md](./workspace-preferences.md).
- Changing the sign-in email or password.
- Deleting the account or its history.
