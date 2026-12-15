import { describe, expect, it } from 'vitest'

import {
  convertPortableText,
  statusOf,
  supportedVideoUrl,
} from '../../scripts/sanity-conversion.mjs'

describe('conversión de contenido legado', () => {
  it('conserva estados y reconoce los ids de borrador de Sanity', () => {
    expect(statusOf({ _id: 'project-1', status: 'archived' })).toBe('archived')
    expect(statusOf({ _id: 'project-1', status: 'published' })).toBe('published')
    expect(statusOf({ _id: 'drafts.project-1', status: 'published' })).toBe('draft')
  })

  it('convierte Portable Text, marcas y enlaces sin esquemas inseguros', () => {
    const blocks = [
      {
        _type: 'block',
        style: 'normal',
        markDefs: [
          { _key: 'safe', _type: 'link', href: 'https://example.com/project' },
          { _key: 'unsafe', _type: 'link', href: 'javascript:alert(1)' },
        ],
        children: [
          { _type: 'span', text: 'Seguro', marks: ['strong', 'safe'] },
          { _type: 'span', text: 'Inseguro', marks: ['unsafe'] },
        ],
      },
      {
        _type: 'block',
        style: 'h3',
        children: [{ _type: 'span', text: 'Resultados', marks: [] }],
      },
      {
        _type: 'block',
        listItem: 'number',
        children: [{ _type: 'span', text: 'Primer paso', marks: [] }],
      },
      { _type: 'image', caption: 'Diagrama' },
      { _type: 'unsupported' },
    ]

    expect(convertPortableText(blocks, () => ({ url: '/diagram.webp' }))).toEqual([
      {
        type: 'paragraph',
        children: [
          { text: 'Seguro', marks: ['strong'], href: 'https://example.com/project' },
          { text: 'Inseguro', marks: [] },
        ],
      },
      { type: 'heading', level: 3, children: [{ text: 'Resultados', marks: [] }] },
      {
        type: 'list-item',
        listStyle: 'number',
        children: [{ text: 'Primer paso', marks: [] }],
      },
      { type: 'image', image: { url: '/diagram.webp' }, caption: 'Diagrama' },
    ])
  })

  it('solo conserva enlaces de video HTTPS de YouTube y Vimeo', () => {
    expect(supportedVideoUrl('https://youtu.be/abcdefghijk')).toBe('https://youtu.be/abcdefghijk')
    expect(supportedVideoUrl('https://vimeo.com/123456')).toBe('https://vimeo.com/123456')
    expect(supportedVideoUrl('http://youtu.be/abcdefghijk')).toBeNull()
    expect(supportedVideoUrl('https://youtube.com.evil.example/watch?v=abcdefghijk')).toBeNull()
  })
})
