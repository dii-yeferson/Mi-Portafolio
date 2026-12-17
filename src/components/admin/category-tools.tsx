'use client'

import { useCallback, useEffect, useState } from 'react'

type CategoryType = 'projects' | 'certifications'
type Category = {
  id: string
  name_es: string
  name_en: string
  slug: string
  sort_order: number
  count: number
}
type CategoryFields = Pick<Category, 'name_es' | 'name_en' | 'slug' | 'sort_order'>

const typeLabels: Record<CategoryType, string> = {
  projects: 'Proyectos',
  certifications: 'Certificaciones',
}

function slugFrom(value: string) {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

function emptyCategory(sortOrder: number): CategoryFields {
  return { name_es: '', name_en: '', slug: '', sort_order: sortOrder }
}

async function readCategories(type: CategoryType): Promise<Category[]> {
  const response = await fetch(`/api/admin/categories?type=${type}`, { cache: 'no-store' })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error?.message ?? 'No se pudieron leer las categorías.')
  return result.rows ?? []
}

/** Selector y creación rápida dentro de los formularios de contenido. */
export function CategoryAssignmentEditor({
  type,
  value,
  onChange,
}: {
  type: CategoryType
  value: string[] | string | null
  onChange: (value: string[] | string | null) => void
}) {
  const [categories, setCategories] = useState<Category[]>([])
  const [creating, setCreating] = useState(false)
  const [draft, setDraft] = useState<CategoryFields>(() => emptyCategory(100))
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const selectedIds = type === 'projects' ? (Array.isArray(value) ? value : []) : []
  const selectedId = type === 'certifications' && typeof value === 'string' ? value : ''

  const load = useCallback(async () => {
    try {
      setCategories(await readCategories(type))
      setError('')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudieron leer las categorías.')
    }
  }, [type])

  useEffect(() => {
    const timeout = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timeout)
  }, [load])

  function changeNameEs(name_es: string) {
    setDraft((current) => ({ ...current, name_es, slug: slugFrom(name_es) }))
  }

  async function createCategory() {
    if (!draft.name_es.trim() || !draft.name_en.trim() || !draft.slug) {
      setError('Completa el nombre en ambos idiomas.')
      return
    }
    setPending(true)
    setError('')
    try {
      const response = await fetch('/api/admin/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type,
          category: { ...draft, sort_order: categories.length * 10 },
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error?.message ?? 'No se pudo crear la categoría.')
      const category: Category = { ...result.category, count: 0 }
      setCategories((current) => [...current, category].sort((a, b) => a.sort_order - b.sort_order))
      onChange(type === 'projects' ? [...new Set([...selectedIds, category.id])] : category.id)
      setDraft(emptyCategory((categories.length + 1) * 10))
      setCreating(false)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo crear la categoría.')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="rounded-xl border border-white/10 bg-[#100f0e] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">Categoría</p>
          <p className="mt-1 text-xs text-[#aaa097]">
            {type === 'projects' ? 'Puedes elegir varias.' : 'Elige una o déjala sin categoría.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreating((current) => !current)}
          className="rounded-lg border border-[#bd8a5d]/35 px-3 py-2 text-xs font-semibold text-[#e0ad7e] hover:bg-[#bd8a5d]/10"
        >
          {creating ? 'Cancelar' : 'Crear categoría'}
        </button>
      </div>

      {type === 'projects' ? (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {categories.map((category) => (
            <label key={category.id} className="flex items-center gap-2 text-sm text-[#d5ccc4]">
              <input
                type="checkbox"
                checked={selectedIds.includes(category.id)}
                onChange={(event) =>
                  onChange(
                    event.target.checked
                      ? [...new Set([...selectedIds, category.id])]
                      : selectedIds.filter((id) => id !== category.id),
                  )
                }
                className="accent-[#bd8a5d]"
              />
              {category.name_es} <span className="text-[#8c8178]">/ {category.name_en}</span>
            </label>
          ))}
          {categories.length === 0 ? (
            <p className="text-xs text-[#8c8178]">Aún no hay categorías de proyectos.</p>
          ) : null}
        </div>
      ) : (
        <select
          value={selectedId}
          onChange={(event) => onChange(event.target.value || null)}
          className="mt-3 h-10 w-full rounded-lg border border-white/10 bg-[#151311] px-3 text-sm"
        >
          <option value="">Sin categoría</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name_es} / {category.name_en}
            </option>
          ))}
        </select>
      )}

      {creating ? (
        <div className="mt-4 grid gap-2 rounded-lg border border-white/10 p-3 sm:grid-cols-2">
          <label className="text-xs text-[#aaa097]">
            Nombre en español
            <input
              value={draft.name_es}
              onChange={(event) => changeNameEs(event.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-white/10 bg-[#151311] px-3 text-sm text-white"
            />
          </label>
          <label className="text-xs text-[#aaa097]">
            Nombre en inglés
            <input
              value={draft.name_en}
              onChange={(event) =>
                setDraft((current) => ({ ...current, name_en: event.target.value }))
              }
              className="mt-1 h-10 w-full rounded-lg border border-white/10 bg-[#151311] px-3 text-sm text-white"
            />
          </label>
          <p className="text-xs text-[#8c8178] sm:col-span-2">
            Slug: {draft.slug || 'se genera desde el nombre en español'}
          </p>
          <button
            type="button"
            disabled={pending}
            onClick={() => void createCategory()}
            className="rounded-lg bg-[#bd8a5d] px-3 py-2 text-sm font-semibold text-[#211710] disabled:opacity-50 sm:col-span-2"
          >
            {pending ? 'Creando…' : 'Crear y asignar'}
          </button>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="mt-3 text-xs text-red-300">
          {error}
        </p>
      ) : null}
    </div>
  )
}

/** Administrador de las dos taxonomías, completamente independientes. */
export function CategoryManager() {
  const [type, setType] = useState<CategoryType>('projects')
  const [categories, setCategories] = useState<Category[]>([])
  const [newCategory, setNewCategory] = useState<CategoryFields>(() => emptyCategory(0))
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setPending(true)
    setError('')
    try {
      setCategories(await readCategories(type))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudieron leer las categorías.')
    } finally {
      setPending(false)
    }
  }, [type])

  useEffect(() => {
    const timeout = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timeout)
  }, [load])

  async function save(category: Category, index: number) {
    setPending(true)
    setError('')
    setMessage('')
    try {
      const response = await fetch('/api/admin/categories', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type,
          id: category.id,
          category: {
            name_es: category.name_es,
            name_en: category.name_en,
            slug: category.slug,
            sort_order: index * 10,
          },
        }),
      })
      const result = await response.json()
      if (!response.ok)
        throw new Error(result.error?.message ?? 'No se pudo actualizar la categoría.')
      setMessage('Categoría guardada.')
      await load()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo actualizar la categoría.')
    } finally {
      setPending(false)
    }
  }

  async function create() {
    if (!newCategory.name_es.trim() || !newCategory.name_en.trim() || !newCategory.slug) {
      setError('Completa el nombre en ambos idiomas.')
      return
    }
    setPending(true)
    setError('')
    setMessage('')
    try {
      const response = await fetch('/api/admin/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type,
          category: { ...newCategory, sort_order: categories.length * 10 },
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error?.message ?? 'No se pudo crear la categoría.')
      setNewCategory(emptyCategory((categories.length + 1) * 10))
      setMessage('Categoría creada.')
      await load()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo crear la categoría.')
    } finally {
      setPending(false)
    }
  }

  async function remove(category: Category) {
    if (!window.confirm(`¿Eliminar la categoría “${category.name_es}”?`)) return
    setPending(true)
    setError('')
    setMessage('')
    try {
      const response = await fetch(
        `/api/admin/categories?type=${type}&id=${encodeURIComponent(category.id)}`,
        { method: 'DELETE' },
      )
      const result = await response.json()
      if (!response.ok)
        throw new Error(result.error?.message ?? 'No se pudo eliminar la categoría.')
      setMessage('Categoría eliminada.')
      await load()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo eliminar la categoría.')
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="space-y-5">
      <div>
        <h2 className="font-serif text-3xl">Categorías</h2>
        <p className="mt-1 text-sm text-[#aaa097]">
          Los catálogos de proyectos y certificados se administran por separado.
        </p>
      </div>
      <div className="flex gap-2">
        {(['projects', 'certifications'] as const).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setType(value)}
            aria-pressed={type === value}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${type === value ? 'bg-[#bd8a5d] text-[#211710]' : 'border border-white/15 text-[#c9bfb6]'}`}
          >
            {typeLabels[value]}
          </button>
        ))}
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault()
          void create()
        }}
        className="grid gap-3 rounded-2xl border border-white/10 bg-[#191715] p-4 sm:grid-cols-2 xl:grid-cols-5"
      >
        <label className="text-xs text-[#aaa097]">
          Nombre en español
          <input
            required
            value={newCategory.name_es}
            onChange={(event) =>
              setNewCategory((current) => ({
                ...current,
                name_es: event.target.value,
                slug: slugFrom(event.target.value),
              }))
            }
            className="mt-1 h-10 w-full rounded-lg border border-white/10 bg-[#100f0e] px-3 text-sm text-white"
          />
        </label>
        <label className="text-xs text-[#aaa097]">
          Nombre en inglés
          <input
            required
            value={newCategory.name_en}
            onChange={(event) =>
              setNewCategory((current) => ({ ...current, name_en: event.target.value }))
            }
            className="mt-1 h-10 w-full rounded-lg border border-white/10 bg-[#100f0e] px-3 text-sm text-white"
          />
        </label>
        <label className="text-xs text-[#aaa097]">
          Slug
          <input
            required
            pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
            value={newCategory.slug}
            onChange={(event) =>
              setNewCategory((current) => ({ ...current, slug: event.target.value }))
            }
            className="mt-1 h-10 w-full rounded-lg border border-white/10 bg-[#100f0e] px-3 text-sm text-white"
          />
        </label>
        <p className="self-center text-xs text-[#8c8178]">El orden se agrega al final.</p>
        <button
          disabled={pending}
          className="rounded-lg bg-[#bd8a5d] px-4 py-2 text-sm font-semibold text-[#211710] disabled:opacity-50"
        >
          Crear categoría
        </button>
      </form>

      {pending && categories.length === 0 ? (
        <p className="text-sm text-[#aaa097]">Cargando categorías…</p>
      ) : null}
      <div className="space-y-3">
        {categories.map((category, index) => (
          <article
            key={category.id}
            className="grid gap-3 rounded-2xl border border-white/10 bg-[#191715] p-4 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_auto_auto_auto]"
          >
            <label className="text-xs text-[#aaa097]">
              Nombre en español
              <input
                value={category.name_es}
                onChange={(event) =>
                  setCategories((current) =>
                    current.map((item) =>
                      item.id === category.id ? { ...item, name_es: event.target.value } : item,
                    ),
                  )
                }
                className="mt-1 h-10 w-full rounded-lg border border-white/10 bg-[#100f0e] px-3 text-sm text-white"
              />
            </label>
            <label className="text-xs text-[#aaa097]">
              Nombre en inglés
              <input
                value={category.name_en}
                onChange={(event) =>
                  setCategories((current) =>
                    current.map((item) =>
                      item.id === category.id ? { ...item, name_en: event.target.value } : item,
                    ),
                  )
                }
                className="mt-1 h-10 w-full rounded-lg border border-white/10 bg-[#100f0e] px-3 text-sm text-white"
              />
            </label>
            <label className="text-xs text-[#aaa097]">
              Slug
              <input
                value={category.slug}
                onChange={(event) =>
                  setCategories((current) =>
                    current.map((item) =>
                      item.id === category.id ? { ...item, slug: event.target.value } : item,
                    ),
                  )
                }
                className="mt-1 h-10 w-full rounded-lg border border-white/10 bg-[#100f0e] px-3 text-sm text-white"
              />
            </label>
            <p className="self-center text-sm text-[#c9bfb6]">{category.count} elementos</p>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={index === 0}
                onClick={() => {
                  const next = [...categories]
                  ;[next[index - 1], next[index]] = [next[index]!, next[index - 1]!]
                  setCategories(next)
                }}
                aria-label="Subir categoría"
                className="rounded-lg border border-white/10 px-3 py-2 disabled:opacity-40"
              >
                ↑
              </button>
              <button
                type="button"
                disabled={index === categories.length - 1}
                onClick={() => {
                  const next = [...categories]
                  ;[next[index + 1], next[index]] = [next[index]!, next[index + 1]!]
                  setCategories(next)
                }}
                aria-label="Bajar categoría"
                className="rounded-lg border border-white/10 px-3 py-2 disabled:opacity-40"
              >
                ↓
              </button>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={pending}
                onClick={() => void save(category, index)}
                className="rounded-lg border border-[#bd8a5d]/40 px-3 py-2 text-xs text-[#e0ad7e] disabled:opacity-50"
              >
                Guardar
              </button>
              <button
                type="button"
                disabled={pending || category.count > 0}
                onClick={() => void remove(category)}
                title={
                  category.count > 0 ? `Tiene ${category.count} elementos asignados` : undefined
                }
                className="rounded-lg border border-red-900/50 px-3 py-2 text-xs text-red-300 disabled:opacity-40"
              >
                Eliminar
              </button>
            </div>
          </article>
        ))}
        {!pending && categories.length === 0 ? (
          <p className="rounded-xl border border-white/10 p-4 text-sm text-[#aaa097]">
            No hay categorías en este sistema.
          </p>
        ) : null}
      </div>
      {message ? (
        <p role="status" className="text-sm text-emerald-300">
          {message}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      ) : null}
    </section>
  )
}
