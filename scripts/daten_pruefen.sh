#!/usr/bin/env bash
# Dieses Repo soll öffentlich werden: keine Übungsinhalte, keine Personendaten, keine Schlüssel. Prüft alle Dateien in Git.
set -euo pipefail
cd "$(dirname "$0")/.."
fehler=0
melde() { echo "::error::$1"; fehler=1; }
dateien=$(git ls-files | grep -vE '^app/lib/' || true)
andere=$(git ls-files | grep -vE '\.(html|js|ts|css|svg|webmanifest|sql|sh|md|yml|txt|py)$|^\.gitignore$|^app/lib/[a-z0-9-]+\.woff2$' || true)
[ -z "$andere" ] || melde "Dateityp nicht erlaubt (Bilder, PDF, CSV, JSON gehören ins private Repo): $andere"
suche() { local t; t=$(printf '%s\n' "$dateien" | grep -v '^scripts/daten_pruefen.sh$' | xargs -d '\n' grep -nIE "$1" 2>/dev/null || true); [ -z "$t" ] || melde "$2: $(cut -d: -f1,2 <<<"$t" | tr '\n' ' ')"; }
suche 'sb_secret_[A-Za-z0-9]{8}|eyJ[A-Za-z0-9_-]{20,}\.|-----BEGIN [A-Z ]*PRIVATE KEY|gh[pousr]_[A-Za-z0-9]{20}|postgres(ql)?://[^ ]*:[^ @$]+@[a-z0-9.-]*supabase' 'Geheimer Schlüssel'
suche '[A-Za-z0-9._+-]+@(gmail|outlook|hotmail|bluewin|gmx|icloud|me|yahoo|sunrise|proton)\.' 'Private E-Mail-Adresse'
gross=$(git ls-files -z | xargs -0 du -k | awk '$1 > 400 {print $2}')
[ -z "$gross" ] || melde "Datei zu gross: $gross"
[ $fehler = 0 ] && echo 'Keine Daten im Code gefunden.'
exit $fehler
