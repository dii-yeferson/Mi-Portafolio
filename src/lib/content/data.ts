import 'server-only'

import { unstable_cache } from 'next/cache'
import { cache } from 'react'

import {
  DEMO_AMBIENT_MUSIC,
  DEMO_CERTIFICATIONS,
  getDemoProjects,
  getDemoSiteSettings,
  getDemoSocialLinks,
  searchDemoContent,
} from '@/content/demo'
import { DEFAULT_LOCALE, type Locale } from '@/i18n/config'
import { getVideoEmbedUrl } from '@/lib/content/video'
import { parseYouTubeId } from '@/lib/youtube'
import { certificationCategoryLabel, projectCategoryLabel } from '@/i18n/labels'
import { CERTIFICATION_CATEGORIES, PROJECT_CATEGORIES } from '@/lib/taxonomy'
import { isSupabaseConfigured } from '@/lib/supabase/config'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { createSupabaseServiceClient } from '@/lib/supabase/service'
import { createClient } from '@supabase/supabase-js'
import { getSupabasePublicConfig } from '@/lib/supabase/config'
import { isSupportedProjectVideoDuration } from '@/lib/content/media-validation'

import type {
  CertificationItem,
  ContentCategory,
  ContentImage,
  ProjectDetail,
  ProjectSummary,
  ProjectVideo,
  RecommendationItem,
  RichTextBlock,
  SearchResult,
  SiteSettings as SiteSettingsData,
  SocialLinkItem,
} from './types'

export const isDemoContent = !isSupabaseConfigured
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

type Json = Record<string, unknown>
type ProjectRow = {
  id: string
  slug: string
  title: string
  status: string
  sort_order: number
  featured: boolean
  likes_base: number
  data: Json
  updated_at: string
}
type CertificationRow = {
  id: string
  title: string
  status: string
  sort_order: number
  issue_date: string | null
  data: Json
}
type ProjectCategoryAssignmentRow = {
  project_id: string
  category_id: string
  name_es: string
  name_en: string
  slug: string
  sort_order: number
}
type CertificationCategoryAssignmentRow = {
  certification_id: string
  category_id: string
  name_es: string
  name_en: string
  slug: string
  sort_order: number
}
type SocialLinkRow = {
  id: string
  platform_name: string
  status: string
  visible: boolean
  sort_order: number
  data: Json
}
type RecommendationRow = {
  id: string
  status: string
  author_name: string
  submitted_at: string
  sort_order: number
  data: Json
}
type SettingsRow = { data: Json }
type AmbientRow = {
  enabled: boolean
  youtube_url: string | null
  audio_path: string | null
  volume: number
}

function getPublicClient() {
  const config = getSupabasePublicConfig()
  if (!config) throw new Error('Supabase no estÃ¡ configurado.')
  return createClient(config.url, config.anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}

function record(value: unknown): Json {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : {}
}

function string(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

function nullableString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

function isMissingCategorySchema(error: { code?: string; message?: string } | null) {
  return (
    error?.code === 'PGRST205' ||
    error?.code === '42P01' ||
    /could not find the table .* in the schema cache|relation .* does not exist/i.test(
      error?.message ?? '',
    )
  )
}

function strings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : []
}

function localized(data: Json, base: string, lang: Locale): string {
  return string(data[lang === 'en' ? `${base}En` : base]) || string(data[base])
}

function localizedRichText(data: Json, base: string, lang: Locale): RichTextBlock[] | null {
  const english = data[`${base}En`]
  const value = lang === 'en' && Array.isArray(english) && english.length > 0 ? english : data[base]
  return Array.isArray(value) ? (value as RichTextBlock[]) : null
}

function contentImage(value: unknown): ContentImage | null {
  const image = record(value)
  const url = string(image.url)
  return url.startsWith('https://') || url.startsWith('/') ? (image as ContentImage) : null
}

function projectVideo(value: unknown): ProjectVideo | null {
  const asset = record(value)
  const path = string(asset.path)
  const config = getSupabasePublicConfig()
  const durationSeconds = asset.durationSeconds
  const width = asset.width
  const height = asset.height
  const detectedAspectRatio = asset.aspectRatio
  if (
    !config ||
    asset.contentType !== 'video/mp4' ||
    !/^videos\/[0-9a-f-]{36}\.mp4$/i.test(path) ||
    typeof durationSeconds !== 'number' ||
    !isSupportedProjectVideoDuration(durationSeconds) ||
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    Number(width) <= 0 ||
    Number(height) <= 0 ||
    Number(width) > 16_384 ||
    Number(height) > 16_384 ||
    typeof detectedAspectRatio !== 'number' ||
    !Number.isFinite(detectedAspectRatio) ||
    Math.abs(detectedAspectRatio - Number(width) / Number(height)) > 0.01
  ) {
    return null
  }

  const expectedUrls = [
    new URL(`/storage/v1/object/public/site-media/${path}`, config.url).toString(),
    new URL(`/storage/v1/object/public/project-videos/${path}`, config.url).toString(),
  ]
  const url = string(asset.url)
  if (!expectedUrls.includes(url)) return null

  const override = asset.aspectRatioOverride
  const aspectRatioOverride =
    typeof override === 'number' && Number.isFinite(override) && override >= 0.25 && override <= 4
      ? override
      : null

  return {
    url,
    path,
    durationSeconds,
    width: Number(width),
    height: Number(height),
    aspectRatio: aspectRatioOverride ?? detectedAspectRatio,
    aspectRatioOverride,
    poster: contentImage(asset.poster),
    autoplay: asset.autoplay === true && asset.muted !== false,
    muted: asset.muted !== false,
    loop: asset.loop === true,
  }
}

function sectionCopy(value: unknown, lang: Locale) {
  const source = record(value)
  if (Object.keys(source).length === 0) return null
  return {
    label: nullableString(localized(source, 'label', lang)),
    title: nullableString(localized(source, 'title', lang)),
    description: nullableString(localized(source, 'description', lang)),
  }
}

function toSettings(data: Json, lang: Locale): SiteSettingsData {
  const education = Array.isArray(data.education) ? data.education : []
  const experience = Array.isArray(data.experience) ? data.experience : []
  const skillGroups = Array.isArray(data.skillGroups) ? data.skillGroups : []
  const principles = Array.isArray(data.principles) ? data.principles : []
  const seo = record(data.seoMeta)
  const resumeRaw = record(data.resume)
  const resumeUrl = string(resumeRaw.url)

  return {
    displayName: string(data.displayName, 'Diego Yeferson'),
    tagline: localized(data, 'tagline', lang),
    availability: nullableString(localized(data, 'availability', lang)),
    summary: localized(data, 'summary', lang),
    heroPhrases: strings(data[lang === 'en' ? 'heroPhrasesEn' : 'heroPhrases']).length
      ? strings(data[lang === 'en' ? 'heroPhrasesEn' : 'heroPhrases'])
      : strings(data.heroPhrases),
    heroBadges: strings(data[lang === 'en' ? 'heroBadgesEn' : 'heroBadges']).length
      ? strings(data[lang === 'en' ? 'heroBadgesEn' : 'heroBadges'])
      : strings(data.heroBadges),
    heroPortrait: contentImage(data.heroPortrait),
    resume: resumeUrl
      ? {
          url: resumeUrl,
          originalFilename: nullableString(resumeRaw.originalFilename),
          mimeType: string(resumeRaw.mimeType, 'application/pdf'),
          size: typeof resumeRaw.size === 'number' ? resumeRaw.size : 0,
        }
      : null,
    contactEmail: string(data.contactEmail),
    githubUsername: nullableString(data.githubUsername),
    education: education.map((value, index) => {
      const item = record(value)
      return {
        _key: string(item._key, `education-${index}`),
        institution: string(item.institution),
        institutionUrl: nullableString(item.institutionUrl),
        level: nullableString(localized(item, 'level', lang)),
        program: localized(item, 'program', lang),
        startYear: typeof item.startYear === 'number' ? item.startYear : null,
        endYear: typeof item.endYear === 'number' ? item.endYear : null,
        description: nullableString(localized(item, 'description', lang)),
        descriptionEn: nullableString(item.descriptionEn),
        image: contentImage(item.image),
      }
    }),
    experience: experience.map((value, index) => {
      const item = record(value)
      return {
        _key: string(item._key, `experience-${index}`),
        kind: string(item.kind, 'work') as
          'freelance' | 'internship' | 'research' | 'volunteer' | 'work' | 'project',
        role: localized(item, 'role', lang),
        organization: string(item.organization),
        organizationUrl: nullableString(item.organizationUrl),
        startDate: string(item.startDate),
        endDate: nullableString(string(item.endDate)),
        description: nullableString(localized(item, 'description', lang)),
        descriptionEn: nullableString(item.descriptionEn),
      }
    }),
    skillGroups: skillGroups.map((value, index) => {
      const item = record(value)
      return {
        _key: string(item._key, `skill-${index}`),
        title: localized(item, 'title', lang),
        skills: strings(item.skills),
      }
    }),
    educationTitle: nullableString(localized(data, 'educationTitle', lang)),
    experienceTitle: nullableString(localized(data, 'experienceTitle', lang)),
    toolsTitle: nullableString(localized(data, 'toolsTitle', lang)),
    principles: principles.map((value, index) => {
      const item = record(value)
      return {
        _key: string(item._key, `principle-${index}`),
        title: localized(item, 'title', lang),
        description: nullableString(localized(item, 'description', lang)),
      }
    }),
    aboutCopy: sectionCopy(data.aboutCopy, lang),
    projectsCopy: sectionCopy(data.projectsCopy, lang),
    certificationsCopy: sectionCopy(data.certificationsCopy, lang),
    contactCopy: sectionCopy(data.contactCopy, lang),
    seoMeta: Object.keys(seo).length
      ? {
          metaTitle: nullableString(localized(seo, 'metaTitle', lang)),
          metaDescription: nullableString(localized(seo, 'metaDescription', lang)),
          keywords: strings(seo.keywords),
          twitterHandle: nullableString(seo.twitterHandle),
          ogImage: contentImage(seo.ogImage),
        }
      : null,
  }
}

function toProjectSummary(
  row: ProjectRow,
  lang: Locale,
  assignments: ProjectCategoryAssignmentRow[] = [],
): ProjectSummary {
  const data = record(row.data)
  const legacyCategories = strings(data.category)
  const categoryNames = assignments.map((category) =>
    lang === 'en' ? category.name_en : category.name_es,
  )
  return {
    _id: row.id,
    title: localized(data, 'title', lang) || row.title,
    slug: row.slug,
    category: categoryNames.length ? categoryNames : legacyCategories,
    categoryIds: assignments.length ? assignments.map((category) => category.category_id) : [],
    shortDescription: localized(data, 'shortDescription', lang),
    technologies: strings(data.technologies),
    featured: row.featured,
    likesBase: row.likes_base,
    demoUrl: nullableString(data.demoUrl),
    productUrl: nullableString(data.productUrl),
    codeUrl: nullableString(data.codeUrl),
    coverImage: contentImage(data.coverImage),
    video: projectVideo(data.videoAsset),
  }
}

function toProjectDetail(
  row: ProjectRow,
  lang: Locale,
  assignments: ProjectCategoryAssignmentRow[] = [],
): ProjectDetail {
  const data = record(row.data)
  const summary = toProjectSummary(row, lang, assignments)
  const metrics = Array.isArray(data.metrics) ? data.metrics : []
  const gallery = Array.isArray(data.gallery) ? data.gallery : []
  return {
    ...summary,
    _updatedAt: row.updated_at,
    problem: localizedRichText(data, 'problem', lang),
    approach: localizedRichText(data, 'approach', lang),
    solution: localizedRichText(data, 'solution', lang),
    results: localizedRichText(data, 'results', lang),
    videoUrl: getVideoEmbedUrl(string(data.videoUrl)),
    video: projectVideo(data.videoAsset),
    metrics: metrics.map((value, index) => {
      const item = record(value)
      return {
        _key: string(item._key, `metric-${index}`),
        label: localized(item, 'label', lang),
        value: string(item.value),
        context: nullableString(localized(item, 'context', lang)),
      }
    }),
    gallery: gallery.map(contentImage).filter((image): image is ContentImage => image !== null),
  }
}

function toCertification(
  row: CertificationRow,
  assignment?: CertificationCategoryAssignmentRow,
  lang: Locale = DEFAULT_LOCALE,
): CertificationItem {
  const data = record(row.data)
  return {
    _id: row.id,
    title: row.title,
    issuer: string(data.issuer),
    category: string(data.category, 'other') as CertificationItem['category'],
    categoryId: assignment?.category_id ?? null,
    categoryName: assignment ? (lang === 'en' ? assignment.name_en : assignment.name_es) : null,
    iconKey: nullableString(data.iconKey) as CertificationItem['iconKey'],
    issueDate: row.issue_date ?? string(data.issueDate),
    expiresAt: nullableString(data.expiresAt),
    credentialId: nullableString(data.credentialId),
    verificationUrl: nullableString(data.verificationUrl),
    featured: typeof data.featured === 'boolean' ? data.featured : null,
    certificateImage: contentImage(data.certificateImage),
  }
}

function toSocialLink(row: SocialLinkRow, lang: Locale): SocialLinkItem {
  const data = record(row.data)
  return {
    _id: row.id,
    platformName: row.platform_name,
    url: string(data.url),
    iconKey: string(data.iconKey, 'website') as SocialLinkItem['iconKey'],
    label: nullableString(localized(data, 'label', lang)),
  }
}

function toRecommendation(row: RecommendationRow): RecommendationItem {
  const data = record(row.data)
  return {
    _id: row.id,
    authorName: row.author_name,
    authorPhoto: contentImage(
      data.authorPhoto ?? (data.authorPhotoUrl ? { url: data.authorPhotoUrl } : null),
    ),
    relationship: string(data.relationship, 'colleague') as RecommendationItem['relationship'],
    role: string(data.role),
    organization: nullableString(data.organization),
    profileUrl: nullableString(data.profileUrl),
    message: string(data.message),
    language: data.language === 'en' || data.language === 'es' ? data.language : null,
  }
}

const cachedSettings = unstable_cache(
  async (lang: Locale): Promise<SiteSettingsData | null> => {
    if (!isSupabaseConfigured) return getDemoSiteSettings(lang)
    const { data, error } = await getPublicClient()
      .from('site_settings')
      .select('data')
      .eq('id', 'main')
      .eq('status', 'published')
      .maybeSingle()
    if (error) throw new Error(`No se pudo leer la configuraciÃ³n del sitio: ${error.message}`)
    return data ? toSettings(record((data as SettingsRow).data), lang) : null
  },
  ['content-site-settings'],
  { tags: ['siteSettings'], revalidate: 300 },
)

const cachedProjects = unstable_cache(
  async (lang: Locale): Promise<ProjectSummary[]> => {
    if (!isSupabaseConfigured) return getDemoProjects(lang)
    const client = getPublicClient()
    const [{ data, error }, { data: assignments, error: categoryError }] = await Promise.all([
      client
        .from('projects')
        .select('id, slug, title, status, sort_order, featured, likes_base, data, updated_at')
        .eq('status', 'published')
        .order('sort_order')
        .order('created_at', { ascending: false })
        .returns<ProjectRow[]>(),
      client
        .from('project_category_public')
        .select('project_id, category_id, name_es, name_en, slug, sort_order')
        .order('sort_order')
        .returns<ProjectCategoryAssignmentRow[]>(),
    ])
    if (error) throw new Error(`No se pudieron leer los proyectos: ${error.message}`)
    if (categoryError && !isMissingCategorySchema(categoryError))
      throw new Error(`No se pudieron leer las categorías de proyectos: ${categoryError.message}`)
    const byProject = new Map<string, ProjectCategoryAssignmentRow[]>()
    for (const assignment of assignments ?? []) {
      const current = byProject.get(assignment.project_id) ?? []
      current.push(assignment)
      byProject.set(assignment.project_id, current)
    }
    return (data ?? []).map((row) => toProjectSummary(row, lang, byProject.get(row.id)))
  },
  ['content-projects'],
  { tags: ['project'], revalidate: 300 },
)

const cachedProjectBySlug = unstable_cache(
  async (slug: string, lang: Locale): Promise<ProjectDetail | null> => {
    if (!SLUG_PATTERN.test(slug)) return null
    if (!isSupabaseConfigured)
      return getDemoProjects(lang).find((project) => project.slug === slug) ?? null
    const client = getPublicClient()
    const { data, error } = await client
      .from('projects')
      .select('id, slug, title, status, sort_order, featured, likes_base, data, updated_at')
      .eq('slug', slug)
      .eq('status', 'published')
      .maybeSingle()
    if (error) throw new Error(`No se pudo leer el proyecto: ${error.message}`)
    if (!data) return null
    const { data: assignments, error: categoryError } = await client
      .from('project_category_public')
      .select('project_id, category_id, name_es, name_en, slug, sort_order')
      .eq('project_id', data.id)
      .order('sort_order')
      .returns<ProjectCategoryAssignmentRow[]>()
    if (categoryError && !isMissingCategorySchema(categoryError))
      throw new Error(`No se pudieron leer las categorías del proyecto: ${categoryError.message}`)
    return toProjectDetail(data as ProjectRow, lang, assignments ?? [])
  },
  ['content-project-by-slug'],
  { tags: ['project'], revalidate: 300 },
)

const cachedProjectSlugs = unstable_cache(
  async () => {
    if (!isSupabaseConfigured) {
      return getDemoProjects(DEFAULT_LOCALE).map(({ slug }) => ({
        slug,
        _updatedAt: new Date(0).toISOString(),
      }))
    }
    const { data, error } = await getPublicClient()
      .from('projects')
      .select('slug, updated_at')
      .eq('status', 'published')
      .returns<Array<{ slug: string; updated_at: string }>>()
    if (error) throw new Error(`No se pudieron leer los slugs de proyectos: ${error.message}`)
    return (data ?? []).map(({ slug, updated_at }) => ({ slug, _updatedAt: updated_at }))
  },
  ['content-project-slugs'],
  { tags: ['project'], revalidate: 300 },
)

const cachedCertifications = unstable_cache(
  async (lang: Locale = DEFAULT_LOCALE): Promise<CertificationItem[]> => {
    if (!isSupabaseConfigured)
      return DEMO_CERTIFICATIONS.map((item) => ({
        ...item,
        categoryId: item.category,
        categoryName: certificationCategoryLabel(item.category, lang),
      }))
    const client = getPublicClient()
    const [{ data, error }, { data: assignments, error: categoryError }] = await Promise.all([
      client
        .from('certifications')
        .select('id, title, status, sort_order, issue_date, data')
        .eq('status', 'published')
        .order('sort_order')
        .order('issue_date', { ascending: false })
        .returns<CertificationRow[]>(),
      client
        .from('certification_category_public')
        .select('certification_id, category_id, name_es, name_en, slug, sort_order')
        .order('sort_order')
        .returns<CertificationCategoryAssignmentRow[]>(),
    ])
    if (error) throw new Error(`No se pudieron leer las certificaciones: ${error.message}`)
    if (categoryError && !isMissingCategorySchema(categoryError))
      throw new Error(
        `No se pudieron leer las categorías de certificaciones: ${categoryError.message}`,
      )
    const byCertification = new Map(
      (assignments ?? []).map((assignment) => [assignment.certification_id, assignment]),
    )
    return (data ?? []).map((row) => toCertification(row, byCertification.get(row.id), lang))
  },
  ['content-certifications'],
  { tags: ['certification'], revalidate: 300 },
)

const cachedProjectCategories = unstable_cache(
  async (): Promise<ContentCategory[]> => {
    if (!isSupabaseConfigured) {
      const values = new Set(getDemoProjects(DEFAULT_LOCALE).flatMap((project) => project.category))
      return PROJECT_CATEGORIES.filter((category) => values.has(category.value)).map(
        (category, index) => ({
          id: category.value,
          name_es: projectCategoryLabel(category.value, 'es'),
          name_en: projectCategoryLabel(category.value, 'en'),
          slug: category.value,
          sort_order: index * 10,
        }),
      )
    }
    const { data, error } = await getPublicClient()
      .from('project_category_public')
      .select('category_id, name_es, name_en, slug, sort_order')
      .order('sort_order')
      .returns<Array<Omit<ProjectCategoryAssignmentRow, 'project_id'>>>()
    if (error && !isMissingCategorySchema(error))
      throw new Error(`No se pudieron leer las categorías de proyectos: ${error.message}`)
    return [
      ...new Map(
        (data ?? []).map((row) => [
          row.category_id,
          {
            id: row.category_id,
            name_es: row.name_es,
            name_en: row.name_en,
            slug: row.slug,
            sort_order: row.sort_order,
          },
        ]),
      ).values(),
    ]
  },
  ['content-project-categories'],
  { tags: ['projectCategory', 'project'], revalidate: 300 },
)

const cachedCertificationCategories = unstable_cache(
  async (): Promise<ContentCategory[]> => {
    if (!isSupabaseConfigured) {
      const values = new Set<string>(DEMO_CERTIFICATIONS.map((item) => item.category))
      return CERTIFICATION_CATEGORIES.filter((category) => values.has(category.value)).map(
        (category, index) => ({
          id: category.value,
          name_es: certificationCategoryLabel(category.value, 'es'),
          name_en: certificationCategoryLabel(category.value, 'en'),
          slug: category.value,
          sort_order: index * 10,
        }),
      )
    }
    const { data, error } = await getPublicClient()
      .from('certification_category_public')
      .select('category_id, name_es, name_en, slug, sort_order')
      .order('sort_order')
      .returns<Array<Omit<CertificationCategoryAssignmentRow, 'certification_id'>>>()
    if (error && !isMissingCategorySchema(error))
      throw new Error(`No se pudieron leer las categorías de certificaciones: ${error.message}`)
    return [
      ...new Map(
        (data ?? []).map((row) => [
          row.category_id,
          {
            id: row.category_id,
            name_es: row.name_es,
            name_en: row.name_en,
            slug: row.slug,
            sort_order: row.sort_order,
          },
        ]),
      ).values(),
    ]
  },
  ['content-certification-categories'],
  { tags: ['certificationCategory', 'certification'], revalidate: 300 },
)

const cachedSocialLinks = unstable_cache(
  async (lang: Locale): Promise<SocialLinkItem[]> => {
    if (!isSupabaseConfigured) return getDemoSocialLinks(lang)
    const { data, error } = await getPublicClient()
      .from('social_links')
      .select('id, platform_name, status, visible, sort_order, data')
      .eq('status', 'published')
      .eq('visible', true)
      .order('sort_order')
      .returns<SocialLinkRow[]>()
    if (error) throw new Error(`No se pudieron leer los enlaces sociales: ${error.message}`)
    return (data ?? []).map((row) => toSocialLink(row, lang))
  },
  ['content-social-links'],
  { tags: ['socialLink'], revalidate: 300 },
)

const cachedRecommendations = unstable_cache(
  async (): Promise<RecommendationItem[]> => {
    if (!isSupabaseConfigured) return []
    const { data, error } = await getPublicClient()
      .from('recommendations')
      .select('id, status, author_name, submitted_at, sort_order, data')
      .eq('status', 'approved')
      .order('sort_order')
      .order('submitted_at', { ascending: false })
      .returns<RecommendationRow[]>()
    if (error) throw new Error(`No se pudieron leer las recomendaciones: ${error.message}`)
    return (data ?? []).map(toRecommendation)
  },
  ['content-recommendations'],
  { tags: ['recommendation'], revalidate: 300 },
)

export const getSiteSettings = cache((lang: Locale = DEFAULT_LOCALE) => cachedSettings(lang))
export const getProjects = cache(cachedProjects)
export const getProjectBySlug = cache(cachedProjectBySlug)
export const getProjectSlugs = cache(cachedProjectSlugs)
export const getCertifications = cache((lang: Locale = DEFAULT_LOCALE) =>
  cachedCertifications(lang),
)
export const getProjectCategories = cache(cachedProjectCategories)
export const getCertificationCategories = cache(cachedCertificationCategories)
export const getSocialLinks = cache(cachedSocialLinks)
export const getRecommendations = cache(cachedRecommendations)

export async function getProjectPreviewById(
  id: string,
  lang: Locale = DEFAULT_LOCALE,
): Promise<ProjectDetail | null> {
  if (!id || id.length > 255 || !isSupabaseConfigured) return null
  const supabase = await createSupabaseServerClient()
  const { data, error } = await supabase
    .from('projects')
    .select('id, slug, title, status, sort_order, featured, likes_base, data, updated_at')
    .eq('id', id)
    .maybeSingle()
  if (error) throw new Error(`No se pudo cargar la vista previa del proyecto: ${error.message}`)
  return data ? toProjectDetail(data, lang) : null
}

export type AmbientMusic = { youtubeId: string | null; audioUrl: string | null; volume: number }

const cachedAmbientMusic = unstable_cache(
  async (): Promise<AmbientMusic | null> => {
    if (!isSupabaseConfigured) {
      const id = parseYouTubeId(DEMO_AMBIENT_MUSIC.youtubeUrl)
      return DEMO_AMBIENT_MUSIC.enabled && id
        ? {
            youtubeId: id,
            audioUrl: DEMO_AMBIENT_MUSIC.audioUrl,
            volume: DEMO_AMBIENT_MUSIC.volume,
          }
        : null
    }
    const { data, error } = await getPublicClient()
      .from('ambient_music')
      .select('enabled, youtube_url, audio_path, volume')
      .eq('id', 'main')
      .eq('status', 'published')
      .maybeSingle()
    if (error) throw new Error(`No se pudo leer la mÃºsica ambiental: ${error.message}`)
    if (!data) return null
    const row = data as AmbientRow
    if (!row.enabled) return null
    const videoUrl = getVideoEmbedUrl(row.youtube_url)
    const youtubeId = parseYouTubeId(row.youtube_url)
    const config = getSupabasePublicConfig()
    const audioUrl =
      row.audio_path && config
        ? getPublicClient().storage.from('site-media').getPublicUrl(row.audio_path).data.publicUrl
        : null
    if (!youtubeId && !videoUrl && !audioUrl) return null
    return { youtubeId, audioUrl, volume: Math.min(100, Math.max(0, Math.round(row.volume))) }
  },
  ['content-ambient-music'],
  { tags: ['ambientMusic'], revalidate: 300 },
)

export const getAmbientMusic = cache(cachedAmbientMusic)

export async function searchContent(
  term: string,
  limit: number,
  lang: Locale = DEFAULT_LOCALE,
): Promise<SearchResult[]> {
  if (!isSupabaseConfigured) return searchDemoContent(term, limit, lang)
  const [projects, certifications] = await Promise.all([getProjects(lang), getCertifications()])
  const tokens = term
    .toLocaleLowerCase()
    .split(/\s+/)
    .map((token) => token.replace(/\*$/, ''))
    .filter(Boolean)
  const matches: SearchResult[] = []

  for (const project of projects) {
    const weighted = [
      [project.title, 4],
      [project.technologies.join(' '), 2],
      [project.shortDescription, 1],
      [project.category.join(' '), 1],
    ] as const
    const score = tokens.reduce(
      (total, token) =>
        total +
        weighted.reduce(
          (sum, [value, weight]) => sum + (value.toLocaleLowerCase().includes(token) ? weight : 0),
          0,
        ),
      0,
    )
    if (score > 0) {
      matches.push({
        _id: project._id,
        _type: 'project',
        title: project.title,
        _score: score,
        slug: project.slug,
        shortDescription: project.shortDescription,
        category: project.category,
      })
    }
  }

  for (const certification of certifications) {
    const score = tokens.reduce((total, token) => {
      if (certification.title.toLocaleLowerCase().includes(token)) return total + 4
      if (certification.issuer.toLocaleLowerCase().includes(token)) return total + 2
      if (certification.category.toLocaleLowerCase().includes(token)) return total + 1
      return total
    }, 0)
    if (score > 0) {
      matches.push({
        _id: certification._id,
        _type: 'certification',
        title: certification.title,
        _score: score,
        issuer: certification.issuer,
        category: certification.category,
        issueDate: certification.issueDate,
        verificationUrl: certification.verificationUrl,
      })
    }
  }
  return matches.sort((left, right) => right._score - left._score).slice(0, limit)
}

export type {
  CertificationItem,
  ProjectDetail,
  ProjectSummary,
  RecommendationItem,
  SearchResult,
  SocialLinkItem,
}
export type SiteSettings = SiteSettingsData | null

export async function adjustProjectLike(slug: string, delta: -1 | 1) {
  if (!isSupabaseConfigured) return null
  const client = getPublicClient()
  const { data, error } = await client.rpc('adjust_project_like', { p_slug: slug, p_delta: delta })
  if (error) throw new Error(`No se pudo actualizar el contador de likes: ${error.message}`)
  return data
}

export async function getProjectLikeCounts(slugs: string[]) {
  if (!isSupabaseConfigured) return null
  const { data, error } = await getPublicClient()
    .from('project_likes')
    .select('slug, count')
    .in('slug', slugs)
    .returns<Array<{ slug: string; count: number }>>()
  if (error) throw new Error(`No se pudieron leer los likes: ${error.message}`)
  return Object.fromEntries((data ?? []).map(({ slug, count }) => [slug, count]))
}

export async function submitRecommendation(input: {
  authorKey: string
  authorName: string
  relationship: string
  role: string
  organization: string | null
  profileUrl: string | null
  message: string
  language: Locale
  authorPhotoUrl: string | null
}) {
  if (!isSupabaseConfigured) throw new Error('Supabase no estÃ¡ configurado.')
  const client = createSupabaseServiceClient()
  const { data, error } = await client.rpc('submit_recommendation', {
    p_author_key: input.authorKey,
    p_author_name: input.authorName,
    p_relationship: input.relationship,
    p_role: input.role,
    p_organization: input.organization,
    p_profile_url: input.profileUrl,
    p_message: input.message,
    p_language: input.language,
    p_author_photo_url: input.authorPhotoUrl,
  })
  if (error) throw new Error(`No se pudo guardar la recomendaciÃ³n: ${error.message}`)
  return data
}
