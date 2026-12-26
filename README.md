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
- `android.js` connects the suite to the phone: text recognition, saved cases, PDF and CSV files.
- The app has no internet permission. Nothing can leave the phone except files you save or share yourself.
- `reader.js` reads page photos. Google's ML Kit text recognition, built into the app, finds the words; the reader takes the number beside each printed label, two or three times, and fills in a value only when two readings agree and none contradicts them. The PDF is made straight after reading and says that it is not yet checked, with pictures of the printed values at the end. RMS/A and wavefront pages are typed.
- Cases stay on the phone and are not backed up. Uninstalling deletes them.
- Signing: without your own key, each GitHub build is signed with a new temporary key, so a later build installs only after uninstalling the old one, which deletes its cases. To avoid this, store your key file as the repository secret `ZRS_KEYSTORE_B64` (base64). Never commit the key.
