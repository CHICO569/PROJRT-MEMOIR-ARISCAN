-- Ressources vidéo (4e revue AgriBot, 2026-09-25) — vidéos Access Agriculture en
-- wolof (+ lien français), catalogue fourni par l'utilisateur
-- (backend/data/AgriBot_Corpus/videos_wolof_insert.sql). Contenu public/éducatif,
-- même politique RLS que references_institutionnelles (lecture ouverte aux
-- utilisateurs authentifiés, écriture réservée au backend via service_role).
create table if not exists ressources_video (
  id serial primary key,
  titre text not null,
  titre_fr text,
  theme text not null,
  cultures text[],
  langue text not null,
  url text not null,
  url_fr text,
  source text not null,
  licence text
);

alter table ressources_video enable row level security;

create policy "authenticated users read ressources_video" on ressources_video
  for select using (auth.role() = 'authenticated');
