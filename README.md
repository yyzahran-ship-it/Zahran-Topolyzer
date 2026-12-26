# Zahran Refractive Suite for Android

Needs Android 8.0 or later. Decision support under validation, not a diagnosis.

## Build with Android Studio

1. Unzip this folder, then choose File > Open in Android Studio and select it.
2. Wait for the sync to finish. If it asks for Android SDK 36, accept.
3. Connect the phone with USB debugging on and press Run. For an installable file, run `./gradlew assembleRelease`; the APK is in `app/build/outputs/apk/release/`.

## Build with GitHub, no Android Studio

The "Build APK" action runs on each push. Open the finished run and download `ZahranRefractiveSuite-APK`.

## How it works

- `app/src/main/assets/www` holds the suite. `engine.js` is the same file as in the web version.
- `android.js` connects the suite to the phone: saved cases, PDF and CSV files, and page reading.
- Reading a page needs a Claude API key from platform.claude.com. The page image goes to Anthropic and the API account is charged. Everything else works offline.
- The API key is encrypted on the phone. Cases stay on the phone and are not backed up. Uninstalling deletes both.
- Signing: without your own key, each GitHub build is signed with a new temporary key, so a later build installs only after uninstalling the old one, which deletes its cases. To avoid this, store your key file as the repository secret `ZRS_KEYSTORE_B64` (base64). Never commit the key.
