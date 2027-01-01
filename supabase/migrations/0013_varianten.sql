-- Übungen als Baukasten: eine Spielidee mit Varianten nach Spielerzahl und Torart, jede mit eigener Skizze und Feldgrösse.
-- Aufbau: [{ "titel", "spieler", "anspieler", "tore", "a", "b", "feld", "skizzen": [], "video", "video_ab", "video_bis", "video_extern" }]
alter table public.uebungen
  add column varianten jsonb not null default '[]' check (jsonb_typeof(varianten) = 'array' and length(varianten::text) <= 60000);
create index uebungen_varianten on public.uebungen using gin (varianten jsonb_path_ops);

-- Skizzen von Varianten sieht, wer die Übung sieht. Alles andere bleibt, wie es in 0002 steht.
alter policy trainer_app_skizzen_lesen on storage.objects using (
  bucket_id = 'skizzen' and (select intern.ist_aktiv()) and (
    (select intern.ist_inhaber()) and name like 'bibliothek/%'
    or split_part(name, '/', 1) = (select auth.uid())::text
    or name like 'bibliothek/%' and exists (select 1 from public.uebungen u where u.person is null and (
      u.skizzen @> array[storage.objects.name]
      or u.varianten @> jsonb_build_array(jsonb_build_object('skizzen', jsonb_build_array(storage.objects.name)))))));
