#!/usr/bin/env bash
# Builds the release files from extension/:
#   docs/speak-pad.zip     the download for hand installs (the install page's Download button)
#   docs/speak-pad.crx     the signed package school IT installs from
#   docs/updates.xml       tells managed Chrome which version is current
#
# Usage:  ./build.sh /path/to/speak-pad-signing-key.pem
# Raise "version" in extension/manifest.json first, or Chrome won't pick up the update.
# On a Mac, run:  CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" ./build.sh key.pem
set -euo pipefail
KEY="${1:?Usage: ./build.sh /path/to/speak-pad-signing-key.pem}"
CHROME="${CHROME:-google-chrome}"
ID="kfbllbioaakkpoigjpfjiddopjhjcngi"
VERSION=$(python3 -c 'import json; print(json.load(open("extension/manifest.json"))["version"])')

rm -rf dist && mkdir -p dist
(cd extension && zip -rq -X ../dist/speak-pad.zip . -x '.*')
cp dist/speak-pad.zip docs/speak-pad.zip

TMP=$(mktemp -d)
cp -r extension "$TMP/speak-pad"
"$CHROME" --headless=new --no-sandbox --disable-gpu \
  --pack-extension="$TMP/speak-pad" --pack-extension-key="$KEY" >/dev/null 2>&1 || true
[ -f "$TMP/speak-pad.crx" ] || { echo "Chrome didn't produce a .crx. Check the CHROME path and the key."; exit 1; }
mv "$TMP/speak-pad.crx" docs/speak-pad.crx
rm -rf "$TMP"

cat > docs/updates.xml <<XML
<?xml version='1.0' encoding='UTF-8'?>
<gupdate xmlns='http://www.google.com/update2/response' protocol='2.0'>
  <app appid='$ID'>
    <updatecheck codebase='https://fletchers16.github.io/speak-pad/speak-pad.crx' version='$VERSION' />
  </app>
</gupdate>
XML

echo "Built version $VERSION:"
echo "  docs/speak-pad.zip, docs/speak-pad.crx, docs/updates.xml -> commit and push"
