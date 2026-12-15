import type {
  CertificationItem,
  ContentStatus,
  ProjectDetail,
  RecommendationItem,
  SiteSettings,
  SocialLinkItem,
} from '@/lib/content/types'

type Table<Row> = {
  Row: Row
  Insert: Partial<Row>
  Update: Partial<Row>
  Relationships: []
}

type JsonRecord = Record<string, unknown>

type ContentRow = {
  id: string
  title: string
  status: ContentStatus
  sort_order: number
  data: JsonRecord
  created_at: string
  updated_at: string
}

export type Database = {
  public: {
    Tables: {
      admin_users: Table<{ user_id: string; created_at: string }>
      site_settings: Table<{
        id: string
        status: ContentStatus
        data: JsonRecord
        updated_at: string
      }>
      projects: Table<
        ContentRow & {
          slug: string
          featured: boolean
          likes_base: number
        }
      >
      certifications: Table<ContentRow & { issue_date: string | null }>
      social_links: Table<Omit<ContentRow, 'title'> & { platform_name: string; visible: boolean }>
      recommendations: Table<
        Omit<ContentRow, 'title' | 'updated_at' | 'created_at'> & {
          author_key: string | null
          author_name: string
          submitted_at: string
        }
      >
      ambient_music: Table<{
        id: string
        status: ContentStatus
        enabled: boolean
        youtube_url: string | null
        audio_path: string | null
        volume: number
        updated_at: string
      }>
      project_likes: Table<{ slug: string; count: number; updated_at: string }>
      media_assets: Table<{
        id: string
        storage_path: string
        content_type: string
        byte_size: number
        metadata: JsonRecord
        is_public: boolean
        created_at: string
      }>
    }
    Views: Record<string, never>
    Functions: {
      adjust_project_like: { Args: { p_slug: string; p_delta: number }; Returns: number }
      submit_recommendation: {
        Args: {
          p_author_key: string
          p_author_name: string
          p_relationship: string
          p_role: string
          p_organization: string | null
          p_profile_url: string | null
          p_message: string
          p_language: string
          p_author_photo_url: string | null
        }
        Returns: boolean
      }
    }
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}

export type ContentTables = {
  site_settings: SiteSettings
  projects: ProjectDetail
  certifications: CertificationItem
  social_links: SocialLinkItem
  recommendations: RecommendationItem
}

export type ContentDatabaseRow = ContentRow
