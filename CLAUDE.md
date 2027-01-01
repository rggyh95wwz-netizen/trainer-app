# Trainer-App: Regeln für jede Änderung

- Dieses Repo soll öffentlich werden: keine Übungsinhalte, keine Personendaten, keine Schlüssel. Inhalte und Sicherung liegen in `trainer-app-daten` (privat). Testdaten sind erfunden.
- Texte auf Deutsch, Schweizer Schreibweise (ss), kurze Sätze.
- Änderungen nur per Pull Request. Gemergt und veröffentlicht wird nur, wenn der Inhaber es ausdrücklich sagt und die Prüfung grün ist.
- Jeder Pull Request bekommt oben in `app/neu.js` einen Eintrag mit seiner Nummer, kurz und für Trainer geschrieben. Die Prüfung verlangt ihn.
- Kein Build und kein Framework: `app/` ist einfaches JavaScript. Inhalte nur über `el()` anzeigen, nie über `innerHTML`.

## Datenbank

- Jede Änderung ist eine neue Datei `supabase/migrations/NNNN_name.sql`. Eingespielte Dateien nie mehr ändern.
- Nur ergänzen, nicht umbenennen oder löschen, damit die vorherige Version der App weiterläuft.
- Neue Tabelle: Zugriffsregeln einschalten, Rechte für `anon` entziehen, `service_role` lesen lassen, Fälle in `tests/rechte.sql` ergänzen.
- Rechte gehören in die Datenbank. Ein ausgeblendeter Knopf schützt nichts.
- Hilfsfunktionen ins Schema `intern`, in Regeln immer als `(select intern.…())` aufrufen.
- Der Connector für Claude (`supabase/functions/mcp`) liest mit den Rechten der Person. Neue Tabelle: eine `restrictive`-Regel mit `(select intern.ist_app())` anlegen, bei Namen und Notizen auch fürs Lesen.
- Neue Tabelle mit Namen von Kindern: nie lesbar nach Git, nur in die verschlüsselte Vollsicherung (`scripts/sicherung.py` in `trainer-app-daten`).

## Prüfen

- `scripts/daten_pruefen.sh`
- `ADMIN_URL=postgresql://postgres@localhost/postgres scripts/datenbank_testen.sh`
- `node tests/app.js`
- `DB_URL=postgresql://postgres@localhost/trainer_app_test node tests/connector.js` (braucht `deno` und `postgrest`)

## Version veröffentlichen

Nach dem Merge läuft die Testversion unter `/test/`. Nach dem Ja des Inhabers: Datenbank «betrieb» aktualisieren, dann ein Release mit Tag `v1.2.3` und kurzer Beschreibung erstellen.
