import { createClient } from '@supabase/supabase-js'

// 1. Ton URL (La bonne, celle en .co)
const supabaseUrl = 'https://seroxqktllcdjzgyloym.supabase.co';

// 2. Ta Clé (Celle que tu viens de donner)
const supabaseKey = 'sb_publishable_j2Egkj70BGsuGFUMT1dH6A_xUIDu1fZ';

export const supabase = createClient(supabaseUrl, supabaseKey);