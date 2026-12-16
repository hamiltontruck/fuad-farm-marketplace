# FUAD ESMART Android

Capacitor 8.7.1 Android app for the **current Sites marketplace**, not the separate PR23 QA application.

- App: `com.fuad.esmart`, FUAD ESMART 1.0.0 (1), Android 8+ / target SDK36.
- Origin: https://fuad-farm-marketplace.adilabdu52.chatgpt.site
- Inspected Sites source: version45, commit `4a8a5f2639550cc166b43ddb0be266bd03b586f7`.
- Current marketplace backend in that source: `voebwdpwwibghfydgawa.supabase.co`.
- PR23 and its `wyoqgdgzrcgfhsdektxi` database are outside this repository. No migrations or database writes are performed by packaging.

The marketplace uses server rendering and server routes, so the native app loads its HTTPS origin. Internet is required. New published marketplace content appears without reinstalling the Android app. The included offline screen provides a retry action. Account and listing data use the existing site's own session and policies. Only INTERNET permission is requested; no background location, contacts or storage permission.

The supplied globe/chart/cart icon is used for launcher and adaptive icons. Capacitor SystemBars owns system and keyboard insets once. Android layout adaptation preserves zoom, uses dynamic viewport sizes, makes dialogs scroll, and hides bottom tabs while typing. Native Back closes supported dialogs, navigates browser history, then backgrounds the app at its root.

## Build

Node24, Java21, SDK36, buildtools36.0.0, ImageMagick:

```
npm ci
npm run sync
cd android
./gradlew testDebugUnitTest lintDebug assembleDebug assembleRelease
```

The release APK is unsigned until the operator signs it with the persistent private FUAD key. CI debug certificates are temporary: never distribute their APK as the final update. Keep signing material outside Git and preserve the same certificate and application ID for updates. No production keystore or store identity is claimed.

CI tests the real marketplace anonymously; it does not submit orders, sign up accounts, or change listings. APK and screen evidence are uploaded separately.
