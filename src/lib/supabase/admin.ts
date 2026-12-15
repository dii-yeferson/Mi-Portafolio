import 'server-only'

import { redirect } from 'next/navigation'

import { createSupabaseServerClient } from './server'

export async function getAdminUser() {
  const supabase = await createSupabaseServerClient()
  const { data: authData, error: authError } = await supabase.auth.getUser()
  if (authError || !authData.user) return null

  const { data: membership, error } = await supabase
    .from('admin_users')
    .select('user_id')
    .eq('user_id', authData.user.id)
    .maybeSingle()
  if (error) throw new Error(`No se pudo verificar el acceso de administrador: ${error.message}`)
  return membership ? authData.user : null
}

export async function requireAdminUser() {
  const user = await getAdminUser()
  if (!user) redirect('/administrador')
  return user
}
