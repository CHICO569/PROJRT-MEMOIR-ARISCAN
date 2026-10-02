-- Index HNSW sur les deux corpus RAG (remplace les ivfflat supprimes en 010).
-- HNSW n'a pas le defaut d'ivfflat : les lignes inserees apres coup restent
-- retrouvables sans REINDEX. Si le build echoue faute de memoire, executer avant :
--   SET maintenance_work_mem = '128MB';
create index if not exists references_institutionnelles_hnsw_idx
  on references_institutionnelles using hnsw (embedding vector_cosine_ops);

create index if not exists savoirs_endogenes_hnsw_idx
  on savoirs_endogenes using hnsw (embedding vector_cosine_ops);
