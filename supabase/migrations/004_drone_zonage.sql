-- AgriScan+ — TÂCHE 1 : vrai pipeline Agent Drone/IA (méthodologie section 5.2/6.2).
-- Ajoute la colonne pour persister l'espèce bio-indicatrice dominante identifiée par
-- zone (clustering DBSCAN + classification par image, voir agents/drone_ia_agent.py).

alter table zones_homogenes add column if not exists classe_vegetation text;
