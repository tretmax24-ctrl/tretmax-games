import { afterEach, describe, expect, it, vi } from 'vitest'
import { getLocalAvatar, setLocalAvatar } from '@/lib/localAvatar'
import { isProfilePictureSource, readProfilePicture } from '@/lib/profilePicture'

const DATA_URL = 'data:image/jpeg;base64,/9j/AAAA'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('profile picture source', () => {
  it('accepts only locally produced raster data URLs', () => {
    expect(isProfilePictureSource(DATA_URL)).toBe(true)
    expect(isProfilePictureSource('data:image/png;base64,AAAA')).toBe(true)
    expect(isProfilePictureSource('javascript:alert(1)')).toBe(false)
    expect(isProfilePictureSource('https://example.com/avatar.png')).toBe(false)
    expect(isProfilePictureSource('data:image/svg+xml;base64,AAAA')).toBe(false)
  })
})

describe('readProfilePicture', () => {
  it('rejects unsupported file types and oversized files', async () => {
    await expect(readProfilePicture(new File(['x'], 'a.svg', { type: 'image/svg+xml' })))
      .rejects.toThrow(/JPG, PNG, WebP or GIF/)

    const large = new File(['x'], 'a.png', { type: 'image/png' })
    Object.defineProperty(large, 'size', { value: 9 * 1024 * 1024 })
    await expect(readProfilePicture(large)).rejects.toThrow(/8 MB/)
  })

  it('centre-crops and re-encodes a valid image without keeping the source open', async () => {
    const bitmap = { width: 400, height: 200, close: vi.fn() }
    vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue(bitmap))
    const drawImage = vi.fn()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D)
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(DATA_URL)

    const result = await readProfilePicture(new File(['image'], 'a.png', { type: 'image/png' }))

    expect(result).toBe(DATA_URL)
    expect(drawImage).toHaveBeenCalledWith(bitmap, 100, 0, 200, 200, 0, 0, 192, 192)
    expect(bitmap.close).toHaveBeenCalledOnce()
  })
})

describe('device-local avatar overlay', () => {
  it('stores, reads and clears only validated pictures', () => {
    setLocalAvatar('p_you', DATA_URL)
    expect(getLocalAvatar('p_you')).toBe(DATA_URL)

    setLocalAvatar('p_you', 'javascript:alert(1)')
    expect(getLocalAvatar('p_you')).toBeUndefined()

    setLocalAvatar('p_you', DATA_URL)
    setLocalAvatar('p_you', '')
    expect(getLocalAvatar('p_you')).toBeUndefined()
  })
})
