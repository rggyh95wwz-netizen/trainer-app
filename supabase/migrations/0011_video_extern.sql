-- Übungen: Manche Videos lassen sich nur auf YouTube ansehen. Dann zeigt die App einen Link statt des Players.
alter table public.uebungen add column video_extern boolean not null default false;
