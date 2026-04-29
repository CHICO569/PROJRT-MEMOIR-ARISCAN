import { createClient } from '@supabase/supabase-js'

// ✅ ATTENTION : Bien mettre ".co" à la fin, pas ".com"
const supabaseUrl = 'https://seroxqktllcdjzgyloym.supabase.co';

// TA CLÉ (Celle que tu as donnée. Si ça échoue plus tard, cherche celle qui commence par "eyJ...")
const supabaseKey = 'sb_publishable_j2Egkj70BGsuGFUMT1dH6A_xUIDu1fZ';

export const supabase = createClient(supabaseUrl, supabaseKey);