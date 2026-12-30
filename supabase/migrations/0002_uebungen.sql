-- Übungen: person leer = gemeinsame Bibliothek (pflegt der Inhaber), sonst eigene Übung einer Person.
create table public.quellen (
  id text primary key check (id ~ '^[a-z0-9-]{1,40}$'),
  name text not null, fremd boolean not null default false,
  gesperrt boolean not null default false);

create table public.uebungen (
  id text primary key default gen_random_uuid()::text check (length(id) between 1 and 60),
  person uuid default auth.uid() references public.personen(id) on delete cascade,
  quelle text references public.quellen(id),
  titel text not null check (length(titel) between 1 and 200),
  teil text check (teil in ('ein', 'p1', 'p2', 'p3', 'sf', 'ue', 'spiel', 'aus')),
  fokus text check (fokus in ('TE', 'TA', 'PE', 'AT')),
  gruppe text, typ text, spielphase text, feld text,
  beschreibung text not null default '', organisation text not null default '',
  coaching text not null default '', variationen text not null default '',
  skizzen text[] not null default '{}',            -- Pfade im Speicher «skizzen»
  gesperrt boolean not null default false,
  erstellt timestamptz not null default now(), geaendert timestamptz not null default now());
create index uebungen_person on public.uebungen (person);
create index uebungen_quelle on public.uebungen (quelle);
create index uebungen_skizzen on public.uebungen using gin (skizzen);

create table public.bewertungen (
  person uuid not null default auth.uid() references public.personen(id) on delete cascade,
  uebung_id text not null references public.uebungen(id) on delete cascade,
  sterne int check (sterne between 1 and 5),
  favorit_kinder boolean not null default false, favorit_jugend boolean not null default false,
  kommentar text not null default '', geaendert timestamptz not null default now(),
  primary key (person, uebung_id));
create index bewertungen_uebung on public.bewertungen (uebung_id);

create function intern.geaendert() returns trigger language plpgsql set search_path = '' as $$
begin new.geaendert := now(); return new; end $$;
create trigger geaendert before update on public.uebungen for each row execute function intern.geaendert();
create trigger geaendert before update on public.bewertungen for each row execute function intern.geaendert();
create trigger protokoll after insert or update or delete on public.uebungen for each row execute function intern.protokollieren();
create trigger protokoll after insert or update or delete on public.quellen for each row execute function intern.protokollieren();
revoke all on function intern.geaendert() from public, anon, authenticated;

alter table public.quellen enable row level security;
alter table public.uebungen enable row level security;
alter table public.bewertungen enable row level security;
revoke all on public.quellen, public.uebungen, public.bewertungen from public, anon, authenticated;
grant select, insert, update, delete on public.quellen, public.uebungen, public.bewertungen to authenticated;
grant select on public.quellen, public.uebungen, public.bewertungen to service_role;

create policy lesen on public.quellen for select to authenticated using ((select intern.ist_aktiv()) and (not gesperrt or (select intern.ist_inhaber())));
create policy neu on public.quellen for insert to authenticated with check ((select intern.ist_inhaber()));
create policy aendern on public.quellen for update to authenticated using ((select intern.ist_inhaber())) with check ((select intern.ist_inhaber()));
create policy loeschen on public.quellen for delete to authenticated using ((select intern.ist_inhaber()));

-- Bibliothek: sichtbar, ausser die Übung oder ihre Quelle ist gesperrt. Der Inhaber sieht die ganze Bibliothek, aber keine eigenen Übungen anderer.
create policy lesen on public.uebungen for select to authenticated using (
  (select intern.ist_aktiv()) and (
    person = (select auth.uid())
    or (person is null and ((select intern.ist_inhaber())
      or (not gesperrt and (quelle is null or quelle in (select q.id from public.quellen q)))))));
create policy neu on public.uebungen for insert to authenticated with check (
  (select intern.ist_aktiv()) and (person = (select auth.uid()) or (person is null and (select intern.ist_inhaber()))));
create policy aendern on public.uebungen for update to authenticated
  using ((select intern.ist_aktiv()) and (person = (select auth.uid()) or (person is null and (select intern.ist_inhaber()))))
  with check ((select intern.ist_aktiv()) and (person = (select auth.uid()) or (person is null and (select intern.ist_inhaber()))));
create policy loeschen on public.uebungen for delete to authenticated using (
  (select intern.ist_aktiv()) and (person = (select auth.uid()) or (person is null and (select intern.ist_inhaber()))));

create policy eigene on public.bewertungen for all to authenticated
  using ((select intern.ist_aktiv()) and person = (select auth.uid()))
  with check ((select intern.ist_aktiv()) and person = (select auth.uid()) and exists (select 1 from public.uebungen u where u.id = uebung_id));

-- Skizzen: privater Speicher. Bibliothek unter «bibliothek/…», eigene Bilder unter «<eigene ID>/…».
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('skizzen', 'skizzen', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'])
  on conflict (id) do nothing;
create policy trainer_app_skizzen_lesen on storage.objects for select to authenticated using (
  bucket_id = 'skizzen' and (select intern.ist_aktiv()) and (
    (select intern.ist_inhaber()) and name like 'bibliothek/%'
    or split_part(name, '/', 1) = (select auth.uid())::text
    or name like 'bibliothek/%' and exists (select 1 from public.uebungen u where u.person is null and u.skizzen @> array[storage.objects.name])));
create policy trainer_app_skizzen_neu on storage.objects for insert to authenticated with check (
  bucket_id = 'skizzen' and (select intern.ist_aktiv()) and (split_part(name, '/', 1) = (select auth.uid())::text or name like 'bibliothek/%' and (select intern.ist_inhaber())));
create policy trainer_app_skizzen_loeschen on storage.objects for delete to authenticated using (
  bucket_id = 'skizzen' and (select intern.ist_aktiv()) and (split_part(name, '/', 1) = (select auth.uid())::text or name like 'bibliothek/%' and (select intern.ist_inhaber())));
