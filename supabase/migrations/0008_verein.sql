-- Teams: Kürzel des Teams im öffentlichen Trainingsplan des Vereins. Damit erscheinen dessen Zeiten in der Woche.
alter table public.teams add column fcf_team text check (length(fcf_team) between 1 and 40);
