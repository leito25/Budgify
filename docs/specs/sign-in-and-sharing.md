# Sign-in, shared workspace, search and user menu

This area covers how people sign in, how the Small Business workspace is shared, the top-bar search, the user menu, and how the app is hosted. Where the Android app differs is in [android-app.md](./android-app.md). The rest of the product is in [spec.md](../spec.md).

## Sign-in

- Budgify requires sign-in. Signed out, every page shows the sign-in screen and every API route refuses the request.
- Sign-in uses Supabase Auth with an email and password. There is no sign-up page, password reset, Google sign-in or magic link. People are added in Supabase's dashboard.
- The sign-in screen has an email field, a password field and one Sea Green button with Midnight text. A wrong email or password shows a plain message in text, not by color alone. It does not say which of the two was wrong.
- The browser holds only Supabase's publishable key and the session it receives. The backend checks the session token on every request and takes the person from the token, never from the request body or URL.
- The session is restored when the app reopens. Signing out ends it, clears the workspace lock, removes the Android app's scheduled reminders and returns to the sign-in screen. After signing in, the app loads the account's saved choices and opens the Dashboard with them, or shows the workspace screen if there are none (see [workspace-preferences.md](./workspace-preferences.md)).
- Signing in needs an internet connection.
- The [Windows app](./windows-desktop-app.md) signs in the same way. Its session is separate from any browser's and survives closing the app and installing a newer build.
- Everyone who can sign in can do everything. There are no roles or permissions.

## Shared Small Business workspace

- All signed-in people work on one Small Business workspace. Its loans, income entries and payments live in a Postgres database on Supabase and are read and written through the app's own API.
- The Personal workspace's loans, income and payments also use the API, but are private to their owner (see [personal-workspace.md](./personal-workspace.md)). So are the person's settings and their history (see [personal-settings.md](./personal-settings.md)), preferences (see [workspace-preferences.md](./workspace-preferences.md)) and Money Mastery challenge progress (see [financial-quest.md](./financial-quest.md)).
- Changes by one person show for the others the next time the page loads or the data is refreshed. There is no live update. If two people edit the same record, the last save wins.
- Supabase starts with the Small Business sample data. Small Business data saved in a browser is not moved to Supabase. Personal records saved on a device can be copied to the account (see [personal-workspace.md](./personal-workspace.md#records-saved-on-a-device)).

- The business settings are one shared record for the whole team, described in [small-business-settings.md](./small-business-settings.md).
- The backend records each person the first time they use the API, so the settings page can list the people attached to the business.

## Who added it

- Each loan, income entry and payment records who added it and who last changed it, and when.
- A payment also records who settled it.
- Ledgers and loan and payment details show who added each record and, when it differs, who changed it last. A person is shown by name, or by email when they have no name.
- The backend sets these fields from the signed-in person. They cannot be edited.
- Sample records show a sample person with a made-up `.ng` email.

## Search

- A search box in the top bar finds loans and income entries in the active workspace. It matches part of a name, ignoring case, so "pan" finds "Panadería Ruiz".
- Results name the kind of record and open it in its ledger.
- The search runs on the server and behaves the same on SQLite (tests) and Postgres. In Personal it finds only the person's own records.
- The ledgers keep their own search and sort boxes.

## User menu

- The top bar shows the person's initials in a Sea Green circle with Midnight text. Initials come from the name saved in Settings, or from their sign-in email when no name is saved.
- Selecting it opens a menu panel with rounded corners and no outline, in the current theme's surface colors. It holds:
  - **Settings:** opens the Settings page, described in [personal-settings.md](./personal-settings.md).
  - **Theme:** Light, Dark or System. System follows the device's setting and changes with it while the app is open.
  - **Business settings:** opens the Small Business settings page. Shown only while the Small Business workspace is active. See [small-business-settings.md](./small-business-settings.md).
  - **Sign out.**
- The theme choice is remembered in the browser (or the Windows app), across reloads and sign-ins. Light is the default.
- The menu is keyboard-operable: it opens with Enter or Space, closes with Escape, and returns focus to the initials.
- The language control and a read-only workspace indicator are in the top bar. The language control and the top bar's currency control save to the account. The workspace is locked for the session and is changed only in **Workspace preferences** on the Settings page (see [workspace-lock.md](./workspace-lock.md)).

## Settings

The app reads these from `.env`, or from the host's environment settings:

- `DATABASE_URL`: the Postgres connection.
- `SUPABASE_URL`: the Supabase project.
- `SUPABASE_PUBLISHABLE_KEY`: the publishable key, which is also given to the browser.

No secret is committed. Without these settings the app does not start in production.

## Hosting

- The app runs on Render's free plan as one web service. FastAPI serves the built frontend and the API, and database migrations run when it starts. It answers at its `onrender.com` address.
- `render.yaml` describes the service. The Supabase settings are entered in Render, not written in the file.
- The same build runs on a developer's computer the way Render runs it, signed in against Supabase.
- On the free plan the service sleeps when idle, so the first request after a pause is slow.
- The [Windows app](./windows-desktop-app.md) has its own copy of the frontend and uses this service's API. It is not hosted.
- The Android app bundles its own screens and calls this service over HTTPS. The service accepts cross-origin requests only from that app's origin, `https://localhost`. See [android-app.md](./android-app.md).

## Verification

- Unit tests and end-to-end tests use their own SQLite databases and a test sign-in that needs no real password. They never contact Supabase, and CI needs no secrets.
- `npm run check` passes with or without the Supabase settings in `.env`.
