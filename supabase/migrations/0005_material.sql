-- Training: Material pro Teil.
alter table public.training_teile add column material text not null default '' check (length(material) <= 2000);
