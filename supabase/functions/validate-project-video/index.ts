import { MAX_PROJECT_VIDEO_SIZE_BYTES, validateProjectVideo } from '../_shared/media-validation.ts'

declare const Deno: {
  env: { get(name: string): string | undefined }
  serve(handler: (request: Request) => Promise<Response>): void
}

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
}

const UUID_PATH = /^videos\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.mp4$/i

type JsonRecord = Record<string, unknown>

function jsonResponse(status: number, body: JsonRecord): Response {
  return Response.json(body, {
    status,
    headers: { ...corsHeaders, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  })
}

function storageObjectUrl(baseUrl: string, path: string): string {
  const encodedPath = path
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/')
  return `${baseUrl}/storage/v1/object/project-videos/${encodedPath}`
}

async function removeObject(baseUrl: string, serviceRoleKey: string, path: string): Promise<void> {
  const response = await fetch(`${baseUrl}/storage/v1/object/project-videos`, {
    method: 'DELETE',
    headers: {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ prefixes: [path] }),
  })
  if (!response.ok) console.error('[validate-project-video] No se pudo limpiar el video inválido.')
}

async function handler(request: Request): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return jsonResponse(405, { error: 'method_not_allowed' })

  const baseUrl = Deno.env.get('SUPABASE_URL')?.replace(/\/+$/, '')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!baseUrl || !anonKey || !serviceRoleKey) {
    return jsonResponse(500, {
      error: 'not_configured',
      message: 'La validación de videos no está configurada.',
    })
  }

  const authorization = request.headers.get('authorization')
  if (!authorization?.startsWith('Bearer ')) {
    return jsonResponse(401, {
      error: 'unauthorized',
      message: 'Inicia sesión como administrador.',
    })
  }

  const userResponse = await fetch(`${baseUrl}/auth/v1/user`, {
    headers: { apikey: anonKey, Authorization: authorization },
  })
  if (!userResponse.ok) {
    return jsonResponse(401, {
      error: 'unauthorized',
      message: 'La sesión de administrador expiró.',
    })
  }
  const user = (await userResponse.json()) as JsonRecord
  if (typeof user.id !== 'string') {
    return jsonResponse(401, {
      error: 'unauthorized',
      message: 'No se pudo validar la sesión.',
    })
  }

  const membershipUrl = new URL(`${baseUrl}/rest/v1/admin_users`)
  membershipUrl.searchParams.set('select', 'user_id')
  membershipUrl.searchParams.set('user_id', `eq.${user.id}`)
  membershipUrl.searchParams.set('limit', '1')
  const membershipResponse = await fetch(membershipUrl, {
    headers: { apikey: anonKey, Authorization: authorization },
  })
  if (!membershipResponse.ok) {
    console.error('[validate-project-video] No se pudo verificar la membresía de administrador.')
    return jsonResponse(500, {
      error: 'admin_check_failed',
      message: 'No se pudo verificar el acceso de administrador.',
    })
  }
  const memberships = (await membershipResponse.json()) as unknown
  if (!Array.isArray(memberships) || memberships.length === 0) {
    return jsonResponse(403, {
      error: 'forbidden',
      message: 'Solo un administrador puede validar videos.',
    })
  }

  const requestBody = (await request.json().catch(() => null)) as unknown
  if (!requestBody || typeof requestBody !== 'object' || Array.isArray(requestBody)) {
    return jsonResponse(400, {
      error: 'invalid_body',
      message: 'El cuerpo de la solicitud no es válido.',
    })
  }
  const payload = requestBody as JsonRecord
  const path = payload.path
  if (typeof path !== 'string' || !UUID_PATH.test(path)) {
    return jsonResponse(400, {
      error: 'invalid_path',
      message: 'La ruta del video no es válida.',
    })
  }

  const storageHeaders = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
  }
  const videoResponse = await fetch(storageObjectUrl(baseUrl, path), { headers: storageHeaders })
  if (!videoResponse.ok) {
    return jsonResponse(422, {
      error: 'video_not_found',
      message: 'No se encontró el video cargado en Storage.',
    })
  }
  const contentType = videoResponse.headers.get('content-type')?.split(';')[0]?.trim() ?? ''
  const declaredSize = Number(videoResponse.headers.get('content-length'))
  if (Number.isFinite(declaredSize) && declaredSize > MAX_PROJECT_VIDEO_SIZE_BYTES) {
    await removeObject(baseUrl, serviceRoleKey, path)
    return jsonResponse(413, {
      error: 'file_size_invalid',
      message: 'El video debe pesar como máximo 50 MB.',
    })
  }

  const bytes = new Uint8Array(await videoResponse.arrayBuffer())
  const validation = validateProjectVideo(bytes, contentType)
  if (!validation.ok) {
    await removeObject(baseUrl, serviceRoleKey, path)
    return jsonResponse(
      validation.code === 'video_duration_invalid'
        ? 422
        : validation.code === 'file_size_invalid'
          ? 413
          : 415,
      { error: validation.code, message: validation.message },
    )
  }

  const originalName =
    typeof payload.originalName === 'string'
      ? payload.originalName.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 200)
      : 'video.mp4'
  const metadataUrl = `${baseUrl}/rest/v1/media_assets`
  const metadataResponse = await fetch(metadataUrl, {
    method: 'POST',
    headers: {
      ...storageHeaders,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify({
      storage_path: path,
      content_type: 'video/mp4',
      byte_size: bytes.byteLength,
      metadata: {
        bucket: 'project-videos',
        originalName,
        durationSeconds: validation.metadata.durationSeconds,
        width: validation.metadata.width,
        height: validation.metadata.height,
        aspectRatio: validation.metadata.aspectRatio,
      },
      is_public: true,
    }),
  })
  if (!metadataResponse.ok) {
    await removeObject(baseUrl, serviceRoleKey, path)
    console.error('[validate-project-video] No se pudieron registrar los metadatos del video.')
    return jsonResponse(500, {
      error: 'asset_metadata_failed',
      message: 'No se pudo registrar el video validado.',
    })
  }

  return jsonResponse(200, {
    path,
    url: `${baseUrl}/storage/v1/object/public/project-videos/${path}`,
    contentType: 'video/mp4',
    size: bytes.byteLength,
    video: validation.metadata,
  })
}

Deno.serve(async (request) => {
  try {
    return await handler(request)
  } catch (error) {
    console.error('[validate-project-video] Error inesperado al validar el video:', error)
    return jsonResponse(500, {
      error: 'video_validation_failed',
      message: 'No se pudo validar el video en Storage.',
    })
  }
})
