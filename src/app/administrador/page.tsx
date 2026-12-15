import { LockKeyhole, ShieldCheck } from 'lucide-react'
import Link from 'next/link'

import { AdminDashboard } from '@/components/admin/admin-dashboard'
import { AdminLogin } from '@/components/admin/admin-login'
import { isSupabaseConfigured } from '@/lib/supabase/config'
import { getAdminUser } from '@/lib/supabase/admin'

export const metadata = {
  title: 'Administración',
  robots: { index: false, follow: false },
}

export default async function AdminPage() {
  if (!isSupabaseConfigured) {
    return (
      <AdminShell>
        <h1 className="text-3xl font-black">Panel de administración</h1>
        <p className="mt-4 text-muted">
          Supabase aún no está configurado. Completa las variables server-side y aplica la migración
          de la carpeta <code>supabase/migrations</code>.
        </p>
      </AdminShell>
    )
  }

  const user = await getAdminUser()
  return (
    <AdminShell>{user ? <AdminDashboard email={user.email ?? ''} /> : <AdminLogin />}</AdminShell>
  )
}

function AdminShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-background px-5 py-10 text-foreground sm:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="mb-10 flex items-center justify-between border-b border-line pb-6">
          <Link href="/" className="font-display text-xl font-bold">
            Diego Yeferson
          </Link>
          <span className="inline-flex items-center gap-2 text-sm text-muted">
            <LockKeyhole className="size-4" aria-hidden="true" />
            Acceso privado
          </span>
        </header>
        <div className="surface-card rounded-3xl p-6 sm:p-10">{children}</div>
        <p className="mt-6 flex items-center justify-center gap-2 text-xs text-subtle">
          <ShieldCheck className="size-4" aria-hidden="true" />
          Sesión verificada por Supabase Auth · Sin registro público
        </p>
      </div>
    </main>
  )
}
