import { z } from 'zod'

/** Slug de proyecto válido. */
const slug = z
  .string()
  .min(1)
  .max(96)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)

export const likeBodySchema = z.object({ slug, action: z.enum(['like', 'unlike']) })

/** `?slugs=a,b,c` → lista única y válida (máximo 48). */
export function parseSlugList(value: string | null): string[] | null {
  if (!value) return null
  const items = [
    ...new Set(
      value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ]
  if (items.length === 0 || items.length > 48) return null
  return items.every((item) => slug.safeParse(item).success) ? items : null
}

/** Clave estable de la fila de contador para un proyecto. */
export const likeDocumentId = (projectSlug: string) => `likes-${projectSlug}`
