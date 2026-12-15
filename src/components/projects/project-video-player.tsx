'use client'

import { Volume2, VolumeX } from 'lucide-react'
import { useRef, useState } from 'react'

import type { Locale } from '@/i18n/config'
import type { ProjectVideo } from '@/lib/content/types'

export function ProjectVideoPlayer({
  video,
  title,
  lang,
}: {
  video: ProjectVideo
  title: string
  lang: Locale
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [muted, setMuted] = useState(video.muted)
  const soundLabel = muted
    ? lang === 'es'
      ? 'Activar sonido'
      : 'Turn sound on'
    : lang === 'es'
      ? 'Silenciar video'
      : 'Mute video'

  function toggleSound() {
    const nextMuted = !muted
    if (videoRef.current) videoRef.current.muted = nextMuted
    setMuted(nextMuted)
  }

  return (
    <div
      className="relative mt-4 w-full overflow-hidden bg-black"
      style={{ aspectRatio: video.aspectRatio }}
    >
      <video
        ref={videoRef}
        src={video.url}
        poster={video.poster?.url}
        title={title}
        controls
        playsInline
        preload="metadata"
        autoPlay={video.autoplay && video.muted}
        muted={muted}
        loop={video.loop}
        className="size-full object-contain"
      />
      <button
        type="button"
        onClick={toggleSound}
        aria-label={soundLabel}
        aria-pressed={!muted}
        className="absolute right-4 bottom-14 grid size-11 place-items-center rounded-full bg-black/75 text-white shadow-lg ring-1 ring-white/30 transition hover:bg-black focus-visible:ring-2 focus-visible:ring-aqua focus-visible:outline-none"
      >
        {muted ? (
          <VolumeX className="size-5" aria-hidden="true" />
        ) : (
          <Volume2 className="size-5" aria-hidden="true" />
        )}
      </button>
    </div>
  )
}
