import { describe, expect, it } from 'vitest'

import {
  hasExpectedAssetSignature,
  inspectMp4,
  isSupportedProjectVideoDuration,
  isSupportedProjectVideoSize,
  validateProjectVideo,
} from '@/lib/content/media-validation'

function box(type: string, ...children: Buffer[]) {
  const body = Buffer.concat(children)
  const header = Buffer.alloc(8)
  header.writeUInt32BE(header.length + body.length)
  header.write(type, 4, 'ascii')
  return Buffer.concat([header, body])
}

function validMp4(durationSeconds = 10) {
  const fileType = box('ftyp', Buffer.from('isom\0\0\0\0isom', 'binary'))
  const movieHeader = Buffer.alloc(20)
  movieHeader.writeUInt32BE(1000, 12)
  movieHeader.writeUInt32BE(durationSeconds * 1000, 16)

  const trackHeader = Buffer.alloc(84)
  trackHeader.writeUInt32BE(1920 * 65_536, 76)
  trackHeader.writeUInt32BE(1080 * 65_536, 80)

  const handler = Buffer.alloc(12)
  handler.write('vide', 8, 'ascii')
  const track = box('trak', box('tkhd', trackHeader), box('mdia', box('hdlr', handler)))
  return Buffer.concat([
    fileType,
    box('moov', box('mvhd', movieHeader), track),
    box('mdat', Buffer.from([1])),
  ])
}

describe('project media validation', () => {
  it('extracts duration and aspect ratio from an MP4 video track', () => {
    const metadata = inspectMp4(validMp4())
    expect(metadata).toEqual({
      durationSeconds: 10,
      width: 1920,
      height: 1080,
      aspectRatio: 1.778,
    })
    expect(hasExpectedAssetSignature(validMp4(), 'video/mp4')).toBe(true)
  })

  it('rejects malformed MP4 boxes and MIME spoofing', () => {
    expect(inspectMp4(Buffer.from('not a video'))).toBeNull()
    expect(hasExpectedAssetSignature(Buffer.from('not a jpeg'), 'image/jpeg')).toBe(false)
  })

  it('accepts only project videos from 5 through 60 seconds', () => {
    expect(isSupportedProjectVideoDuration(5)).toBe(true)
    expect(isSupportedProjectVideoDuration(60)).toBe(true)
    expect(isSupportedProjectVideoDuration(4.999)).toBe(false)
    expect(isSupportedProjectVideoDuration(60.001)).toBe(false)
    expect(isSupportedProjectVideoDuration(Number.NaN)).toBe(false)
  })

  it('enforces the 50 MB upload cap and validates the server-side file type and duration', () => {
    expect(isSupportedProjectVideoSize(50_000_000)).toBe(true)
    expect(isSupportedProjectVideoSize(50_000_001)).toBe(false)
    expect(isSupportedProjectVideoSize(0)).toBe(false)

    expect(validateProjectVideo(validMp4(60), 'video/mp4')).toMatchObject({
      ok: true,
      metadata: { durationSeconds: 60 },
    })
    expect(validateProjectVideo(validMp4(), 'video/quicktime')).toMatchObject({
      ok: false,
      code: 'file_type_invalid',
    })
    expect(validateProjectVideo(validMp4(61), 'video/mp4')).toMatchObject({
      ok: false,
      code: 'video_duration_invalid',
    })
  })
})
