-- Suppression des index ivfflat sur les embeddings (bug réel trouvé 2026-10-01) —
-- ivfflat fait une recherche APPROXIMATIVE par clusters ("lists") figés au moment de
-- la construction de l'index. Après l'ingestion du corpus AgriBot_Corpus (+1207
-- fragments) puis des fiches maladies tomate (+12), l'index existant
-- (lists=10, construit sur l'ancien corpus ~1214 lignes) ne retrouvait plus certains
-- documents pourtant parmi les plus pertinents : une requête test sur "taches sur les
-- feuilles de tomate" ne renvoyait AUCUNE des 12 fiches maladies fraîchement ingérées
-- dans le top 10 via l'index (alors qu'elles scoraient 0.81-0.84, au-dessus de tout le
-- top 10 affiché), mais les retrouvait correctement en recherche exacte (séquentielle).
--
-- REINDEX échoue sur cette instance Supabase (maintenance_work_mem=32MB, 40MB requis),
-- et au vu de la taille du corpus (~2400 lignes, largement sous le seuil où un index
-- approximatif devient nécessaire), la recherche exacte reste rapide en pratique et
-- élimine complètement cette classe de bug (plus besoin de REINDEX après chaque
-- ingestion future). Si le corpus grossit significativement (dizaines de milliers de
-- lignes), reconsidérer un index HNSW (meilleur rappel par défaut que ivfflat, pas de
-- "lists" à calibrer) plutôt que de réintroduire ivfflat.
drop index if exists references_institutionnelles_embedding_idx;
drop index if exists savoirs_endogenes_embedding_idx;
