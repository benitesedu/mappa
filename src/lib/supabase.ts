import { createClient } from '@supabase/supabase-js'

const supabaseUrl = String(import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/$/, '')
const supabaseAnonKey = String(import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim()
const isSecretKey = supabaseAnonKey.startsWith('sb_secret_')

export const supabaseConfigError = isSecretKey ? 'secret-key' : !supabaseUrl || !supabaseAnonKey ? 'not-configured' : null

export const supabase = !supabaseConfigError
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null

export const isSupabaseConfigured = Boolean(supabase)

export function requireSupabase() {
  if (!supabase) {
    throw new Error(supabaseConfigError === 'secret-key'
      ? 'A chave sb_secret não pode ser usada no navegador. Use uma chave sb_publishable.'
      : 'Supabase não está configurado. Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY.')
  }
  return supabase
}
