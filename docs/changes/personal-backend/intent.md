# Intent: Personal Backend & Settings

## Problem

Personal mode users need their own isolated account and data in Supabase—including a login page, personal profile settings, and a record of their historical changes—rather than sharing a team workspace.

## Proposed outcome

- **Authentication & Isolation:** A login page backed by Supabase Auth so each personal user accesses only their own isolated data.
- **Personal Settings Page:** Opened from the menu under the user's initials, storing the user's own details: name, address, email, and phone.
- **Change History:** A record of historical changes made by the user (per save, with the fields that changed), showing when settings were last updated.

## Constraints

- Each personal user has their own isolated set of settings stored in the database (not in `.env`), enforced per user (e.g., via Supabase Auth / Row Level Security).
- Every save requires the user's name. Address, email, and phone may be blank.
- The address is a single multi-line free-text field.
- A new local/seeded database starts with settings pre-filled for a fictional personal user that fits the sample data.
- Both the backend API and the frontend page validate every value.
- Every unit test (existing and new) runs in under a second locally, because CI runs on a much slower machine.
- No new dependencies unless the implementation plan makes a clear case for one.

## Decisions

- **Database architecture:** Personal user data is stored in Supabase just like Small Business mode, but scoped strictly to a single authenticated user rather than a shared team.
- **Scope of stored data:** Only the personal settings and their change history move to Supabase. Personal loans, income, payments and Financial Quest progress stay local to the browser, as `docs/spec.md` describes. No migration of local data.
- **Login page:** The existing Supabase sign-in screen is reused; this change adds no new login page, sign-up or password reset.
- **Change history:** Each save writes one history entry with its time and the fields that changed (old and new value), kept per user. The page lists entries newest first and shows the last-updated time. A save that changes nothing writes no entry.
- **Email field:** The settings email is a contact email, separate from the sign-in email. It may differ or be blank, and changing it does not change the Supabase login.
- **Existing databases:** Existing personal accounts without saved profile details start with blank settings and prompt the user for their name until saved.
- **Seed and empty:** `npm run seed` restores the fictional personal user's settings. `npm run empty` (and the steps in `docs/STATUS.md` for clearing sample data in Supabase) leave user settings intact.

## Not in this change

- Small business billing fields (tax rates, payment terms, quote/invoice prefixes).
- Using settings on generated documents.
- Avatar or logo uploads.
- Personal preferences (theme settings stay where they are).

## Success criteria

1. `npm run check` passes.
2. A personal user can sign in via the existing login page and view/edit their own settings.
3. Users cannot view or modify another personal user's settings or data.
4. Invalid inputs are rejected with a clear error message on both the UI and the API.
5. The page shows when the user last updated their settings and lists past changes with the fields changed, newest first.
6. An existing account without saved settings starts blank and prompts for the user's name until one is saved.
