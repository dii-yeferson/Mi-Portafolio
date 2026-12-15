import type { MetadataRoute } from 'next'

import { absoluteUrl, getSiteUrl } from '@/lib/site'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/administrador', '/studio', '/api/'] }],
    sitemap: absoluteUrl('/sitemap.xml'),
    host: getSiteUrl().origin,
  }
}
