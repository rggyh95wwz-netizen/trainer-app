-- Trainings: jede Person plant für sich. Vorlagen gibt nur der Inhaber für alle frei.
create table public.teams (
  id uuid primary key default gen_random_uuid(),
  person uuid not null default auth.uid() references public.personen(id) on delete cascade,
  name text not null check (length(name) between 1 and 60),
  erstellt timestamptz not null default now());
create index teams_person on public.teams (person);

create table public.trainings (
  id uuid primary key default gen_random_uuid(),
  person uuid not null default auth.uid() references public.personen(id) on delete cascade,
  team_id uuid references public.teams(id) on delete set null,
  vorlage boolean not null default false, fuer_alle boolean not null default false,
  code text, titel text not null default '', datum date, beginn time,
  minuten int not null default 90 check (minuten between 5 and 300),
  anzahl int check (anzahl between 0 and 100),
  fokus text[] not null default '{}', ziele text not null default '',
  rueckblick text not null default '',
  erstellt timestamptz not null default now(), geaendert timestamptz not null default now(),
  check (vorlage or datum is not null), check (vorlage or not fuer_alle));
create index trainings_person on public.trainings (person, datum);
create index trainings_team on public.trainings (team_id);

-- Ein Teil verweist auf die Übung. Eigene Texte überschreiben nur für dieses Training, leer = Text der Übung.
create table public.training_teile (
  id uuid primary key default gen_random_uuid(),
  training_id uuid not null references public.trainings(id) on delete cascade,
  pos int not null, block text not null default '',
  uebung_id text references public.uebungen(id) on delete set null,
  titel text not null default '', minuten int not null default 0 check (minuten between 0 and 300),
  organisation text, beschreibung text, coaching text, variationen text,
  notiz text not null default '');
create index training_teile_training on public.training_teile (training_id, pos);
create index training_teile_uebung on public.training_teile (uebung_id);

create trigger geaendert before update on public.trainings for each row execute function intern.geaendert();
create trigger protokoll after insert or update or delete on public.trainings for each row execute function intern.protokollieren();

alter table public.teams enable row level security;
alter table public.trainings enable row level security;
alter table public.training_teile enable row level security;
revoke all on public.teams, public.trainings, public.training_teile from public, anon, authenticated;
grant select, insert, update, delete on public.teams, public.trainings, public.training_teile to authenticated;
grant select on public.teams, public.trainings, public.training_teile to service_role;

create policy eigene on public.teams for all to authenticated
  using ((select intern.ist_aktiv()) and person = (select auth.uid()))
  with check ((select intern.ist_aktiv()) and person = (select auth.uid()));

create policy lesen on public.trainings for select to authenticated using ((select intern.ist_aktiv()) and (person = (select auth.uid()) or fuer_alle));
create policy neu on public.trainings for insert to authenticated with check (
  (select intern.ist_aktiv()) and person = (select auth.uid()) and (not fuer_alle or (select intern.ist_inhaber()))
  and (team_id is null or team_id in (select t.id from public.teams t)));
create policy aendern on public.trainings for update to authenticated
  using ((select intern.ist_aktiv()) and person = (select auth.uid()))
  with check ((select intern.ist_aktiv()) and person = (select auth.uid()) and (not fuer_alle or (select intern.ist_inhaber()))
    and (team_id is null or team_id in (select t.id from public.teams t)));
create policy loeschen on public.trainings for delete to authenticated using ((select intern.ist_aktiv()) and person = (select auth.uid()));

create policy lesen on public.training_teile for select to authenticated using (exists (select 1 from public.trainings t where t.id = training_id));
create policy neu on public.training_teile for insert to authenticated with check (
  exists (select 1 from public.trainings t where t.id = training_id and t.person = (select auth.uid()))
  and (uebung_id is null or exists (select 1 from public.uebungen u where u.id = uebung_id)));
create policy aendern on public.training_teile for update to authenticated
  using (exists (select 1 from public.trainings t where t.id = training_id and t.person = (select auth.uid())))
  with check (exists (select 1 from public.trainings t where t.id = training_id and t.person = (select auth.uid())));
create policy loeschen on public.training_teile for delete to authenticated using (
  exists (select 1 from public.trainings t where t.id = training_id and t.person = (select auth.uid())));
