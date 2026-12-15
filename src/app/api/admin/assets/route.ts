import { randomUUID } from 'node:crypto'
import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { isAllowedOrigin, jsonError, NO_STORE_HEADERS } from '@/lib/http'
import {
  hasExpectedAssetSignature,
  inspectMp4,
  isSupportedProjectVideoDuration,
} from '@/lib/content/media-validation'
import { getAdminUser } from '@/lib/supabase/admin'
import { createSupabaseServerClient } from '@/lib/supabase/server'

export const runtime = 'nodejs'

const MAX_FILE_SIZE = 10 * 1024 * 1024
const ALLOWED_TYPES = new Set([
  'image/avif',
  'image/gif',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'audio/mpeg',
  'audio/ogg',
  'audio/wav',
  'video/mp4',
])

const EXTENSIONS: Record<string, string> = {
  'image/avif': 'avif',
  'image/gif': 'gif',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
  'audio/mpeg': 'mp3',
  'audio/ogg': 'ogg',
  'audio/wav': 'wav',
  'video/mp4': 'mp4',
}

export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request)) return jsonError(403, 'forbidden_origin', 'Origen no permitido.')
  const user = await getAdminUser()
  if (!user) return jsonError(401, 'unauthorized', 'Debes iniciar sesión como administrador.')

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return jsonError(400, 'invalid_form', 'El formulario no es válido.')
  }
  const file = form.get('file')
  if (!(file instanceof File)) return jsonError(400, 'missing_file', 'Selecciona un archivo.')
  if (file.size === 0 || file.size > MAX_FILE_SIZE) {
    return jsonError(413, 'file_size_invalid', 'El archivo debe pesar menos de 10 MB.')
  }
  if (!ALLOWED_TYPES.has(file.type)) {
    return jsonError(415, 'file_type_invalid', 'Tipo de archivo no permitido.')
  }
  const bytes = Buffer.from(await file.arrayBuffer())
  if (bytes.byteLength !== file.size || !hasExpectedAssetSignature(bytes, file.type)) {
    return jsonError(
      415,
      'file_signature_invalid',
      'El contenido del archivo no coincide con su tipo.',
    )
  }

  const videoMetadata = file.type === 'video/mp4' ? inspectMp4(bytes) : null
  if (file.type === 'video/mp4' && !videoMetadata) {
    return jsonError(
      415,
      'video_metadata_invalid',
      'El MP4 no contiene metadatos de video válidos.',
    )
  }
  if (videoMetadata && !isSupportedProjectVideoDuration(videoMetadata.durationSeconds)) {
    return jsonError(
      422,
      'video_duration_invalid',
      'La duración del video debe ser de 5 a 120 segundos.',
    )
  }

  const extension = EXTENSIONS[file.type]
  const folder = file.type.startsWith('image/')
    ? 'images'
    : file.type === 'application/pdf'
      ? 'documents'
      : file.type.startsWith('audio/')
        ? 'audio'
        : 'videos'
  const path = `${folder}/${randomUUID()}.${extension}`
  const supabase = await createSupabaseServerClient()
  const { error: uploadError } = await supabase.storage
    .from('site-media')
    .upload(path, bytes, { contentType: file.type, upsert: false })
  if (uploadError) {
    console.error('[admin] No se pudo subir el asset:', uploadError.message)
    return jsonError(500, 'asset_upload_failed', 'No se pudo subir el archivo.')
  }

  const { error: metadataError } = await supabase.from('media_assets').insert({
    storage_path: path,
    content_type: file.type,
    byte_size: file.size,
    metadata: {
      originalName: file.name,
      ...(videoMetadata
        ? {
            durationSeconds: videoMetadata.durationSeconds,
            width: videoMetadata.width,
            height: videoMetadata.height,
            aspectRatio: videoMetadata.aspectRatio,
          }
        : {}),
    },
    is_public: true,
  })
  if (metadataError) {
    const { error: cleanupError } = await supabase.storage.from('site-media').remove([path])
    if (cleanupError)
      console.error('[admin] No se pudo limpiar el asset huérfano:', cleanupError.message)
    console.error('[admin] No se pudieron guardar los metadatos del asset:', metadataError.message)
    return jsonError(500, 'asset_metadata_failed', 'No se pudo registrar el archivo.')
  }

  const { data } = supabase.storage.from('site-media').getPublicUrl(path)
  return NextResponse.json(
    {
      path,
      url: data.publicUrl,
      contentType: file.type,
      size: file.size,
      ...(videoMetadata ? { video: videoMetadata } : {}),
    },
    { status: 201, headers: NO_STORE_HEADERS },
  )
}
