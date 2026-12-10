import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const CONFIG_KEY = 'hh-supabase-config'

export interface SupabaseConfig {
  url: string
  key: string
}

/** Config fournie au build (variables GitHub) ou saisie dans l'app. */
export function readConfig(): SupabaseConfig | null {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
  const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined
  if (url && key) return { url, key }
  try {
    const raw = localStorage.getItem(CONFIG_KEY)
    if (raw) {
      const c = JSON.parse(raw) as SupabaseConfig
      if (c.url && c.key) return c
    }
  } catch {
    /* config illisible : on repart de zéro */
  }
  return null
}

export function saveConfig(c: SupabaseConfig) {
  localStorage.setItem(CONFIG_KEY, JSON.stringify({ url: c.url.trim().replace(/\/$/, ''), key: c.key.trim() }))
}

export function clearConfig() {
  localStorage.removeItem(CONFIG_KEY)
}

export function configFromBuild() {
  return Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_KEY)
}

let client: SupabaseClient | null = null

export function supa(): SupabaseClient | null {
  if (client) return client
  const c = readConfig()
  if (!c) return null
  client = createClient(c.url, c.key, {
    auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    realtime: { params: { eventsPerSecond: 5 } },
  })
  return client
}

/** Adresse de retour après la connexion Google (sans le #). */
export function redirectUrl() {
  return window.location.origin + window.location.pathname
}
