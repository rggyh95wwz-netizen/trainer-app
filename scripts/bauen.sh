#!/usr/bin/env bash
# Baut die Webseite in dist/: Testversion unter /test/ aus dem aktuellen Stand, Betrieb unter / aus der neusten Version (Tag v1.2.3).
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf dist; mkdir -p dist/test
setzen() {   # Ordner, Umgebung, Version, Stand in Git
  sed -i -e "s/^window.UMGEBUNG = .*/window.UMGEBUNG = '$2';/" -e "s/^window.VERSION = .*/window.VERSION = '$3';/" \
    -e "s/^window.STAND = .*/window.STAND = '$(git log -1 --format=%cI "$4")';/" \
    -e "s/^window.BETRIEB_VERSION = .*/window.BETRIEB_VERSION = '${tag#v}';/" -e "s/^window.IM_BETRIEB = .*/window.IM_BETRIEB = ${pr:-0};/" "$1/konfig.js"
  [ ! -f "$1/sw.js" ] || { sed -i "s/^const VERSION = .*/const VERSION = '$3';/" "$1/sw.js"; grep -q "^const VERSION = '$3';" "$1/sw.js"; }
  grep -q "^window.UMGEBUNG = '$2';" "$1/konfig.js" && grep -q "^window.VERSION = '$3';" "$1/konfig.js"
}
tag=$(git tag --list 'v[0-9]*.[0-9]*.[0-9]*' --sort=-v:refname | head -1)
pr=$([ -z "$tag" ] || git log -1 --format=%s "$tag" | sed -nE 's/.*\(#([0-9]+)\)$/\1/p')
cp -r app/. dist/test/
setzen dist/test test "Test $(git rev-parse --short HEAD) $tag" HEAD   # mit Tag, damit auch eine neue Version im Betrieb hier ankommt
if [ -n "$tag" ]; then
  git archive "$tag" app | tar -x -C dist --strip-components=1
  setzen dist betrieb "${tag#v}" "$tag"
else
  printf '<!doctype html><html lang="de-CH"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Trainer-App</title><p>Die Trainer-App ist noch im Aufbau.</p></html>\n' > dist/index.html
fi
echo "gebaut: Test$([ -n "$tag" ] && echo " und Betrieb $tag")"
