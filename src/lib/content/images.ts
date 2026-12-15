import type { ContentImage } from './types'

export function hasImageAsset(image: ContentImage | null | undefined): image is ContentImage {
  return Boolean(image?.url && (image.url.startsWith('https://') || image.url.startsWith('/')))
}

export function imageUrl(image: ContentImage): string {
  return image.url
}

export function getOpenGraphImageUrl(image: ContentImage | null | undefined): string | undefined {
  return hasImageAsset(image) ? image.url : undefined
}
