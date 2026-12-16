#!/usr/bin/env bash
set -euo pipefail

# Builds and exports an iOS .ipa into mobile-builds/ios/ once full Xcode.app is installed.
if ! xcodebuild -version >/dev/null 2>&1; then
  echo "ERROR: Full Xcode.app is required to compile an iOS .ipa."
  echo "Install Xcode from the Mac App Store, then run:"
  echo "  sudo xcode-select -s /Applications/Xcode.app/Contents/Developer"
  exit 1
fi

ROOT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
IOS_DIR="$ROOT_DIR/frontend/ios/App"
OUT_DIR="$ROOT_DIR/mobile-builds/ios"
ARCHIVE_PATH="$OUT_DIR/BugBusterLab.xcarchive"

cd "$ROOT_DIR/frontend"
npm run build:mobile

xcodebuild \
  -project "$IOS_DIR/App.xcodeproj" \
  -scheme App \
  -configuration Release \
  -sdk iphoneos \
  -archivePath "$ARCHIVE_PATH" \
  archive

echo "Archive created at: $ARCHIVE_PATH"
echo "Open Xcode -> Window -> Organizer to export your signed TestFlight/Ad-Hoc .ipa into $OUT_DIR."
