-- Colonne zone sur references_institutionnelles (4e revue AgriBot, 2026-09-25) —
-- le corpus fourni par l'utilisateur (backend/data/AgriBot_Corpus/catalogue_corpus.csv)
-- couvre des documents hors Sénégal (RECA Niger, ICRISAT Afrique, CIRAD Afrique de
-- l'Ouest...). La source affichée doit préciser la zone géographique pour ces
-- documents (ex. "RECA Niger — pratique sahélienne"), pour ne pas laisser croire
-- qu'une pratique validée ailleurs s'applique telle quelle au bassin arachidier.
alter table references_institutionnelles add column if not exists zone text;
