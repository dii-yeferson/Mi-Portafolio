import { createClient as createSanityClient } from '@sanity/client'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'

import { convertPortableText, statusOf, supportedVideoUrl } from './sanity-conversion.mjs'

const APPLY = process.argv.includes('--apply')
const MAX_ASSET_BYTES = 10 * 1024 * 1024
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
])

const sourceProjectId = process.env.SANITY_SOURCE_PROJECT_ID?.trim()
const sourceDataset = process.env.SANITY_SOURCE_DATASET?.trim()
const sourceToken = process.env.SANITY_SOURCE_READ_TOKEN?.trim()
if (!sourceProjectId || !sourceDataset || !sourceToken) {
  throw new Error(
    'Define SANITY_SOURCE_PROJECT_ID, SANITY_SOURCE_DATASET y SANITY_SOURCE_READ_TOKEN (solo lectura).',
  )
}

const source = createSanityClient({
  projectId: sourceProjectId,
  dataset: sourceDataset,
  apiVersion: '2026-10-01',
  token: sourceToken,
  perspective: 'raw',
  useCdn: false,
})

const documentTypes = [
  'siteSettings',
  'project',
  'certification',
  'socialLink',
  'recommendation',
  'ambientMusic',
  'likeCounter',
]
const documents = await source.fetch(`*[_type in $types]`, { types: documentTypes })
const assetIds = new Set()
const invalidVideoLinks = []

function collectAssetRefs(value) {
  if (Array.isArray(value)) {
    for (const item of value) collectAssetRefs(item)
    return
  }
  if (!value || typeof value !== 'object') return
  if (typeof value._ref === 'string' && /^(image|file)-/.test(value._ref)) {
    assetIds.add(value._ref)
  }
  for (const child of Object.values(value)) collectAssetRefs(child)
}

for (const document of documents) collectAssetRefs(document)
const assetRows = assetIds.size
  ? await source.fetch(`*[_id in $ids]{_id, url, originalFilename, mimeType, size, metadata}`, {
      ids: [...assetIds],
    })
  : []
const assetsById = new Map(assetRows.map((asset) => [asset._id, asset]))
const missingAssets = [...assetIds].filter((id) => !assetsById.has(id))
if (missingAssets.length) {
  throw new Error(`Hay referencias a assets que no existen: ${missingAssets.join(', ')}`)
}

const videoAssets = assetRows.filter((asset) => asset.mimeType?.startsWith('video/'))
if (APPLY && videoAssets.length) {
  throw new Error(
    `No se importó nada: hay ${videoAssets.length} archivos de video. Sustitúyelos por enlaces HTTPS de YouTube o Vimeo.`,
  )
}

function mediaValue(value, media) {
  const ref = value?.asset?._ref
  const asset = ref ? media.get(ref) : null
  if (!asset) return null
  const base = {
    url: asset.url,
    path: asset.storagePath,
    ...(asset.metadata?.dimensions?.width ? { width: asset.metadata.dimensions.width } : {}),
    ...(asset.metadata?.dimensions?.height ? { height: asset.metadata.dimensions.height } : {}),
    ...(asset.metadata?.lqip ? { lqip: asset.metadata.lqip } : {}),
  }
  if (value._type === 'file') {
    return {
      ...base,
      originalFilename: asset.originalFilename ?? null,
      mimeType: asset.mimeType ?? null,
      size: asset.size ?? null,
    }
  }
  return {
    ...base,
    ...(value._key ? { _key: value._key } : {}),
    alt: value.alt ?? null,
    caption: value.caption ?? null,
    crop: value.crop ?? null,
    hotspot: value.hotspot ?? null,
  }
}

function normalize(value, media) {
  if (Array.isArray(value)) return value.map((item) => normalize(item, media))
  if (!value || typeof value !== 'object') return value
  if (value._type === 'image' || value._type === 'file') return mediaValue(value, media)
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !['_id', '_rev', '_createdAt', '_updatedAt', '_type'].includes(key))
      .map(([key, child]) => [key, normalize(child, media)]),
  )
}

function documentData(document, media) {
  const data = normalize(document, media)
  if (data.slug && typeof data.slug === 'object') data.slug = data.slug.current ?? ''
  for (const field of [
    'problem',
    'approach',
    'solution',
    'results',
    'problemEn',
    'approachEn',
    'solutionEn',
    'resultsEn',
  ]) {
    if (field in document) {
      data[field] = convertPortableText(document[field], (block) => mediaValue(block, media))
    }
  }
  if (data.videoUrl && !supportedVideoUrl(data.videoUrl)) {
    invalidVideoLinks.push({ id: document._id, url: data.videoUrl })
    data.videoUrl = null
  }
  return data
}

function rowFor(document, media) {
  const status = statusOf(document)
  const data = documentData(document, media)
  const id = document._id

  if (document._type === 'siteSettings') {
    return {
      table: 'site_settings',
      row: { id: status === 'published' ? 'main' : id, status, data },
    }
  }
  if (document._type === 'project') {
    const slug = typeof data.slug === 'string' ? data.slug : ''
    return {
      table: 'projects',
      row: {
        id,
        slug,
        title: data.title ?? 'Untitled project',
        status,
        sort_order: Number.isInteger(data.sortOrder) ? data.sortOrder : 100,
        featured: data.featured === true,
        likes_base: Number.isInteger(data.likesBase) ? Math.max(0, data.likesBase) : 0,
        data,
      },
    }
  }
  if (document._type === 'certification') {
    return {
      table: 'certifications',
      row: {
        id,
        title: data.title ?? 'Untitled certification',
        status,
        sort_order: Number.isInteger(data.sortOrder) ? data.sortOrder : 100,
        issue_date: data.issueDate ?? null,
        data,
      },
    }
  }
  if (document._type === 'socialLink') {
    return {
      table: 'social_links',
      row: {
        id,
        platform_name: data.platformName ?? 'Social link',
        status,
        visible: data.visibility !== false,
        sort_order: Number.isInteger(data.sortOrder) ? data.sortOrder : 100,
        data,
      },
    }
  }
  if (document._type === 'recommendation') {
    const recommendationStatus = ['draft', 'pending', 'approved', 'hidden', 'archived'].includes(
      data.status,
    )
      ? data.status
      : status === 'draft'
        ? 'draft'
        : 'pending'
    const authorPhoto = mediaValue(document.authorPhoto, media)
    if (authorPhoto) data.authorPhoto = authorPhoto
    return {
      table: 'recommendations',
      row: {
        id,
        status: recommendationStatus,
        author_key: data.authorKey ?? null,
        author_name: data.authorName ?? 'Unknown author',
        submitted_at: data.submittedAt ?? document._createdAt ?? new Date(0).toISOString(),
        sort_order: Number.isInteger(data.sortOrder) ? data.sortOrder : 100,
        data,
      },
    }
  }
  if (document._type === 'ambientMusic') {
    const audio = mediaValue(document.audioFile, media)
    const videoUrl = supportedVideoUrl(document.youtubeUrl)
    return {
      table: 'ambient_music',
      row: {
        id: status === 'published' ? 'main' : id,
        status,
        enabled: document.enabled === true,
        youtube_url: videoUrl && /youtube|youtu\.be/.test(videoUrl) ? videoUrl : null,
        audio_path: audio?.path ?? null,
        volume: Math.min(
          100,
          Math.max(0, Number.isInteger(document.volume) ? document.volume : 20),
        ),
      },
    }
  }
  if (document._type === 'likeCounter' && typeof document.slug === 'string') {
    return {
      table: 'project_likes',
      row: {
        slug: document.slug,
        count: Math.max(0, Number.isInteger(document.count) ? document.count : 0),
      },
    }
  }
  return null
}

function hasExpectedSignature(bytes, contentType) {
  if (contentType === 'image/jpeg')
    return bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))
  if (contentType === 'image/png')
    return bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  if (contentType === 'image/webp') {
    return (
      bytes.subarray(0, 4).toString('ascii') === 'RIFF' &&
      bytes.subarray(8, 12).toString('ascii') === 'WEBP'
    )
  }
  if (contentType === 'image/gif') {
    const header = bytes.subarray(0, 6).toString('ascii')
    return header === 'GIF87a' || header === 'GIF89a'
  }
  if (contentType === 'image/avif') {
    return (
      bytes.subarray(4, 8).toString('ascii') === 'ftyp' &&
      ['avif', 'avis'].includes(bytes.subarray(8, 12).toString('ascii'))
    )
  }
  if (contentType === 'application/pdf') return bytes.subarray(0, 5).toString('ascii') === '%PDF-'
  if (contentType === 'audio/ogg') return bytes.subarray(0, 4).toString('ascii') === 'OggS'
  if (contentType === 'audio/wav') {
    return (
      bytes.subarray(0, 4).toString('ascii') === 'RIFF' &&
      bytes.subarray(8, 12).toString('ascii') === 'WAVE'
    )
  }
  if (contentType === 'audio/mpeg') {
    return (
      bytes.subarray(0, 3).toString('ascii') === 'ID3' ||
      (bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0)
    )
  }
  return false
}

async function readBoundedBody(response, maxBytes) {
  const length = Number(response.headers.get('content-length'))
  if (Number.isFinite(length) && length > maxBytes)
    throw new Error('El asset excede el límite de 10 MB.')
  if (!response.body) throw new Error('La respuesta del asset no contiene datos.')
  const reader = response.body.getReader()
  const chunks = []
  let total = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maxBytes) {
      await reader.cancel()
      throw new Error('El asset excede el límite de 10 MB.')
    }
    chunks.push(Buffer.from(value))
  }
  return Buffer.concat(chunks, total)
}

const media = new Map()
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
let supabase
if (APPLY) {
  if (process.env.SUPABASE_MIGRATION_TARGET !== 'local' || !supabaseUrl || !serviceRoleKey) {
    throw new Error('La importación solo permite destino local y requiere la service role key.')
  }
  const target = new URL(supabaseUrl)
  if (!['localhost', '127.0.0.1'].includes(target.hostname)) {
    throw new Error('Destino rechazado: la opción --apply solo funciona contra Supabase local.')
  }
  supabase = createSupabaseClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  for (const asset of assetRows) {
    if (!ALLOWED_TYPES.has(asset.mimeType)) {
      throw new Error(
        `Tipo de asset no permitido (${asset.mimeType ?? 'desconocido'}): ${asset._id}`,
      )
    }
    let assetUrl
    try {
      assetUrl = new URL(asset.url)
    } catch {
      throw new Error(`URL de asset inválida: ${asset._id}`)
    }
    if (assetUrl.protocol !== 'https:' || assetUrl.hostname !== 'cdn.sanity.io') {
      throw new Error(`Origen de asset no permitido: ${asset._id}`)
    }
    if (Number(asset.size) > MAX_ASSET_BYTES) {
      throw new Error(`Asset superior a 10 MB: ${asset._id}`)
    }
  }
}

if (APPLY) {
  for (const asset of assetRows) {
    const response = await fetch(asset.url, {
      redirect: 'error',
      signal: AbortSignal.timeout(20_000),
    })
    if (!response.ok) throw new Error(`No se pudo descargar ${asset._id}: HTTP ${response.status}`)
    const contentType = response.headers.get('content-type')?.split(';')[0]?.toLowerCase()
    if (contentType !== asset.mimeType) {
      throw new Error(`El tipo MIME de ${asset._id} no coincide con los metadatos de Sanity.`)
    }
    const bytes = await readBoundedBody(response, MAX_ASSET_BYTES)
    if (!hasExpectedSignature(bytes, contentType)) {
      throw new Error(`La firma del archivo no coincide con ${contentType}: ${asset._id}`)
    }

    const storagePath = `imports/${asset._id.replace(/[^A-Za-z0-9._-]/g, '_')}`
    const { error: uploadError } = await supabase.storage
      .from('site-media')
      .upload(storagePath, bytes, { contentType, upsert: true })
    if (uploadError) throw new Error(`No se pudo guardar ${asset._id}: ${uploadError.message}`)

    const { data: urlData } = supabase.storage.from('site-media').getPublicUrl(storagePath)
    media.set(asset._id, { ...asset, storagePath, url: urlData.publicUrl })
    const { error: metadataError } = await supabase.from('media_assets').upsert(
      {
        storage_path: storagePath,
        content_type: contentType,
        byte_size: bytes.byteLength,
        metadata: {
          source: 'sanity',
          sourceId: asset._id,
          originalName: asset.originalFilename ?? null,
          dimensions: asset.metadata?.dimensions ?? null,
          lqip: asset.metadata?.lqip ?? null,
        },
        is_public: true,
      },
      { onConflict: 'storage_path' },
    )
    if (metadataError)
      throw new Error(`No se pudieron guardar metadatos de ${asset._id}: ${metadataError.message}`)
  }
}

const grouped = new Map()
for (const document of documents) {
  const result = rowFor(document, media)
  if (!result) continue
  const rows = grouped.get(result.table) ?? []
  rows.push(result.row)
  grouped.set(result.table, rows)
}

if (APPLY) {
  const conflictColumns = { project_likes: 'slug' }
  for (const [table, rows] of grouped) {
    const { error } = await supabase.from(table).upsert(rows, {
      onConflict: conflictColumns[table] ?? 'id',
    })
    if (error) throw new Error(`No se pudo importar ${table}: ${error.message}`)
  }
}

console.log(
  JSON.stringify(
    {
      mode: APPLY ? 'apply-local' : 'dry-run',
      documents: documents.length,
      assets: assetRows.length,
      rows: Object.fromEntries([...grouped].map(([table, rows]) => [table, rows.length])),
      unsupportedVideoFiles: videoAssets.map(({ _id, mimeType }) => ({ id: _id, mimeType })),
      invalidVideoLinks,
    },
    null,
    2,
  ),
)
