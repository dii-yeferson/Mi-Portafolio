type Box = { type: string; dataStart: number; end: number }

export type Mp4Metadata = {
  durationSeconds: number
  width: number
  height: number
  aspectRatio: number
}

export function isSupportedProjectVideoDuration(durationSeconds: number): boolean {
  return Number.isFinite(durationSeconds) && durationSeconds >= 5 && durationSeconds <= 120
}

function readBoxes(buffer: Buffer, start: number, end: number): Box[] | null {
  const boxes: Box[] = []
  let offset = start

  while (offset < end) {
    if (end - offset < 8) return null
    const size32 = buffer.readUInt32BE(offset)
    const type = buffer.toString('ascii', offset + 4, offset + 8)
    let headerSize = 8
    let size = size32

    if (size32 === 1) {
      if (end - offset < 16) return null
      const extendedSize = buffer.readBigUInt64BE(offset + 8)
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

function childrenOf(buffer: Buffer, box: Box): Box[] | null {
  return readBoxes(buffer, box.dataStart, box.end)
}

function movieDuration(buffer: Buffer, movieHeader: Box): number | null {
  if (movieHeader.end - movieHeader.dataStart < 20) return null
  const version = buffer[movieHeader.dataStart]
  if (version !== 0 && version !== 1) return null

  const timescaleOffset = movieHeader.dataStart + (version === 1 ? 20 : 12)
  const durationOffset = movieHeader.dataStart + (version === 1 ? 24 : 16)
  const durationLength = version === 1 ? 8 : 4
  if (movieHeader.end - durationOffset < durationLength) return null

  const timescale = buffer.readUInt32BE(timescaleOffset)
  const duration =
    version === 1
      ? Number(buffer.readBigUInt64BE(durationOffset))
      : buffer.readUInt32BE(durationOffset)
  if (!timescale || !Number.isFinite(duration)) return null

  const seconds = duration / timescale
  return Number.isFinite(seconds) ? Math.round(seconds * 1000) / 1000 : null
}

function videoTrackDimensions(
  buffer: Buffer,
  track: Box,
): { width: number; height: number } | null {
  const trackChildren = childrenOf(buffer, track)
  const trackHeader = trackChildren?.find((box) => box.type === 'tkhd')
  const media = trackChildren?.find((box) => box.type === 'mdia')
  const mediaChildren = media ? childrenOf(buffer, media) : null
  const handler = mediaChildren?.find((box) => box.type === 'hdlr')
  if (!trackHeader || !handler || handler.end - handler.dataStart < 12) return null
  if (buffer.toString('ascii', handler.dataStart + 8, handler.dataStart + 12) !== 'vide')
    return null

  const version = buffer[trackHeader.dataStart]
  if (version !== 0 && version !== 1) return null
  const dimensionsOffset = trackHeader.dataStart + (version === 1 ? 88 : 76)
  if (trackHeader.end - dimensionsOffset < 8) return null

  const width = buffer.readUInt32BE(dimensionsOffset) / 65_536
  const height = buffer.readUInt32BE(dimensionsOffset + 4) / 65_536
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null
  if (width > 16_384 || height > 16_384) return null
  return { width: Math.round(width), height: Math.round(height) }
}

export function inspectMp4(input: Uint8Array): Mp4Metadata | null {
  const buffer = Buffer.from(input.buffer, input.byteOffset, input.byteLength)
  if (buffer.length < 16 || buffer.toString('ascii', 4, 8) !== 'ftyp') return null

  const root = readBoxes(buffer, 0, buffer.length)
  const movie = root?.find((box) => box.type === 'moov')
  const movieChildren = movie ? childrenOf(buffer, movie) : null
  const header = movieChildren?.find((box) => box.type === 'mvhd')
  if (!movieChildren || !header) return null

  const durationSeconds = movieDuration(buffer, header)
  if (durationSeconds === null) return null

  for (const track of movieChildren.filter((box) => box.type === 'trak')) {
    const dimensions = videoTrackDimensions(buffer, track)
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

export function hasExpectedAssetSignature(bytes: Uint8Array, contentType: string): boolean {
  const buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (contentType === 'video/mp4') return inspectMp4(buffer) !== null
  if (contentType === 'image/jpeg') {
    return buffer.length >= 3 && buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))
  }
  if (contentType === 'image/png') {
    return (
      buffer.length >= 8 &&
      buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    )
  }
  if (contentType === 'image/webp') {
    return (
      buffer.length >= 12 &&
      buffer.toString('ascii', 0, 4) === 'RIFF' &&
      buffer.toString('ascii', 8, 12) === 'WEBP'
    )
  }
  if (contentType === 'image/gif') {
    const header = buffer.toString('ascii', 0, 6)
    return header === 'GIF87a' || header === 'GIF89a'
  }
  if (contentType === 'image/avif') {
    return (
      buffer.length >= 12 &&
      buffer.toString('ascii', 4, 8) === 'ftyp' &&
      ['avif', 'avis'].includes(buffer.toString('ascii', 8, 12))
    )
  }
  if (contentType === 'application/pdf') return buffer.toString('ascii', 0, 5) === '%PDF-'
  if (contentType === 'audio/ogg') return buffer.toString('ascii', 0, 4) === 'OggS'
  if (contentType === 'audio/wav') {
    return (
      buffer.length >= 12 &&
      buffer.toString('ascii', 0, 4) === 'RIFF' &&
      buffer.toString('ascii', 8, 12) === 'WAVE'
    )
  }
  if (contentType === 'audio/mpeg') {
    return (
      buffer.toString('ascii', 0, 3) === 'ID3' ||
      (buffer[0] === 0xff && ((buffer[1] ?? 0) & 0xe0) === 0xe0)
    )
  }
  return false
}
