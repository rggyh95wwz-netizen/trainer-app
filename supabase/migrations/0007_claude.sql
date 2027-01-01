-- Claude liest über den Connector als angemeldete Person. Solche Zugänge haben im Ausweis eine «client_id».
-- Sie lesen Übungen und Trainings, legen eigene Übungen an und speichern Trainings nur über claude_training(). Löschen, Einladen und Personen sind zu.
create function intern.ist_app() returns boolean language sql stable set search_path = '' as $$
  select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'client_id') is null
    or coalesce(current_setting('trainer.speichern', true), '') = '1'   -- setzt nur claude_training()
$$;
revoke all on function intern.ist_app() from public, anon;
grant execute on function intern.ist_app() to authenticated;

-- «restrictive» gilt zusätzlich zu allen übrigen Regeln.
create policy nur_app on public.personen as restrictive for all to authenticated using ((select intern.ist_app())) with check ((select intern.ist_app()));
create policy nur_app on public.einladungen as restrictive for all to authenticated using ((select intern.ist_app())) with check ((select intern.ist_app()));
create policy nur_app on public.protokoll as restrictive for all to authenticated using ((select intern.ist_app())) with check ((select intern.ist_app()));
do $$ declare t text; begin
  foreach t in array array['quellen', 'uebungen', 'bewertungen', 'teams', 'trainings', 'training_teile'] loop
    if t <> 'uebungen' then execute format('create policy nur_app_neu on public.%I as restrictive for insert to authenticated with check ((select intern.ist_app()))', t); end if;
    execute format('create policy nur_app_aendern on public.%I as restrictive for update to authenticated using ((select intern.ist_app())) with check ((select intern.ist_app()))', t);
    execute format('create policy nur_app_loeschen on public.%I as restrictive for delete to authenticated using ((select intern.ist_app()))', t);
  end loop;
end $$;
create policy nur_app_neu on public.uebungen as restrictive for insert to authenticated with check (
  (select intern.ist_app()) or (person = (select auth.uid()) and quelle is null and skizzen = '{}'));
create policy trainer_app_skizzen_nur_app on storage.objects as restrictive for all to authenticated
  using (bucket_id <> 'skizzen' or (select intern.ist_app())) with check (bucket_id <> 'skizzen' or (select intern.ist_app()));

-- Was Claude zuletzt gespeichert hat und wie das Training vorher war. Beides ist leer, sobald man es in der App angenommen hat.
alter table public.trainings add column aus_claude timestamptz, add column vorher jsonb;

-- Ein Training anlegen oder ändern, alles oder nichts. Es gelten die Regeln der angemeldeten Person.
-- Teile mit id bleiben und behalten ihre Notiz, neue kommen dazu, nicht genannte fallen weg. Ohne «teile» bleiben alle.
create function public.claude_training(p jsonb) returns uuid language plpgsql set search_path = '' as $$
declare t public.trainings; kennung uuid := (p ->> 'id')::uuid; x jsonb; i int := 0; behalten uuid[] := '{}'; teil uuid;
begin
  if jsonb_typeof(coalesce(p -> 'teile', '[]')) <> 'array' or jsonb_array_length(coalesce(p -> 'teile', '[]')) > 30 then raise exception 'Höchstens 30 Teile' using errcode = '22023'; end if;
  perform set_config('trainer.speichern', '1', true);
  if kennung is null then
    insert into public.trainings (titel, datum, aus_claude) values (coalesce(p ->> 'titel', ''), (p ->> 'datum')::date, now()) returning * into t;
  else
    select * into t from public.trainings where id = kennung and person = auth.uid() and not vorlage for update;
    if not found then raise exception 'Dieses Training gibt es nicht' using errcode = 'P0002'; end if;
    update public.trainings set aus_claude = now(), vorher = case when t.aus_claude is not null then t.vorher else jsonb_build_object(
      'training', to_jsonb(t) - 'vorher' - 'aus_claude', 'teile', (select coalesce(jsonb_agg(to_jsonb(y) order by y.pos), '[]') from public.training_teile y where y.training_id = t.id)) end
      where id = t.id;
  end if;
  update public.trainings set
    titel = case when p ? 'titel' then left(coalesce(p ->> 'titel', ''), 200) else titel end,
    datum = coalesce((p ->> 'datum')::date, datum),
    beginn = case when p ? 'beginn' then (p ->> 'beginn')::time else beginn end,
    minuten = coalesce((p ->> 'minuten')::int, minuten),
    anzahl = case when p ? 'anzahl' then (p ->> 'anzahl')::int else anzahl end,
    team_id = case when p ? 'team_id' then (p ->> 'team_id')::uuid else team_id end,
    fokus = case when p ? 'fokus' then array(select jsonb_array_elements_text(p -> 'fokus')) else fokus end,
    ziele = case when p ? 'ziele' then left(coalesce(p ->> 'ziele', ''), 4000) else ziele end
    where id = t.id;
  if p ? 'teile' then
    for x in select value from jsonb_array_elements(p -> 'teile') loop
      i := i + 1;
      if x ->> 'id' is not null then
        /* Eine andere Übung: die alten Texte passen nicht mehr. */
        update public.training_teile y set pos = i, block = coalesce(x ->> 'block', y.block), minuten = coalesce((x ->> 'minuten')::int, y.minuten),
          uebung_id = case when x ? 'uebung_id' then x ->> 'uebung_id' else y.uebung_id end,
          titel = case when x ? 'titel' then coalesce(x ->> 'titel', '') when x ? 'uebung_id' and x ->> 'uebung_id' is distinct from y.uebung_id then '' else y.titel end,
          organisation = case when x ? 'organisation' then x ->> 'organisation' when x ? 'uebung_id' and x ->> 'uebung_id' is distinct from y.uebung_id then null else y.organisation end,
          beschreibung = case when x ? 'beschreibung' then x ->> 'beschreibung' when x ? 'uebung_id' and x ->> 'uebung_id' is distinct from y.uebung_id then null else y.beschreibung end,
          coaching = case when x ? 'coaching' then x ->> 'coaching' when x ? 'uebung_id' and x ->> 'uebung_id' is distinct from y.uebung_id then null else y.coaching end,
          variationen = case when x ? 'variationen' then x ->> 'variationen' when x ? 'uebung_id' and x ->> 'uebung_id' is distinct from y.uebung_id then null else y.variationen end,
          material = case when x ? 'material' then coalesce(x ->> 'material', '') else y.material end
          where y.id = (x ->> 'id')::uuid and y.training_id = t.id returning y.id into teil;
        if teil is null then raise exception 'Diesen Teil gibt es nicht' using errcode = 'P0002'; end if;
        if x ->> 'uebung_id' is not null and not exists (select 1 from public.uebungen u where u.id = x ->> 'uebung_id') then raise exception 'Diese Übung gibt es nicht' using errcode = 'P0002'; end if;
      else
        insert into public.training_teile (training_id, pos, block, minuten, uebung_id, titel, organisation, beschreibung, coaching, variationen, material)
          values (t.id, i, coalesce(x ->> 'block', ''), coalesce((x ->> 'minuten')::int, 0), x ->> 'uebung_id', coalesce(x ->> 'titel', ''), x ->> 'organisation', x ->> 'beschreibung', x ->> 'coaching', x ->> 'variationen', coalesce(x ->> 'material', ''))
          returning id into teil;
      end if;
      behalten := behalten || teil;
    end loop;
    delete from public.training_teile y where y.training_id = t.id and y.id <> all (behalten);
  end if;
  perform set_config('trainer.speichern', '', true);
  return t.id;
end $$;

-- Die Fassung vor Claude zurückholen. Nur in der App, denn über den Connector ist Ändern zu.
create function public.training_zurueck(kennung uuid) returns void language plpgsql set search_path = '' as $$
declare alt jsonb; r public.trainings;
begin
  select vorher into alt from public.trainings where id = kennung and person = auth.uid() for update;
  if alt is null or not intern.ist_app() then raise exception 'Es gibt keine vorherige Fassung' using errcode = 'P0002'; end if;
  r := jsonb_populate_record(null::public.trainings, alt -> 'training');
  update public.trainings set titel = r.titel, datum = r.datum, beginn = r.beginn, minuten = r.minuten, anzahl = r.anzahl, fokus = r.fokus, ziele = r.ziele,
    team_id = (select id from public.teams where id = r.team_id), aus_claude = null, vorher = null where id = kennung;
  delete from public.training_teile where training_id = kennung;
  insert into public.training_teile (id, training_id, pos, block, uebung_id, titel, minuten, organisation, beschreibung, coaching, variationen, notiz, material)
    select y.id, kennung, y.pos, y.block, (select u.id from public.uebungen u where u.id = y.uebung_id), y.titel, y.minuten, y.organisation, y.beschreibung, y.coaching, y.variationen, y.notiz, y.material
    from jsonb_populate_recordset(null::public.training_teile, alt -> 'teile') y;
end $$;
revoke all on function public.claude_training(jsonb), public.training_zurueck(uuid) from public, anon;
grant execute on function public.claude_training(jsonb), public.training_zurueck(uuid) to authenticated;
