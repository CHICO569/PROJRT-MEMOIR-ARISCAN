-- Colonne fiabilite sur messages_agribot (2026-10-01, étape 2/2 historique) — nécessaire
-- pour réafficher à l'identique (sources, fiabilité, vidéos) une ancienne conversation
-- rouverte depuis le panneau d'historique. sources/videos existaient déjà (migration 011)
-- mais fiabilite n'avait jamais été persistée alors qu'elle est calculée à chaque réponse
-- (voir routers/agribot.py::post_repondre) — sans cette colonne, rouvrir une ancienne
-- discussion aurait perdu le badge de fiabilité affiché la première fois.
alter table messages_agribot add column if not exists fiabilite text;
