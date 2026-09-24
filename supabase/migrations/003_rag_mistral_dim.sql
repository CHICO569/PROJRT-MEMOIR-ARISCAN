-- AgriScan+ — ajuste la dimension des colonnes vector(768) -> vector(1024).
-- Bascule Gemini -> Mistral pour les embeddings RAG (voir app/services/embeddings.py :
-- le compte Google associé était banni côté API Generative Language, reproductible
-- sur plusieurs projets neufs). mistral-embed produit des vecteurs de 1024 dimensions
-- (fixe), contre 768 pour gemini-embedding-001 (réduit depuis 3072).
--
-- Sans risque de perte de données : au moment de cette migration, aucune ligne n'a
-- encore d'embedding réel calculé (les tentatives précédentes ont toutes échoué côté
-- clé API avant d'atteindre l'étape d'écriture) — un simple ALTER TYPE suffit, pas
-- besoin de vider les colonnes avant.

alter table savoirs_endogenes
  alter column embedding type vector(1024);

alter table references_institutionnelles
  alter column embedding type vector(1024);

-- Les index ivfflat de 002_rag.sql référencent l'ancienne dimension implicitement
-- (ils sont recréés ici pour être sûrs qu'ils correspondent à la nouvelle colonne).
drop index if exists savoirs_endogenes_embedding_idx;
drop index if exists references_institutionnelles_embedding_idx;

create index savoirs_endogenes_embedding_idx
  on savoirs_endogenes using ivfflat (embedding vector_cosine_ops) with (lists = 10);

create index references_institutionnelles_embedding_idx
  on references_institutionnelles using ivfflat (embedding vector_cosine_ops) with (lists = 10);
