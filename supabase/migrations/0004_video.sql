-- Übungen: Link zu einem Video.
alter table public.uebungen add column video text check (length(video) <= 500 and video ~ '^https://[^[:space:]]+$');
