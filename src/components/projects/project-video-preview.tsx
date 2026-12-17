'use client'

import { Volume2, VolumeX } from 'lucide-react'
import { useEffect, useRef, useState, type MouseEvent } from 'react'

import type { Locale } from '@/i18n/config'
import type { ProjectVideo } from '@/lib/content/types'

export function ProjectVideoPreview({
  video,
  title,
  lang,
}: {
  video: ProjectVideo
  title: string
  lang: Locale
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [isVisible, setIsVisible] = useState(false)
  const [muted, setMuted] = useState(true)
  const soundLabel = muted
    ? lang === 'es'
      ? 'Activar sonido'
      : 'Turn sound on'
    : lang === 'es'
      ? 'Silenciar video'
      : 'Mute video'

  useEffect(() => {
    const element = videoRef.current
    if (!element) return
    if (typeof IntersectionObserver === 'undefined') {
      const frame = setTimeout(() => setIsVisible(true), 0)
      return () => clearTimeout(frame)
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (entry) setIsVisible(entry.isIntersecting)
      },
      { threshold: 0.15 },
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const element = videoRef.current
    if (!element) return
    if (isVisible) {
      void element.play().catch(() => undefined)
    } else {
      element.pause()
    }
  }, [isVisible])

  function toggleSound(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault()
    event.stopPropagation()
    const nextMuted = !muted
    if (videoRef.current) videoRef.current.muted = nextMuted
    setMuted(nextMuted)
  }

  return (
    <div className="absolute inset-0 grid place-items-center overflow-hidden bg-[#100e0c]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(196,137,91,0.2),transparent_70%)]" />
      <video
        ref={videoRef}
        src={video.url}
        poster={video.poster?.url}
        title={title}
        playsInline
        preload="none"
        autoPlay={isVisible}
        muted={muted}
        loop
        className="relative z-0 h-full max-h-full rounded-xl object-contain shadow-[0_16px_60px_rgba(0,0,0,0.55)]"
        style={{
          aspectRatio: video.aspectRatio,
          width: video.aspectRatio >= 1 ? '100%' : 'auto',
          maxWidth: '100%',
        }}
      />
      <button
        type="button"
        onClick={toggleSound}
        aria-label={soundLabel}
        aria-pressed={!muted}
        className="absolute right-3 bottom-3 z-20 grid size-10 place-items-center rounded-full border border-white/25 bg-black/75 text-white shadow-lg backdrop-blur transition hover:bg-black focus-visible:ring-2 focus-visible:ring-[#e9b27f] focus-visible:outline-none"
      >
        {muted ? (
          <VolumeX className="size-4" aria-hidden="true" />
        ) : (
          <Volume2 className="size-4" aria-hidden="true" />
        )}
      </button>
    </div>
  )
}

