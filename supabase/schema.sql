-- AgriScan+ — schéma Supabase (Postgres)
-- À exécuter dans Supabase Dashboard > SQL Editor.
-- Voir le message de livraison pour savoir qui doit l'exécuter.

create table parcelles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) not null,
  nom text not null,
  lat double precision not null,
  lon double precision not null,
  surface_m2 numeric not null,
  created_at timestamptz default now()
);

create table zones_homogenes (
  id uuid primary key default gen_random_uuid(),
  parcelle_id uuid references parcelles(id) not null,
  numero_zone int not null,
  point_mesure_lat double precision,
  point_mesure_lon double precision,
  created_at timestamptz default now()
);

create table diagnostics (
  id uuid primary key default gen_random_uuid(),
  zone_id uuid references zones_homogenes(id) not null,
  texture_argile numeric,
  texture_sable numeric,
  texture_limon numeric,
  ph numeric,
  azote numeric,
  phosphore numeric,
  potassium numeric,
  conductivite_electrique numeric,
  npk_indicatif_non_valide boolean not null default true,
  sources_json jsonb,
  niveau_confiance text,
  created_at timestamptz default now()
);

create table itk (
  id uuid primary key default gen_random_uuid(),
  zone_id uuid references zones_homogenes(id) not null,
  diagnostic_id uuid references diagnostics(id) not null,
  culture_recommandee text,
  fertilisation_json jsonb,
  irrigation_json jsonb,
  densite_semis_json jsonb,
  niveau_confiance text,
  created_at timestamptz default now()
);

create table savoirs_endogenes (
  id uuid primary key default gen_random_uuid(),
  culture text,
  zone_geo text,
  saison text,
  probleme text,
  pratique text,
  resultat text,
  statut_validation text default 'non_valide',
  votes int default 0,
  created_at timestamptz default now()
);

alter table parcelles enable row level security;
create policy "users see own parcelles" on parcelles for all using (auth.uid() = user_id);

alter table zones_homogenes enable row level security;
create policy "users see own zones" on zones_homogenes for all
  using (exists (select 1 from parcelles where parcelles.id = zones_homogenes.parcelle_id and parcelles.user_id = auth.uid()));

alter table diagnostics enable row level security;
create policy "users see own diagnostics" on diagnostics for all
  using (exists (
    select 1 from zones_homogenes
    join parcelles on parcelles.id = zones_homogenes.parcelle_id
    where zones_homogenes.id = diagnostics.zone_id and parcelles.user_id = auth.uid()
  ));

alter table itk enable row level security;
create policy "users see own itk" on itk for all
  using (exists (
    select 1 from zones_homogenes
    join parcelles on parcelles.id = zones_homogenes.parcelle_id
    where zones_homogenes.id = itk.zone_id and parcelles.user_id = auth.uid()
  ));

-- savoirs_endogenes : connaissance communautaire, pas privée par utilisateur.
-- La colonne user_id trace l'auteur de la soumission.
alter table savoirs_endogenes add column user_id uuid references auth.users(id);

alter table savoirs_endogenes enable row level security;

-- Lecture : ouverte à tout utilisateur authentifié (connaissance communautaire)
create policy "authenticated users read savoirs" on savoirs_endogenes
  for select using (auth.role() = 'authenticated');

-- Création : uniquement en son propre nom
create policy "users insert own savoir" on savoirs_endogenes
  for insert with check (auth.uid() = user_id);

-- Modification/suppression : uniquement ses propres contributions
create policy "users edit own savoir" on savoirs_endogenes
  for update using (auth.uid() = user_id);
create policy "users delete own savoir" on savoirs_endogenes
  for delete using (auth.uid() = user_id);

-- Table séparée pour les votes de validation communautaire
create table savoirs_votes (
  id uuid primary key default gen_random_uuid(),
  savoir_id uuid references savoirs_endogenes(id) not null,
  user_id uuid references auth.users(id) not null,
  valeur int not null check (valeur in (-1, 1)),
  created_at timestamptz default now(),
  unique (savoir_id, user_id)  -- un seul vote par utilisateur par savoir
);

alter table savoirs_votes enable row level security;

create policy "authenticated users read votes" on savoirs_votes
  for select using (auth.role() = 'authenticated');

create policy "users insert own vote" on savoirs_votes
  for insert with check (auth.uid() = user_id);

create policy "users delete own vote" on savoirs_votes
  for delete using (auth.uid() = user_id);

-- Retire la colonne votes de savoirs_endogenes, remplacée par un calcul en temps réel
alter table savoirs_endogenes drop column if exists votes;

-- Vue pour lire le score agrégé sans exposer les votes individuels comme modifiables
create view savoirs_avec_score as
select s.*, coalesce(sum(v.valeur), 0) as score
from savoirs_endogenes s
left join savoirs_votes v on v.savoir_id = s.id
group by s.id;
