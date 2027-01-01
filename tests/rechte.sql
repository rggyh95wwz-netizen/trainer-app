-- Prüft die Zugriffsrechte als verschiedene Personen. Bricht beim ersten Fehler ab. Alle Daten sind erfunden.
\set ON_ERROR_STOP 1
set client_min_messages = warning;
create schema test; grant usage on schema test to public;
create function test.als(wer text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce((select id::text from auth.users where email = wer), ''), false);
end $$;
create function test.gleich(ist bigint, soll bigint, was text) returns void language plpgsql as $$
begin if ist is distinct from soll then raise exception 'FEHLER %: % statt %', was, ist, soll; end if; end $$;
create function test.verboten(befehl text, was text) returns void language plpgsql as $$
declare n bigint;
begin
  begin execute befehl; get diagnostics n = row_count;
  exception when insufficient_privilege or check_violation then return; end;
  if n > 0 then raise exception 'FEHLER %: war erlaubt', was; end if;
end $$;

insert into public.einladungen values ('ben@test.ch', 'Ben'), ('cleo@test.ch', 'Cleo');
insert into auth.users (email) values ('anna@test.ch'), ('ben@test.ch'), ('cleo@test.ch'), ('fremd@test.ch');
select intern.inhaber_setzen('anna@test.ch', 'Anna');
select test.gleich((select count(*) from public.personen), 3, 'Nur Eingeladene erhalten Zugang');

-- Anna (Inhaberin) füllt die Bibliothek
select test.als('anna@test.ch'); set role authenticated;
insert into public.quellen values ('eigen', 'Eigene', false, false), ('verband', 'Verband', true, false), ('zu', 'Gesperrte Quelle', true, true);
insert into public.uebungen (id, person, quelle, titel, skizzen, gesperrt) values
  ('frei', null, 'verband', 'Frei', '{bibliothek/frei.jpg}', false), ('zu1', null, 'verband', 'Gesperrt', '{bibliothek/zu1.jpg}', true),
  ('zu2', null, 'zu', 'Quelle gesperrt', '{bibliothek/zu2.jpg}', false), ('ohne', null, null, 'Ohne Quelle', '{}', false);
insert into storage.objects (bucket_id, name) values ('skizzen', 'bibliothek/frei.jpg'), ('skizzen', 'bibliothek/zu1.jpg'), ('skizzen', 'bibliothek/zu2.jpg');
insert into public.trainings (id, vorlage, fuer_alle, titel) values ('00000000-0000-0000-0000-000000000001', true, true, 'Vorlage');
insert into public.training_teile (training_id, pos, uebung_id) values ('00000000-0000-0000-0000-000000000001', 1, 'frei');
select test.gleich((select count(*) from public.uebungen), 4, 'Inhaberin sieht die ganze Bibliothek');
select test.verboten($$update public.uebungen set video = 'javascript:alert(1)' where id = 'frei'$$, 'Video ohne https');
update public.uebungen set video = 'https://video.test/1' where id = 'frei';
select test.verboten($$update public.uebungen set aufstellung = 'x' where id = 'frei'$$, 'Unbekannte Aufstellung');
select test.verboten($$update public.uebungen set gruppe_a = 0 where id = 'frei'$$, 'Gruppe ohne Personen');
update public.uebungen set aufstellung = 'ring', gruppe_a = 4, gruppe_b = 2, material = '4 Hütchen' where id = 'frei';
reset role;

-- Ben
select test.als('ben@test.ch'); set role authenticated;
select test.gleich((select count(*) from public.uebungen), 2, 'Gesperrte Übungen und Quellen sind weg');
select test.gleich((select count(*) from public.quellen), 2, 'Gesperrte Quelle ist weg');
select test.gleich((select count(*) from storage.objects), 1, 'Skizzen gesperrter Übungen sind weg');
select test.gleich((select count(*) from public.personen), 1, 'Trainer sieht nur sich selbst');
select test.gleich((select count(*) from public.einladungen), 0, 'Trainer sieht keine Einladungen');
select test.gleich((select count(*) from public.protokoll), 0, 'Trainer sieht kein Protokoll');
insert into public.teams (id, name) values ('00000000-0000-0000-0000-0000000000b1', 'Team Ben');
insert into public.uebungen (id, titel, skizzen) values ('ben1', 'Bens Übung', '{}');
insert into public.trainings (id, datum, team_id) values ('00000000-0000-0000-0000-000000000002', '2027-01-05', '00000000-0000-0000-0000-0000000000b1');
insert into public.training_teile (training_id, pos, uebung_id) values ('00000000-0000-0000-0000-000000000002', 1, 'frei');
insert into public.bewertungen (uebung_id, sterne) values ('frei', 5);
select test.gleich((select count(*) from public.trainings), 2, 'Eigenes Training und Vorlage für alle');
select test.verboten($$update public.personen set rolle = 'inhaber'$$, 'Rolle selbst ändern');
select test.verboten($$update public.personen set name = 'X'$$, 'Personen ändern als Trainer');
select test.verboten($$insert into public.einladungen values ('x@test.ch', 'X')$$, 'Einladen als Trainer');
select test.verboten($$insert into public.uebungen (id, person, titel) values ('bx', null, 'X')$$, 'In die Bibliothek schreiben');
select test.verboten($$update public.uebungen set person = null where id = 'ben1'$$, 'Eigene Übung in die Bibliothek schieben');
select test.verboten($$update public.uebungen set titel = 'X' where id = 'frei'$$, 'Bibliothek ändern');
select test.verboten($$update public.uebungen set gesperrt = true where id = 'frei'$$, 'Übung sperren als Trainer');
select test.verboten($$update public.uebungen set gruppe_a = 3 where id = 'frei'$$, 'Tafel der Bibliothek ändern');
select test.verboten($$update public.quellen set gesperrt = true$$, 'Quelle sperren als Trainer');
select test.verboten($$insert into storage.objects (bucket_id, name) values ('skizzen', 'bibliothek/x.jpg')$$, 'Skizze in die Bibliothek laden');
select test.verboten($$delete from public.trainings where fuer_alle$$, 'Vorlage löschen');
select test.verboten($$update public.training_teile set minuten = 5 where training_id = '00000000-0000-0000-0000-000000000001'$$, 'Teile der Vorlage ändern');
select test.verboten($$update public.trainings set vorlage = true, fuer_alle = true where datum = '2027-01-05'$$, 'Vorlage für alle freigeben');
select test.verboten($$insert into public.training_teile (training_id, pos, uebung_id) values ('00000000-0000-0000-0000-000000000002', 2, 'zu1')$$, 'Gesperrte Übung einplanen');
select test.verboten($$insert into storage.objects (bucket_id, name) values ('skizzen', 'bibliothek/x.jpg')$$, 'Bild in die Bibliothek laden');
select test.verboten($$select intern.inhaber_setzen('ben@test.ch', 'Ben')$$, 'Sich zum Inhaber machen');
reset role;

-- Cleo sieht nichts von Ben, auch Anna nicht
select test.als('cleo@test.ch'); set role authenticated;
select test.gleich((select count(*) from public.trainings), 1, 'Fremde Trainings unsichtbar');
select test.gleich((select count(*) from public.training_teile), 1, 'Fremde Teile unsichtbar');
select test.gleich((select count(*) from public.teams), 0, 'Fremde Teams unsichtbar');
select test.gleich((select count(*) from public.bewertungen), 0, 'Fremde Bewertungen unsichtbar');
select test.gleich((select count(*) from public.uebungen where person is not null), 0, 'Fremde eigene Übungen unsichtbar');
select test.verboten($$insert into public.trainings (person, datum) select id, '2027-01-06' from public.personen where false$$, 'leer');
select test.verboten($$insert into public.trainings (datum, team_id) values ('2027-01-06', '00000000-0000-0000-0000-0000000000b1')$$, 'Fremdes Team benutzen');
select test.verboten($$insert into public.training_teile (training_id, pos) values ('00000000-0000-0000-0000-000000000002', 3)$$, 'In fremdes Training schreiben');
reset role;
select test.als('anna@test.ch'); set role authenticated;
select test.gleich((select count(*) from public.trainings), 1, 'Auch die Inhaberin sieht keine fremden Trainings');
select test.gleich((select count(*) from public.uebungen where id = 'ben1'), 0, 'Auch die Inhaberin sieht keine fremden Übungen');
select test.verboten($$update public.personen set aktiv = false where rolle = 'inhaber'$$, 'Inhaberin sperrt sich selbst');
update public.personen set aktiv = false where name = 'Ben';
reset role;

-- Gesperrte Person, Login ohne Einladung und Besuch ohne Anmeldung sehen nichts
create function test.sieht_nichts(was text) returns void language plpgsql as $$
declare t text;
begin
  foreach t in array array['uebungen', 'quellen', 'bewertungen', 'teams', 'trainings', 'training_teile'] loop
    execute format('select test.gleich((select count(*) from public.%I), 0, %L)', t, was || ' ' || t);
  end loop;
  perform test.gleich((select count(*) from storage.objects), 0, was || ' Skizzen');
end $$;
select test.als('ben@test.ch'); set role authenticated;
select test.sieht_nichts('Gesperrt:');
select test.verboten($$insert into public.teams (name) values ('X')$$, 'Schreiben als Gesperrter');
reset role;
select test.als('fremd@test.ch'); set role authenticated;
select test.sieht_nichts('Ohne Einladung:'); select test.gleich((select count(*) from public.personen), 0, 'Ohne Einladung: Personen');
reset role;
select test.als('niemand'); set role anon;
select test.verboten(format('select * from public.%I', t), 'Ohne Anmeldung: ' || t)
  from unnest(array['personen', 'einladungen', 'protokoll', 'quellen', 'uebungen', 'bewertungen', 'teams', 'trainings', 'training_teile']) t;
reset role;

-- Jede Tabelle hat Zugriffsregeln, die Sicherung darf alles lesen, und niemand ohne Anmeldung hat ein Recht
select test.gleich((select count(*) from pg_class c where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity), 0, 'Tabelle ohne Zugriffsregeln');
select test.gleich((select count(*) from pg_class c where relnamespace = 'public'::regnamespace and relkind in ('r', 'v') and has_table_privilege('anon', c.oid, 'select, insert, update, delete')), 0, 'Recht ohne Anmeldung');
select test.gleich((select count(*) from pg_class c where relnamespace = 'public'::regnamespace and relkind = 'r' and not has_table_privilege('service_role', c.oid, 'select')), 0, 'Sicherung kann nicht lesen');
select 'Alle Zugriffsrechte stimmen' as ergebnis;
