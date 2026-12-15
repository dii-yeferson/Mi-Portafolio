'use client'

import { Check, LogOut, Plus, RefreshCw, Save, Trash2, Upload } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { DetailedError, Upload as TusUpload } from 'tus-js-client'

import {
  isSupportedProjectVideoSize,
  validateProjectVideo,
  type Mp4Metadata,
} from '@/lib/content/media-validation'
import { createSupabaseBrowserClient } from '@/lib/supabase/browser'
import { getSupabasePublicConfig } from '@/lib/supabase/config'

type VideoUploadProgress = {
  stage: 'checking' | 'authorizing' | 'uploading' | 'validating'
  percentage: number
}

type VideoUploadResult = {
  path: string
  url: string
  contentType: 'video/mp4'
  size: number
  video: Mp4Metadata
}

function isVideoUploadResult(value: unknown): value is VideoUploadResult {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const result = value as Record<string, unknown>
  const video = result.video
  if (!video || typeof video !== 'object' || Array.isArray(video)) return false
  const metadata = video as Record<string, unknown>
  return (
    typeof result.path === 'string' &&
    typeof result.url === 'string' &&
    result.contentType === 'video/mp4' &&
    Number.isSafeInteger(result.size) &&
    Number.isFinite(metadata.durationSeconds) &&
    Number.isInteger(metadata.width) &&
    Number.isInteger(metadata.height) &&
    Number.isFinite(metadata.aspectRatio)
  )
}

function getTusErrorMessage(error: Error): string {
  if (error instanceof DetailedError && error.originalResponse) {
    const response = error.originalResponse
    const detail = response.getBody()
    return detail
      ? `Supabase Storage respondió HTTP ${response.getStatus()}: ${detail}`
      : `Supabase Storage respondió HTTP ${response.getStatus()}.`
  }
  return error.message || 'Error de red durante la carga.'
}

async function getFunctionErrorMessage(error: Error): Promise<string> {
  const context = 'context' in error ? error.context : null
  if (context instanceof Response) {
    const body = (await context
      .clone()
      .json()
      .catch(() => null)) as { error?: string | { message?: unknown }; message?: unknown } | null
    if (typeof body?.error === 'string') return body.error
    if (typeof body?.error?.message === 'string') return body.error.message
    if (typeof body?.message === 'string') return body.message
  }
  return error.message || 'No se pudo validar el video en Storage.'
}

async function uploadProjectVideo(
  file: File,
  onProgress: (progress: VideoUploadProgress) => void,
): Promise<VideoUploadResult> {
  onProgress({ stage: 'checking', percentage: 0 })
  if (!isSupportedProjectVideoSize(file.size)) {
    throw new Error('El video debe pesar como máximo 50 MB.')
  }
  const fileValidation = validateProjectVideo(new Uint8Array(await file.arrayBuffer()), file.type)
  if (!fileValidation.ok) throw new Error(fileValidation.message)

  onProgress({ stage: 'authorizing', percentage: 0 })
  const authorizationResponse = await fetch('/api/admin/assets/video-upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contentType: file.type, size: file.size }),
  })
  const authorization = (await authorizationResponse.json().catch(() => null)) as {
    path?: string
    token?: string
    bucket?: string
    error?: { message?: string }
  } | null
  if (
    !authorizationResponse.ok ||
    !authorization?.path ||
    !authorization.token ||
    authorization.bucket !== 'project-videos'
  ) {
    throw new Error(
      authorization?.error?.message ??
        'No se pudo autorizar la carga del video. Inicia sesión de nuevo.',
    )
  }
  const uploadPath = authorization.path
  const uploadToken = authorization.token
  const bucket = authorization.bucket
  const { data: authData, error: authError } = await createSupabaseBrowserClient().auth.getSession()
  const accessToken = authData.session?.access_token
  if (authError || !accessToken) {
    throw new Error('La sesión de administrador expiró. Vuelve a iniciar sesión.')
  }

  const config = getSupabasePublicConfig()
  if (!config) throw new Error('Supabase no está configurado para cargar videos.')
  const storageUrl = new URL(config.url)
  if (
    storageUrl.hostname.endsWith('.supabase.co') &&
    !storageUrl.hostname.endsWith('.storage.supabase.co')
  ) {
    storageUrl.hostname = storageUrl.hostname.replace(/\.supabase\.co$/, '.storage.supabase.co')
  }

  onProgress({ stage: 'uploading', percentage: 0 })
  await new Promise<void>((resolve, reject) => {
    const upload = new TusUpload(file, {
      endpoint: `${storageUrl.origin}/storage/v1/upload/resumable`,
      headers: {
        apikey: config.anonKey,
        authorization: `Bearer ${accessToken}`,
        'x-signature': uploadToken,
      },
      metadata: {
        bucketName: bucket,
        objectName: uploadPath,
        contentType: file.type,
        cacheControl: '3600',
      },
      chunkSize: 6 * 1024 * 1024,
      retryDelays: [0, 3_000, 5_000, 10_000, 20_000],
      uploadDataDuringCreation: true,
      storeFingerprintForResuming: false,
      removeFingerprintOnSuccess: true,
      onProgress(bytesUploaded, bytesTotal) {
        onProgress({
          stage: 'uploading',
          percentage: bytesTotal > 0 ? Math.round((bytesUploaded / bytesTotal) * 100) : 0,
        })
      },
      onError(error) {
        reject(new Error(getTusErrorMessage(error)))
      },
      onSuccess() {
        resolve()
      },
    })
    upload.start()
  })

  onProgress({ stage: 'validating', percentage: 100 })
  const { data, error } = await createSupabaseBrowserClient().functions.invoke(
    'validate-project-video',
    { body: { path: uploadPath, originalName: file.name } },
  )
  if (error) throw new Error(await getFunctionErrorMessage(error))
  if (!isVideoUploadResult(data)) {
    throw new Error('Supabase no devolvió los metadatos validados del video.')
  }
  return data
}

const RESOURCES = [
  ['site_settings', 'Configuración'],
  ['projects', 'Proyectos'],
  ['certifications', 'Certificaciones'],
  ['social_links', 'Enlaces sociales'],
  ['recommendations', 'Recomendaciones'],
  ['ambient_music', 'Música'],
] as const

type Resource = (typeof RESOURCES)[number][0]
type ContentRow = Record<string, unknown> & { id: string; data?: Record<string, unknown> }
type VideoAssetDraft = Record<string, unknown> & {
  durationSeconds: number
  width: number
  height: number
  aspectRatio: number
  aspectRatioOverride: number | null
  autoplay: boolean
  muted: boolean
  loop: boolean
  poster: { url: string; alt?: string | null } | null
}

function getVideoAssetDraft(draft: string): VideoAssetDraft | null {
  try {
    const record = JSON.parse(draft) as ContentRow
    const asset = record.data?.videoAsset
    if (!asset || typeof asset !== 'object' || Array.isArray(asset)) return null
    const video = asset as Record<string, unknown>
    if (
      typeof video.durationSeconds !== 'number' ||
      typeof video.width !== 'number' ||
      typeof video.height !== 'number' ||
      typeof video.aspectRatio !== 'number'
    ) {
      return null
    }
    const poster = video.poster
    return {
      ...video,
      durationSeconds: video.durationSeconds,
      width: video.width,
      height: video.height,
      aspectRatio: video.aspectRatio,
      aspectRatioOverride:
        typeof video.aspectRatioOverride === 'number' ? video.aspectRatioOverride : null,
      autoplay: video.autoplay === true,
      muted: video.muted !== false,
      loop: video.loop === true,
      poster:
        poster && typeof poster === 'object' && !Array.isArray(poster)
          ? (poster as { url: string; alt?: string | null })
          : null,
    }
  } catch {
    return null
  }
}

async function fetchRows(resource: Resource): Promise<ContentRow[]> {
  const response = await fetch(`/api/admin/content?resource=${resource}`, { cache: 'no-store' })
  const result = (await response.json()) as { rows?: ContentRow[]; error?: { message?: string } }
  if (!response.ok) throw new Error(result.error?.message ?? 'No se pudo cargar el contenido.')
  return result.rows ?? []
}

const NEW_RECORDS: Record<Resource, ContentRow> = {
  site_settings: { id: 'main', status: 'published', data: {} },
  projects: {
    id: 'new-project',
    slug: 'nuevo-proyecto',
    title: 'Nuevo proyecto',
    status: 'draft',
    sort_order: 100,
    featured: false,
    likes_base: 0,
    data: { title: 'Nuevo proyecto', titleEn: '', category: [], technologies: [] },
  },
  certifications: {
    id: 'new-certification',
    title: 'Nueva certificación',
    status: 'draft',
    sort_order: 100,
    issue_date: null,
    data: { issuer: '', category: 'other' },
  },
  social_links: {
    id: 'new-social-link',
    platform_name: 'Nuevo enlace',
    status: 'draft',
    visible: false,
    sort_order: 100,
    data: { url: 'https://', iconKey: 'website', label: '' },
  },
  recommendations: {
    id: 'new-recommendation',
    status: 'pending',
    author_key: null,
    author_name: 'Nueva recomendación',
    submitted_at: new Date().toISOString(),
    sort_order: 100,
    data: { relationship: 'colleague', role: '', message: '', language: 'es' },
  },
  ambient_music: {
    id: 'main',
    status: 'published',
    enabled: false,
    youtube_url: null,
    audio_path: null,
    volume: 20,
  },
}

export function AdminDashboard({ email }: { email: string }) {
  const router = useRouter()
  const [resource, setResource] = useState<Resource>('projects')
  const [rows, setRows] = useState<ContentRow[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [uploadMessage, setUploadMessage] = useState('')
  const [uploadProgress, setUploadProgress] = useState<VideoUploadProgress | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(true)

  const selected = rows.find((row) => row.id === selectedId)
  const videoAsset = getVideoAssetDraft(draft)

  async function load(nextResource = resource, preferredId?: string) {
    setPending(true)
    setError('')
    try {
      const nextRows = await fetchRows(nextResource)
      const nextSelected = nextRows.find((row) => row.id === preferredId) ?? nextRows[0]
      setRows(nextRows)
      setSelectedId(nextSelected?.id ?? null)
      setDraft(nextSelected ? JSON.stringify(nextSelected, null, 2) : '')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo cargar el contenido.')
    } finally {
      setPending(false)
    }
  }

  useEffect(() => {
    let active = true
    fetchRows(resource)
      .then((nextRows) => {
        if (!active) return
        const first = nextRows[0]
        setRows(nextRows)
        setSelectedId(first?.id ?? null)
        setDraft(first ? JSON.stringify(first, null, 2) : '')
      })
      .catch((reason: unknown) => {
        if (active)
          setError(reason instanceof Error ? reason.message : 'No se pudo cargar el contenido.')
      })
      .finally(() => {
        if (active) setPending(false)
      })
    return () => {
      active = false
    }
  }, [resource])

  async function save() {
    setError('')
    setMessage('')
    let record: ContentRow
    try {
      record = JSON.parse(draft) as ContentRow
    } catch {
      setError('El JSON del registro no es válido.')
      return
    }
    setPending(true)
    try {
      const response = await fetch('/api/admin/content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resource, record }),
      })
      const result = (await response.json()) as {
        record?: ContentRow
        error?: { message?: string }
      }
      if (!response.ok) throw new Error(result.error?.message ?? 'No se pudo guardar.')
      setMessage('Cambios guardados y caché revalidada.')
      await load(resource, result.record?.id)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo guardar.')
    } finally {
      setPending(false)
    }
  }

  async function remove() {
    if (!selected || !window.confirm('¿Eliminar este registro permanentemente?')) return
    setPending(true)
    try {
      const response = await fetch(
        `/api/admin/content?resource=${resource}&id=${encodeURIComponent(selected.id)}`,
        { method: 'DELETE' },
      )
      if (!response.ok) throw new Error('No se pudo eliminar el registro.')
      setMessage('Registro eliminado.')
      await load(resource)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo eliminar.')
    } finally {
      setPending(false)
    }
  }

  function updateVideoAsset(patch: Partial<VideoAssetDraft>) {
    try {
      const record = JSON.parse(draft) as ContentRow
      const data = record.data
      const asset = data?.videoAsset
      if (!data || !asset || typeof asset !== 'object' || Array.isArray(asset)) {
        setError('No se pudo actualizar la configuración del video.')
        return
      }
      const nextAsset = { ...(asset as Record<string, unknown>), ...patch }
      if (patch.autoplay === true) nextAsset.muted = true
      if (patch.muted === false) nextAsset.autoplay = false
      setDraft(JSON.stringify({ ...record, data: { ...data, videoAsset: nextAsset } }, null, 2))
    } catch {
      setError('Corrige el JSON antes de editar la configuración del video.')
    }
  }

  async function upload(file: File | undefined) {
    if (!file) return
    let projectDraft: ContentRow | null = null
    if (file.type === 'video/mp4' && (resource !== 'projects' || !selected)) {
      setError('Selecciona un proyecto para añadirle un video MP4.')
      return
    }
    if (file.type === 'video/mp4') {
      try {
        const parsed = JSON.parse(draft) as ContentRow
        if (parsed.id !== selected?.id || !parsed.data) {
          setError('El borrador debe ser un proyecto válido antes de subir el video.')
          return
        }
        projectDraft = parsed
      } catch {
        setError('Corrige el JSON del proyecto antes de subir el video.')
        return
      }
    }
    setUploadMessage('')
    setError('')
    if (file.type === 'video/mp4') {
      try {
        const record = projectDraft
        if (!record) throw new Error('No se pudo identificar el proyecto del video.')
        const result = await uploadProjectVideo(file, setUploadProgress)
        const data = record.data ?? {}
        const poster = data.coverImage
        setDraft(
          JSON.stringify(
            {
              ...record,
              data: {
                ...data,
                videoAsset: {
                  url: result.url,
                  path: result.path,
                  contentType: result.contentType,
                  ...result.video,
                  aspectRatioOverride: null,
                  poster:
                    poster && typeof poster === 'object' && !Array.isArray(poster) ? poster : null,
                  autoplay: false,
                  muted: true,
                  loop: true,
                },
              },
            },
            null,
            2,
          ),
        )
        setUploadMessage(
          'Video validado en Storage y añadido al borrador. Guarda el proyecto para publicarlo.',
        )
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'No se pudo subir el video.')
      } finally {
        setUploadProgress(null)
      }
      return
    }

    const body = new FormData()
    body.set('file', file)
    try {
      const response = await fetch('/api/admin/assets', { method: 'POST', body })
      const result = (await response.json()) as {
        url?: string
        path?: string
        contentType?: string
        error?: { message?: string }
      }
      if (!response.ok || !result.url)
        throw new Error(result.error?.message ?? 'No se pudo subir el archivo.')
      await navigator.clipboard.writeText(result.url)
      setUploadMessage('Asset cargado; su URL pública se copió para insertarla en el contenido.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo subir el archivo.')
    }
  }

  async function signOut() {
    await createSupabaseBrowserClient().auth.signOut()
    router.refresh()
  }

  function createRecord() {
    if (resource === 'site_settings' || resource === 'ambient_music') {
      const singleton = rows.find((row) => row.id === 'main') ?? NEW_RECORDS[resource]
      setSelectedId(singleton.id)
      if (!rows.some((row) => row.id === singleton.id)) setDraft(JSON.stringify(singleton, null, 2))
      return
    }
    const record = {
      ...NEW_RECORDS[resource],
      id: crypto.randomUUID(),
    }
    setRows((current) => [record, ...current])
    setSelectedId(record.id)
    setDraft(JSON.stringify(record, null, 2))
  }

  return (
    <section>
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div>
          <p className="label">Panel propio · Supabase</p>
          <h1 className="mt-3 text-3xl font-black tracking-tight">Administración de contenido</h1>
          <p className="mt-2 text-sm text-muted">Sesión: {email}</p>
        </div>
        <button type="button" onClick={signOut} className="btn btn-glass">
          <LogOut className="size-4" aria-hidden="true" />
          Cerrar sesión
        </button>
      </div>

      <nav aria-label="Tipo de contenido" className="mt-8 flex flex-wrap gap-2">
        {RESOURCES.map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => {
              if (resource !== value) {
                setPending(true)
                setError('')
                setResource(value)
              }
            }}
            aria-pressed={resource === value}
            className={`btn h-10 px-4 text-sm ${resource === value ? 'btn-primary' : 'btn-glass'}`}
          >
            {label}
          </button>
        ))}
      </nav>

      <div className="mt-8 grid min-h-[32rem] gap-5 lg:grid-cols-[minmax(14rem,0.75fr)_minmax(0,1.5fr)]">
        <aside className="rounded-2xl border border-line bg-surface-2 p-3">
          <div className="flex items-center justify-between gap-2 px-2 py-2">
            <p className="text-sm font-bold">{rows.length} registros</p>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => void load()}
                aria-label="Actualizar"
                className="icon-btn"
              >
                <RefreshCw className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={createRecord}
                aria-label="Nuevo registro"
                className="icon-btn"
              >
                <Plus className="size-4" aria-hidden="true" />
              </button>
            </div>
          </div>
          <ul className="mt-2 max-h-[28rem] space-y-1 overflow-y-auto">
            {rows.map((row) => (
              <li key={row.id}>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedId(row.id)
                    setDraft(JSON.stringify(row, null, 2))
                  }}
                  aria-current={row.id === selectedId ? 'true' : undefined}
                  className={`w-full rounded-xl px-3 py-3 text-left transition-colors ${row.id === selectedId ? 'bg-aqua/10 text-foreground' : 'hover:bg-ink/5'}`}
                >
                  <span className="block truncate text-sm font-bold">
                    {String(row.title ?? row.platform_name ?? row.author_name ?? row.id)}
                  </span>
                  <span className="mt-1 block text-xs text-muted">
                    {String(row.status ?? (row.id === 'main' ? 'Configuración' : '—'))}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-bold">Documento JSON</p>
            <div className="flex flex-wrap gap-2">
              {resource === 'projects' && selected ? (
                <Link
                  href={`/administrador/preview/${encodeURIComponent(selected.id)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-glass"
                >
                  Vista previa guardada
                </Link>
              ) : null}
              <label className="btn btn-glass relative cursor-pointer">
                <Upload className="size-4" aria-hidden="true" />
                Subir asset
                <input
                  type="file"
                  accept="image/*,application/pdf,audio/*,video/mp4"
                  className="sr-only"
                  disabled={uploadProgress !== null}
                  onChange={(event) => {
                    void upload(event.target.files?.[0])
                    event.currentTarget.value = ''
                  }}
                />
              </label>
              {uploadProgress ? (
                <div className="w-full text-sm text-muted" role="status" aria-live="polite">
                  <p>
                    {uploadProgress.stage === 'checking'
                      ? 'Validando el MP4 seleccionado…'
                      : uploadProgress.stage === 'authorizing'
                        ? 'Solicitando autorización temporal…'
                        : uploadProgress.stage === 'uploading'
                          ? `Subiendo directamente a Supabase Storage: ${uploadProgress.percentage}%`
                          : 'Comprobando tipo, tamaño y duración en Supabase…'}
                  </p>
                  {uploadProgress.stage === 'uploading' ? (
                    <progress
                      className="mt-2 block h-2 w-full accent-aqua"
                      aria-label="Progreso de carga del video"
                      max={100}
                      value={uploadProgress.percentage}
                    />
                  ) : null}
                </div>
              ) : null}
              {resource !== 'site_settings' && resource !== 'ambient_music' ? (
                <button
                  type="button"
                  onClick={() => void remove()}
                  disabled={!selected || pending}
                  className="btn btn-glass"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                  Eliminar
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => void save()}
                disabled={pending}
                className="btn btn-primary"
              >
                <Save className="size-4" aria-hidden="true" />
                Guardar
              </button>
            </div>
          </div>
          <p className="mt-2 text-sm text-muted">
            Conserva `id`, `status` y los campos requeridos. Publicado, borrador y archivado son
            estados independientes. Los MP4 de proyecto deben pesar como máximo 50 MB y durar entre
            5 y 60 segundos; los más largos deben añadirse como enlace de YouTube o Vimeo. Guarda el
            registro para publicar los cambios.
          </p>
          {resource === 'projects' && videoAsset ? (
            <fieldset className="mt-4 grid gap-4 rounded-2xl border border-line bg-surface-2 p-4 sm:grid-cols-2">
              <legend className="px-2 text-sm font-bold">Video del proyecto</legend>
              <p className="text-sm text-muted sm:col-span-2">
                {videoAsset.durationSeconds} s · {videoAsset.width} × {videoAsset.height} px ·
                proporción detectada {videoAsset.aspectRatio.toFixed(3)}
              </p>
              <label className="grid gap-1 text-sm">
                Proporción personalizada (vacía = detectar)
                <input
                  type="number"
                  min="0.25"
                  max="4"
                  step="0.001"
                  value={videoAsset.aspectRatioOverride ?? ''}
                  onChange={(event) => {
                    const value = event.currentTarget.value
                    const override = value === '' ? null : Number(value)
                    if (override === null || (override >= 0.25 && override <= 4)) {
                      updateVideoAsset({ aspectRatioOverride: override })
                    }
                  }}
                  className="rounded-lg border border-line bg-surface-1 px-3 py-2"
                />
              </label>
              <label className="grid gap-1 text-sm">
                URL de portada (opcional)
                <input
                  type="url"
                  value={videoAsset.poster?.url ?? ''}
                  onChange={(event) => {
                    const url = event.currentTarget.value.trim()
                    updateVideoAsset({
                      poster: url ? { url, alt: String(selected?.title ?? '') } : null,
                    })
                  }}
                  className="rounded-lg border border-line bg-surface-1 px-3 py-2"
                />
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={videoAsset.autoplay}
                  onChange={(event) => updateVideoAsset({ autoplay: event.currentTarget.checked })}
                />
                Reproducir automáticamente (silenciado)
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={videoAsset.muted}
                  onChange={(event) => updateVideoAsset({ muted: event.currentTarget.checked })}
                />
                Iniciar silenciado
              </label>
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <input
                  type="checkbox"
                  checked={videoAsset.loop}
                  onChange={(event) => updateVideoAsset({ loop: event.currentTarget.checked })}
                />
                Repetir al terminar
              </label>
            </fieldset>
          ) : null}
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            spellCheck={false}
            aria-label="Contenido del registro en JSON"
            className="mt-4 min-h-[26rem] w-full resize-y rounded-2xl border border-line bg-[#101314] p-5 font-mono text-xs leading-relaxed text-[#d9e7e2] outline-none focus:border-aqua/50"
          />
          {message ? (
            <p role="status" className="mt-3 text-sm text-aqua">
              {message}
            </p>
          ) : null}
          {uploadMessage ? (
            <p role="status" className="mt-3 flex items-center gap-2 text-sm text-aqua">
              <Check className="size-4" aria-hidden="true" />
              {uploadMessage}
            </p>
          ) : null}
          {error ? (
            <p role="alert" className="mt-3 text-sm font-semibold text-danger">
              {error}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  )
}
