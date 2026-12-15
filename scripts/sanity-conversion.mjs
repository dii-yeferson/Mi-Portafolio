const VALID_STATUSES = new Set(['draft', 'published', 'archived'])
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/

export function statusOf(document) {
  if (document._id.startsWith('drafts.')) return 'draft'
  return VALID_STATUSES.has(document.status) ? document.status : 'published'
}

export function supportedVideoUrl(value) {
  if (typeof value !== 'string') return null
  let url
  try {
    url = new URL(value)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || url.username || url.password) return null
  if (url.hostname === 'youtu.be') {
    return VIDEO_ID.test(url.pathname.split('/').filter(Boolean)[0] ?? '') ? value : null
  }
  if (['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname)) {
    return url.pathname === '/watch' && VIDEO_ID.test(url.searchParams.get('v') ?? '')
      ? value
      : null
  }
  if (['vimeo.com', 'www.vimeo.com'].includes(url.hostname)) {
    return /^\d{1,12}$/.test(url.pathname.split('/').filter(Boolean)[0] ?? '') ? value : null
  }
  if (url.hostname === 'player.vimeo.com') {
    return /^\/video\/\d{1,12}\/?$/.test(url.pathname) ? value : null
  }
  return null
}

function isSupportedHttps(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password
  } catch {
    return false
  }
}

export function convertPortableText(blocks, resolveImage) {
  if (!Array.isArray(blocks)) return null
  return blocks.flatMap((block) => {
    if (block?._type === 'image') {
      const image = resolveImage(block)
      return image?.url ? [{ type: 'image', image, caption: block.caption ?? null }] : []
    }
    if (block?._type !== 'block') return []

    const markDefs = Array.isArray(block.markDefs) ? block.markDefs : []
    const links = new Map(
      markDefs
        .filter((definition) => definition?._type === 'link' && isSupportedHttps(definition.href))
        .map((definition) => [definition._key, definition.href]),
    )
    const spans = Array.isArray(block.children) ? block.children : []
    const children = spans
      .filter((child) => child?._type === 'span' && typeof child.text === 'string')
      .map((child) => {
        const marks = Array.isArray(child.marks) ? child.marks : []
        const safeMarks = marks.filter((mark) => ['strong', 'em', 'code'].includes(mark))
        const linkMark = marks.find((mark) => links.has(mark))
        const href = linkMark ? links.get(linkMark) : undefined
        return { text: child.text, marks: safeMarks, ...(href ? { href } : {}) }
      })
    if (block.listItem) {
      return [
        {
          type: 'list-item',
          listStyle: block.listItem === 'number' ? 'number' : 'bullet',
          children,
        },
      ]
    }
    if (block.style === 'blockquote') return [{ type: 'quote', children }]
    if (block.style === 'h3' || block.style === 'h4') {
      return [{ type: 'heading', level: block.style === 'h4' ? 4 : 3, children }]
    }
    return [{ type: 'paragraph', children }]
  })
}
