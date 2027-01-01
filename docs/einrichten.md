# Einrichten (einmalig)

Passwörter und geheime Schlüssel gehören nur in den Passwortmanager und in die Secrets bei GitHub, nie in den Chat oder in dieses Repo.

## 1. Datenbank

1. In Supabase im Projekt `trainer-app-test` oben auf **Connect** klicken und die Adresse **Session pooler** kopieren. Den Platzhalter für das Passwort durch das Datenbank-Passwort ersetzen.
2. Auf GitHub im Repo `trainer-app`: **Settings, Secrets and variables, Actions, New repository secret**. Name `TEST_DB_URL`, Inhalt ist die Adresse.
3. Das Gleiche mit dem Projekt `trainer-app`, Name `BETRIEB_DB_URL`.
4. Unter **Actions, Datenbank aktualisieren, Run workflow** zuerst `test`, dann `betrieb` starten.

## 2. Anmeldung, in beiden Projekten

1. **Authentication, Sign In / Providers**: «Allow new users to sign up» ausschalten. E-Mail bleibt an.
2. **Authentication, URL Configuration**: Adresse der App eintragen (Testprojekt: mit `/test/` am Schluss).
3. **Authentication, Users, Add user**: dein eigenes Login mit deiner E-Mail anlegen.
4. **SQL Editor**: `select intern.inhaber_setzen('deine@adresse', 'Vorname');` ausführen.

## 3. E-Mail mit Code

Ohne eigenen Versand schickt Supabase nur einen Link, nur an Mitglieder der Supabase-Organisation und nur wenige Mails pro Stunde. Der Link öffnet Safari, nicht die App auf dem Home-Bildschirm. Für den Code:

1. **Authentication, Emails, SMTP Settings**: eigenes Mailkonto eintragen, bei Gmail mit einem App-Passwort.
2. In den Vorlagen **Magic Link** und **Confirm signup** den Code `{{ .Token }}` einsetzen.

## 4. App verbinden

Adresse und öffentlichen Schlüssel (`sb_publishable_…`) beider Projekte in `app/konfig.js` eintragen, per Pull Request.

## 5. Ins Internet stellen

1. Repo öffentlich stellen: **Settings, General, Danger Zone, Change visibility**.
2. **Settings, Pages, Source**: «GitHub Actions» wählen.
3. **Settings, Branches**: Regel für `main` mit Pull Request und der Prüfung `pruefen` als Pflicht.
4. **Eigene Adresse**: unter **Settings, Pages, Custom domain** eintragen. Danach beim Anbieter der Domain einen CNAME-Eintrag auf `<GitHub-Name>.github.io` setzen. Sobald das Zertifikat da ist, **Enforce HTTPS** einschalten. Die neue Adresse in beiden Projekten unter **URL Configuration** nachführen.

## 6. Sicherung

Steht im README von `trainer-app-daten`.

## 7. Übungen einlesen

1. Im Repo `trainer-app-daten` mit `scripts/uebernahme.py` die Datei mit Übungen, Vorlagen und Skizzen erstellen. Sie gehört nie in dieses Repo.
2. In der App als Inhaber **Mehr, Übungen einlesen** wählen. Zuerst in der Testversion, dann im Betrieb.

Vorhandene Übungen bleiben unverändert. Nach einem Abbruch dieselbe Datei nochmals einlesen.

## Face ID und Fingerabdruck

In beiden Supabase-Projekten unter **Authentication**, **Passkeys** einschalten:

- Relying Party Display Name: `Trainer-App` (im Testprojekt `Trainer-App Test`)
- Relying Party ID: `trainer.akazienheim.ch`
- Relying Party Origins: `https://trainer.akazienheim.ch`

Die ID später nicht mehr ändern, sonst gelten alle eingerichteten Passkeys nicht mehr. Passkeys sind nicht in der Sicherung: Nach einem Umzug meldet man sich einmal mit dem Code an und richtet sie neu ein. Supabase nennt die Funktion noch experimentell, darum bleibt der Code per E-Mail als zweiter Weg.

## Mit Claude planen

Claude liest und speichert über einen eigenen Connector. Er läuft als Edge Function `mcp` im Supabase-Projekt und braucht keinen geheimen Schlüssel. In jedem Projekt, zuerst im Testprojekt:

1. Datenbank aktualisieren (ab `0007_claude.sql`).
2. **Authentication, OAuth Server**: einschalten, Pfad `/`. «Dynamic registration» bleibt aus, damit sich keine fremden Apps anmelden.
3. **Authentication, OAuth Apps, Add a new client**: Name `Claude`, Adresse `https://claude.ai/api/mcp/auth_callback`, Typ **Public**. Die Client ID notieren, sie ist nicht geheim.
4. **Edge Functions, Deploy a new function**: Name `mcp`, Inhalt aus `supabase/functions/mcp/index.ts`, **Verify JWT** aus. Die Funktion prüft den Ausweis selbst.
5. In Claude unter **Connectors** einen eigenen Connector anlegen: Adresse `https://<Projekt>.supabase.co/functions/v1/mcp`, unter den erweiterten Angaben die Client ID, kein Geheimnis. Danach **Verbinden** und in der Trainer-App **Erlauben**.

Nach jeder Änderung an `supabase/functions/mcp` Schritt 4 wiederholen.

## Anmeldungen zum Training

Zeigt, wer ins Training kommt, nur mit Vornamen. Die Daten kommen bei jedem Aufruf frisch aus der FCF Staff App (Function `trainerapp`) und werden nirgends gespeichert.

1. Datenbank aktualisieren (ab `0009_anmeldungen.sql`) und die Function `mcp` neu hochladen.
2. In der FCF Staff App unter **Einstellungen, Daten, Trainer-App verbinden** einen Code holen.
3. In der Trainer-App unter **Mehr, Wer kommt ins Training?** einfügen und **Verbinden**.

Der Code gehört einer Person und steht nur in ihrer Zeile in `verein_zugang`. In der FCF Staff App beendet sie den Zugang jederzeit.
