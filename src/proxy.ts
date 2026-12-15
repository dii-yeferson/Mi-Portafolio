import { createServerClient } from '@supabase/ssr'
import { type NextRequest, NextResponse } from 'next/server'

import { getSupabasePublicConfig } from '@/lib/supabase/config'

/**
 * Enrutado por idioma (Next 16 `proxy`).
 *
 * - `/en/...` se sirve tal cual (segmento `[lang] = en`).
 * - `/es/...` se sirve igual; su `canonical` apunta a la versión sin prefijo.
 * - El resto se reescribe en silencio a `/es/...`: el español no lleva prefijo.
 */
const PASSTHROUGH = new Set(['/cv', '/administrador', '/studio'])

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  if (pathname === '/administrador' || pathname.startsWith('/administrador/')) {
    const config = getSupabasePublicConfig()
    if (config) {
      let response = NextResponse.next({ request })
      const supabase = createServerClient(config.url, config.anonKey, {
        cookies: {
          getAll() {
            return request.cookies.getAll()
          },
          setAll(cookiesToSet) {
            for (const { name, value } of cookiesToSet) request.cookies.set(name, value)
            response = NextResponse.next({ request })
            for (const { name, value, options } of cookiesToSet) {
              response.cookies.set(name, value, options)
            }
          },
        },
      })
      await supabase.auth.getUser()
      return response
    }
  }
  if ([...PASSTHROUGH].some((path) => pathname === path || pathname.startsWith(`${path}/`))) {
    return NextResponse.next()
  }

  if (pathname === '/en' || pathname.startsWith('/en/')) return NextResponse.next()

  // `/es/...` también se sirve (la URL canónica de esas páginas es la que no lleva prefijo).
  if (pathname === '/es' || pathname.startsWith('/es/')) return NextResponse.next()

  const url = request.nextUrl.clone()
  url.pathname = `/es${pathname === '/' ? '' : pathname}`
  url.search = search
  return NextResponse.rewrite(url)
}

export const config = {
  // Fuera: API, Studio, recursos de Next y archivos con extensión (imágenes, robots.txt, sitemap.xml…).
  matcher: ['/((?!api|studio|_next|.*\\..*).*)'],
}
