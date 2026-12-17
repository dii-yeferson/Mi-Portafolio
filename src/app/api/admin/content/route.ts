import { revalidateTag } from 'next/cache'
import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { z } from 'zod'

import { isSupportedVideoUrl } from '@/lib/content/video'
import { isSupportedProjectVideoDuration } from '@/lib/content/media-validation'
import type { ContentStatus } from '@/lib/content/types'
import { isAllowedOrigin, jsonError, NO_STORE_HEADERS } from '@/lib/http'
import { getAdminUser } from '@/lib/supabase/admin'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { getSupabasePublicConfig } from '@/lib/supabase/config'

const resourceSchema = z.enum([
  'site_settings',
  'projects',
  'certifications',
  'social_links',
  'recommendations',
  'ambient_music',
])

const payloadSchema = z.object({
  resource: resourceSchema,
  record: z.record(z.string(), z.unknown()),
})

const tags: Record<z.infer<typeof resourceSchema>, string> = {
  site_settings: 'siteSettings',
  projects: 'project',
  certifications: 'certification',
  social_links: 'socialLink',
  recommendations: 'recommendation',
  ambient_music: 'ambientMusic',
}

type ContentResource = z.infer<typeof resourceSchema>
type RecommendationStatus = 'draft' | 'pending' | 'approved' | 'hidden' | 'archived'
type NormalizedRecord =
  | {
      resource: 'site_settings'
      row: { id: string; status: ContentStatus; data: Record<string, unknown> }
    }
  | {
      resource: 'projects'
      row: {
        id: string
        slug: string
        title: string
        status: ContentStatus
        sort_order: number
        featured: boolean
        likes_base: number
        data: Record<string, unknown>
      }
    }
  | {
      resource: 'certifications'
      row: {
        id: string
        title: string
        status: ContentStatus
        sort_order: number
        issue_date: string | null
        data: Record<string, unknown>
      }
    }
  | {
      resource: 'social_links'
      row: {
        id: string
        platform_name: string
        status: ContentStatus
        visible: boolean
        sort_order: number
        data: Record<string, unknown>
      }
    }
  | {
      resource: 'recommendations'
      row: {
        id: string
        status: RecommendationStatus
        author_key: string | null
        author_name: string
        submitted_at: string
        sort_order: number
        data: Record<string, unknown>
      }
    }
  | {
      resource: 'ambient_music'
      row: {
        id: string
        status: ContentStatus
        enabled: boolean
        youtube_url: string | null
        audio_path: string | null
        volume: number
      }
    }

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isContentStatus(value: unknown): value is ContentStatus {
  return value === 'draft' || value === 'published' || value === 'archived'
}

function isRecommendationStatus(value: unknown): value is RecommendationStatus {
  return (
    value === 'draft' ||
    value === 'pending' ||
    value === 'approved' ||
    value === 'hidden' ||
    value === 'archived'
  )
}

function requiredString(record: Record<string, unknown>, key: string) {
  const value = record[key]
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

function isValidProjectVideo(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) return false
  const config = getSupabasePublicConfig()
  const path = value.path
  const duration = value.durationSeconds
  const width = value.width
  const height = value.height
  const aspectRatio = value.aspectRatio
  const override = value.aspectRatioOverride
  const poster = value.poster
  if (
    !config ||
    value.contentType !== 'video/mp4' ||
    typeof path !== 'string' ||
    !/^videos\/[0-9a-f-]{36}\.mp4$/i.test(path) ||
    (value.url !== new URL(`/storage/v1/object/public/site-media/${path}`, config.url).toString() &&
      value.url !==
        new URL(`/storage/v1/object/public/project-videos/${path}`, config.url).toString()) ||
    typeof duration !== 'number' ||
    !isSupportedProjectVideoDuration(duration) ||
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    Number(width) <= 0 ||
    Number(height) <= 0 ||
    Number(width) > 16_384 ||
    Number(height) > 16_384 ||
    typeof aspectRatio !== 'number' ||
    !Number.isFinite(aspectRatio) ||
    aspectRatio <= 0 ||
    Math.abs(aspectRatio - Number(width) / Number(height)) > 0.01 ||
    (override !== null &&
      (typeof override !== 'number' ||
        !Number.isFinite(override) ||
        override < 0.25 ||
        override > 4)) ||
    typeof value.autoplay !== 'boolean' ||
    typeof value.muted !== 'boolean' ||
    typeof value.loop !== 'boolean' ||
    (value.autoplay && !value.muted) ||
    (poster !== null &&
      poster !== undefined &&
      (!isRecord(poster) ||
        typeof poster.url !== 'string' ||
        !(
          poster.url.startsWith('https://') ||
          (poster.url.startsWith('/') && !poster.url.startsWith('//'))
        )))
  ) {
    return false
  }
  return true
}

function normalizeRecord(
  resource: ContentResource,
  record: Record<string, unknown>,
): NormalizedRecord | null {
  const data = isRecord(record.data) ? record.data : null
  if (resource === 'site_settings') {
    if (typeof record.id !== 'string' || !record.id || !data || !isContentStatus(record.status))
      return null
    return { resource, row: { id: record.id, status: record.status, data } }
  }
  if (resource === 'ambient_music') {
    const youtubeUrl = record.youtube_url
    if (
      typeof youtubeUrl === 'string' &&
      youtubeUrl.length > 0 &&
      !/^https:\/\/(www\.)?(youtube\.com|youtu\.be)\//.test(youtubeUrl)
    ) {
      return null
    }
    if (typeof record.id !== 'string' || !record.id || !isContentStatus(record.status)) {
      return null
    }
    return {
      resource,
      row: {
        id: record.id,
        status: record.status,
        enabled: record.enabled === true,
        youtube_url: typeof youtubeUrl === 'string' && youtubeUrl ? youtubeUrl : null,
        audio_path: typeof record.audio_path === 'string' ? record.audio_path : null,
        volume: Number.isInteger(record.volume)
          ? Math.min(100, Math.max(0, Number(record.volume)))
          : 20,
      },
    }
  }

  const id = requiredString(record, 'id')
  const status = record.status
  if (!id || !data) return null
  const sortOrder = Number.isInteger(record.sort_order) ? Number(record.sort_order) : 100

  if (resource === 'projects') {
    const slug = requiredString(record, 'slug')
    const title = requiredString(record, 'title')
    if (!isContentStatus(status) || !slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || !title)
      return null
    if (
      data.videoUrl !== undefined &&
      data.videoUrl !== null &&
      !isSupportedVideoUrl(String(data.videoUrl))
    ) {
      return null
    }
    if (
      data.videoAsset !== undefined &&
      data.videoAsset !== null &&
      !isValidProjectVideo(data.videoAsset)
    ) {
      return null
    }
    return {
      resource,
      row: {
        id,
        slug,
        title,
        status,
        sort_order: sortOrder,
        featured: record.featured === true,
        likes_base: Number.isInteger(record.likes_base)
          ? Math.max(0, Number(record.likes_base))
          : 0,
        data: { ...data, title, slug },
      },
    }
  }
  if (resource === 'certifications') {
    const title = requiredString(record, 'title')
    if (!isContentStatus(status) || !title) return null
    return {
      resource,
      row: {
        id,
        title,
        status,
        sort_order: sortOrder,
        issue_date: typeof record.issue_date === 'string' ? record.issue_date : null,
        data,
      },
    }
  }
  if (resource === 'social_links') {
    const platformName = requiredString(record, 'platform_name')
    if (!isContentStatus(status) || !platformName) return null
    return {
      resource,
      row: {
        id,
        platform_name: platformName,
        status,
        visible: record.visible !== false,
        sort_order: sortOrder,
        data,
      },
    }
  }
  const authorName = requiredString(record, 'author_name')
  if (!authorName || !isRecommendationStatus(status)) return null
  return {
    resource,
    row: {
      id,
      status,
      author_key: typeof record.author_key === 'string' ? record.author_key : null,
      author_name: authorName,
      submitted_at:
        typeof record.submitted_at === 'string' ? record.submitted_at : new Date().toISOString(),
      sort_order: sortOrder,
      data,
    },
  }
}

export async function GET(request: NextRequest) {
  const user = await getAdminUser()
  if (!user) return jsonError(401, 'unauthorized', 'Debes iniciar sesión como administrador.')
  const resource = resourceSchema.safeParse(request.nextUrl.searchParams.get('resource'))
  if (!resource.success) return jsonError(400, 'invalid_resource', 'Tipo de contenido no válido.')

  const supabase = await createSupabaseServerClient()
  const result = await supabase.from(resource.data).select('*')
  if (result.error) {
    console.error('[admin] No se pudo leer contenido:', result.error.message)
    return jsonError(500, 'content_read_failed', 'No se pudo leer el contenido.')
  }
  const rows = result.data ?? []
  if (resource.data === 'projects' && rows.length) {
    const ids = rows.map((row) => String(row.id))
    const assignments = await supabase
      .from('project_category_assignments')
      .select('project_id,category_id')
      .in('project_id', ids)
    if (assignments.error) {
      console.error(
        '[admin] No se pudieron leer las categorías del proyecto:',
        assignments.error.message,
      )
      return jsonError(
        500,
        'category_read_failed',
        'No se pudieron leer las categorías del proyecto.',
      )
    }
    const byProject = new Map<string, string[]>()
    for (const assignment of assignments.data ?? []) {
      const current = byProject.get(assignment.project_id) ?? []
      current.push(assignment.category_id)
      byProject.set(assignment.project_id, current)
    }
    return NextResponse.json(
      {
        rows: rows.map((row) => ({ ...row, category_ids: byProject.get(String(row.id)) ?? [] })),
      },
      { headers: NO_STORE_HEADERS },
    )
  }
  if (resource.data === 'certifications' && rows.length) {
    const ids = rows.map((row) => String(row.id))
    const assignments = await supabase
      .from('certification_category_assignments')
      .select('certification_id,category_id')
      .in('certification_id', ids)
    if (assignments.error) {
      console.error(
        '[admin] No se pudieron leer las categorías de certificación:',
        assignments.error.message,
      )
      return jsonError(
        500,
        'category_read_failed',
        'No se pudieron leer las categorías de certificación.',
      )
    }
    const byCertification = new Map(
      (assignments.data ?? []).map((assignment) => [
        assignment.certification_id,
        assignment.category_id,
      ]),
    )
    return NextResponse.json(
      {
        rows: rows.map((row) => ({
          ...row,
          category_id: byCertification.get(String(row.id)) ?? null,
        })),
      },
      { headers: NO_STORE_HEADERS },
    )
  }
  return NextResponse.json({ rows }, { headers: NO_STORE_HEADERS })
}

export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request)) return jsonError(403, 'forbidden_origin', 'Origen no permitido.')
  const user = await getAdminUser()
  if (!user) return jsonError(401, 'unauthorized', 'Debes iniciar sesión como administrador.')

  let payload: unknown
  try {
    payload = await request.json()
  } catch {
    return jsonError(400, 'invalid_json', 'El cuerpo no es JSON válido.')
  }
  const parsed = payloadSchema.safeParse(payload)
  if (!parsed.success) return jsonError(422, 'validation_error', 'Datos inválidos.')
  const normalized = normalizeRecord(parsed.data.resource, parsed.data.record)
  if (!normalized)
    return jsonError(422, 'validation_error', 'El registro no cumple el formato esperado.')

  const supabase = await createSupabaseServerClient()
  const categoryIds = parsed.data.record.category_ids
  const categoryId = parsed.data.record.category_id
  if (normalized.resource === 'projects' && categoryIds !== undefined) {
    if (!Array.isArray(categoryIds) || categoryIds.some((id) => typeof id !== 'string'))
      return jsonError(422, 'validation_error', 'Selecciona categorías de proyecto válidas.')
    const uniqueIds = [...new Set(categoryIds)] as string[]
    if (uniqueIds.length) {
      const { data: validCategories, error: categoryError } = await supabase
        .from('project_categories')
        .select('id')
        .in('id', uniqueIds)
      if (categoryError || (validCategories?.length ?? 0) !== uniqueIds.length)
        return jsonError(422, 'invalid_category', 'Una categoría de proyecto ya no existe.')
    }
  }
  if (normalized.resource === 'certifications' && categoryId !== undefined && categoryId !== null) {
    if (typeof categoryId !== 'string')
      return jsonError(422, 'validation_error', 'Selecciona una categoría de certificación válida.')
    const { data: category, error: categoryError } = await supabase
      .from('certification_categories')
      .select('id')
      .eq('id', categoryId)
      .maybeSingle()
    if (categoryError || !category)
      return jsonError(422, 'invalid_category', 'La categoría de certificación ya no existe.')
  }
  const result = await (() => {
    switch (normalized.resource) {
      case 'site_settings':
        return supabase.from('site_settings').upsert(normalized.row).select().single()
      case 'projects':
        return supabase.from('projects').upsert(normalized.row).select().single()
      case 'certifications':
        return supabase.from('certifications').upsert(normalized.row).select().single()
      case 'social_links':
        return supabase.from('social_links').upsert(normalized.row).select().single()
      case 'recommendations':
        return supabase.from('recommendations').upsert(normalized.row).select().single()
      case 'ambient_music':
        return supabase.from('ambient_music').upsert(normalized.row).select().single()
    }
  })()
  const { data, error } = result
  if (error) {
    console.error('[admin] No se pudo guardar contenido:', error.message)
    return jsonError(500, 'content_write_failed', 'No se pudo guardar el contenido.')
  }
  if (normalized.resource === 'projects' && categoryIds !== undefined) {
    const { error: assignmentError } = await supabase.rpc('set_project_categories', {
      p_project_id: normalized.row.id,
      p_category_ids: [...new Set(categoryIds as string[])],
    })
    if (assignmentError) {
      console.error(
        '[admin] No se pudieron guardar las categorías del proyecto:',
        assignmentError.message,
      )
      return jsonError(
        500,
        'category_assignment_failed',
        'El contenido se guardó, pero no se pudieron actualizar sus categorías.',
      )
    }
  }
  if (normalized.resource === 'certifications' && categoryId !== undefined) {
    const { error: assignmentError } = await supabase.rpc('set_certification_category', {
      p_certification_id: normalized.row.id,
      p_category_id: categoryId,
    })
    if (assignmentError) {
      console.error(
        '[admin] No se pudo guardar la categoría de certificación:',
        assignmentError.message,
      )
      return jsonError(
        500,
        'category_assignment_failed',
        'El contenido se guardó, pero no se pudo actualizar su categoría.',
      )
    }
  }
  revalidateTag(tags[parsed.data.resource], { expire: 0 })
  if (normalized.resource === 'projects') revalidateTag('projectCategory', { expire: 0 })
  if (normalized.resource === 'certifications')
    revalidateTag('certificationCategory', { expire: 0 })
  return NextResponse.json({ record: data }, { headers: NO_STORE_HEADERS })
}

export async function DELETE(request: NextRequest) {
  if (!isAllowedOrigin(request)) return jsonError(403, 'forbidden_origin', 'Origen no permitido.')
  const user = await getAdminUser()
  if (!user) return jsonError(401, 'unauthorized', 'Debes iniciar sesión como administrador.')

  const resource = resourceSchema.safeParse(request.nextUrl.searchParams.get('resource'))
  const id = request.nextUrl.searchParams.get('id')
  if (
    !resource.success ||
    !id ||
    resource.data === 'site_settings' ||
    resource.data === 'ambient_music'
  ) {
    return jsonError(400, 'invalid_request', 'Solicitud no válida.')
  }

  const supabase = await createSupabaseServerClient()
  const { error } = await supabase.from(resource.data).delete().eq('id', id)
  if (error) {
    console.error('[admin] No se pudo eliminar contenido:', error.message)
    return jsonError(500, 'content_delete_failed', 'No se pudo eliminar el contenido.')
  }
  revalidateTag(tags[resource.data], { expire: 0 })
  if (resource.data === 'projects') revalidateTag('projectCategory', { expire: 0 })
  if (resource.data === 'certifications') revalidateTag('certificationCategory', { expire: 0 })
  return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS })
}
