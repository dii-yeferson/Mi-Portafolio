export function getVideoEmbedUrl(value: string | null | undefined): string | null {
  if (!value) return null

  let url: URL
  try {
    url = new URL(value)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || url.username || url.password) return null

  if (url.hostname === 'youtu.be') {
    const id = url.pathname.split('/').filter(Boolean)[0]
    return id && /^[A-Za-z0-9_-]{11}$/.test(id)
      ? `https://www.youtube-nocookie.com/embed/${id}`
      : null
  }
  if (
    url.hostname === 'youtube.com' ||
    url.hostname === 'www.youtube.com' ||
    url.hostname === 'm.youtube.com'
  ) {
    const id = url.searchParams.get('v')
    return url.pathname === '/watch' && id && /^[A-Za-z0-9_-]{11}$/.test(id)
      ? `https://www.youtube-nocookie.com/embed/${id}`
      : null
  }
  if (url.hostname === 'vimeo.com' || url.hostname === 'www.vimeo.com') {
    const id = url.pathname.split('/').filter(Boolean)[0]
    return id && /^\d{1,12}$/.test(id) ? `https://player.vimeo.com/video/${id}` : null
  }
  if (url.hostname === 'player.vimeo.com' && url.pathname.startsWith('/video/')) {
    const id = url.pathname.split('/').filter(Boolean)[1]
    return id && /^\d{1,12}$/.test(id) ? `https://player.vimeo.com/video/${id}` : null
  }
  return null
}

export function isSupportedVideoUrl(value: string | null | undefined): boolean {
  return getVideoEmbedUrl(value) !== null
}
