'use client'

import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import type { ReactNode } from 'react'

type Entry = Record<string, unknown> & { _key: string }
type Props = {
  data: Record<string, unknown>
  onChange: (data: Record<string, unknown>) => void
}

function list(data: Record<string, unknown>, key: string): Entry[] {
  if (!Array.isArray(data[key])) return []
  return (data[key] as Record<string, unknown>[]).map((entry, index) => ({
    ...entry,
    _key: typeof entry._key === 'string' && entry._key ? entry._key : `${key}-${index}`,
  }))
}

function Field({
  label,
  value,
  onChange,
  multiline = false,
  type = 'text',
}: {
  label: string
  value: unknown
  onChange: (value: string) => void
  multiline?: boolean
  type?: string
}) {
  const className =
    'w-full rounded-xl border border-white/10 bg-[#100f0e] px-3 py-2.5 text-sm outline-none focus:border-[#c38e5f]/60'
  return (
    <label className="grid gap-1.5 text-xs text-[#c5bbb2]">
      <span>{label}</span>
      {multiline ? (
        <textarea
          rows={3}
          value={typeof value === 'string' ? value : ''}
          onChange={(event) => onChange(event.target.value)}
          className={className + ' resize-y'}
        />
      ) : (
        <input
          type={type}
          value={typeof value === 'string' || typeof value === 'number' ? value : ''}
          onChange={(event) => onChange(event.target.value)}
          className={className}
        />
      )}
    </label>
  )
}

function ListEditor({
  title,
  description,
  entries,
  onChange,
  create,
  renderEntry,
}: {
  title: string
  description: string
  entries: Entry[]
  onChange: (entries: Entry[]) => void
  create: () => Entry
  renderEntry: (entry: Entry, update: (key: string, value: unknown) => void) => ReactNode
}) {
  function update(index: number, key: string, value: unknown) {
    onChange(entries.map((entry, i) => (i === index ? { ...entry, [key]: value } : entry)))
  }
  function move(index: number, direction: -1 | 1) {
    const destination = index + direction
    if (destination < 0 || destination >= entries.length) return
    const next = [...entries]
    const current = next[index]
    const adjacent = next[destination]
    if (!current || !adjacent) return
    next[index] = adjacent
    next[destination] = current
    onChange(next)
  }

  return (
    <section className="mt-7 border-t border-white/10 pt-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-serif text-xl">{title}</h3>
          <p className="mt-1 text-xs text-[#958a80]">{description}</p>
        </div>
        <button
          type="button"
          onClick={() => onChange([...entries, create()])}
          className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-sm hover:bg-white/5"
        >
          <Plus className="size-4" /> Añadir
        </button>
      </div>
      <div className="mt-4 grid gap-4">
        {entries.map((entry, index) => (
          <article
            key={entry._key}
            className="rounded-2xl border border-white/10 bg-white/[.02] p-4"
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <p className="text-sm font-semibold">
                {title} · {index + 1}
              </p>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => move(index, -1)}
                  disabled={index === 0}
                  aria-label="Subir"
                  className="grid size-8 place-items-center rounded-lg border border-white/10 disabled:opacity-30"
                >
                  <ArrowUp className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => move(index, 1)}
                  disabled={index === entries.length - 1}
                  aria-label="Bajar"
                  className="grid size-8 place-items-center rounded-lg border border-white/10 disabled:opacity-30"
                >
                  <ArrowDown className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onChange(entries.filter((_, i) => i !== index))}
                  aria-label="Eliminar"
                  className="grid size-8 place-items-center rounded-lg border border-white/10 text-[#db927e]"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {renderEntry(entry, (key, value) => update(index, key, value))}
            </div>
          </article>
        ))}
        {entries.length === 0 ? (
          <p className="rounded-xl border border-dashed border-white/10 p-4 text-sm text-[#958a80]">
            Aún no hay elementos. Usa “Añadir” para crear el primero.
          </p>
        ) : null}
      </div>
    </section>
  )
}

function makeKey(prefix: string) {
  return `${prefix}-${globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36)}`
}

export function ProfileContentEditor({ data, onChange }: Props) {
  const setList = (key: string, entries: Entry[]) => onChange({ ...data, [key]: entries })
  return (
    <div className="md:col-span-2">
      <ListEditor
        title="Formación"
        description="Estudios, instituciones y programas. Puedes agregar varias entradas y ordenarlas."
        entries={list(data, 'education')}
        onChange={(entries) => setList('education', entries)}
        create={() => ({
          _key: makeKey('education'),
          institution: '',
          institutionUrl: '',
          level: '',
          levelEn: '',
          program: '',
          programEn: '',
          startYear: '',
          endYear: '',
          description: '',
          descriptionEn: '',
        })}
        renderEntry={(entry, set) => (
          <>
            <Field
              label="Institución"
              value={entry.institution}
              onChange={(value) => set('institution', value)}
            />
            <Field
              label="URL de la institución"
              type="url"
              value={entry.institutionUrl}
              onChange={(value) => set('institutionUrl', value)}
            />
            <Field
              label="Nivel o tipo de estudio"
              value={entry.level}
              onChange={(value) => set('level', value)}
            />
            <Field
              label="Nivel o tipo de estudio (inglés)"
              value={entry.levelEn}
              onChange={(value) => set('levelEn', value)}
            />
            <Field
              label="Programa o título (español)"
              value={entry.program}
              onChange={(value) => set('program', value)}
            />
            <Field
              label="Programa o título (inglés)"
              value={entry.programEn}
              onChange={(value) => set('programEn', value)}
            />
            <Field
              label="Año de inicio"
              type="number"
              value={entry.startYear}
              onChange={(value) => set('startYear', value ? Number(value) : null)}
            />
            <Field
              label="Año de finalización (vacío si continúa)"
              type="number"
              value={entry.endYear}
              onChange={(value) => set('endYear', value ? Number(value) : null)}
            />
            <Field
              label="Descripción (español)"
              multiline
              value={entry.description}
              onChange={(value) => set('description', value)}
            />
            <Field
              label="Descripción (inglés)"
              multiline
              value={entry.descriptionEn}
              onChange={(value) => set('descriptionEn', value)}
            />
          </>
        )}
      />
      <ListEditor
        title="Experiencia y actividad"
        description="Empleos, prácticas, investigación o actividades/proyectos en curso."
        entries={list(data, 'experience')}
        onChange={(entries) => setList('experience', entries)}
        create={() => ({
          _key: makeKey('experience'),
          kind: 'work',
          role: '',
          roleEn: '',
          organization: '',
          organizationUrl: '',
          startDate: '',
          endDate: '',
          description: '',
          descriptionEn: '',
        })}
        renderEntry={(entry, set) => (
          <>
            <label className="grid gap-1.5 text-xs text-[#c5bbb2]">
              <span>Tipo</span>
              <select
                value={typeof entry.kind === 'string' ? entry.kind : 'work'}
                onChange={(event) => set('kind', event.target.value)}
                className="rounded-xl border border-white/10 bg-[#100f0e] px-3 py-2.5 text-sm"
              >
                <option value="work">Empleo</option>
                <option value="internship">Prácticas</option>
                <option value="freelance">Independiente</option>
                <option value="research">Investigación</option>
                <option value="volunteer">Voluntariado</option>
                <option value="project">Proyecto/actividad</option>
              </select>
            </label>
            <Field
              label="Puesto o actividad (español)"
              value={entry.role}
              onChange={(value) => set('role', value)}
            />
            <Field
              label="Puesto o actividad (inglés)"
              value={entry.roleEn}
              onChange={(value) => set('roleEn', value)}
            />
            <Field
              label="Organización"
              value={entry.organization}
              onChange={(value) => set('organization', value)}
            />
            <Field
              label="URL relacionada"
              type="url"
              value={entry.organizationUrl}
              onChange={(value) => set('organizationUrl', value)}
            />
            <Field
              label="Inicio (AAAA-MM)"
              type="month"
              value={typeof entry.startDate === 'string' ? entry.startDate.slice(0, 7) : ''}
              onChange={(value) => set('startDate', value ? `${value}-01` : '')}
            />
            <Field
              label="Fin (vacío si continúa)"
              type="month"
              value={typeof entry.endDate === 'string' ? entry.endDate.slice(0, 7) : ''}
              onChange={(value) => set('endDate', value ? `${value}-01` : '')}
            />
            <Field
              label="Descripción (español)"
              multiline
              value={entry.description}
              onChange={(value) => set('description', value)}
            />
            <Field
              label="Descripción (inglés)"
              multiline
              value={entry.descriptionEn}
              onChange={(value) => set('descriptionEn', value)}
            />
          </>
        )}
      />
      <ListEditor
        title="Herramientas y tecnologías"
        description="Agrupa las herramientas que utilizas; escribe una por línea y ordena los grupos."
        entries={list(data, 'skillGroups')}
        onChange={(entries) => setList('skillGroups', entries)}
        create={() => ({ _key: makeKey('skills'), title: '', titleEn: '', skills: [] })}
        renderEntry={(entry, set) => (
          <>
            <Field
              label="Nombre del grupo (español)"
              value={entry.title}
              onChange={(value) => set('title', value)}
            />
            <Field
              label="Nombre del grupo (inglés)"
              value={entry.titleEn}
              onChange={(value) => set('titleEn', value)}
            />
            <Field
              label="Herramientas (una por línea)"
              multiline
              value={Array.isArray(entry.skills) ? entry.skills.join('\n') : ''}
              onChange={(value) =>
                set(
                  'skills',
                  value
                    .split('\n')
                    .map((item) => item.trim())
                    .filter(Boolean),
                )
              }
            />
          </>
        )}
      />
    </div>
  )
}
