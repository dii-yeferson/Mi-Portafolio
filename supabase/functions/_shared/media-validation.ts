type Box = { type: string; dataStart: number; end: number }

export type Mp4Metadata = {
  durationSeconds: number
  width: number
  height: number
  aspectRatio: number
}

export const MAX_PROJECT_VIDEO_SIZE_BYTES = 50_000_000
export const MIN_PROJECT_VIDEO_DURATION_SECONDS = 5
export const MAX_PROJECT_VIDEO_DURATION_SECONDS = 60

export type ProjectVideoValidationResult =
  | { ok: true; metadata: Mp4Metadata }
  | {
      ok: false
      code:
        | 'file_size_invalid'
        | 'file_type_invalid'
        | 'file_signature_invalid'
        | 'video_duration_invalid'
      message: string
    }

function viewOf(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
}

function ascii(bytes: Uint8Array, start: number, end: number): string {
  let value = ''
  for (let index = start; index < end; index += 1) value += String.fromCharCode(bytes[index] ?? 0)
  return value
}

function startsWithBytes(bytes: Uint8Array, expected: number[]): boolean {
  return expected.every((value, index) => bytes[index] === value)
}

function readBoxes(bytes: Uint8Array, start: number, end: number): Box[] | null {
  const boxes: Box[] = []
  const view = viewOf(bytes)
  let offset = start

  while (offset < end) {
    if (end - offset < 8) return null
    const size32 = view.getUint32(offset)
    const type = ascii(bytes, offset + 4, offset + 8)
    let headerSize = 8
    let size = size32

    if (size32 === 1) {
      if (end - offset < 16) return null
      const extendedSize = view.getBigUint64(offset + 8)
      if (extendedSize > BigInt(Number.MAX_SAFE_INTEGER)) return null
      size = Number(extendedSize)
      headerSize = 16
    } else if (size32 === 0) {
      size = end - offset
    }

    if (size < headerSize || offset + size > end) return null
    boxes.push({ type, dataStart: offset + headerSize, end: offset + size })
    offset += size
  }

  return offset === end ? boxes : null
}

function childrenOf(bytes: Uint8Array, box: Box): Box[] | null {
  return readBoxes(bytes, box.dataStart, box.end)
}

function movieDuration(bytes: Uint8Array, movieHeader: Box): number | null {
  if (movieHeader.end - movieHeader.dataStart < 20) return null
  const view = viewOf(bytes)
  const version = bytes[movieHeader.dataStart]
  if (version !== 0 && version !== 1) return null

  const timescaleOffset = movieHeader.dataStart + (version === 1 ? 20 : 12)
  const durationOffset = movieHeader.dataStart + (version === 1 ? 24 : 16)
  const durationLength = version === 1 ? 8 : 4
  if (movieHeader.end - durationOffset < durationLength) return null

  const timescale = view.getUint32(timescaleOffset)
  const duration =
    version === 1 ? Number(view.getBigUint64(durationOffset)) : view.getUint32(durationOffset)
  if (!timescale || !Number.isFinite(duration)) return null

  const seconds = duration / timescale
  return Number.isFinite(seconds) ? Math.round(seconds * 1000) / 1000 : null
}

function videoTrackDimensions(
  bytes: Uint8Array,
  track: Box,
): { width: number; height: number } | null {
  const trackChildren = childrenOf(bytes, track)
  const trackHeader = trackChildren?.find((box) => box.type === 'tkhd')
  const media = trackChildren?.find((box) => box.type === 'mdia')
  const mediaChildren = media ? childrenOf(bytes, media) : null
  const handler = mediaChildren?.find((box) => box.type === 'hdlr')
  if (!trackHeader || !handler || handler.end - handler.dataStart < 12) return null
  if (ascii(bytes, handler.dataStart + 8, handler.dataStart + 12) !== 'vide') return null

  const view = viewOf(bytes)
  const version = bytes[trackHeader.dataStart]
  if (version !== 0 && version !== 1) return null
  const dimensionsOffset = trackHeader.dataStart + (version === 1 ? 88 : 76)
  if (trackHeader.end - dimensionsOffset < 8) return null

  const width = view.getUint32(dimensionsOffset) / 65_536
  const height = view.getUint32(dimensionsOffset + 4) / 65_536
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null
  if (width > 16_384 || height > 16_384) return null
  return { width: Math.round(width), height: Math.round(height) }
}

export function inspectMp4(input: Uint8Array): Mp4Metadata | null {
  if (input.length < 16 || ascii(input, 4, 8) !== 'ftyp') return null

  const root = readBoxes(input, 0, input.length)
  const movie = root?.find((box) => box.type === 'moov')
  const movieChildren = movie ? childrenOf(input, movie) : null
  const header = movieChildren?.find((box) => box.type === 'mvhd')
  if (!movieChildren || !header) return null

  const durationSeconds = movieDuration(input, header)
  if (durationSeconds === null) return null

  for (const track of movieChildren.filter((box) => box.type === 'trak')) {
    const dimensions = videoTrackDimensions(input, track)
    if (dimensions) {
      return {
        durationSeconds,
        ...dimensions,
        aspectRatio: Math.round((dimensions.width / dimensions.height) * 1000) / 1000,
      }
    }
  }
  return null
}

export function isSupportedProjectVideoDuration(durationSeconds: number): boolean {
  return (
    Number.isFinite(durationSeconds) &&
    durationSeconds >= MIN_PROJECT_VIDEO_DURATION_SECONDS &&
    durationSeconds <= MAX_PROJECT_VIDEO_DURATION_SECONDS
  )
}

export function isSupportedProjectVideoSize(size: number): boolean {
  return Number.isSafeInteger(size) && size > 0 && size <= MAX_PROJECT_VIDEO_SIZE_BYTES
}

export function validateProjectVideo(
  bytes: Uint8Array,
  contentType: string,
): ProjectVideoValidationResult {
  if (!isSupportedProjectVideoSize(bytes.byteLength)) {
    return {
      ok: false,
      code: 'file_size_invalid',
      message: 'El video debe pesar como máximo 50 MB.',
    }
  }
  if (contentType !== 'video/mp4') {
    return {
      ok: false,
      code: 'file_type_invalid',
      message: 'Solo se permiten videos MP4.',
    }
  }

  const metadata = inspectMp4(bytes)
  if (!metadata) {
    return {
      ok: false,
      code: 'file_signature_invalid',
      message: 'El contenido no es un MP4 válido.',
    }
  }
  if (!isSupportedProjectVideoDuration(metadata.durationSeconds)) {
    return {
      ok: false,
      code: 'video_duration_invalid',
      message:
        'El video debe durar entre 5 y 60 segundos; los más largos deben ser enlaces de YouTube o Vimeo.',
    }
  }
  return { ok: true, metadata }
}

export function hasExpectedAssetSignature(bytes: Uint8Array, contentType: string): boolean {
  if (contentType === 'video/mp4') return inspectMp4(bytes) !== null
  if (contentType === 'image/jpeg') return startsWithBytes(bytes, [0xff, 0xd8, 0xff])
  if (contentType === 'image/png') {
    return startsWithBytes(bytes, [137, 80, 78, 71, 13, 10, 26, 10])
  }
  if (contentType === 'image/webp') {
    return bytes.length >= 12 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WEBP'
  }
  if (contentType === 'image/gif') {
    const header = ascii(bytes, 0, 6)
    return header === 'GIF87a' || header === 'GIF89a'
  }
  if (contentType === 'image/avif') {
    return (
      bytes.length >= 12 &&
      ascii(bytes, 4, 8) === 'ftyp' &&
      ['avif', 'avis'].includes(ascii(bytes, 8, 12))
    )
  }
  if (contentType === 'application/pdf') return ascii(bytes, 0, 5) === '%PDF-'
  if (contentType === 'audio/ogg') return ascii(bytes, 0, 4) === 'OggS'
  if (contentType === 'audio/wav') {
    return bytes.length >= 12 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WAVE'
  }
  if (contentType === 'audio/mpeg') {
    return ascii(bytes, 0, 3) === 'ID3' || (bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0)
  }
  return false
}
