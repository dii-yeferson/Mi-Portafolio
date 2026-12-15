import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'

import { ContentImageView } from '@/components/content-image'
import { RichTextContent } from '@/components/rich-text'
import { getProjectPreviewById } from '@/lib/content/data'
import { hasImageAsset } from '@/lib/content/images'
import { getAdminUser } from '@/lib/supabase/admin'
import { isSupabaseConfigured } from '@/lib/supabase/config'

export const metadata: Metadata = {
  title: 'Vista previa privada',
  robots: { index: false, follow: false },
}

export default async function ProjectPreviewPage({
  params,
}: PageProps<'/administrador/preview/[id]'>) {
  if (!isSupabaseConfigured || !(await getAdminUser())) redirect('/administrador')
  const { id } = await params
  const project = await getProjectPreviewById(id)
  if (!project) notFound()

  const sections = [
    ['Problema', project.problem],
    ['Enfoque', project.approach],
    ['Solución', project.solution],
    ['Resultados', project.results],
  ] as const

  return (
    <article className="mx-auto max-w-5xl">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="label">Vista previa privada · no publicada</p>
          <p className="mt-2 text-sm text-muted">
            Esta vista usa permisos de administrador y no cambia la publicación del proyecto.
          </p>
        </div>
        <Link href="/administrador" className="btn btn-glass">
          Volver al panel
        </Link>
      </header>

      {hasImageAsset(project.coverImage) ? (
        <div className="surface-card overflow-hidden rounded-[1.75rem] p-2">
          <ContentImageView
            image={project.coverImage}
            width={1600}
            height={900}
            sizes="(min-width: 1024px) 960px, 100vw"
            className="h-auto w-full rounded-[1.4rem]"
          />
        </div>
      ) : null}

      <section className="py-10">
        <p className="label">{project.category.join(' · ') || 'Proyecto'}</p>
        <h1 className="mt-3 font-display text-4xl font-black tracking-tight sm:text-6xl">
          {project.title}
        </h1>
        <p className="mt-5 max-w-3xl text-lg leading-relaxed text-muted">
          {project.shortDescription}
        </p>
        {project.technologies.length ? (
          <ul className="mt-6 flex flex-wrap gap-2" aria-label="Tecnologías">
            {project.technologies.map((technology) => (
              <li key={technology} className="rounded-full border border-line px-3 py-1 text-sm">
                {technology}
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {project.videoUrl ? (
        <div className="mb-6 aspect-video overflow-hidden rounded-3xl border border-line bg-black">
          <iframe
            src={project.videoUrl}
            title={`${project.title} — video`}
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            className="size-full"
          />
        </div>
      ) : null}

      {project.metrics?.length ? (
        <dl className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {project.metrics.map((metric) => (
            <div key={metric._key} className="surface-card rounded-2xl p-5">
              <dt className="label">{metric.label}</dt>
              <dd className="mt-2 text-3xl font-black">{metric.value}</dd>
              {metric.context ? (
                <dd className="mt-2 text-sm text-muted">{metric.context}</dd>
              ) : null}
            </div>
          ))}
        </dl>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        {sections.map(([title, content]) =>
          content?.length ? (
            <section key={title} className="surface-card rounded-3xl p-6 sm:p-8">
              <h2 className="font-display text-xl font-bold">{title}</h2>
              <div className="mt-4">
                <RichTextContent value={content} />
              </div>
            </section>
          ) : null,
        )}
      </div>

      {project.gallery?.length ? (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2" aria-label="Galería del proyecto">
          {project.gallery.map((image, index) => (
            <li
              key={image._key ?? image.url}
              className="surface-card overflow-hidden rounded-2xl p-2"
            >
              <ContentImageView
                image={image}
                width={1200}
                height={750}
                sizes="(min-width: 640px) 50vw, 100vw"
                alt={image.alt ?? `${project.title}, imagen ${index + 1}`}
                className="h-auto w-full rounded-xl"
              />
            </li>
          ))}
        </ul>
      ) : null}
    </article>
  )
}
