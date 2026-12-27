#!/usr/bin/env bash
set -euo pipefail
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp -R scripts "$work/"
cd "$work"
git init -q
mkdir src
echo '<html></html>' >src/index.html
echo '{"decks":[]}' >manifest.json
bash scripts/add-slide.sh src Demo '' 2026-12-27
id=2026-12-27-src
cp manifest.json valid
echo '{"decks":[' >manifest.json
cp manifest.json broken
if bash scripts/remove-slide.sh "$id" 2>/dev/null; then exit 1; fi
if bash scripts/add-slide.sh src Demo '' 2026-12-28 2>/dev/null; then exit 1; fi
cmp manifest.json broken
test -f "slides/$id/index.html"
cp valid manifest.json
if bash scripts/remove-slide.sh ../src 2>/dev/null; then exit 1; fi
bash scripts/remove-slide.sh "$id"
test ! -e "slides/$id"
mv .git/slide-history/*/"$id" slides/
cp valid manifest.json
cmp "slides/$id/index.html" src/index.html
