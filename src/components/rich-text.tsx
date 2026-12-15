import type { ReactNode } from 'react'

import { EXTERNAL_LINK_PROPS, isSafeExternalUrl } from '@/lib/url'
import type { RichTextBlock, RichTextSpan } from '@/lib/content/types'

import { ContentImageView } from './content-image'

function renderSpan(span: RichTextSpan, index: number): ReactNode {
  let node: ReactNode = span.text
  for (const mark of span.marks ?? []) {
    if (mark === 'strong') node = <strong key={`${index}-strong`}>{node}</strong>
    if (mark === 'em') node = <em key={`${index}-em`}>{node}</em>
    if (mark === 'code') {
      node = (
        <code
          key={`${index}-code`}
          className="rounded-md bg-surface-3 px-1.5 py-0.5 font-mono text-sm"
        >
          {node}
        </code>
      )
    }
  }
  return span.href && isSafeExternalUrl(span.href) ? (
    <a
      key={`${index}-link`}
      href={span.href}
      {...EXTERNAL_LINK_PROPS}
      className="text-aqua underline decoration-aqua/40 underline-offset-4 hover:decoration-aqua"
    >
      {node}
    </a>
  ) : (
    <span key={index}>{node}</span>
  )
}

function renderBlock(block: RichTextBlock, index: number) {
  if (block.type === 'image') {
    return (
      <figure key={`image-${block.image._key ?? index}`} className="my-6">
        <ContentImageView
          image={block.image}
          width={1200}
          height={675}
          sizes="(min-width: 768px) 720px, 100vw"
          className="h-auto w-full rounded-xl"
        />
        {block.caption ? (
          <figcaption className="mt-2 text-center text-sm text-muted">{block.caption}</figcaption>
        ) : null}
      </figure>
    )
  }
  const children = block.children.map(renderSpan)
  if (block.type === 'heading') {
    return block.level === 4 ? (
      <h4 key={index} className="mt-4 font-display text-lg font-bold">
        {children}
      </h4>
    ) : (
      <h3 key={index} className="mt-6 font-display text-xl font-bold">
        {children}
      </h3>
    )
  }
  if (block.type === 'quote') {
    return (
      <blockquote key={index} className="border-l-2 border-aqua/60 pl-4 text-muted italic">
        {children}
      </blockquote>
    )
  }
  if (block.type === 'list-item') return null
  return (
    <p key={index} className="text-[1.02rem] leading-[1.75] text-foreground/85">
      {children}
    </p>
  )
}

export function RichTextContent({ value }: { value: RichTextBlock[] | null | undefined }) {
  if (!value?.length) return null

  const content: ReactNode[] = []
  for (let index = 0; index < value.length; index += 1) {
    const block = value[index]
    if (!block) continue
    if (block.type !== 'list-item') {
      content.push(renderBlock(block, index))
      continue
    }

    const listStyle = block.listStyle ?? 'bullet'
    const items: Extract<RichTextBlock, { type: 'list-item' }>[] = [block]
    while (index + 1 < value.length) {
      const next = value[index + 1]
      if (!next || next.type !== 'list-item' || (next.listStyle ?? 'bullet') !== listStyle) break
      index += 1
      items.push(next)
    }
    const children = items.map((item, itemIndex) => (
      <li key={`${index}-${itemIndex}`}>{item.children.map(renderSpan)}</li>
    ))
    content.push(
      listStyle === 'number' ? (
        <ol key={`list-${index}`} className="list-decimal space-y-2 pl-6">
          {children}
        </ol>
      ) : (
        <ul key={`list-${index}`} className="list-disc space-y-2 pl-6">
          {children}
        </ul>
      ),
    )
  }

  return <div className="space-y-4">{content}</div>
}
