#!/bin/bash
set -euo pipefail
tree_root="$(cd "$(dirname "$0")/.." && pwd)"
tree_sdk=/Library/Developer/CommandLineTools/SDKs/MacOSX15.4.sdk
if [[ ! -d "$tree_sdk" ]]; then tree_sdk="$(xcrun --show-sdk-path)"; fi
mkdir -p "$tree_root/native/macos-status/bin"
clang -fobjc-arc -Wall -Wextra -Werror -O2 -isysroot "$tree_sdk" -mmacosx-version-min=14.2 \
  -framework AppKit -framework CoreAudio -framework CoreGraphics \
  "$tree_root/native/macos-status/main.m" -o "$tree_root/native/macos-status/bin/macos-status"
