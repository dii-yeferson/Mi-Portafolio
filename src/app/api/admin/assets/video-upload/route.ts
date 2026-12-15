import { randomUUID } from 'node:crypto'
import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import {
  isSupportedProjectVideoSize,
  MAX_PROJECT_VIDEO_SIZE_BYTES,
} from '@/lib/content/media-validation'
import { isAllowedOrigin, jsonError, NO_STORE_HEADERS } from '@/lib/http'
import { getAdminUser } from '@/lib/supabase/admin'
import { createSupabaseServerClient } from '@/lib/supabase/server'

export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request)) return jsonError(403, 'forbidden_origin', 'Origen no permitido.')
  const user = await getAdminUser()
  if (!user) return jsonError(401, 'unauthorized', 'Debes iniciar sesión como administrador.')

  const requestBody = (await request.json().catch(() => null)) as unknown
  if (!requestBody || typeof requestBody !== 'object' || Array.isArray(requestBody)) {
    return jsonError(400, 'invalid_body', 'El cuerpo de la solicitud no es válido.')
  }
  const payload = requestBody as Record<string, unknown>
  if (payload.contentType !== 'video/mp4') {
    return jsonError(415, 'file_type_invalid', 'Solo se permiten videos MP4.')
  }
  if (typeof payload.size !== 'number' || !isSupportedProjectVideoSize(payload.size)) {
    return jsonError(
      413,
      'file_size_invalid',
      `El video debe pesar como máximo ${MAX_PROJECT_VIDEO_SIZE_BYTES / 1_000_000} MB.`,
    )
  }

  const path = `videos/${randomUUID()}.mp4`
  const supabase = await createSupabaseServerClient()
  const { data, error } = await supabase.storage
    .from('project-videos')
    .createSignedUploadUrl(path, { upsert: false })
  if (error || !data?.token) {
    console.error('[admin] No se pudo crear el token temporal para video:', error?.message)
    return jsonError(
      500,
      'video_upload_authorization_failed',
      'No se pudo autorizar la carga del video. Inténtalo de nuevo.',
    )
  }

  return NextResponse.json(
    { path, token: data.token, bucket: 'project-videos' },
    { status: 201, headers: NO_STORE_HEADERS },
  )
}
