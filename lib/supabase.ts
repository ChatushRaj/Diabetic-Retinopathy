// lib/supabase.ts
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://REMOVED_PROJECT.supabase.co'
const supabaseAnonKey = 'REMOVED_SUPABASE_KEY'

export const supabase = createClient(supabaseUrl, supabaseAnonKey)
