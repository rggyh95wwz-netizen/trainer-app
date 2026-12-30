-- Wer darf in die App? Nur Personen, die der Inhaber eingeladen hat.
-- Hilfsfunktionen liegen im Schema «intern». Es ist nicht über die Schnittstelle erreichbar.
create schema if not exists intern;
revoke all on schema intern from public, anon;
grant usage on schema intern to authenticated;

create table public.personen (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '' check (length(name) <= 100),
  rolle text not null default 'trainer' check (rolle in ('inhaber', 'trainer')),
  aktiv boolean not null default true,
  erstellt timestamptz not null default now());
create unique index personen_ein_inhaber on public.personen (rolle) where rolle = 'inhaber';

create table public.einladungen (
  email text primary key check (email = lower(trim(email)) and email like '%_@_%'),
  name text not null default '' check (length(name) <= 100),
  erstellt timestamptz not null default now());

create table public.protokoll (
  id bigint generated always as identity primary key,
  zeit timestamptz not null default now(),
  person uuid, tabelle text not null, aktion text not null, schluessel jsonb);

-- Wer bin ich? In Regeln immer als (select …) aufrufen, sonst läuft die Funktion pro Zeile.
create function intern.ist_aktiv() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.personen where id = (select auth.uid()) and aktiv)
$$;
create function intern.ist_inhaber() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.personen where id = (select auth.uid()) and aktiv and rolle = 'inhaber')
$$;

-- Neues Login: ohne Einladung entsteht kein Zugang, auch wenn die freie Registrierung aus Versehen offen ist.
create function intern.login_neu() returns trigger language plpgsql security definer set search_path = '' as $$
declare e public.einladungen;
begin
  select * into e from public.einladungen where email = lower(new.email);
  if found then
    insert into public.personen (id, name) values (new.id, e.name) on conflict (id) do nothing;
  end if;
  return new;
end $$;
create trigger trainer_app_login_neu after insert on auth.users for each row execute function intern.login_neu();

-- Einmal nach dem Anlegen des ersten Logins, nur im SQL Editor: select intern.inhaber_setzen('mail@beispiel.ch', 'Vorname');
create function intern.inhaber_setzen(mail text, vorname text) returns text language plpgsql set search_path = '' as $$
declare u uuid;
begin
  select id into u from auth.users where lower(email) = lower(trim(mail));
  if u is null then raise exception 'Kein Login mit dieser Adresse. Zuerst unter Authentication, Users anlegen.'; end if;
  insert into public.personen (id, name, rolle) values (u, vorname, 'inhaber')
    on conflict (id) do update set name = excluded.name, rolle = 'inhaber', aktiv = true;
  return 'Inhaber gesetzt';
end $$;

-- Der Inhaber kann sich nicht selbst sperren, und die Rolle lässt sich nicht über die App ändern.
create function intern.personen_schutz() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.id <> old.id or new.rolle <> old.rolle then raise exception 'Rolle ist fest' using errcode = '42501'; end if;
  if old.rolle = 'inhaber' and not new.aktiv then raise exception 'Der Inhaber kann nicht gesperrt werden' using errcode = '42501'; end if;
  return new;
end $$;
create trigger personen_schutz before update on public.personen for each row
  when (current_user = 'authenticated') execute function intern.personen_schutz();

-- Protokoll: wer hat wann was geändert. Nur Schlüssel, keine Inhalte.
create function intern.protokollieren() returns trigger language plpgsql security definer set search_path = '' as $$
declare r jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
begin
  insert into public.protokoll (person, tabelle, aktion, schluessel)
    select auth.uid(), tg_table_name, tg_op, jsonb_object_agg(key, value) from jsonb_each(r) where key in ('id', 'uebung_id');
  return null;
end $$;
create trigger protokoll after insert or update or delete on public.personen for each row execute function intern.protokollieren();
create trigger protokoll after insert or update or delete on public.einladungen for each row execute function intern.protokollieren();

alter table public.personen enable row level security;
alter table public.einladungen enable row level security;
alter table public.protokoll enable row level security;
revoke all on public.personen, public.einladungen, public.protokoll from public, anon, authenticated;
grant select on public.personen, public.einladungen, public.protokoll to authenticated;
grant update (name, aktiv) on public.personen to authenticated;
grant insert, delete on public.einladungen to authenticated;
grant select on public.personen, public.einladungen, public.protokoll to service_role;

create policy lesen on public.personen for select to authenticated using (id = (select auth.uid()) or (select intern.ist_inhaber()));
create policy aendern on public.personen for update to authenticated using ((select intern.ist_inhaber())) with check ((select intern.ist_inhaber()));
create policy inhaber on public.einladungen for all to authenticated using ((select intern.ist_inhaber())) with check ((select intern.ist_inhaber()));
create policy inhaber on public.protokoll for select to authenticated using ((select intern.ist_inhaber()));

revoke all on all functions in schema intern from public, anon, authenticated;
grant execute on function intern.ist_aktiv(), intern.ist_inhaber() to authenticated;
