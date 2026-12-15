import { timingSafeEqual } from 'node:crypto'
import { revalidateTag } from 'next/cache'
import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { parseBody } from 'next-sanity/webhook'

import { jsonError, NO_STORE_HEADERS } from '@/lib/http'
import { isCacheTag } from '@/sanity/lib/tags'

type SanityWebhookPayload = { _type?: unknown; _id?: unknown }

const CONTENT_TAGS = new Set([
  'siteSettings',
  'project',
  'certification',
  'socialLink',
  'recommendation',
  'ambientMusic',
])

function hasValidSecret(request: NextRequest, expected: string): boolean {
  const supplied = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? ''
  const receivedBytes = Buffer.from(supplied)
  const expectedBytes = Buffer.from(expected)
  return (
    receivedBytes.byteLength === expectedBytes.byteLength &&
    timingSafeEqual(receivedBytes, expectedBytes)
  )
}

async function readBoundedBody(request: NextRequest, limit: number) {
  const reader = request.body?.getReader()
  if (!reader) return { bytes: new Uint8Array(), tooLarge: false }

  const chunks: Uint8Array[] = []
  let byteLength = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    byteLength += value.byteLength
    if (byteLength > limit) {
      await reader.cancel()
      return { bytes: null, tooLarge: true }
    }
    chunks.push(value)
  }

  const bytes = new Uint8Array(byteLength)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return { bytes, tooLarge: false }
}

export async function POST(request: NextRequest) {
  const contentSecret = process.env.CONTENT_REVALIDATE_SECRET?.trim()
  const sanitySecret = process.env.SANITY_REVALIDATE_SECRET?.trim()
  const isContentRequest =
    Boolean(contentSecret) &&
    request.headers.get('authorization')?.toLowerCase().startsWith('bearer ')

  if (isContentRequest && contentSecret) {
    if (!hasValidSecret(request, contentSecret)) {
      return jsonError(401, 'invalid_signature', 'Credencial de revalidación inválida.')
    }

    let payload: unknown
    try {
      const { bytes, tooLarge } = await readBoundedBody(request, 4_096)
      if (tooLarge || !bytes) {
        return jsonError(413, 'payload_too_large', 'El cuerpo supera el tamaño permitido.')
      }
      payload = JSON.parse(new TextDecoder().decode(bytes))
    } catch {
      return jsonError(400, 'invalid_body', 'El cuerpo debe ser JSON válido.')
    }
    if (
      payload === null ||
      typeof payload !== 'object' ||
      !('tags' in payload) ||
      !Array.isArray(payload.tags) ||
      payload.tags.length === 0 ||
      payload.tags.length > CONTENT_TAGS.size ||
      !payload.tags.every((tag) => typeof tag === 'string' && CONTENT_TAGS.has(tag))
    ) {
      return jsonError(400, 'invalid_tags', 'Incluye etiquetas de contenido válidas.')
    }

    const tags = [...new Set(payload.tags)]
    for (const tag of tags) revalidateTag(tag, { expire: 0 })
    return NextResponse.json({ revalidated: true, tags }, { headers: NO_STORE_HEADERS })
  }

  if (!sanitySecret) {
    return jsonError(503, 'not_configured', 'La revalidación no está configurada.')
  }

  let parsed: Awaited<ReturnType<typeof parseBody<SanityWebhookPayload>>>
  try {
    parsed = await parseBody<SanityWebhookPayload>(request, sanitySecret)
  } catch (error) {
    return error instanceof SyntaxError
      ? jsonError(400, 'invalid_body', 'El cuerpo del webhook no es JSON válido.')
      : jsonError(401, 'invalid_signature', 'Firma del webhook inválida o ausente.')
  }
  if (!parsed.isValidSignature) {
    return jsonError(401, 'invalid_signature', 'Firma del webhook inválida o ausente.')
  }

  const type = parsed.body?._type
  if (typeof type !== 'string' || type.length === 0) {
    return jsonError(400, 'missing_type', 'El webhook debe incluir el campo _type.')
  }
  if (!isCacheTag(type)) {
    return NextResponse.json(
      { revalidated: false, ignored: type, now: Date.now() },
      { headers: NO_STORE_HEADERS },
    )
  }

  revalidateTag(type, { expire: 0 })
  return NextResponse.json(
    { revalidated: true, tags: [type], now: Date.now() },
    { headers: NO_STORE_HEADERS },
  )
}
