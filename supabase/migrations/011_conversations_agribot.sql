-- Conversations AgriBot (2026-10-01, étape 1/2 : mémoire multi-tours d'abord, panneau
-- d'historique ensuite) — corrige deux problèmes réels confirmés dans le code existant :
-- `messages_agribot` (migration 007) était écrit à chaque réponse mais JAMAIS relu
-- (grep sur routers/agribot.py : aucun SELECT), donc (1) AgriBot ne se souvenait de
-- rien d'un message à l'autre dans une même discussion ("et pour le piment ?" repartait
-- de zéro), et (2) rien n'existait pour qu'un utilisateur retrouve une ancienne
-- discussion. Cette migration pose le schéma complet des deux étapes ; seule l'étape 1
-- (mémoire) est câblée côté backend pour l'instant.
create table if not exists conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  titre text not null default 'Nouvelle conversation',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists conversations_user_id_updated_at_idx
  on conversations (user_id, updated_at desc);

alter table conversations enable row level security;

create policy "conversations select owner" on conversations
  for select using (auth.uid() = user_id);

-- messages_agribot étendu plutôt que remplacé par une nouvelle table : la table existe
-- déjà en production avec sa propre politique RLS (migration 007), pas de raison de la
-- dupliquer sous un autre nom.
alter table messages_agribot add column if not exists conversation_id uuid references conversations(id) on delete cascade;
alter table messages_agribot add column if not exists videos jsonb;

create index if not exists messages_agribot_conversation_id_created_at_idx
  on messages_agribot (conversation_id, created_at);
