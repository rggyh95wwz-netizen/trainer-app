-- Persönlicher Code, um die Anmeldungen zum Training beim Verein zu lesen. Die Anmeldungen selber werden hier nie gespeichert.
-- Nur die Person sieht ihren Code. Der Connector für Claude liest ihn in ihrem Namen, gibt ihn aber nicht weiter und kann ihn nicht ändern.
create table public.verein_zugang (
  person uuid primary key default auth.uid() references public.personen on delete cascade,
  schluessel text not null check (schluessel ~ '^fcf_[0-9a-f]{64}$'),
  erstellt timestamptz not null default now()
);
alter table public.verein_zugang enable row level security;
revoke all on public.verein_zugang from anon, authenticated;
grant select, insert, update, delete on public.verein_zugang to authenticated;
grant select on public.verein_zugang to service_role;
create policy eigene on public.verein_zugang for all to authenticated
  using ((select intern.ist_aktiv()) and person = (select auth.uid()))
  with check ((select intern.ist_aktiv()) and person = (select auth.uid()));
create policy nur_app_neu on public.verein_zugang as restrictive for insert to authenticated with check ((select intern.ist_app()));
create policy nur_app_aendern on public.verein_zugang as restrictive for update to authenticated using ((select intern.ist_app())) with check ((select intern.ist_app()));
create policy nur_app_loeschen on public.verein_zugang as restrictive for delete to authenticated using ((select intern.ist_app()));
