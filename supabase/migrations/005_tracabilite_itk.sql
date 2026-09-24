-- AgriScan+ — TÂCHE 3bis : persistance de la traçabilité (méthodologie section 14).
-- Avant cette migration, routers/itk.py calculait une liste de traçabilité à chaque
-- appel mais ne la sauvegardait jamais — perdue dès la réponse HTTP envoyée.

create table if not exists tracabilite_itk (
  id uuid primary key default gen_random_uuid(),
  itk_id uuid references itk(id) not null,
  champ text not null,
  valeur text,
  source text,
  agent_responsable text not null,
  regle_appliquee text,
  niveau_confiance text,
  created_at timestamptz default now()
);

create index if not exists tracabilite_itk_itk_id_idx on tracabilite_itk (itk_id);

alter table tracabilite_itk enable row level security;

-- Lecture ouverte à tout utilisateur authentifié qui peut déjà lire l'ITK parent
-- (même politique de visibilité que la table itk elle-même).
create policy "users see own itk tracabilite" on tracabilite_itk for select
  using (exists (
    select 1 from itk
    join zones_homogenes on zones_homogenes.id = itk.zone_id
    join parcelles on parcelles.id = zones_homogenes.parcelle_id
    where itk.id = tracabilite_itk.itk_id and parcelles.user_id = auth.uid()
  ));

-- Pas de politique insert/update/delete pour les utilisateurs : uniquement écrit par
-- le backend (via la connexion directe asyncpg, qui contourne RLS), jamais depuis le
-- frontend.
