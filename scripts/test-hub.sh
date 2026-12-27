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

check() { node scripts/manifest-edit.mjs check; }
check
mkdir slides/extra
cp src/index.html slides/extra/index.html
check 2>&1 | grep 'Unregistered deck: extra'
if node scripts/manifest-edit.mjs add "{\"id\":\"extra\",\"path\":\"slides/$id/index.html\"}" 2>/dev/null; then exit 1; fi
cmp valid manifest.json
node -e "const m=require('./manifest.json');m.decks[0].path='slides/extra/index.html';console.log(JSON.stringify(m))" > invalid
cp invalid manifest.json
if check 2>/dev/null; then exit 1; fi
cp valid manifest.json
mv "slides/$id" saved
if check 2>/dev/null; then exit 1; fi
bash scripts/remove-slide.sh "$id"
node -e "require('node:assert').equal(require('./manifest.json').decks.length, 0)"
cmp saved/index.html src/index.html

# A live owner or an unidentifiable legacy lock must never be displaced.
mkdir manifest.json.lock
if check 2>/dev/null; then exit 1; fi
marker=manifest.json.lock/$$-00000000-0000-0000-0000-000000000001
node -p "require('node:os').hostname()" | tr -d '\n' > "$marker"
if check 2>/dev/null; then exit 1; fi
test -f "$marker"
node -e "process.exit(0)" &
dead=$!
wait "$dead"
mv "$marker" "manifest.json.lock/$dead-00000000-0000-0000-0000-000000000002"
check
test ! -e manifest.json.lock
