#!/usr/bin/env bash
# Baut die Webseite in dist/: Testversion unter /test/ aus dem aktuellen Stand, Betrieb unter / aus der neusten Version (Tag v1.2.3).
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf dist; mkdir -p dist/test
setzen() {   # Ordner, Umgebung, Version
  sed -i -e "s/^window.UMGEBUNG = .*/window.UMGEBUNG = '$2';/" -e "s/^window.VERSION = .*/window.VERSION = '$3';/" "$1/konfig.js"
  [ ! -f "$1/sw.js" ] || { sed -i "s/^const VERSION = .*/const VERSION = '$3';/" "$1/sw.js"; grep -q "^const VERSION = '$3';" "$1/sw.js"; }
  grep -q "^window.UMGEBUNG = '$2';" "$1/konfig.js" && grep -q "^window.VERSION = '$3';" "$1/konfig.js"
}
cp -r app/. dist/test/
setzen dist/test test "Test $(git rev-parse --short HEAD)"
tag=$(git tag --list 'v[0-9]*.[0-9]*.[0-9]*' --sort=-v:refname | head -1)
if [ -n "$tag" ]; then
  git archive "$tag" app | tar -x -C dist --strip-components=1
  setzen dist betrieb "${tag#v}"
else
  printf '<!doctype html><html lang="de-CH"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Trainer-App</title><p>Die Trainer-App ist noch im Aufbau.</p></html>\n' > dist/index.html
fi
echo "gebaut: Test$([ -n "$tag" ] && echo " und Betrieb $tag")"
