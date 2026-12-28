// Finds a QR code in a picture. The decoder is loaded on first use: most visits only make codes.
const loadDecoder = () => import('jsqr').then((m) => m.default)

type Source = CanvasImageSource & { width: number; height: number }

function pixels(source: CanvasImageSource, w: number, h: number, longest: number): ImageData | null {
  const scale = Math.min(1, longest / Math.max(w, h))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w * scale))
  canvas.height = Math.max(1, Math.round(h * scale))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.fillStyle = '#fff' // a transparent PNG would otherwise be black on black
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
  return ctx.getImageData(0, 0, canvas.width, canvas.height)
}

/** Text of the QR code in an image file; null when there is none. Throws when the file isn't a readable image. */
export async function scanImage(file: Blob): Promise<string | null> {
  const [decode, bitmap] = await Promise.all([loadDecoder(), createImageBitmap(file)])
  try {
    const { width, height } = bitmap as Source
    // Big photos hide small codes when shrunk, and noise hides big ones when not: try a few sizes.
    for (const longest of [1000, 1800, 500]) {
      const img = pixels(bitmap, width, height, longest)
      const found = img && decode(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' })
      if (found?.data) return found.data
      if (longest === 1000 && Math.max(width, height) <= 500) break
    }
    return null
  } finally {
    bitmap.close()
  }
}

/** Reads codes from a playing video until stopped. */
export function scanVideo(video: HTMLVideoElement, onFound: (text: string) => void): () => void {
  let stopped = false
  let timer: ReturnType<typeof setTimeout>
  void loadDecoder().then((decode) => {
    const tick = () => {
      if (stopped) return
      if (video.readyState >= 2 && video.videoWidth) {
        const img = pixels(video, video.videoWidth, video.videoHeight, 720)
        const found = img && decode(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' })
        if (found?.data) return onFound(found.data)
      }
      timer = setTimeout(tick, 120)
    }
    tick()
  })
  return () => { stopped = true; clearTimeout(timer) }
}
