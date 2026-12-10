/** Client-side profile picture handling. No upload, network call or dependency. */

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const MAX_FILE_BYTES = 8 * 1024 * 1024
const OUTPUT_SIZE = 192
const OUTPUT_QUALITY = 0.82
const DATA_URL = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/

/** Only locally produced, base64-encoded raster images are accepted. */
export function isProfilePictureSource(value: unknown): value is string {
  return typeof value === 'string' && DATA_URL.test(value)
}

interface LoadedImage {
  source: CanvasImageSource
  width: number
  height: number
  release: () => void
}

async function loadImage(file: File): Promise<LoadedImage> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file)
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      release: () => bitmap.close(),
    }
  }

  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      release: () => URL.revokeObjectURL(url),
    }
  } catch (error) {
    URL.revokeObjectURL(url)
    throw error
  }
}

/**
 * Validates a picked image and returns a centre-cropped JPEG data URL.
 * Re-encoding strips metadata and keeps the result small enough to persist.
 */
export async function readProfilePicture(file: File): Promise<string> {
  if (!ALLOWED_TYPES.includes(file.type)) {
    throw new Error('Choose a JPG, PNG, WebP or GIF image.')
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('Choose an image smaller than 8 MB.')
  }

  let image: LoadedImage
  try {
    image = await loadImage(file)
  } catch {
    // Native decoders emit raw DOMException text; keep the UI error consistent.
    throw new Error('That image could not be read. Choose a different file.')
  }
  try {
    if (!image.width || !image.height) throw new Error('That image could not be read.')

    const canvas = document.createElement('canvas')
    canvas.width = OUTPUT_SIZE
    canvas.height = OUTPUT_SIZE
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Image processing is not available in this browser.')

    const side = Math.min(image.width, image.height)
    context.drawImage(
      image.source,
      (image.width - side) / 2,
      (image.height - side) / 2,
      side,
      side,
      0,
      0,
      OUTPUT_SIZE,
      OUTPUT_SIZE,
    )
    return canvas.toDataURL('image/jpeg', OUTPUT_QUALITY)
  } finally {
    image.release()
  }
}
