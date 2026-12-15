'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

import { createSupabaseBrowserClient } from '@/lib/supabase/browser'

export function AdminLogin() {
  const router = useRouter()
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  async function signIn(formData: FormData) {
    setPending(true)
    setError('')
    const email = String(formData.get('email') ?? '').trim()
    const password = String(formData.get('password') ?? '')
    try {
      const { error: authError } = await createSupabaseBrowserClient().auth.signInWithPassword({
        email,
        password,
      })
      if (authError) {
        setError('No se pudo iniciar sesión. Revisa tus credenciales o solicita una invitación.')
        return
      }
      router.refresh()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo iniciar sesión.')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <p className="label">Área privada</p>
      <h1 className="mt-3 text-3xl font-black tracking-tight">Iniciar sesión</h1>
      <p className="mt-3 text-muted">
        Usa la cuenta de administración aprovisionada para este sitio.
      </p>
      <form action={signIn} className="mt-8 space-y-5">
        <label className="block text-sm font-bold">
          Correo electrónico
          <input
            name="email"
            type="email"
            autoComplete="username"
            required
            className="input mt-2 w-full"
          />
        </label>
        <label className="block text-sm font-bold">
          Contraseña
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className="input mt-2 w-full"
          />
        </label>
        {error ? (
          <p role="alert" className="text-sm font-semibold text-danger">
            {error}
          </p>
        ) : null}
        <button type="submit" disabled={pending} className="btn btn-primary w-full">
          {pending ? 'Verificando…' : 'Entrar al panel'}
        </button>
      </form>
    </div>
  )
}
