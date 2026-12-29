#!/usr/bin/env bash
# Runs the Android UI test on the connected emulator, and brings its screenshots back.
# Then opens the release build once, to show that it starts too.
set -euo pipefail
APP=io.github.abhishek764.ostraka
mkdir -p screenshots
# A slow emulator complains about its own home screen, on top of the app.
adb shell settings put global hide_error_dialogs 1
adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS || true
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb install -r android/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
adb shell am instrument -w "$APP.test/androidx.test.runner.AndroidJUnitRunner" | tee instrument.log || true
adb logcat -d > logcat.txt
adb pull "/sdcard/Android/data/$APP/files/shots" screenshots/ || true
grep -q '^OK (' instrument.log

adb uninstall "$APP"
adb install release.apk
adb logcat -c
adb shell am start -W -n "$APP/.MainActivity"
sleep 8
adb exec-out screencap -p > screenshots/release.png
adb logcat -d > logcat-release.txt
adb shell pidof "$APP"
