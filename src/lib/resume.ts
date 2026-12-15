import { toFileSlug } from './url'

/** Nombre de descarga del CV, p. ej. `CV-Diego-Yeferson.pdf`. */
export function buildResumeFilename(displayName: string | null | undefined): string {
  const slug = toFileSlug(displayName ?? '')
  return slug ? `CV-${slug}.pdf` : 'CV.pdf'
}

/**
 * Construye la URL de descarga directa del CV alojado en Supabase Storage.
 * El parámetro `dl` fuerza la descarga con un nombre legible.
 * `Content-Disposition: attachment` y el nombre indicado.
 *
 * Acepta únicamente el bucket público del proyecto configurado, evitando
 * redirecciones abiertas hacia hosts controlados por terceros.
 */
export function buildResumeDownloadUrl(
  assetUrl: string | null | undefined,
  displayName: string | null | undefined,
): string | null {
  if (!assetUrl) return null
  let url: URL
  try {
    url = new URL(assetUrl)
  } catch {
    return null
  }
  if (url.username || url.password) return null

  const isSanityFile =
    url.protocol === 'https:' &&
    url.hostname === 'cdn.sanity.io' &&
    url.pathname.startsWith('/files/')
  if (isSanityFile) {
    url.searchParams.set('dl', buildResumeFilename(displayName))
    return url.toString()
  }

  const configuredUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  if (!configuredUrl) return null
  let supabaseUrl: URL
  try {
    supabaseUrl = new URL(configuredUrl)
  } catch {
    return null
  }
  const localHttp =
    process.env.NODE_ENV !== 'production' &&
    ['localhost', '127.0.0.1'].includes(supabaseUrl.hostname)
  const isSupabaseDocument =
    (url.protocol === 'https:' && supabaseUrl.protocol === 'https:') ||
    (localHttp && url.protocol === 'http:' && supabaseUrl.protocol === 'http:')
      ? url.hostname === supabaseUrl.hostname &&
        url.port === supabaseUrl.port &&
        url.pathname.startsWith('/storage/v1/object/public/site-media/documents/')
      : false
  if (!isSupabaseDocument) return null
  url.searchParams.set('dl', buildResumeFilename(displayName))
  return url.toString()
}
