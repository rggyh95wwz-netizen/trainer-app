-- Übungen: eigenes Feld für das Video, in dem Trainer über die Übung sprechen. «video» zeigt nur noch die Übung selbst.
alter table public.uebungen
  add column video_kommentar text check (length(video_kommentar) <= 500 and video_kommentar ~ '^https://[^[:space:]]+$');
