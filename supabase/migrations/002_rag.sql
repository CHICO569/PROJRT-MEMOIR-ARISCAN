-- AgriScan+ — migration RAG (méthodologie section 9/11 : AgriBot doit s'appuyer sur
-- une vraie recherche vectorielle plutôt que sur des données codées en dur).
-- À exécuter dans Supabase Dashboard > SQL Editor, après supabase/schema.sql.
--
-- Deux corpus RAG distincts, conformes aux 2 niveaux de connaissances externes de la
-- méthodologie (le 3e niveau, "données réelles de la parcelle", est déjà couvert par
-- le diagnostic/ITK de session injecté directement dans le prompt — pas besoin de
-- RAG pour ça) :
--   1. savoirs_endogenes : embedding ajouté sur la table existante (section 11,
--      "savoirs endogènes" — actuellement jamais interrogés par AgriBot).
--   2. references_institutionnelles : nouvelle table pour les documents FAO/ISRA/
--      DAPSA découpés en fragments (remplace la string codée en dur
--      REFERENCES_METHODOLOGIQUES dans AIChatPage.tsx).

create extension if not exists vector;

-- Dimension 768 : choix pragmatique — gemini-embedding-001 supporte une dimension de
-- sortie réduite (output_dimensionality) jusqu'à 768 sans réentraînement, ce qui
-- suffit largement pour la taille de corpus attendue ici (quelques centaines de
-- fragments, pas des millions) et réduit le coût de stockage/recherche par rapport à
-- la dimension native (3072).
alter table savoirs_endogenes add column if not exists embedding vector(768);

create table if not exists references_institutionnelles (
  id uuid primary key default gen_random_uuid(),
  -- Regroupe les fragments d'un même document source (permet de citer "document X,
  -- fragment 3/12" plutôt qu'un fragment isolé sans contexte).
  document_source text not null,
  document_titre text,
  document_url text,
  organisme text,  -- 'FAO' | 'ISRA' | 'DAPSA' | autre, informatif seulement
  chunk_index int not null default 0,
  contenu text not null,
  embedding vector(768),
  created_at timestamptz default now()
);

alter table references_institutionnelles enable row level security;

-- Lecture ouverte à tout utilisateur authentifié (comme savoirs_endogenes) : ce sont
-- des références publiques (FAO/ISRA/DAPSA), pas des données privées.
create policy "authenticated users read references" on references_institutionnelles
  for select using (auth.role() = 'authenticated');

-- Pas de politique insert/update/delete pour les utilisateurs : l'ingestion se fait
-- uniquement côté backend (clé service_role, qui contourne RLS), jamais depuis le
-- frontend — évite qu'un utilisateur authentifié n'injecte du faux contenu "FAO".

-- Index de recherche approximée par similarité cosinus (ivfflat). "lists" volontai-
-- rement bas (10) : adapté à un corpus de quelques centaines à quelques milliers de
-- lignes, pas des millions — à augmenter (règle usuelle sqrt(n_lignes)) si le corpus
-- grossit significativement.
create index if not exists savoirs_endogenes_embedding_idx
  on savoirs_endogenes using ivfflat (embedding vector_cosine_ops) with (lists = 10);

create index if not exists references_institutionnelles_embedding_idx
  on references_institutionnelles using ivfflat (embedding vector_cosine_ops) with (lists = 10);
