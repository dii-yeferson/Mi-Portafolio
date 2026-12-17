import { revalidateTag } from 'next/cache'
import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { z } from 'zod'

import { isAllowedOrigin, jsonError, NO_STORE_HEADERS } from '@/lib/http'
import { getAdminUser } from '@/lib/supabase/admin'
import { createSupabaseServerClient } from '@/lib/supabase/server'

const typeSchema = z.enum(['projects', 'certifications'])
const categorySchema = z.object({
  name_es: z.string().trim().min(1).max(80),
  name_en: z.string().trim().min(1).max(80),
  slug: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  sort_order: z.number().int().min(0).max(100_000),
})

type CategoryType = z.infer<typeof typeSchema>
type CategoryRow = z.infer<typeof categorySchema> & { id: string; created_at: string }

function tableFor(type: CategoryType) {
  return type === 'projects' ? 'project_categories' : 'certification_categories'
}

function assignmentTableFor(type: CategoryType) {
  return type === 'projects' ? 'project_category_assignments' : 'certification_category_assignments'
}

function categoryTag(type: CategoryType) {
  return type === 'projects' ? 'projectCategory' : 'certificationCategory'
}

function contentTag(type: CategoryType) {
  return type === 'projects' ? 'project' : 'certification'
}

function revalidateCategoryContent(type: CategoryType) {
  revalidateTag(categoryTag(type), { expire: 0 })
  revalidateTag(contentTag(type), { expire: 0 })
}

async function authenticated(request: NextRequest, write = false) {
  if (write && !isAllowedOrigin(request))
    return { response: jsonError(403, 'forbidden_origin', 'Origen no permitido.') }
  const user = await getAdminUser()
  if (!user)
    return { response: jsonError(401, 'unauthorized', 'Debes iniciar sesión como administrador.') }
  return { user }
}

export async function GET(request: NextRequest) {
  const auth = await authenticated(request)
  if ('response' in auth) return auth.response
  const parsedType = typeSchema.safeParse(request.nextUrl.searchParams.get('type'))
  if (!parsedType.success) return jsonError(400, 'invalid_type', 'Sistema de categorías no válido.')

  const type = parsedType.data
  const supabase = await createSupabaseServerClient()
  const [categoryResult, assignmentResult] = await Promise.all([
    supabase
      .from(tableFor(type))
      .select('id,name_es,name_en,slug,sort_order,created_at')
      .order('sort_order')
      .order('name_es'),
    supabase.from(assignmentTableFor(type)).select('category_id'),
  ])
  if (categoryResult.error || assignmentResult.error) {
    console.error(
      '[admin] No se pudieron leer las categorías:',
      categoryResult.error?.message ?? assignmentResult.error?.message,
    )
    return jsonError(500, 'category_read_failed', 'No se pudieron leer las categorías.')
  }

  const counts = new Map<string, number>()
  for (const assignment of assignmentResult.data ?? []) {
    const categoryId = String(assignment.category_id)
    counts.set(categoryId, (counts.get(categoryId) ?? 0) + 1)
  }
  const rows = ((categoryResult.data ?? []) as CategoryRow[]).map((row) => ({
    ...row,
    count: counts.get(row.id) ?? 0,
  }))
  return NextResponse.json({ rows }, { headers: NO_STORE_HEADERS })
}

export async function POST(request: NextRequest) {
  const auth = await authenticated(request, true)
  if ('response' in auth) return auth.response
  const body = await request.json().catch(() => null)
  const parsedType = typeSchema.safeParse(body?.type)
  const parsedCategory = categorySchema.safeParse(body?.category)
  if (!parsedType.success || !parsedCategory.success)
    return jsonError(
      422,
      'validation_error',
      'Completa el nombre en español, en inglés y un slug válido.',
    )

  const supabase = await createSupabaseServerClient()
  const { data, error } = await supabase
    .from(tableFor(parsedType.data))
    .insert(parsedCategory.data)
    .select('id,name_es,name_en,slug,sort_order,created_at')
    .single()
  if (error) {
    if (error.code === '23505')
      return jsonError(409, 'duplicate_category', 'Ya existe una categoría con ese nombre o slug.')
    console.error('[admin] No se pudo crear la categoría:', error.message)
    return jsonError(500, 'category_create_failed', 'No se pudo crear la categoría.')
  }
  revalidateCategoryContent(parsedType.data)
  return NextResponse.json({ category: data }, { headers: NO_STORE_HEADERS })
}

export async function PATCH(request: NextRequest) {
  const auth = await authenticated(request, true)
  if ('response' in auth) return auth.response
  const body = await request.json().catch(() => null)
  const parsedType = typeSchema.safeParse(body?.type)
  const parsedCategory = categorySchema.safeParse(body?.category)
  const id = typeof body?.id === 'string' ? body.id : ''
  if (!parsedType.success || !parsedCategory.success || !id)
    return jsonError(422, 'validation_error', 'Datos de categoría no válidos.')

  const supabase = await createSupabaseServerClient()
  const { data, error } = await supabase
    .from(tableFor(parsedType.data))
    .update({ ...parsedCategory.data, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('id,name_es,name_en,slug,sort_order,created_at')
    .maybeSingle()
  if (error) {
    if (error.code === '23505')
      return jsonError(409, 'duplicate_category', 'Ya existe una categoría con ese nombre o slug.')
    console.error('[admin] No se pudo actualizar la categoría:', error.message)
    return jsonError(500, 'category_update_failed', 'No se pudo actualizar la categoría.')
  }
  if (!data) return jsonError(404, 'category_not_found', 'La categoría ya no existe.')
  revalidateCategoryContent(parsedType.data)
  return NextResponse.json({ category: data }, { headers: NO_STORE_HEADERS })
}

export async function DELETE(request: NextRequest) {
  const auth = await authenticated(request, true)
  if ('response' in auth) return auth.response
  const parsedType = typeSchema.safeParse(request.nextUrl.searchParams.get('type'))
  const id = request.nextUrl.searchParams.get('id')
  if (!parsedType.success || !id) return jsonError(400, 'invalid_request', 'Solicitud no válida.')

  const supabase = await createSupabaseServerClient()
  const { count, error: countError } = await supabase
    .from(assignmentTableFor(parsedType.data))
    .select('category_id', { count: 'exact', head: true })
    .eq('category_id', id)
  if (countError) {
    console.error('[admin] No se pudo contar el uso de la categoría:', countError.message)
    return jsonError(
      500,
      'category_count_failed',
      'No se pudo comprobar si la categoría está en uso.',
    )
  }
  if ((count ?? 0) > 0)
    return jsonError(
      409,
      'category_in_use',
      `No se puede eliminar: ${count} elemento(s) usan esta categoría.`,
    )

  const { error } = await supabase.from(tableFor(parsedType.data)).delete().eq('id', id)
  if (error) {
    if (error.code === '23503')
      return jsonError(
        409,
        'category_in_use',
        'No se puede eliminar una categoría que tiene elementos asignados.',
      )
    console.error('[admin] No se pudo eliminar la categoría:', error.message)
    return jsonError(500, 'category_delete_failed', 'No se pudo eliminar la categoría.')
  }
  revalidateCategoryContent(parsedType.data)
  return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS })
}
