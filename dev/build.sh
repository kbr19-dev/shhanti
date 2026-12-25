#!/usr/bin/env bash
# Builds the two zips, next to the source folder:
#   <name>.zip       the released version: test switch off, no dev/ folder or SCRIPTS.md
#   <name>-test.zip  a development build: the hidden test switch on (unzips to shhanti-test/,
#                    named "Shhanti (test build)", so it installs beside the release with its own data)
# Usage: bash dev/build.sh [name]   (default name: shhanti)
set -euo pipefail
SRC="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$(dirname "$SRC")"
NAME="${1:-shhanti}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

grep -q "TEST_SWITCH = false;" "$SRC/js/config.js" || { echo "js/config.js must have TEST_SWITCH = false;" >&2; exit 1; }

# Leaves only the extension: no git files, no zips kept in the repository, and no docs/ (the GitHub
# page's screenshots and videos).
# In the GitHub layout, README.md is the repository's front page and docs/GUIDE.md is the user
# guide, so the zip gets the guide as its README.
tidy() {
  if [ -f "$1/docs/GUIDE.md" ]; then cp "$1/docs/GUIDE.md" "$1/README.md"; fi
  rm -rf "$1/.git" "$1/.github" "$1/.gitignore" "$1/.gitattributes" "$1/docs" "$1/reports" "$1/research_notes" "$1/logs" "$1/.claude"
  rm -f "$1"/*.zip
  find "$1" -name .DS_Store -delete
}

# Released version
mkdir -p "$TMP/release"
cp -R "$SRC" "$TMP/release/shhanti"
tidy "$TMP/release/shhanti"
rm -rf "$TMP/release/shhanti/dev" "$TMP/release/shhanti/SCRIPTS.md"
rm -f "$OUT/$NAME.zip"
(cd "$TMP/release" && zip -qr -9 "$OUT/$NAME.zip" shhanti)

# Test build
mkdir -p "$TMP/test"
cp -R "$SRC" "$TMP/test/shhanti-test"
T="$TMP/test/shhanti-test"
tidy "$T"
rm -rf "$T/dev/video"   # the promo-video tools and their cache are not part of the extension
sed -i.bak 's/TEST_SWITCH = false;/TEST_SWITCH = true;/' "$T/js/config.js"
sed -i.bak 's/"name": "Shhanti – Noise-Aware Meditation"/"name": "Shhanti (test build)"/' "$T/manifest.json"
rm -f "$T/js/config.js.bak" "$T/manifest.json.bak"
grep -q "TEST_SWITCH = true;" "$T/js/config.js"
grep -q '"Shhanti (test build)"' "$T/manifest.json"
rm -f "$OUT/$NAME-test.zip"
(cd "$TMP/test" && zip -qr -9 "$OUT/$NAME-test.zip" shhanti-test)

ls -la "$OUT/$NAME.zip" "$OUT/$NAME-test.zip"
