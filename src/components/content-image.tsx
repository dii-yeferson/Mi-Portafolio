import Image from 'next/image'

import { hasImageAsset } from '@/lib/content/images'
import type { ContentImage } from '@/lib/content/types'

type ContentImageProps = {
  image: ContentImage | null | undefined
  width: number
  height: number
  sizes?: string
  preload?: boolean
  className?: string
  alt?: string
}

export function ContentImageView({
  image,
  width,
  height,
  sizes,
  preload,
  className,
  alt,
}: ContentImageProps) {
  if (!hasImageAsset(image)) return null

  return (
    <Image
      src={image.url}
      width={image.width ?? width}
      height={image.height ?? height}
      alt={alt ?? image.alt ?? ''}
      sizes={sizes}
      preload={preload}
      className={className}
      placeholder={image.lqip ? 'blur' : 'empty'}
      blurDataURL={image.lqip ?? undefined}
    />
  )
}
