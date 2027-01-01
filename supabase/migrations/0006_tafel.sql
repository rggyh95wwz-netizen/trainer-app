-- Übungen: freiwillige Angaben für die Taktiktafel. Die Feldgrösse steht schon in «feld».
alter table public.uebungen
  add column aufstellung text check (aufstellung in ('ring', 'gegen', 'spiel', 'gruppe', 'lauf', 'kreis')),
  add column gruppe_a int check (gruppe_a between 1 and 30),
  add column gruppe_b int check (gruppe_b between 0 and 30),
  add column material text not null default '' check (length(material) <= 2000);   -- pro Feld, zum Beispiel «4 Hütchen, 2 Minitore»
