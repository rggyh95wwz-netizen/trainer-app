# Trainer-App

Web-App zum Planen von Fussballtrainings: Übung finden, Training planen, auf dem Platz öffnen.
Dieses Repo enthält nur den Code. Zugang zur App haben nur eingeladene Personen.

| Ordner | Inhalt |
|---|---|
| `app/` | Die App (HTML, CSS, JavaScript ohne Build) |
| `supabase/migrations/` | Aufbau der Datenbank in nummerierten Schritten, mit allen Zugriffsregeln |
| `tests/` | Prüfung der Zugriffsrechte, der Anmeldung, der Übungen, der Trainings und des Betriebs ohne Netz, mit erfundenen Daten |
| `scripts/` | Bauen, Datenbank aktualisieren, auf Daten im Code prüfen |
| `docs/einrichten.md` | Einmalige Einrichtung, Schritt für Schritt |

Ohne Netz: `app/sw.js` legt die App auf dem Gerät ab, `app/offline.js` den letzten Stand der Daten und die Skizzen der nächsten 7 Tage. Neue Dateien in `app/` gehören in die Liste in `app/sw.js`.

Aussehen: Farben und Schrift stehen oben in `app/app.css`, hell und dunkel schaltet `app/thema.js`. Die Schrift Barlow liegt mit ihrer freien Lizenz in `app/lib/`.

Regeln für Änderungen stehen in `CLAUDE.md`.
