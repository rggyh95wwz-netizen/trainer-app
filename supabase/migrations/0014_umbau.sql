-- Umbau: Hütchen, Tore und Masse pro Übung, dazu Platzgrösse, Zaun und Anzahl Tore pro Training. Aufbau siehe app/umbau.js.
alter table public.uebungen add column aufbau jsonb check (aufbau is null or jsonb_typeof(aufbau) = 'object' and length(aufbau::text) <= 10000);
alter table public.trainings add column platz jsonb check (platz is null or jsonb_typeof(platz) = 'object' and length(platz::text) <= 1000);
