import type { Locale } from '@/i18n/config'

export type ContentStatus = 'draft' | 'published' | 'archived'

export type ContentCategory = {
  id: string
  name_es: string
  name_en: string
  slug: string
  sort_order: number
}

export type ContentImage = {
  _key?: string
  url: string
  path?: string | null
  width?: number | null
  height?: number | null
  alt?: string | null
  lqip?: string | null
  caption?: string | null
}

export type RichTextMark = 'strong' | 'em' | 'code'
export type RichTextSpan = { text: string; marks?: RichTextMark[]; href?: string }
export type RichTextBlock =
  | { type: 'paragraph' | 'quote'; children: RichTextSpan[] }
  | { type: 'heading'; level?: 3 | 4; children: RichTextSpan[] }
  | { type: 'list-item'; listStyle?: 'bullet' | 'number'; children: RichTextSpan[] }
  | { type: 'image'; image: ContentImage; caption?: string | null }

export type SectionCopy = {
  label: string | null
  title: string | null
  description: string | null
}

export type SiteSettings = {
  displayName: string
  tagline: string
  availability: string | null
  summary: string
  heroPhrases: string[] | null
  heroBadges: string[] | null
  heroPortrait: ContentImage | null
  resume: { url: string; originalFilename: string | null; mimeType: string; size: number } | null
  contactEmail: string
  githubUsername: string | null
  education: Array<{
    _key: string
    institution: string
    program: string
    level: string | null
    institutionUrl: string | null
    startYear: number | null
    endYear: number | null
    description: string | null
    descriptionEn?: string | null
    image: ContentImage | null
  }> | null
  experience: Array<{
    _key: string
    kind: 'freelance' | 'internship' | 'research' | 'volunteer' | 'work' | 'project'
    role: string
    organization: string
    organizationUrl: string | null
    startDate: string
    endDate: string | null
    description: string | null
    descriptionEn?: string | null
  }> | null
  skillGroups: Array<{ _key: string; title: string; skills: string[] }> | null
  educationTitle: string | null
  experienceTitle: string | null
  toolsTitle: string | null
  principles: Array<{ _key: string; title: string; description: string | null }> | null
  aboutCopy: SectionCopy | null
  projectsCopy: SectionCopy | null
  certificationsCopy: SectionCopy | null
  contactCopy: SectionCopy | null
  seoMeta: {
    metaTitle: string | null
    metaDescription: string | null
    keywords: string[] | null
    twitterHandle: string | null
    ogImage: ContentImage | null
  } | null
}

export type ProjectSummary = {
  _id: string
  title: string
  slug: string
  category: string[]
  categoryIds: string[]
  shortDescription: string
  technologies: string[]
  featured: boolean | null
  likesBase: number
  demoUrl: string | null
  productUrl: string | null
  codeUrl: string | null
  coverImage: ContentImage | null
  video?: ProjectVideo | null
}

export type ProjectVideo = {
  url: string
  path: string
  durationSeconds: number
  width: number
  height: number
  aspectRatio: number
  aspectRatioOverride: number | null
  poster: ContentImage | null
  autoplay: boolean
  muted: boolean
  loop: boolean
}

export type ProjectDetail = ProjectSummary & {
  _updatedAt: string
  problem: RichTextBlock[] | null
  approach: RichTextBlock[] | null
  solution: RichTextBlock[] | null
  results: RichTextBlock[] | null
  videoUrl: string | null
  video: ProjectVideo | null
  metrics: Array<{ _key: string; label: string; value: string; context: string | null }> | null
  gallery: Array<ContentImage> | null
}

export type CertificationItem = {
  _id: string
  title: string
  issuer: string
  category:
    'big-data' | 'business-intelligence' | 'cloud' | 'data-science' | 'machine-learning' | 'other'
  categoryId?: string | null
  categoryName?: string | null | 'programming'
  iconKey:
    | 'analytics'
    | 'big-data'
    | 'cloud'
    | 'excel'
    | 'machine-learning'
    | 'power-bi'
    | 'python'
    | 'sql'
    | null
  issueDate: string
  expiresAt: string | null
  credentialId: string | null
  verificationUrl: string | null
  featured: boolean | null
  certificateImage: ContentImage | null
}

export type SocialLinkItem = {
  _id: string
  platformName: string
  url: string
  iconKey: 'email' | 'github' | 'instagram' | 'linkedin' | 'tiktok' | 'website' | 'x' | 'youtube'
  label: string | null
}

export type RecommendationItem = {
  _id: string
  authorName: string
  authorPhoto: ContentImage | null
  relationship: 'classmate' | 'client' | 'colleague' | 'manager' | 'mentor' | 'teacher'
  role: string
  organization: string | null
  profileUrl: string | null
  message: string
  language: Locale | null
}

export type SearchResult =
  | {
      _id: string
      _type: 'certification'
      title: string
      _score: number
      issuer: string
      category: CertificationItem['category']
      issueDate: string
      verificationUrl: string | null
    }
  | {
      _id: string
      _type: 'project'
      title: string
      _score: number
      slug: string
      shortDescription: string
      category: string[]
    }
