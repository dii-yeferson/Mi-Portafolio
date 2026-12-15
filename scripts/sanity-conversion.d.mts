export function statusOf(document: {
  _id: string
  status?: string
}): 'draft' | 'published' | 'archived'

export function supportedVideoUrl(value: unknown): string | null

export function convertPortableText(
  blocks: unknown,
  resolveImage: (block: Record<string, unknown>) => unknown,
): Record<string, unknown>[] | null
