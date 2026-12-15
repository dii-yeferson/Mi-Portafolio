import 'server-only'

import { createClient } from '@supabase/supabase-js'

import { getSupabasePublicConfig } from './config'

export function createSupabaseServiceClient() {
  const config = getSupabasePublicConfig()
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!config || !serviceRoleKey) {
    throw new Error('Falta la configuraciÃ³n server-only de Supabase.')
  }

  return createClient(config.url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}
