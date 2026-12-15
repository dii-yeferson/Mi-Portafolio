'use client'

import { createBrowserClient } from '@supabase/ssr'

import { getSupabasePublicConfig } from './config'

let client: ReturnType<typeof createBrowserClient> | undefined

export function createSupabaseBrowserClient() {
  if (client) return client
  const config = getSupabasePublicConfig()
  if (!config) throw new Error('Supabase no estÃ¡ configurado.')
  client = createBrowserClient(config.url, config.anonKey)
  return client
}
