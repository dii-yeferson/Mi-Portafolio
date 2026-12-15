import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { z } from 'zod'

import { isLinkedInPicture } from '@/lib/auth/linkedin'
import { authorKey, decodeSession, getAuthSecret, SESSION_COOKIE } from '@/lib/auth/session'
import { getMailerConfig, sendEmail } from '@/lib/contact/mailer'
import { isAllowedOrigin, jsonError, NO_STORE_HEADERS } from '@/lib/http'
import { createRateLimiter, getClientIp } from '@/lib/rate-limit'
import { RECOMMENDATION_LIMITS, recommendationSchema } from '@/lib/recommendations'
import { submitRecommendation } from '@/lib/content/data'
import { isSupabaseConfigured } from '@/lib/supabase/config'
import { createSupabaseServiceClient } from '@/lib/supabase/service'

/** 3 envíos cada 10 minutos por IP. */
const limiter = createRateLimiter({ limit: 3, windowMs: 10 * 60 * 1000 })

/**
 * Guarda una recomendación como «Pendiente». La identidad viene de la sesión
 * firmada de LinkedIn (nunca del cuerpo de la petición): nadie puede firmar
 * en nombre de otra persona.
 */
export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request)) return jsonError(403, 'forbidden_origin', 'Origen no permitido.')

  const secret = getAuthSecret()
  const session = decodeSession(request.cookies.get(SESSION_COOKIE)?.value, secret)
  if (!secret || !session) return jsonError(401, 'session_expired', 'Inicia sesión con LinkedIn.')

  const rate = limiter.check(getClientIp(request.headers))
  if (!rate.allowed) {
    return jsonError(429, 'rate_limited', 'Demasiados envíos.', {
      headers: { 'Retry-After': String(rate.retryAfterSeconds) },
    })
  }

  const raw = await request.text()
  if (new TextEncoder().encode(raw).byteLength > RECOMMENDATION_LIMITS.bodyBytes) {
    return jsonError(413, 'payload_too_large', 'El texto es demasiado largo.')
  }
  let payload: unknown
  try {
    payload = JSON.parse(raw)
  } catch {
    return jsonError(400, 'invalid_json', 'El cuerpo no es JSON válido.')
  }
  const parsed = recommendationSchema.safeParse(payload)
  if (!parsed.success) {
    return jsonError(422, 'validation_error', 'Revisa los campos.', {
      extra: { fieldErrors: z.flattenError(parsed.error).fieldErrors },
    })
  }

  if (!isSupabaseConfigured)
    return jsonError(503, 'not_configured', 'Las recomendaciones no están activas.')

  const key = authorKey(session.sub, secret)
  let photoUrl: string | null = null
  if (isLinkedInPicture(session.picture)) {
    try {
      const image = await fetch(session.picture, { signal: AbortSignal.timeout(8000) })
      const contentType = image.headers.get('content-type')?.split(';')[0] ?? ''
      const contentLength = Number(image.headers.get('content-length') ?? 0)
      if (
        image.ok &&
        ['image/jpeg', 'image/png', 'image/webp'].includes(contentType) &&
        (!contentLength || contentLength <= 3 * 1024 * 1024)
      ) {
        const bytes = Buffer.from(await image.arrayBuffer())
        if (bytes.byteLength <= 3 * 1024 * 1024) {
          const client = createSupabaseServiceClient()
          const extension =
            contentType === 'image/png' ? 'png' : contentType === 'image/webp' ? 'webp' : 'jpg'
          const path = `recommendations/${key}.${extension}`
          const { error: uploadError } = await client.storage
            .from('site-media')
            .upload(path, bytes, { contentType, upsert: true })
          if (uploadError) throw uploadError
          const { data: publicUrl } = client.storage.from('site-media').getPublicUrl(path)
          photoUrl = publicUrl.publicUrl
        }
      }
    } catch (error) {
      console.warn(
        '[recommendations] foto no disponible:',
        error instanceof Error ? error.message : error,
      )
    }
  }

  const data = parsed.data
  let inserted: boolean
  try {
    inserted = await submitRecommendation({
      authorKey: key,
      authorName: session.name,
      relationship: data.relationship,
      role: data.role,
      organization: data.organization || null,
      profileUrl: data.profileUrl || null,
      message: data.message,
      language: data.lang,
      authorPhotoUrl: photoUrl,
    })
  } catch (error) {
    console.error(
      '[recommendations] No se pudo guardar:',
      error instanceof Error ? error.message : 'error desconocido',
    )
    return jsonError(503, 'storage_unavailable', 'No se pudo guardar la recomendación.')
  }
  if (!inserted) {
    return jsonError(409, 'already_submitted', 'Ya existe una recomendación para esta cuenta.')
  }

  // Aviso al dueño del sitio (opcional).
  const mailer = getMailerConfig()
  const recipient = process.env.CONTACT_TO_EMAIL?.trim()
  if (mailer && recipient) {
    await sendEmail(mailer, {
      to: recipient,
      replyTo: recipient,
      subject: `Nueva recomendación de ${session.name}`,
      text: `${session.name} (${data.role}${data.organization ? `, ${data.organization}` : ''}) dejó una recomendación.\n\n${data.message}\n\nApruébala en /administrador → Recomendaciones → pending.`,
    }).catch((error: unknown) => console.warn('[recommendations] aviso no enviado:', error))
  }

  return NextResponse.json({ ok: true }, { status: 201, headers: NO_STORE_HEADERS })
}
