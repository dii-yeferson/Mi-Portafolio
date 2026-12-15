import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getAdminUser: vi.fn(),
  createSupabaseServerClient: vi.fn(),
  createSignedUploadUrl: vi.fn(),
  storageFrom: vi.fn(),
}))

vi.mock('@/lib/supabase/admin', () => ({ getAdminUser: mocks.getAdminUser }))
vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: mocks.createSupabaseServerClient,
}))

const { POST } = await import('@/app/api/admin/assets/video-upload/route')

function request(body: unknown) {
  return new NextRequest('http://localhost/api/admin/assets/video-upload', {
    method: 'POST',
    headers: { origin: 'http://localhost', 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

describe('POST /api/admin/assets/video-upload', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getAdminUser.mockResolvedValue({ id: 'admin-user' })
    mocks.createSignedUploadUrl.mockResolvedValue({
      data: { token: 'temporary-signed-token' },
      error: null,
    })
    mocks.storageFrom.mockReturnValue({
      createSignedUploadUrl: mocks.createSignedUploadUrl,
    })
    mocks.createSupabaseServerClient.mockResolvedValue({
      storage: { from: mocks.storageFrom },
    })
  })

  it('only lets an administrator request a video upload token', async () => {
    mocks.getAdminUser.mockResolvedValue(null)
    const response = await POST(request({ contentType: 'video/mp4', size: 1_000 }))

    expect(response.status).toBe(401)
    expect(mocks.createSupabaseServerClient).not.toHaveBeenCalled()
    expect(mocks.createSignedUploadUrl).not.toHaveBeenCalled()
  })

  it('rejects invalid types and files above 50 MB before signing', async () => {
    expect((await POST(request({ contentType: 'video/quicktime', size: 1_000 }))).status).toBe(415)
    expect((await POST(request({ contentType: 'video/mp4', size: 50_000_001 }))).status).toBe(413)
    expect(mocks.createSignedUploadUrl).not.toHaveBeenCalled()
  })

  it('issues a path-scoped token for an MP4 that is within the size cap', async () => {
    const response = await POST(request({ contentType: 'video/mp4', size: 50_000_000 }))
    const result = await response.json()

    expect(response.status).toBe(201)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(result).toMatchObject({
      token: 'temporary-signed-token',
      bucket: 'project-videos',
    })
    expect(result.path).toMatch(/^videos\/[0-9a-f-]+\.mp4$/i)
    expect(mocks.storageFrom).toHaveBeenCalledExactlyOnceWith('project-videos')
    expect(mocks.createSignedUploadUrl).toHaveBeenCalledExactlyOnceWith(result.path, {
      upsert: false,
    })
  })
})
