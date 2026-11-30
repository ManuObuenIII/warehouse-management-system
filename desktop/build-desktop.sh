#!/bin/sh
# Builds the Windows installer. Run from the wms folder: sh desktop/build-desktop.sh
# Needs Node.js 20+. Output goes to desktop/dist/.
set -e
cd "$(dirname "$0")/.."
sh build.sh
mkdir -p desktop/app && cp index.html desktop/app/index.html && cp pwa/icon-192.png pwa/icon-180.png desktop/app/
cd desktop && npm install && npm run dist:win
# Note for Linux/Mac builds without Wine: electron-builder runs the NSIS installer under Wine to extract
# the uninstaller. If Wine is missing or broken, edit node_modules/app-builder-lib/out/targets/nsis/NsisTarget.js
# and change `if ((0, macosVersion_1.isMacOsCatalina)()) {` to `if (true) {` (uses the built-in JS extractor).
