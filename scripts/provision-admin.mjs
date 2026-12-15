import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
const email = process.env.ADMIN_EMAIL?.trim().toLowerCase()

if (!supabaseUrl || !serviceRoleKey || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  throw new Error(
    'Define NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY y ADMIN_EMAIL válidos.',
  )
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

let existingUser
for (let page = 1; ; page += 1) {
  const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 })
  if (error) throw new Error(`No se pudo buscar la cuenta admin: ${error.message}`)
  existingUser = data.users.find((user) => user.email?.toLowerCase() === email)
  if (existingUser || data.users.length < 1000) break
}

let invited = false
if (!existingUser) {
  const { data, error } = await supabase.auth.admin.inviteUserByEmail(email)
  if (error) throw new Error(`No se pudo invitar la cuenta admin: ${error.message}`)
  existingUser = data.user
  invited = true
}

if (!existingUser?.id)
  throw new Error('Supabase no devolvió el identificador de la cuenta invitada.')

const { error } = await supabase
  .from('admin_users')
  .upsert({ user_id: existingUser.id }, { onConflict: 'user_id' })
if (error) throw new Error(`No se pudo habilitar el acceso de administrador: ${error.message}`)

console.log(
  invited
    ? `Invitación enviada a ${email}; la cuenta quedó aprovisionada como administradora.`
    : `La cuenta existente ${email} quedó aprovisionada como administradora.`,
)
