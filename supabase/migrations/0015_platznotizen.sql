-- Notizen vom Platz: kurze Bemerkungen und Bilder zu einem eigenen Training, für die Nachbearbeitung.
-- Nur die Person selber sieht sie. Claude sieht sie nicht, denn in freien Notizen können Namen stehen.
-- Das Bild liegt im Speicher «skizzen» im Ordner der Person. Dort gelten die Regeln aus 0002 und 0007.
create table public.platz_notizen (
  id uuid primary key default gen_random_uuid(),
  person uuid not null default auth.uid() references public.personen(id) on delete cascade,
  training_id uuid not null references public.trainings(id) on delete cascade,
  uebung_id text references public.uebungen(id) on delete set null,
  teil text not null default '' check (length(teil) <= 300),
  text text not null default '' check (length(text) <= 2000),
  bild text check (bild like person::text || '/%'),
  erstellt timestamptz not null default now(),
  check (text <> '' or bild is not null));
create index platz_notizen_training on public.platz_notizen (training_id);
create index platz_notizen_uebung on public.platz_notizen (uebung_id);
create index platz_notizen_person on public.platz_notizen (person);
alter table public.platz_notizen enable row level security;
revoke all on public.platz_notizen from public, anon, authenticated;
grant select, insert, delete on public.platz_notizen to authenticated;
grant select on public.platz_notizen to service_role;
create policy eigene on public.platz_notizen for all to authenticated
  using ((select intern.ist_aktiv()) and person = (select auth.uid()))
  with check ((select intern.ist_aktiv()) and person = (select auth.uid())
    and exists (select 1 from public.trainings t where t.id = training_id and t.person = (select auth.uid()))
    and (uebung_id is null or exists (select 1 from public.uebungen u where u.id = uebung_id)));
create policy nur_app on public.platz_notizen as restrictive for all to authenticated using ((select intern.ist_app())) with check ((select intern.ist_app()));
