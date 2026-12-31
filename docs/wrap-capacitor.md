# Android app

Budgify's Android app is a test build made with [Capacitor](https://capacitorjs.com/) 9. It bundles the web build and uses the hosted service for sign-in and Small Business. Behavior is in [specs/android-app.md](specs/android-app.md). There is no iOS app.

## Set up (Windows)

1. Install [Node.js](https://nodejs.org/) 24 or newer. The web app still works on Node 22; only the Android command line needs 24.
2. Install [Android Studio](https://developer.android.com/studio). Its setup wizard installs the Android SDK. In **SDK Manager**, install the platform for API 37 (`compileSdkVersion` in `android/variables.gradle`).
3. Install JDK 21. Gradle asks for that version, and the newer one in recent Android Studio versions (such as 25) fails. Set the environment variables, adjusting the paths, then open a new terminal:

```powershell
setx JAVA_HOME "C:\Program Files\Android\openjdk\jdk-21.0.8"
setx ANDROID_HOME "$env:LOCALAPPDATA\Android\Sdk"
```

4. Run `npm ci`.

## Build

Give the hosted service's HTTPS address. The build stops if it is missing or not HTTPS.

```powershell
$env:BUDGIFY_SERVICE_URL = "https://your-service.onrender.com"
npm run android:build
```

On macOS or Linux: `BUDGIFY_SERVICE_URL=https://your-service.onrender.com npm run android:build`.

It type-checks, builds the web app in `android` mode, runs `cap sync` and then `gradlew assembleDebug`. The APK is `android/app/build/outputs/apk/debug/app-debug.apk`. The first build downloads Gradle and libraries, so it needs a connection.

The hosted service must run a version that accepts the app's origin (`https://localhost`).

## Install

- **Phone:** turn on Developer options and USB debugging, connect it, then run `& "$env:ANDROID_HOME\platform-tools\adb.exe" install -r android\app\build\outputs\apk\debug\app-debug.apk`. Android 8 or newer is needed.
- **Emulator:** create a device in Android Studio's **Device Manager**, start it and run the same command.

There are no updates: build and install again. Another computer signs debug builds with a different key, so uninstall first, which deletes any records not yet copied to the account.

## Working on it

- `android/` is committed. Copied web files and build output are not.
- After changing Capacitor or a plugin, run `npx cap sync android` and check the permissions in `android/app/build/intermediates/merged_manifests/debug/`. They should be `INTERNET`, `POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED` and `WAKE_LOCK`, plus Android's own `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`.
- The app's own print plugin is `PrintPlugin.java`, registered in `MainActivity.java`.
- Unit tests mock the plugins and need no Android SDK. Check device behavior with the [manual checklist](changes/android-app/manual-checklist.md), and Personal records on the account with [this one](changes/personal-in-the-cloud/manual-checklist.md).

## Limits

- A debug build only: no signed release, store listing or automatic updates.
- Personal records are saved to the account. Records from an earlier version that are not yet copied stay on the phone, are left out of backup and device transfer, and uninstalling deletes them.
- Reminders are scheduled on the phone. Android, and some phone makers in particular, may deliver them late. Only the soonest 400 are scheduled, and Small Business ones can be out of date until the app is opened.
- A sign-out or workspace change made elsewhere reaches reminders at the next opening with a connection.
- Render's free service sleeps when idle, so the first start can take a minute.
- With Android WebView older than version 140, the edges behind the system bars follow the phone's light or dark setting, not Budgify's theme.
- The allowed origin `https://localhost` is shared by other Capacitor apps; the sign-in check on every request is the protection.
