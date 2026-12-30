#!/usr/bin/env bash
# Baut die Datenbank in einem leeren Postgres auf und prüft die Rechte: ADMIN_URL=postgresql://postgres@localhost/postgres scripts/datenbank_testen.sh
set -euo pipefail
: "${ADMIN_URL:?ADMIN_URL fehlt}"
cd "$(dirname "$0")/.."
export DB_URL="${ADMIN_URL%/*}/trainer_app_test"
psql "$ADMIN_URL" -X -q -c 'drop database if exists trainer_app_test' -c 'create database trainer_app_test'
psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 -f tests/supabase_nachbau.sql
scripts/migrieren.sh
scripts/migrieren.sh | grep -q '^eingespielt' && { echo 'FEHLER: Schritte laufen doppelt'; exit 1; }
psql "$DB_URL" -X -q -At -f tests/rechte.sql | grep .
