export type SupabasePublicConfig = {
  url: string
  anonKey: string
}

export function getSupabasePublicConfig(): SupabasePublicConfig | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()
  if (!url || !anonKey) return null

  try {
    const parsedUrl = new URL(url)
    if (
      parsedUrl.protocol !== 'https:' &&
      !['localhost', '127.0.0.1'].includes(parsedUrl.hostname)
    ) {
      return null
    }
    return { url: parsedUrl.origin, anonKey }
  } catch {
    return null
  }
}

export const isSupabaseConfigured = getSupabasePublicConfig() !== null
