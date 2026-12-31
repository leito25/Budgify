# Windows desktop app (Electron)

An unsigned Windows app that bundles the web build. What differs from the web is in [specs/windows-desktop-app.md](./specs/windows-desktop-app.md). Code is in `desktop/`.

## Set up (Windows)

1. Install Node.js 22.12 or newer and Git.
2. In PowerShell, from the project folder, run `npm ci`.
3. Set the address of the hosted service, for this PowerShell session:

   ```powershell
   $env:BUDGIFY_SERVICE_URL = "https://your-service.onrender.com"
   ```

   It must be an HTTPS origin with no path. It is built into the app and is not a secret. Without it, neither command below builds the app.

## Run

```powershell
npm run desktop:start
```

The first run downloads Electron. This development copy keeps its data in `%APPDATA%\Budgify-dev`, so it never touches the installed app's data. Ctrl+Shift+I opens the developer tools.

## Package

```powershell
npm run desktop:package
```

The installer is `release\Budgify-Setup-<version>.exe`, where the version comes from `package.json`. The first run downloads the packaging tools. If it fails to create symbolic links, turn on Developer Mode in Windows settings and run it again.

## Install

The installer is unsigned, so Windows shows an "unknown publisher" warning. In the SmartScreen dialog, choose **More info**, then **Run anyway**. It installs for the current user, without administrator rights, and adds Budgify to the Start menu.

## Data

Personal records are saved to the account. The installed app keeps the sign-in session, the theme, the window position and any Personal records not yet copied to the account in `%APPDATA%\Budgify`. Upgrading and uninstalling keep it. To delete it, close Budgify and delete that folder.

Do not change the `app://budgify` origin, the `appId` or the data folder: saved data would no longer be found.

## How it works

- The main process serves the built screens from `app://budgify` and forwards only `/api` and `/config.json` to the service, so the API needs no cross-origin access for this app. Redirects are not followed.
- `nodeIntegration` is off, `contextIsolation` and the sandbox are on, and there is no preload script.
- `npm run check` does not build or start the app. Check it by hand with the [checklist](./changes/windows-desktop-app/checklist.md), and for Personal records on the account with [this one](./changes/personal-in-the-cloud/manual-checklist.md).
