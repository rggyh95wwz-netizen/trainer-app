-- Übungen: welcher Teil des Videos in der App läuft, in Sekunden ab Anfang. Ohne Angabe läuft das ganze Video.
alter table public.uebungen
  add column video_ab int check (video_ab between 0 and 36000),
  add column video_bis int check (video_bis between 1 and 36000),
  add constraint uebungen_video_ausschnitt check (video_bis > coalesce(video_ab, 0));
