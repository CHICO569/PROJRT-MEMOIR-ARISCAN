-- AgriScan+ — TÂCHE 2 : colonnes médias + bucket Supabase Storage pour les savoirs
-- endogènes (méthodologie section 10.1 : "contributions participatives", photo/audio/
-- vidéo comme dans le formulaire KoboToolbox déjà utilisé pour l'enquête terrain).

alter table savoirs_endogenes add column if not exists photo_url text;
alter table savoirs_endogenes add column if not exists audio_url text;
alter table savoirs_endogenes add column if not exists video_url text;

-- Bucket Storage : lecture publique (les savoirs sont une connaissance communautaire,
-- pas privée — cohérent avec la policy "authenticated users read savoirs" déjà en
-- place sur la table), écriture réservée au backend (service_role, qui contourne les
-- policies ci-dessous de toute façon — voir services/storage_service.py).
insert into storage.buckets (id, name, public)
values ('savoirs-endogenes-media', 'savoirs-endogenes-media', true)
on conflict (id) do nothing;

create policy "public read savoirs media" on storage.objects
  for select using (bucket_id = 'savoirs-endogenes-media');

-- Policy d'insertion pour un éventuel upload direct depuis le frontend plus tard
-- (aujourd'hui l'upload passe par le backend en service_role, qui n'est de toute
-- façon jamais soumis aux policies RLS — cette policy est un filet de sécurité, pas
-- le chemin utilisé actuellement).
create policy "authenticated users upload savoirs media" on storage.objects
  for insert with check (bucket_id = 'savoirs-endogenes-media' and auth.role() = 'authenticated');
