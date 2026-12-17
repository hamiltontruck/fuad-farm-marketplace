#!/usr/bin/env bash
set -euo pipefail
mkdir -p verification
adb shell settings put secure show_ime_with_hard_keyboard 1
adb shell settings put global private_dns_mode off
adb shell wm size 720x1280
adb shell wm density 320
adb shell settings put system font_scale 1.15
set +e
(cd android && ./gradlew :app:connectedDebugAndroidTest -Pandroid.injected.androidTest.leaveApksInstalledAfterRun=true --no-daemon --stacktrace)
native_status=$?
set -e
adb pull /sdcard/Android/data/com.fuad.esmart/files/native-proof verification/
exit "$native_status"
