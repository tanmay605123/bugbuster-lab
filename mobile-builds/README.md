# BugBuster Lab — Mobile Builds

Folder: `/Users/tanmaychawda/bugbuster-lab/mobile-builds`

## 1. Android (`android/BugBuster-Lab-v2.0.0.apk`) — Ready to Install
- **File:** `/Users/tanmaychawda/bugbuster-lab/mobile-builds/android/BugBuster-Lab-v2.0.0.apk` (3.5 MB)
- **Hosted Download:** `https://bugbuster-lab.vercel.app/downloads/BugBuster-Lab-latest.apk`
- **Package ID:** `com.bugbusterlab.app` (`versionCode 2`, `versionName "2.0.0"`, `minSdk 26`, `targetSdk 37`)
- **Signing:** Signed with the exact same `bugbuster-release.keystore` (`SHA-256: 45b83d3dd13cada7eba132090b4369601eb14b59047409abc717338e50c4357d`) so existing `v1.0.0` users can update in-place without uninstalling.
- **In-App Auto-Updater (`v2.0.0+`):** Checks `GET https://bugbuster-lab.vercel.app/api/app/version` on every launch/resume, displays an in-app **Update Application** modal, downloads the APK with live progress, and launches the native Android installer (`AppUpdaterPlugin`).

### How to install / update on your Android phone
1. Download `https://bugbuster-lab.vercel.app/downloads/BugBuster-Lab-latest.apk` (or copy `mobile-builds/android/BugBuster-Lab-v2.0.0.apk` to your phone) and tap it to **Update** over `v1.0.0`, **OR**
2. Connect via USB with USB Debugging enabled and run:
   ```bash
   /Users/tanmaychawda/Library/Android/sdk/platform-tools/adb install -r /Users/tanmaychawda/bugbuster-lab/mobile-builds/android/BugBuster-Lab-v2.0.0.apk
   ```

---

## 2. iOS (`ios/`) — Requires Full Xcode.app
- `frontend/ios/` has been synced with `v2.0.0` (`CURRENT_PROJECT_VERSION = 2`, `MARKETING_VERSION = 2.0.0`) and includes `AppUpdateModal` ("Open Live Updated App Now").
- Build an `.ipa` once full Xcode.app is installed using `./mobile-builds/ios/build-ios-ipa.sh`, or install via Safari **Share → Add to Home Screen** at `https://bugbuster-lab.vercel.app`.
