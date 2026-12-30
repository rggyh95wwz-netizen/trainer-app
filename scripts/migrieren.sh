#!/usr/bin/env bash
# Spielt neue Schritte aus supabase/migrations ein, jeden genau einmal: DB_URL=postgresql://… scripts/migrieren.sh
# Ein ausgeführter Schritt darf nicht mehr geändert werden. Für Änderungen immer eine neue Datei mit der nächsten Nummer.
set -euo pipefail
: "${DB_URL:?DB_URL fehlt}"
cd "$(dirname "$0")/../supabase/migrations"
sql() { psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 "$@"; }
sql -c "set client_min_messages = warning; create schema if not exists migration; revoke all on schema migration from public;
  create table if not exists migration.schritte (name text primary key, pruefsumme text not null, zeit timestamptz not null default now());"
for f in [0-9][0-9][0-9][0-9]_*.sql; do
  summe=$(sha256sum "$f" | cut -d' ' -f1)
  alt=$(sql -At -v name="$f" <<<"select pruefsumme from migration.schritte where name = :'name';")
  if [ -n "$alt" ]; then
    [ "$alt" = "$summe" ] || { echo "::error::$f wurde nach dem Einspielen geändert. Bitte neue Datei anlegen."; exit 1; }
    continue
  fi
  { echo 'begin;'; cat "$f"; printf "\ninsert into migration.schritte (name, pruefsumme) values ('%s', '%s');\ncommit;\n" "$f" "$summe"; } | sql
  echo "eingespielt: $f"
done
echo "Datenbank ist aktuell."
