# BugBuster Lab — Mobile Builds

Folder: `/Users/tanmaychawda/bugbuster-lab/mobile-builds`

## 1. Android (`android/BugBuster-Lab-v1.0.0.apk`) — Ready to Install
- **File:** `/Users/tanmaychawda/bugbuster-lab/mobile-builds/android/BugBuster-Lab-v1.0.0.apk` (3.4 MB)
- **Package ID:** `com.bugbusterlab.app` (`versionName 1.0`, `minSdk 26`, `targetSdk 37`)
- **Signing:** Verified APK Signature Scheme v2 (`apksigner verify` passed)
- **Backend API:** Automatically connects to `https://bugbuster-lab.vercel.app`

### How to install on your Android phone
1. Copy `android/BugBuster-Lab-v1.0.0.apk` to your phone (AirDrop/LocalSend/Google Drive/USB) and tap the `.apk` file in your phone's Files app (allow **"Install unknown apps"** when prompted), **OR**
2. Connect via USB with USB Debugging enabled and run:
   ```bash
   /Users/tanmaychawda/Library/Android/sdk/platform-tools/adb install -r /Users/tanmaychawda/bugbuster-lab/mobile-builds/android/BugBuster-Lab-v1.0.0.apk
   ```

---

## 2. iOS (`ios/`) — Requires Full Xcode.app
- **Why an `.ipa` binary is not pre-built here:** This Mac currently has only Apple Command Line Tools (`/Library/Developer/CommandLineTools`) installed, without `/Applications/Xcode.app` (`xcodebuild` & `iPhoneOS.sdk`). Apple does not permit compiling iOS `.ipa` binaries without full Xcode, and physical iPhones require an Apple Developer / Xcode signing certificate to install `.ipa` files.

### How to install on your iPhone
1. **Native iOS App (via Xcode):**
   - Install **Xcode** from the Mac App Store.
   - Run:
     ```bash
     sudo xcode-select -s /Applications/Xcode.app/Contents/Developer
     cd /Users/tanmaychawda/bugbuster-lab/frontend
     npm run open:ios
     ```
   - In Xcode, select **App -> Signing & Capabilities**, choose your Apple ID / Team, plug in your iPhone via USB, and press **Run (`Cmd + R`)** — or run `./mobile-builds/ios/build-ios-ipa.sh` to generate an `.xcarchive` for TestFlight.
2. **Instant iPhone Install (no Xcode needed):**
   - Open `https://bugbuster-lab.vercel.app` in **Safari** on your iPhone, tap **Share**, and choose **Add to Home Screen**.
