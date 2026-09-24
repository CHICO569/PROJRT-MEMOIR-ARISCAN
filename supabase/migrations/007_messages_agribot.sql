-- Historique de conversation AgriBot (refonte 2026-09-24 : architecture RAG à
-- garde-fous, question+réponse persistées pour donner un vrai historique court au
-- prompt système, au lieu de repartir de zéro à chaque message).
create table if not exists messages_agribot (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  role text not null check (role in ('user', 'assistant')),
  contenu text not null,
  intention text,
  sources jsonb,
  created_at timestamptz not null default now()
);

create index if not exists messages_agribot_user_id_created_at_idx
  on messages_agribot (user_id, created_at desc);

alter table messages_agribot enable row level security;

create policy "messages_agribot select owner" on messages_agribot
  for select using (auth.uid() = user_id);
