'use client'

import {
  ArrowDown,
  ArrowUp,
  Award,
  Check,
  ExternalLink,
  Eye,
  FolderKanban,
  Image as ImageIcon,
  Images,
  LayoutDashboard,
  LogOut,
  MessageSquareQuote,
  Music2,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings2,
  Share2,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { DetailedError, Upload as TusUpload } from 'tus-js-client'

import { isSupportedProjectVideoSize, validateProjectVideo } from '@/lib/content/media-validation'
import { createSupabaseBrowserClient } from '@/lib/supabase/browser'
import { getSupabasePublicConfig } from '@/lib/supabase/config'
import { CategoryAssignmentEditor, CategoryManager } from './category-tools'
import { ProfileContentEditor } from './profile-content-editor'

type Resource =
  | 'projects'
  | 'certifications'
  | 'social_links'
  | 'recommendations'
  | 'ambient_music'
  | 'site_settings'
  | 'media'
type Section = Resource | 'panel' | 'categories'
type MediaReference = {
  url?: string
  path?: string
  alt?: string
  originalFilename?: string
  mimeType?: string
  size?: number
}
type ProjectVideoData = MediaReference & {
  width?: number
  height?: number
  durationSeconds?: number
  aspectRatio?: number
  aspectRatioOverride?: number | null
  autoplay?: boolean
  loop?: boolean
  muted?: boolean
}
type RowData = {
  [key: string]: unknown
  coverImage?: MediaReference
  certificateImage?: MediaReference
  heroPortrait?: MediaReference
  resume?: MediaReference
  videoAsset?: ProjectVideoData
  shortDescription?: string
  issuer?: string
  role?: string
  displayName?: string
}
type Row = {
  [key: string]: unknown
  id: string
  title?: string
  slug?: string
  status?: string
  sort_order?: number
  featured?: boolean
  likes_base?: number
  platform_name?: string
  author_name?: string
  visible?: boolean
  submitted_at?: string
  issue_date?: string | null
  enabled?: boolean
  youtube_url?: string | null
  audio_path?: string | null
  volume?: number
  data?: RowData
}
type Field = {
  label: string
  path: string
  kind?: 'text' | 'long' | 'url' | 'date' | 'number' | 'toggle' | 'lines' | 'rich'
  hint?: string
  options?: string[]
}
type UploadState = { stage: string; progress: number } | null
type MediaAsset = {
  storage_path: string
  content_type: string
  metadata: { originalName?: string } | null
}

const sections: { id: Section; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'panel', label: 'Panel', icon: LayoutDashboard },
  { id: 'projects', label: 'Proyectos', icon: FolderKanban },
  { id: 'certifications', label: 'Certificaciones', icon: Award },
  { id: 'categories', label: 'Categorías', icon: FolderKanban },
  { id: 'social_links', label: 'Enlaces sociales', icon: Share2 },
  { id: 'recommendations', label: 'Recomendaciones', icon: MessageSquareQuote },
  { id: 'ambient_music', label: 'Música', icon: Music2 },
  { id: 'site_settings', label: 'Configuración', icon: Settings2 },
  { id: 'media', label: 'Medios', icon: Images },
]

const fields: Record<Exclude<Resource, 'media'>, Field[]> = {
  projects: [
    { label: 'Título', path: 'title' },
    { label: 'Título en inglés', path: 'data.titleEn' },
    { label: 'Slug', path: 'slug', hint: 'Se usa en la dirección pública del proyecto.' },
    { label: 'Descripción breve', path: 'data.shortDescription', kind: 'long' },
    { label: 'Descripción breve en inglés', path: 'data.shortDescriptionEn', kind: 'long' },
    {
      label: 'Tecnologías',
      path: 'data.technologies',
      kind: 'lines',
      hint: 'Una tecnología por línea.',
    },
    { label: 'Problema', path: 'data.problem', kind: 'rich' },
    { label: 'Enfoque', path: 'data.approach', kind: 'rich' },
    { label: 'Solución', path: 'data.solution', kind: 'rich' },
    { label: 'Resultados', path: 'data.results', kind: 'rich' },
    { label: 'GitHub', path: 'data.codeUrl', kind: 'url' },
    { label: 'Demo', path: 'data.demoUrl', kind: 'url' },
    { label: 'Enlace al producto', path: 'data.productUrl', kind: 'url' },
    { label: 'Likes iniciales', path: 'likes_base', kind: 'number' },
    { label: 'Destacado', path: 'featured', kind: 'toggle' },
  ],
  certifications: [
    { label: 'Título', path: 'title' },
    { label: 'Emisor', path: 'data.issuer' },
    { label: 'Ícono', path: 'data.iconKey' },
    { label: 'Fecha de emisión', path: 'issue_date', kind: 'date' },
    { label: 'Vencimiento', path: 'data.expiresAt', kind: 'date' },
    { label: 'ID de credencial', path: 'data.credentialId' },
    { label: 'URL de verificación', path: 'data.verificationUrl', kind: 'url' },
    { label: 'Destacada', path: 'data.featured', kind: 'toggle' },
  ],
  social_links: [
    { label: 'Plataforma', path: 'platform_name' },
    { label: 'URL', path: 'data.url', kind: 'url' },
    { label: 'Ícono', path: 'data.iconKey' },
    { label: 'Etiqueta en español', path: 'data.label' },
    { label: 'Etiqueta en inglés', path: 'data.labelEn' },
    { label: 'Visible en el portafolio', path: 'visible', kind: 'toggle' },
  ],
  recommendations: [
    { label: 'Nombre de quien recomienda', path: 'author_name' },
    { label: 'Relación', path: 'data.relationship' },
    { label: 'Cargo', path: 'data.role' },
    { label: 'Organización', path: 'data.organization' },
    { label: 'Perfil', path: 'data.profileUrl', kind: 'url' },
    { label: 'Mensaje', path: 'data.message', kind: 'long' },
    { label: 'Idioma', path: 'data.language' },
    { label: 'Verificado en LinkedIn', path: 'data.linkedinVerified', kind: 'toggle' },
  ],
  ambient_music: [
    { label: 'Activar música ambiental', path: 'enabled', kind: 'toggle' },
    { label: 'Enlace de YouTube', path: 'youtube_url', kind: 'url' },
    { label: 'Volumen', path: 'volume', kind: 'number', hint: 'De 0 a 100.' },
  ],
  site_settings: [
    { label: 'Nombre', path: 'data.displayName' },
    { label: 'Lema', path: 'data.tagline' },
    { label: 'Disponibilidad', path: 'data.availability' },
    { label: 'Resumen profesional', path: 'data.summary', kind: 'long' },
    {
      label: 'Frases de portada',
      path: 'data.heroPhrases',
      kind: 'lines',
      hint: 'Una frase por línea.',
    },
    {
      label: 'Insignias de portada',
      path: 'data.heroBadges',
      kind: 'lines',
      hint: 'Una insignia por línea.',
    },
    { label: 'Correo de contacto', path: 'data.contactEmail', kind: 'text' },
    { label: 'Usuario de GitHub', path: 'data.githubUsername' },
    { label: 'Sobre mí: título', path: 'data.aboutCopy.title' },
    { label: 'Sobre mí: descripción', path: 'data.aboutCopy.description', kind: 'long' },
    {
      label: 'Título de Formación (español)',
      path: 'data.educationTitle',
      hint: 'Por defecto: Formación.',
    },
    {
      label: 'Título de Formación (inglés)',
      path: 'data.educationTitleEn',
      hint: 'Por defecto: Education.',
    },
    {
      label: 'Título de experiencia o actividad (español)',
      path: 'data.experienceTitle',
      hint: 'Por defecto: Trayectoria.',
    },
    {
      label: 'Título de experiencia o actividad (inglés)',
      path: 'data.experienceTitleEn',
      hint: 'Por defecto: Journey.',
    },
    {
      label: 'Título de herramientas o tecnologías (español)',
      path: 'data.toolsTitle',
      hint: 'Por defecto: Tecnologías.',
    },
    {
      label: 'Título de herramientas o tecnologías (inglés)',
      path: 'data.toolsTitleEn',
      hint: 'Por defecto: Technologies.',
    },
    { label: 'Proyectos: título', path: 'data.projectsCopy.title' },
    { label: 'Proyectos: descripción', path: 'data.projectsCopy.description', kind: 'long' },
    { label: 'Certificaciones: título', path: 'data.certificationsCopy.title' },
    { label: 'Contacto: título', path: 'data.contactCopy.title' },
    { label: 'SEO: título', path: 'data.seoMeta.metaTitle' },
    { label: 'SEO: descripción', path: 'data.seoMeta.metaDescription', kind: 'long' },
    { label: 'Palabras clave', path: 'data.seoMeta.keywords', kind: 'lines' },
    { label: 'Twitter/X', path: 'data.seoMeta.twitterHandle' },
  ],
}

const labels: Record<string, string> = {
  draft: 'Borrador',
  published: 'Publicado',
  archived: 'Archivado',
  pending: 'Pendiente',
  approved: 'Aprobada',
  hidden: 'Oculta',
}
const defaults: Record<Exclude<Resource, 'media'>, Row> = {
  projects: {
    id: '',
    title: 'Nuevo proyecto',
    slug: 'nuevo-proyecto',
    status: 'draft',
    sort_order: 100,
    featured: false,
    likes_base: 0,
    category_ids: [],
    data: { title: 'Nuevo proyecto', titleEn: '', category: [], technologies: [] },
  },
  certifications: {
    id: '',
    title: 'Nueva certificación',
    status: 'draft',
    sort_order: 100,
    issue_date: null,
    category_id: null,
    data: { issuer: '', category: 'other' },
  },
  social_links: {
    id: '',
    platform_name: 'Nuevo enlace',
    status: 'draft',
    visible: true,
    sort_order: 100,
    data: { url: '', iconKey: 'website', label: '' },
  },
  recommendations: {
    id: '',
    author_name: 'Nueva recomendación',
    status: 'pending',
    sort_order: 100,
    submitted_at: new Date().toISOString(),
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
  site_settings: { id: 'main', status: 'published', data: {} },
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
function getValue(row: Row, path: string): unknown {
  return path
    .split('.')
    .reduce<unknown>((value, key) => (isRecord(value) ? value[key] : undefined), row)
}
function putValue(row: Row, path: string, value: unknown) {
  const keys = path.split('.')
  let cursor: Record<string, unknown> = row
  for (const key of keys.slice(0, -1)) {
    if (!isRecord(cursor[key])) cursor[key] = {}
    cursor = cursor[key] as Record<string, unknown>
  }
  const leaf = keys.at(-1)
  if (leaf) cursor[leaf] = value
}
function richTextValue(value: unknown): string {
  if (typeof value === 'string') return value
  if (!Array.isArray(value)) return ''
  return value
    .map((block) =>
      isRecord(block) && Array.isArray(block.children)
        ? block.children
            .map((span) => (isRecord(span) && typeof span.text === 'string' ? span.text : ''))
            .join('')
        : '',
    )
    .join('\n\n')
}
function makeRichText(value: string) {
  return value.trim()
    ? value.split(/\n\s*\n/).map((text) => ({ type: 'paragraph', children: [{ text }] }))
    : null
}
function recordName(row: Row) {
  return String(
    row.title ??
      row.platform_name ??
      row.author_name ??
      (row.id === 'main' ? 'Configuración principal' : row.id),
  )
}

export function AdminDashboard({ email }: { email: string }) {
  const router = useRouter()
  const [section, setSection] = useState<Section>('panel')
  const [resource, setResource] = useState<Resource>('projects')
  const [rows, setRows] = useState<Row[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [draft, setDraft] = useState<Row | null>(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [upload, setUpload] = useState<UploadState>(null)
  const [media, setMedia] = useState<
    Array<{ url: string; name: string; type: string; path?: string }>
  >([])

  const loadMedia = useCallback(async () => {
    const client = createSupabaseBrowserClient()
    const { data, error: queryError } = await client
      .from('media_assets')
      .select('storage_path,content_type,metadata,created_at')
      .order('created_at', { ascending: false })
      .limit(100)
    if (queryError) {
      setError('No se pudo leer la biblioteca de medios.')
      return
    }
    setMedia(
      ((data ?? []) as unknown as MediaAsset[]).map((asset) => {
        const bucket = String(asset.content_type).startsWith('video/')
          ? 'project-videos'
          : 'site-media'
        return {
          path: asset.storage_path,
          type: asset.content_type,
          name:
            asset.metadata?.originalName ??
            asset.storage_path.split('/').pop() ??
            asset.storage_path,
          url: client.storage.from(bucket).getPublicUrl(asset.storage_path).data.publicUrl,
        }
      }),
    )
  }, [])

  const load = useCallback(
    async (nextResource: Resource = resource, preferredId?: string) => {
      if (nextResource === 'media') return
      setPending(true)
      setError('')
      try {
        const response = await fetch('/api/admin/content?resource=' + nextResource, {
          cache: 'no-store',
        })
        const result = await response.json()
        if (!response.ok)
          throw new Error(result.error?.message ?? 'No se pudo cargar el contenido.')
        let nextRows: Row[] = result.rows ?? []
        if (
          (nextResource === 'site_settings' || nextResource === 'ambient_music') &&
          !nextRows.some((row) => row.id === 'main')
        ) {
          const seed = defaults[nextResource]
          const created = await fetch('/api/admin/content', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ resource: nextResource, record: seed }),
          })
          const createdResult = await created.json()
          if (!created.ok)
            throw new Error(
              createdResult.error?.message ?? 'No se pudo crear la configuración inicial.',
            )
          nextRows = [createdResult.record]
        }
        nextRows.sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0))
        const selected = nextRows.find((row) => row.id === preferredId) ?? nextRows[0] ?? null
        setRows(nextRows)
        setSelectedId(selected?.id ?? null)
        setDraft(selected ? structuredClone(selected) : null)
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'No se pudo cargar el contenido.')
      } finally {
        setPending(false)
      }
    },
    [resource],
  )

  useEffect(() => {
    const task = window.setTimeout(() => {
      void load(resource)
      if (resource === 'media') void loadMedia()
    }, 0)
    return () => window.clearTimeout(task)
  }, [load, loadMedia, resource])
  const filtered = useMemo(
    () =>
      rows.filter(
        (row) =>
          recordName(row).toLowerCase().includes(search.toLowerCase()) &&
          (statusFilter === 'all' || row.status === statusFilter),
      ),
    [rows, search, statusFilter],
  )
  const selected = rows.find((row) => row.id === selectedId) ?? null
  const dirty = draft && selected && JSON.stringify(draft) !== JSON.stringify(selected)
  const projectVideo = draft?.data?.videoAsset
  const projectCoverImage = draft?.data?.coverImage

  function openSection(next: Section) {
    setSection(next)
    setMessage('')
    setError('')
    if (next !== 'panel' && next !== 'categories') {
      setResource(next)
      if (next === 'media') {
        setRows([])
        setDraft(null)
        setSelectedId(null)
      }
    }
  }
  function changeField(field: Field, raw: string | boolean) {
    if (!draft) return
    const next = structuredClone(draft)
    const textValue = typeof raw === 'string' ? raw : ''
    const value =
      field.kind === 'lines'
        ? textValue
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean)
        : field.kind === 'number'
          ? textValue === ''
            ? null
            : Number(textValue)
          : field.kind === 'rich'
            ? makeRichText(textValue)
            : raw
    putValue(next, field.path, value)
    if (
      field.path === 'title' &&
      resource === 'projects' &&
      (!next.slug || next.slug === 'nuevo-proyecto')
    )
      next.slug = String(raw)
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '')
    setDraft(next)
  }
  function newRecord() {
    if (resource === 'media') return
    if (resource === 'site_settings' || resource === 'ambient_music') {
      const row = rows[0] ?? defaults[resource]
      setSelectedId(row.id)
      setDraft(structuredClone(row))
      return
    }
    const row = {
      ...structuredClone(defaults[resource]),
      id: crypto.randomUUID(),
      sort_order: rows.length * 10,
    }
    setRows((current) => [row, ...current])
    setSelectedId(row.id)
    setDraft(row)
  }
  async function save(nextStatus?: string) {
    if (!draft || resource === 'media') return
    setPending(true)
    setMessage('')
    setError('')
    try {
      const record = { ...draft, ...(nextStatus ? { status: nextStatus } : {}) }
      const response = await fetch('/api/admin/content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resource, record }),
      })
      const result = await response.json()
      if (!response.ok)
        throw new Error(
          result.error?.message ?? 'No se pudo guardar. Revisa los campos obligatorios.',
        )
      setMessage('Cambios guardados correctamente.')
      await load(resource, result.record?.id)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo guardar.')
    } finally {
      setPending(false)
    }
  }
  async function remove() {
    if (
      !selected ||
      resource === 'media' ||
      !window.confirm('¿Eliminar “' + recordName(selected) + '” definitivamente?')
    )
      return
    setPending(true)
    setError('')
    try {
      const response = await fetch(
        '/api/admin/content?resource=' + resource + '&id=' + encodeURIComponent(selected.id),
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
  async function shift(row: Row, amount: number) {
    const index = rows.findIndex((item) => item.id === row.id)
    const target = index + amount
    if (target < 0 || target >= rows.length) return
    const reordered = [...rows]
    const first = reordered[index]
    const second = reordered[target]
    if (!first || !second) return
    reordered[index] = second
    reordered[target] = first
    setRows(reordered)
    setMessage('Orden actualizado; guarda el registro para confirmar el cambio.')
    if (draft?.id === row.id) {
      const copy = { ...draft, sort_order: target * 10 }
      setDraft(copy)
    }
  }
  async function uploadFile(file?: File) {
    if (!file) return
    setError('')
    setMessage('')
    try {
      if (file.type === 'video/mp4') {
        if (resource !== 'projects' || !draft)
          throw new Error('Selecciona primero un proyecto para asociar el video.')
        if (file.size > 50_000_000 || !isSupportedProjectVideoSize(file.size))
          throw new Error('El video debe pesar como máximo 50 MB.')
        setUpload({ stage: 'Validando el archivo', progress: 0 })
        const checked = validateProjectVideo(new Uint8Array(await file.arrayBuffer()), file.type)
        if (!checked.ok) throw new Error(checked.message)
        const authResponse = await fetch('/api/admin/assets/video-upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contentType: file.type, size: file.size }),
        })
        const auth = await authResponse.json()
        if (!authResponse.ok || !auth.path || !auth.token || auth.bucket !== 'project-videos')
          throw new Error(auth.error?.message ?? 'No se pudo autorizar el video.')
        const config = getSupabasePublicConfig()
        if (!config) throw new Error('Supabase no está configurado.')
        const client = createSupabaseBrowserClient()
        const { data: authData, error: authError } = await client.auth.getSession()
        const accessToken = authData.session?.access_token
        if (authError || !accessToken)
          throw new Error('La sesión de administrador expiró. Vuelve a iniciar sesión.')
        const storageUrl = new URL(config.url)
        if (
          storageUrl.hostname.endsWith('.supabase.co') &&
          !storageUrl.hostname.endsWith('.storage.supabase.co')
        )
          storageUrl.hostname = storageUrl.hostname.replace(
            /\.supabase\.co$/,
            '.storage.supabase.co',
          )
        setUpload({ stage: 'Subiendo a Storage', progress: 0 })
        await new Promise<void>((resolve, reject) => {
          const task = new TusUpload(file, {
            endpoint: storageUrl.origin + '/storage/v1/upload/resumable',
            headers: {
              apikey: config.anonKey,
              authorization: `Bearer ${accessToken}`,
              'x-signature': auth.token,
            },
            metadata: {
              bucketName: auth.bucket,
              objectName: auth.path,
              contentType: file.type,
              cacheControl: '3600',
            },
            chunkSize: 6 * 1024 * 1024,
            retryDelays: [0, 3000, 5000, 10000, 20000],
            uploadDataDuringCreation: true,
            onProgress: (sent, total) =>
              setUpload({
                stage: 'Subiendo a Storage',
                progress: total ? Math.round((sent / total) * 100) : 0,
              }),
            onError: (error) =>
              reject(
                new Error(
                  error instanceof DetailedError && error.originalResponse
                    ? 'Storage respondió HTTP ' + error.originalResponse.getStatus()
                    : error.message,
                ),
              ),
            onSuccess: () => resolve(),
          })
          task.start()
        })
        setUpload({ stage: 'Validando en el servidor', progress: 100 })
        const { data, error } = await client.functions.invoke('validate-project-video', {
          body: { path: auth.path, originalName: file.name },
        })
        if (error || !data?.url)
          throw new Error(error?.message ?? 'No se pudo validar el video en Supabase.')
        const next = structuredClone(draft)
        next.data ??= {}
        next.data.videoAsset = {
          url: data.url,
          path: data.path,
          contentType: data.contentType,
          ...data.video,
          aspectRatioOverride: null,
          poster: next.data.coverImage ?? null,
          autoplay: false,
          muted: true,
          loop: true,
        }
        setDraft(next)
        setMessage('Video cargado y validado. Guarda el proyecto para publicar el cambio.')
      } else {
        const form = new FormData()
        form.set('file', file)
        const response = await fetch('/api/admin/assets', { method: 'POST', body: form })
        const result = await response.json()
        if (!response.ok || !result.url)
          throw new Error(result.error?.message ?? 'No se pudo subir el archivo.')
        setMedia((current) => [
          { url: result.url, name: file.name, type: file.type, path: result.path },
          ...current,
        ])
        if (resource === 'media') void loadMedia()
        if (resource === 'projects' && draft && file.type.startsWith('image/')) {
          const next = structuredClone(draft)
          next.data ??= {}
          next.data.coverImage = {
            url: result.url,
            path: result.path,
            alt: next.title ?? 'Imagen del proyecto',
          }
          setDraft(next)
        }
        if (resource === 'certifications' && draft && file.type.startsWith('image/')) {
          const next = structuredClone(draft)
          next.data ??= {}
          next.data.certificateImage = {
            url: result.url,
            path: result.path,
            alt: next.title ?? 'Certificación',
          }
          setDraft(next)
        }
        if (resource === 'site_settings' && draft && file.type.startsWith('image/')) {
          const next = structuredClone(draft)
          next.data ??= {}
          next.data.heroPortrait = {
            url: result.url,
            path: result.path,
            alt: next.data.displayName ?? 'Retrato de perfil',
          }
          setDraft(next)
        }
        if (resource === 'site_settings' && draft && file.type === 'application/pdf') {
          const next = structuredClone(draft)
          next.data ??= {}
          next.data.resume = {
            url: result.url,
            originalFilename: file.name,
            mimeType: file.type,
            size: file.size,
          }
          setDraft(next)
        }
        if (resource === 'ambient_music' && draft && file.type.startsWith('audio/')) {
          const next = structuredClone(draft)
          next.audio_path = result.path
          next.youtube_url = null
          setDraft(next)
        }
        setMessage(
          resource === 'projects'
            ? 'Imagen cargada y asociada al proyecto.'
            : 'Archivo cargado en la biblioteca de medios.',
        )
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo subir el archivo.')
    } finally {
      setUpload(null)
    }
  }
  async function signOut() {
    await createSupabaseBrowserClient().auth.signOut()
    router.refresh()
  }

  return (
    <div className="min-h-screen bg-[#100f0e] text-[#f4eee7]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[260px] flex-col border-r border-white/10 bg-[#151311] px-5 py-6 lg:flex">
        <Link
          href="/administrador"
          onClick={() => openSection('panel')}
          className="mb-8 flex items-center gap-3"
        >
          <span className="grid size-11 place-items-center rounded-2xl border border-[#be895e]/50 bg-[#be895e]/10 text-lg font-semibold text-[#e2ad7c]">
            Y
          </span>
          <span>
            <strong className="block font-serif text-xl">Yeferson</strong>
            <small className="text-[#9d9288]">Panel de administración</small>
          </span>
        </Link>
        <nav aria-label="Secciones" className="space-y-1">
          {sections.map((item) => {
            const Icon = item.icon
            const active = section === item.id
            return (
              <button
                key={item.id}
                onClick={() => openSection(item.id)}
                className={
                  'flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm transition ' +
                  (active
                    ? 'border border-[#bd8a5d]/40 bg-[#bd8a5d]/10 text-[#f0bd8e]'
                    : 'text-[#b7aea5] hover:bg-white/5 hover:text-white')
                }
              >
                <Icon className="size-[18px]" aria-hidden="true" />
                {item.label}
                {item.id === 'projects' ? (
                  <span className="ml-auto text-xs text-[#8e837a]">{rows.length || ''}</span>
                ) : null}
              </button>
            )
          })}
        </nav>
        <div className="mt-auto rounded-2xl border border-white/10 bg-white/[.03] p-4">
          <span className="flex items-center gap-2 text-sm">
            <span className="size-2 rounded-full bg-emerald-400" />
            Sesión activa
          </span>
          <p className="mt-2 truncate text-xs text-[#a69b91]">{email}</p>
          <button
            onClick={signOut}
            className="mt-4 flex items-center gap-2 text-sm text-[#c5b9ae] hover:text-white"
          >
            <LogOut className="size-4" />
            Cerrar sesión
          </button>
        </div>
      </aside>
      <main className="min-h-screen lg:pl-[260px]">
        <header className="sticky top-0 z-20 flex min-h-[76px] items-center justify-between border-b border-white/10 bg-[#100f0e]/90 px-4 backdrop-blur-xl sm:px-8">
          <div>
            <p className="text-xs uppercase tracking-[.2em] text-[#a18a75]">
              Portafolio · Administración
            </p>
            <h1 className="mt-1 font-serif text-2xl">
              {sections.find((item) => item.id === section)?.label}
            </h1>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/"
              target="_blank"
              className="inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2 text-sm text-[#e5dcd2] hover:border-[#d7a778]/60"
            >
              <Eye className="size-4" /> <span className="hidden sm:inline">Ver sitio</span>
              <ExternalLink className="size-3" />
            </Link>
            <button
              onClick={signOut}
              aria-label="Cerrar sesión"
              className="grid size-10 place-items-center rounded-full border border-white/15 text-[#c8b9aa] hover:text-white lg:hidden"
            >
              <LogOut className="size-4" />
            </button>
          </div>
        </header>
        <div className="border-b border-white/10 bg-[#151311] px-3 py-2 lg:hidden">
          <nav aria-label="Secciones" className="flex gap-2 overflow-x-auto">
            {sections.map((item) => {
              const Icon = item.icon
              return (
                <button
                  key={item.id}
                  onClick={() => openSection(item.id)}
                  aria-current={section === item.id ? 'page' : undefined}
                  className={
                    'flex shrink-0 items-center gap-2 rounded-full px-3 py-2 text-xs ' +
                    (section === item.id ? 'bg-[#bd8a5d]/15 text-[#f0bd8e]' : 'text-[#aaa097]')
                  }
                >
                  <Icon className="size-4" />
                  {item.label}
                </button>
              )
            })}
          </nav>
        </div>
        <div className="mx-auto max-w-[1500px] p-4 sm:p-7 xl:p-9">
          {section === 'categories' ? (
            <CategoryManager />
          ) : section === 'panel' ? (
            <>
              <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-sm text-[#a89d93]">Hola, Yeferson</p>
                  <h2 className="mt-1 font-serif text-4xl">Resumen general</h2>
                  <p className="mt-2 text-sm text-[#978b81]">
                    Administra el contenido que aparece en tu portafolio.
                  </p>
                </div>
                <button
                  onClick={() => void load(resource)}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-4 py-2.5 text-sm hover:border-[#c89567]/50"
                >
                  <RefreshCw className="size-4" />
                  Actualizar
                </button>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {sections.slice(1).map((item) => {
                  const Icon = item.icon
                  const count = item.id === resource ? rows.length : '—'
                  return (
                    <button
                      key={item.id}
                      onClick={() => openSection(item.id)}
                      className="group rounded-2xl border border-white/10 bg-gradient-to-br from-[#25201b] to-[#171513] p-5 text-left transition hover:-translate-y-0.5 hover:border-[#bc8759]/45"
                    >
                      <div className="flex items-center justify-between">
                        <span className="grid size-11 place-items-center rounded-xl border border-[#c78d5c]/25 bg-[#bd8a5d]/10 text-[#dfaa79]">
                          <Icon className="size-5" />
                        </span>
                        <span className="font-serif text-3xl">{count}</span>
                      </div>
                      <p className="mt-5 text-sm text-[#c9bfb6]">{item.label}</p>
                      <span className="mt-3 inline-flex items-center gap-1 text-xs text-[#c99667]">
                        Abrir sección <ExternalLink className="size-3" />
                      </span>
                    </button>
                  )
                })}
              </div>
              <div className="mt-6 grid gap-5 xl:grid-cols-[1.2fr_.8fr]">
                <section className="rounded-2xl border border-white/10 bg-[#191715] p-5 sm:p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs uppercase tracking-[.16em] text-[#a88a6f]">
                        Actividad de contenido
                      </p>
                      <h3 className="mt-1 font-serif text-2xl">Proyectos recientes</h3>
                    </div>
                    <button
                      onClick={() => openSection('projects')}
                      className="text-sm text-[#d4a170]"
                    >
                      Ver proyectos →
                    </button>
                  </div>
                  {resource !== 'projects' ? (
                    <button
                      onClick={() => openSection('projects')}
                      className="mt-5 w-full rounded-xl border border-dashed border-white/15 py-8 text-sm text-[#aaa097]"
                    >
                      Abre Proyectos para ver tus registros.
                    </button>
                  ) : (
                    rows.slice(0, 4).map((row) => (
                      <button
                        key={row.id}
                        onClick={() => {
                          setSection('projects')
                          setResource('projects')
                          setSelectedId(row.id)
                          setDraft(structuredClone(row))
                        }}
                        className="mt-3 flex w-full items-center gap-4 rounded-xl border border-white/[.07] bg-white/[.02] p-3 text-left hover:bg-white/[.05]"
                      >
                        <div className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-lg bg-[#2b241e]">
                          {row.data?.coverImage?.url ? (
                            <img
                              src={row.data.coverImage.url}
                              alt=""
                              className="size-full object-cover"
                            />
                          ) : (
                            <FolderKanban className="size-5 text-[#c9986d]" />
                          )}
                        </div>
                        <span className="min-w-0 flex-1">
                          <strong className="block truncate text-sm">{recordName(row)}</strong>
                          <small className="text-[#a69b91]">
                            {row.data?.shortDescription || row.slug || 'Sin descripción'}
                          </small>
                        </span>
                        <span className="rounded-full border border-white/10 px-2.5 py-1 text-xs">
                          {labels[row.status ?? ''] ?? row.status}
                        </span>
                      </button>
                    ))
                  )}
                </section>
                <section className="rounded-2xl border border-white/10 bg-[#191715] p-5 sm:p-6">
                  <p className="text-xs uppercase tracking-[.16em] text-[#a88a6f]">
                    Accesos rápidos
                  </p>
                  <h3 className="mt-1 font-serif text-2xl">¿Qué quieres hacer?</h3>
                  <div className="mt-5 space-y-2">
                    {[
                      { id: 'projects' as const, text: 'Crear un proyecto', icon: FolderKanban },
                      {
                        id: 'certifications' as const,
                        text: 'Añadir una certificación',
                        icon: Award,
                      },
                      { id: 'media' as const, text: 'Subir imágenes o archivos', icon: Upload },
                    ].map((item) => {
                      const Icon = item.icon
                      return (
                        <button
                          key={item.id}
                          onClick={() => {
                            openSection(item.id)
                            if (item.id !== 'media') setTimeout(() => newRecord(), 0)
                          }}
                          className="flex w-full items-center gap-3 rounded-xl border border-white/[.07] px-4 py-3 text-left text-sm hover:border-[#c89567]/40"
                        >
                          <Icon className="size-4 text-[#d5a373]" />
                          {item.text}
                          <span className="ml-auto">→</span>
                        </button>
                      )
                    })}
                  </div>
                  <p className="mt-5 rounded-xl bg-[#bd8a5d]/[.08] p-4 text-xs leading-relaxed text-[#c2b5a9]">
                    Tus cambios guardados se actualizan en el portafolio público de forma
                    automática.
                  </p>
                </section>
              </div>
            </>
          ) : section === 'media' ? (
            <section className="rounded-2xl border border-white/10 bg-[#191715] p-5 sm:p-7">
              <div className="max-w-2xl">
                <p className="text-xs uppercase tracking-[.18em] text-[#a88a6f]">Biblioteca</p>
                <h2 className="mt-2 font-serif text-3xl">Medios del portafolio</h2>
                <p className="mt-2 text-sm leading-relaxed text-[#aa9f96]">
                  Sube imágenes, PDF o audio para asociarlos a tus proyectos, certificaciones y
                  perfil. Los archivos se guardan en Supabase Storage.
                </p>
                <label className="mt-6 flex min-h-44 cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-[#b98860]/45 bg-[#bd8a5d]/[.05] p-6 text-center hover:bg-[#bd8a5d]/[.09]">
                  <Upload className="size-7 text-[#d5a373]" />
                  <span className="mt-3 text-sm font-semibold">
                    Selecciona un archivo para subir
                  </span>
                  <span className="mt-1 text-xs text-[#a79b90]">
                    JPEG, PNG, WebP, AVIF, GIF, PDF, MP3, OGG o WAV · máximo 10 MB
                  </span>
                  <input
                    type="file"
                    accept="image/*,application/pdf,audio/*"
                    className="sr-only"
                    onChange={(event) => {
                      void uploadFile(event.target.files?.[0])
                      event.currentTarget.value = ''
                    }}
                  />
                </label>
                {media.length ? (
                  <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {media.map((item, i) => (
                      <a
                        key={i}
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-3 rounded-xl border border-white/10 p-3"
                      >
                        <ImageIcon className="size-5 text-[#d5a373]" />
                        <span className="min-w-0 flex-1 truncate text-sm">{item.name}</span>
                        <ExternalLink className="size-4" />
                      </a>
                    ))}
                  </div>
                ) : (
                  <p className="mt-5 text-xs text-[#8f857c]">
                    Los archivos recién subidos aparecerán aquí durante esta sesión.
                  </p>
                )}
              </div>
            </section>
          ) : (
            <div className="grid min-h-[70vh] gap-5 xl:grid-cols-[340px_minmax(0,1fr)]">
              <aside className="rounded-2xl border border-white/10 bg-[#191715] p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-[#a79b90]">Contenido</p>
                    <h2 className="font-serif text-2xl">{rows.length} registros</h2>
                  </div>
                  <button
                    onClick={() => void load()}
                    aria-label="Actualizar lista"
                    className="grid size-10 place-items-center rounded-xl border border-white/10 hover:border-[#be895e]/50"
                  >
                    <RefreshCw className="size-4" />
                  </button>
                </div>
                <div className="relative mt-4">
                  <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#93877d]" />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Buscar…"
                    className="w-full rounded-xl border border-white/10 bg-[#100f0e] py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#c38e5f]/60"
                  />
                </div>
                <select
                  aria-label="Filtrar por estado"
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                  className="mt-3 w-full rounded-xl border border-white/10 bg-[#100f0e] px-3 py-2.5 text-sm text-[#d9d0c8]"
                >
                  <option value="all">Todos los estados</option>
                  {Object.entries(labels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
                <div className="mt-3 flex items-center justify-between px-1 text-xs text-[#8e8379]">
                  <span>{filtered.length} mostrados</span>
                  <button
                    onClick={newRecord}
                    disabled={resource === 'site_settings' || resource === 'ambient_music'}
                    className="inline-flex items-center gap-1 text-[#d7a778] disabled:opacity-40"
                  >
                    <Plus className="size-4" />
                    Nuevo
                  </button>
                </div>
                <ul className="mt-2 space-y-1">
                  {filtered.map((row, index) => (
                    <li key={row.id} className="group flex items-center gap-1">
                      <button
                        onClick={() => {
                          setSelectedId(row.id)
                          setDraft(structuredClone(row))
                          setMessage('')
                          setError('')
                        }}
                        aria-current={selectedId === row.id ? 'true' : undefined}
                        className={
                          'min-w-0 flex-1 rounded-xl px-3 py-3 text-left ' +
                          (selectedId === row.id
                            ? 'bg-[#bd8a5d]/10 ring-1 ring-[#bd8a5d]/30'
                            : 'hover:bg-white/[.04]')
                        }
                      >
                        <span className="flex items-center justify-between gap-2">
                          <strong className="truncate text-sm">{recordName(row)}</strong>
                          <span className="shrink-0 rounded-full bg-white/[.06] px-2 py-1 text-[10px] text-[#c7bbb0]">
                            {labels[row.status ?? ''] ?? row.status}
                          </span>
                        </span>
                        <small className="mt-1 block truncate text-xs text-[#92877e]">
                          {row.slug ??
                            row.data?.issuer ??
                            row.data?.role ??
                            (row.id === 'main' ? 'Configuración principal' : 'Sin detalles')}
                        </small>
                      </button>
                      <div className="hidden flex-col group-hover:flex group-focus-within:flex">
                        <button
                          onClick={() => void shift(row, -1)}
                          aria-label="Mover arriba"
                          disabled={index === 0}
                          className="p-1 text-[#b8a99b] disabled:opacity-30"
                        >
                          <ArrowUp className="size-3.5" />
                        </button>
                        <button
                          onClick={() => void shift(row, 1)}
                          aria-label="Mover abajo"
                          disabled={index === filtered.length - 1}
                          className="p-1 text-[#b8a99b] disabled:opacity-30"
                        >
                          <ArrowDown className="size-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
                {!pending && rows.length === 0 ? (
                  <div className="py-12 text-center">
                    <FolderKanban className="mx-auto size-7 text-[#766c63]" />
                    <p className="mt-3 text-sm text-[#a79b90]">Aún no hay contenido.</p>
                    <button onClick={newRecord} className="mt-3 text-sm text-[#d7a778]">
                      Crear el primer registro
                    </button>
                  </div>
                ) : null}
              </aside>
              <section className="min-w-0 rounded-2xl border border-white/10 bg-[#191715] p-4 sm:p-6">
                {draft ? (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5">
                      <div className="min-w-0">
                        <p className="text-xs uppercase tracking-[.16em] text-[#a88a6f]">
                          Editar contenido
                        </p>
                        <h2 className="mt-1 truncate font-serif text-3xl">{recordName(draft)}</h2>
                        <p className="mt-1 text-xs text-[#93877d]">
                          {dirty
                            ? 'Tienes cambios sin guardar'
                            : 'Todos los cambios están guardados'}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {resource === 'projects' && selectedId ? (
                          <Link
                            href={'/administrador/preview/' + encodeURIComponent(selectedId)}
                            target="_blank"
                            className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-sm"
                          >
                            <Eye className="size-4" />
                            Vista previa
                          </Link>
                        ) : null}
                        <button
                          onClick={() => void remove()}
                          disabled={
                            pending ||
                            resource === 'site_settings' ||
                            resource === 'ambient_music' ||
                            draft.id.startsWith('new-')
                          }
                          className="grid size-10 place-items-center rounded-xl border border-white/10 text-[#db927e] disabled:opacity-30"
                          aria-label="Eliminar registro"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    </div>
                    <div className="mt-5 grid gap-x-5 gap-y-4 md:grid-cols-2">
                      {resource === 'recommendations' ? (
                        <label className="grid gap-2 text-sm md:col-span-2">
                          <span>Estado de moderación</span>
                          <select
                            value={draft.status}
                            onChange={(event) => setDraft({ ...draft, status: event.target.value })}
                            className="rounded-xl border border-white/10 bg-[#100f0e] px-3 py-3"
                          >
                            <option value="pending">Pendiente</option>
                            <option value="approved">Aprobada</option>
                            <option value="hidden">Oculta</option>
                            <option value="archived">Archivada</option>
                            <option value="draft">Borrador</option>
                          </select>
                        </label>
                      ) : (
                        <label className="grid gap-2 text-sm">
                          <span>Estado</span>
                          <select
                            value={draft.status ?? 'draft'}
                            onChange={(event) => setDraft({ ...draft, status: event.target.value })}
                            className="rounded-xl border border-white/10 bg-[#100f0e] px-3 py-3"
                          >
                            <option value="draft">Borrador</option>
                            <option value="published">Publicado</option>
                            <option value="archived">Archivado</option>
                          </select>
                        </label>
                      )}
                      {resource === 'projects' ? (
                        <div className="md:col-span-2">
                          <CategoryAssignmentEditor
                            type="projects"
                            value={
                              Array.isArray(draft.category_ids)
                                ? (draft.category_ids as string[])
                                : []
                            }
                            onChange={(category_ids) => setDraft({ ...draft, category_ids })}
                          />
                        </div>
                      ) : resource === 'certifications' ? (
                        <div className="md:col-span-2">
                          <CategoryAssignmentEditor
                            type="certifications"
                            value={typeof draft.category_id === 'string' ? draft.category_id : null}
                            onChange={(category_id) => setDraft({ ...draft, category_id })}
                          />
                        </div>
                      ) : null}
                      {fields[resource as Exclude<Resource, 'media'>]?.map((field) => {
                        const value = getValue(draft, field.path)
                        const kind = field.kind ?? 'text'
                        const shown =
                          kind === 'lines'
                            ? Array.isArray(value)
                              ? value.join('\n')
                              : ''
                            : kind === 'rich'
                              ? richTextValue(value)
                              : typeof value === 'string' || typeof value === 'number'
                                ? value
                                : ''
                        if (kind === 'toggle')
                          return (
                            <label
                              key={field.path}
                              className="flex min-h-12 items-center gap-3 rounded-xl border border-white/[.07] px-3 py-2 text-sm"
                            >
                              <input
                                type="checkbox"
                                checked={value === true}
                                onChange={(event) => changeField(field, event.target.checked)}
                                className="size-4 accent-[#bd8a5d]"
                              />
                              <span>{field.label}</span>
                            </label>
                          )
                        const long = kind === 'long' || kind === 'rich' || kind === 'lines'
                        return (
                          <label
                            key={field.path}
                            className={'grid gap-2 text-sm ' + (long ? 'md:col-span-2' : '')}
                          >
                            <span>{field.label}</span>
                            {long ? (
                              <textarea
                                rows={kind === 'lines' ? 4 : 3}
                                value={shown}
                                onChange={(event) => changeField(field, event.target.value)}
                                placeholder={field.hint}
                                className="resize-y rounded-xl border border-white/10 bg-[#100f0e] px-3 py-3 text-sm outline-none focus:border-[#c38e5f]/60"
                              />
                            ) : (
                              <input
                                type={
                                  kind === 'url'
                                    ? 'url'
                                    : kind === 'date'
                                      ? 'date'
                                      : kind === 'number'
                                        ? 'number'
                                        : 'text'
                                }
                                min={kind === 'number' && field.path === 'volume' ? 0 : undefined}
                                max={kind === 'number' && field.path === 'volume' ? 100 : undefined}
                                value={shown}
                                onChange={(event) => changeField(field, event.target.value)}
                                placeholder={field.hint}
                                className="rounded-xl border border-white/10 bg-[#100f0e] px-3 py-3 text-sm outline-none focus:border-[#c38e5f]/60"
                              />
                            )}
                            {field.hint && !long ? (
                              <small className="text-xs text-[#8f857b]">{field.hint}</small>
                            ) : null}
                          </label>
                        )
                      })}
                    </div>
                    {resource === 'site_settings' && draft.data ? (
                      <ProfileContentEditor
                        data={draft.data}
                        onChange={(data) => setDraft({ ...draft, data })}
                      />
                    ) : null}
                    {resource === 'projects' ? (
                      <div className="mt-6 space-y-5 border-t border-white/10 pt-5">
                        <div>
                          <h3 className="font-serif text-xl">Presentación multimedia</h3>
                          <p className="mt-1 text-xs text-[#958a80]">
                            Elige una imagen o un video. Los MP4 se cargan de forma reanudable,
                            hasta 50 MB y 60 segundos.
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-3">
                          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/15 px-4 py-3 text-sm hover:border-[#c38e5f]/50">
                            <ImageIcon className="size-4 text-[#d3a071]" />
                            Subir imagen
                            <input
                              type="file"
                              accept="image/*"
                              className="sr-only"
                              onChange={(event) => {
                                void uploadFile(event.target.files?.[0])
                                event.currentTarget.value = ''
                              }}
                            />
                          </label>
                          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/15 px-4 py-3 text-sm hover:border-[#c38e5f]/50">
                            <Video className="size-4 text-[#d3a071]" />
                            Subir video MP4
                            <input
                              type="file"
                              accept="video/mp4"
                              className="sr-only"
                              disabled={upload !== null}
                              onChange={(event) => {
                                void uploadFile(event.target.files?.[0])
                                event.currentTarget.value = ''
                              }}
                            />
                          </label>
                        </div>
                        {projectCoverImage?.url ? (
                          <div className="flex items-center gap-4 rounded-xl border border-white/10 p-3">
                            <img
                              src={projectCoverImage.url}
                              alt={projectCoverImage.alt ?? ''}
                              className="size-20 rounded-lg object-cover"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-sm">Imagen de portada</p>
                              <input
                                aria-label="Texto alternativo de portada"
                                value={projectCoverImage.alt ?? ''}
                                onChange={(event) => {
                                  const next = structuredClone(draft)
                                  next.data ??= {}
                                  next.data.coverImage ??= {}
                                  next.data.coverImage.alt = event.target.value
                                  setDraft(next)
                                }}
                                placeholder="Texto alternativo"
                                className="mt-2 w-full rounded-lg border border-white/10 bg-[#100f0e] px-3 py-2 text-xs"
                              />
                            </div>
                          </div>
                        ) : null}
                        {projectVideo ? (
                          <div className="rounded-xl border border-white/10 p-4">
                            <p className="text-sm font-medium">
                              Video detectado: {projectVideo.width ?? 0} ×{' '}
                              {projectVideo.height ?? 0} px ·{' '}
                              {Math.round(projectVideo.durationSeconds ?? 0)} s ·{' '}
                              {(projectVideo.width ?? 0) > (projectVideo.height ?? 0)
                                ? 'Horizontal'
                                : (projectVideo.width ?? 0) < (projectVideo.height ?? 0)
                                  ? 'Vertical'
                                  : 'Cuadrado'}
                            </p>
                            <div className="mt-4 grid gap-3 sm:grid-cols-2">
                              <label className="grid gap-1 text-xs">
                                Formato de presentación
                                <select
                                  value={projectVideo.aspectRatioOverride ?? 'auto'}
                                  onChange={(event) => {
                                    const next = structuredClone(draft)
                                    next.data ??= {}
                                    next.data.videoAsset ??= {}
                                    next.data.videoAsset.aspectRatioOverride =
                                      event.target.value === 'auto'
                                        ? null
                                        : Number(event.target.value)
                                    setDraft(next)
                                  }}
                                  className="rounded-lg border border-white/10 bg-[#100f0e] px-3 py-2 text-sm"
                                >
                                  <option value="auto">Automático</option>
                                  <option value="1.777">Horizontal 16:9</option>
                                  <option value="1">Cuadrado 1:1</option>
                                  <option value="0.5625">Vertical 9:16</option>
                                </select>
                              </label>
                              {(['autoplay', 'loop', 'muted'] as const).map((key) => (
                                <label key={key} className="flex items-center gap-2 text-xs">
                                  <input
                                    type="checkbox"
                                    checked={projectVideo[key] === true}
                                    onChange={(event) => {
                                      const next = structuredClone(draft)
                                      next.data ??= {}
                                      next.data.videoAsset ??= {}
                                      next.data.videoAsset[key] = event.target.checked
                                      if (key === 'autoplay' && event.target.checked)
                                        next.data.videoAsset.muted = true
                                      setDraft(next)
                                    }}
                                    className="accent-[#bd8a5d]"
                                  />
                                  {key === 'autoplay'
                                    ? 'Reproducción automática'
                                    : key === 'loop'
                                      ? 'Repetir en bucle'
                                      : 'Iniciar silenciado'}
                                </label>
                              ))}
                            </div>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                    {resource === 'ambient_music' ? (
                      <div className="mt-5">
                        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/15 px-4 py-3 text-sm">
                          <Upload className="size-4" />
                          Subir archivo de audio
                          <input
                            type="file"
                            accept="audio/mpeg,audio/ogg,audio/wav"
                            className="sr-only"
                            onChange={(event) => {
                              void uploadFile(event.target.files?.[0])
                              event.currentTarget.value = ''
                            }}
                          />
                        </label>
                        {draft.audio_path ? (
                          <audio
                            controls
                            src={
                              getSupabasePublicConfig()
                                ? getSupabasePublicConfig()!.url.replace(/\/$/, '') +
                                  '/storage/v1/object/public/site-media/' +
                                  draft.audio_path
                                : ''
                            }
                            className="mt-4 w-full"
                          />
                        ) : null}
                      </div>
                    ) : null}
                    {resource === 'certifications' && draft.data?.certificateImage?.url ? (
                      <div className="mt-5 flex items-center gap-4 rounded-xl border border-white/10 p-3">
                        <img
                          src={draft.data.certificateImage.url}
                          alt={draft.data.certificateImage.alt ?? ''}
                          className="size-20 rounded-lg object-cover"
                        />
                        <span className="text-sm">Imagen del certificado</span>
                      </div>
                    ) : null}
                    {resource === 'certifications' ? (
                      <label className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/15 px-4 py-3 text-sm">
                        <ImageIcon className="size-4 text-[#d3a071]" />
                        Subir imagen de certificación
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={(event) => {
                            void uploadFile(event.target.files?.[0])
                            event.currentTarget.value = ''
                          }}
                        />
                      </label>
                    ) : null}
                    {resource === 'site_settings' ? (
                      <div className="mt-5 flex flex-wrap items-center gap-3">
                        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/15 px-4 py-3 text-sm">
                          <ImageIcon className="size-4 text-[#d3a071]" />
                          Subir retrato
                          <input
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={(event) => {
                              void uploadFile(event.target.files?.[0])
                              event.currentTarget.value = ''
                            }}
                          />
                        </label>
                        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/15 px-4 py-3 text-sm">
                          <Upload className="size-4" />
                          Subir CV (PDF)
                          <input
                            type="file"
                            accept="application/pdf"
                            className="sr-only"
                            onChange={(event) => {
                              void uploadFile(event.target.files?.[0])
                              event.currentTarget.value = ''
                            }}
                          />
                        </label>
                        {draft.data?.heroPortrait?.url ? (
                          <img
                            src={draft.data.heroPortrait.url}
                            alt={draft.data.heroPortrait.alt ?? ''}
                            className="size-14 rounded-full object-cover"
                          />
                        ) : null}
                        {draft.data?.resume?.url ? (
                          <a
                            href={draft.data.resume.url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-sm text-[#d7a778]"
                          >
                            Ver CV ({draft.data.resume.originalFilename ?? 'PDF'})
                          </a>
                        ) : null}
                      </div>
                    ) : null}
                    <div className="sticky bottom-3 mt-7 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#201d1a]/95 p-3 shadow-2xl backdrop-blur">
                      <div className="flex items-center gap-2 text-xs text-[#9f948a]">
                        {dirty ? (
                          <>
                            <span className="size-2 rounded-full bg-amber-400" />
                            Cambios sin guardar
                          </>
                        ) : (
                          <>
                            <Check className="size-4 text-emerald-400" />
                            Guardado
                          </>
                        )}
                      </div>
                      <div className="flex flex-wrap justify-end gap-2">
                        <button
                          disabled={pending}
                          onClick={() => void save('draft')}
                          className="rounded-xl border border-white/15 px-3 py-2 text-sm hover:bg-white/5"
                        >
                          Guardar borrador
                        </button>
                        <button
                          disabled={pending}
                          onClick={() => void save()}
                          className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-sm hover:bg-white/5"
                        >
                          <Save className="size-4" />
                          Guardar
                        </button>
                        {resource !== 'recommendations' ? (
                          <button
                            disabled={pending}
                            onClick={() => void save('published')}
                            className="rounded-xl bg-gradient-to-r from-[#dca779] to-[#b8784d] px-4 py-2 text-sm font-semibold text-[#211710] disabled:opacity-50"
                          >
                            Publicar
                          </button>
                        ) : (
                          <>
                            <button
                              onClick={() => {
                                if (draft) setDraft({ ...draft, status: 'approved' })
                                void save('approved')
                              }}
                              disabled={pending}
                              className="rounded-xl bg-emerald-700/80 px-4 py-2 text-sm font-semibold"
                            >
                              Aprobar
                            </button>
                            <button
                              onClick={() => void save('hidden')}
                              disabled={pending}
                              className="rounded-xl border border-white/15 px-3 py-2 text-sm"
                            >
                              Ocultar
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="grid min-h-[55vh] place-items-center text-center">
                    {pending ? (
                      <div>
                        <RefreshCw className="mx-auto size-6 animate-spin text-[#d3a071]" />
                        <p className="mt-3 text-sm text-[#aaa097]">Cargando contenido…</p>
                      </div>
                    ) : (
                      <div>
                        <X className="mx-auto size-7 text-[#756b62]" />
                        <p className="mt-3 text-sm text-[#aaa097]">
                          Selecciona un registro para editarlo.
                        </p>
                        <button
                          onClick={newRecord}
                          className="mt-4 rounded-xl bg-[#bd8a5d] px-4 py-2 text-sm font-semibold text-[#211710]"
                        >
                          Crear registro
                        </button>
                      </div>
                    )}
                  </div>
                )}
                {message ? (
                  <p
                    role="status"
                    className="mt-4 rounded-xl border border-emerald-800/50 bg-emerald-950/20 px-4 py-3 text-sm text-emerald-300"
                  >
                    {message}
                  </p>
                ) : null}
                {error ? (
                  <p
                    role="alert"
                    className="mt-4 rounded-xl border border-red-900/50 bg-red-950/20 px-4 py-3 text-sm text-red-300"
                  >
                    {error}
                  </p>
                ) : null}
                {upload ? (
                  <div
                    role="status"
                    aria-live="polite"
                    className="mt-4 rounded-xl border border-[#bd8a5d]/30 p-4 text-sm"
                  >
                    {upload.stage}
                    {upload.stage === 'Subiendo a Storage' ? (
                      <progress
                        className="mt-3 block h-2 w-full accent-[#bd8a5d]"
                        max={100}
                        value={upload.progress}
                      />
                    ) : null}
                  </div>
                ) : null}
              </section>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
