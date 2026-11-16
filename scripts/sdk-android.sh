#!/usr/bin/env bash
# Installe le SDK Android nécessaire à la fabrication (plateforme 36, outils 36.0.0 et 35.0.0).
# Usage : ANDROID_HOME=/opt/android-sdk bash scripts/sdk-android.sh
set -euo pipefail
: "${ANDROID_HOME:=/opt/android-sdk}"
VERSION=13114758
if [ ! -x "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" ]; then
  mkdir -p "$ANDROID_HOME/cmdline-tools"
  tmp=$(mktemp -d)
  curl -fsSL -o "$tmp/outils.zip" "https://dl.google.com/android/repository/commandlinetools-linux-${VERSION}_latest.zip"
  unzip -q "$tmp/outils.zip" -d "$tmp"
  rm -rf "$ANDROID_HOME/cmdline-tools/latest"
  mv "$tmp/cmdline-tools" "$ANDROID_HOME/cmdline-tools/latest"
  rm -rf "$tmp"
fi
SDKM="$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager"
yes | "$SDKM" --sdk_root="$ANDROID_HOME" --licenses >/dev/null || true
"$SDKM" --sdk_root="$ANDROID_HOME" "platform-tools" "platforms;android-36" "build-tools;36.0.0" "build-tools;35.0.0"
echo "SDK Android prêt dans $ANDROID_HOME"
