'use client'

import { ArrowLeft, ArrowRight, Eye, EyeOff, LockKeyhole, ShieldCheck } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { useRouter } from 'next/navigation'

import { createSupabaseBrowserClient } from '@/lib/supabase/browser'

export function AdminLogin() {
  const router = useRouter()
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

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
        setError(
          'No se pudo iniciar sesión. Revisa el correo y la contraseña e inténtalo de nuevo.',
        )
        return
      }
      router.refresh()
    } catch {
      setError(
        'No se pudo conectar con el servicio de acceso. Comprueba tu conexión e inténtalo de nuevo.',
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="relative grid min-h-screen overflow-hidden bg-[#100f0e] text-[#f4eee7] lg:grid-cols-[1.05fr_.95fr]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_20%_5%,rgba(178,119,73,.17),transparent_40%),radial-gradient(ellipse_at_90%_100%,rgba(115,75,48,.15),transparent_45%)]"
      />
      <section className="relative hidden min-h-screen flex-col justify-between border-r border-white/10 p-12 lg:flex xl:p-16">
        <Link
          href="/"
          className="inline-flex w-fit items-center gap-3 text-sm text-[#c8b8a8] transition hover:text-white"
        >
          <ArrowLeft className="size-4" />
          Volver al portafolio
        </Link>
        <div className="max-w-xl">
          <span className="grid size-14 place-items-center rounded-2xl border border-[#c48d5d]/45 bg-[#be895e]/10 font-serif text-2xl text-[#edbd92]">
            Y
          </span>
          <p className="mt-8 text-xs uppercase tracking-[.25em] text-[#b78e6c]">Espacio privado</p>
          <h1 className="mt-4 font-serif text-6xl leading-[1.04]">
            Tu trabajo,
            <br />
            <span className="italic text-[#d7a477]">bien presentado.</span>
          </h1>
          <p className="mt-6 max-w-md text-base leading-7 text-[#a99d92]">
            Gestiona proyectos, certificaciones y contenido de tu portafolio desde un solo lugar.
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs text-[#91857b]">
          <ShieldCheck className="size-4 text-[#bf986f]" />
          Acceso protegido · Solo administradores autorizados
        </div>
      </section>
      <section className="relative flex min-h-screen items-center justify-center px-5 py-12 sm:px-10">
        <Link
          href="/"
          className="absolute left-5 top-6 inline-flex items-center gap-2 text-sm text-[#b5a89c] lg:hidden"
        >
          <ArrowLeft className="size-4" />
          Portafolio
        </Link>
        <div className="w-full max-w-[440px]">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="grid size-11 place-items-center rounded-xl border border-[#c48d5d]/45 bg-[#be895e]/10 font-serif text-xl text-[#edbd92]">
              Y
            </span>
            <span>
              <strong className="block font-serif text-xl">Yeferson</strong>
              <small className="text-xs text-[#9d9288]">Panel de administración</small>
            </span>
          </div>
          <div className="rounded-[28px] border border-white/10 bg-[#191715]/90 p-6 shadow-[0_30px_100px_rgba(0,0,0,.45)] sm:p-9">
            <div className="mb-7 grid size-12 place-items-center rounded-2xl border border-[#c48d5d]/35 bg-[#be895e]/10 text-[#e4b386]">
              <LockKeyhole className="size-5" />
            </div>
            <p className="text-xs uppercase tracking-[.2em] text-[#b78e6c]">
              Acceso de administrador
            </p>
            <h2 className="mt-2 font-serif text-4xl">Bienvenido</h2>
            <p className="mt-2 text-sm leading-6 text-[#a99d92]">
              Inicia sesión con las credenciales privadas de tu cuenta.
            </p>
            <form action={signIn} className="mt-8 space-y-5">
              <label className="grid gap-2 text-sm font-medium text-[#e0d8cf]">
                Correo electrónico
                <input
                  name="email"
                  type="email"
                  autoComplete="username"
                  inputMode="email"
                  placeholder="nombre@correo.com"
                  required
                  autoFocus
                  className="h-12 rounded-xl border border-white/10 bg-[#100f0e] px-4 text-base outline-none transition placeholder:text-[#726960] focus:border-[#c48d5d]/70 focus:ring-2 focus:ring-[#c48d5d]/15"
                />
              </label>
              <label className="grid gap-2 text-sm font-medium text-[#e0d8cf]">
                Contraseña
                <span className="relative block">
                  <input
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Tu contraseña"
                    required
                    className="h-12 w-full rounded-xl border border-white/10 bg-[#100f0e] px-4 pr-12 text-base outline-none transition placeholder:text-[#726960] focus:border-[#c48d5d]/70 focus:ring-2 focus:ring-[#c48d5d]/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    className="absolute right-3 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-[#978b80] hover:bg-white/5 hover:text-white"
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </span>
              </label>
              {error ? (
                <p
                  role="alert"
                  className="rounded-xl border border-red-900/50 bg-red-950/25 px-4 py-3 text-sm leading-5 text-red-300"
                >
                  {error}
                </p>
              ) : null}
              <button
                type="submit"
                disabled={pending}
                className="group flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#e2b184] to-[#bd8056] px-5 text-sm font-semibold text-[#27180f] shadow-lg shadow-[#9a6137]/10 transition hover:brightness-110 disabled:cursor-wait disabled:opacity-60"
              >
                {pending ? 'Verificando acceso…' : 'Entrar al panel'}
                {!pending ? (
                  <ArrowRight className="size-4 transition group-hover:translate-x-1" />
                ) : null}
              </button>
            </form>
            <p className="mt-6 text-center text-xs leading-5 text-[#81766d]">
              El registro público está desactivado.
              <br />
              Si necesitas acceso, contacta al administrador del sitio.
            </p>
          </div>
          <p className="mt-6 text-center text-xs text-[#746b63]">
            Yeferson · Portafolio profesional
          </p>
        </div>
      </section>
    </main>
  )
}
