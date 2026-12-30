// Browser-side image conversion. Pure sizing helpers first (unit-tested), canvas work below.

export type ImageFormat = 'image/jpeg' | 'image/png' | 'image/webp'
export type FormatChoice = 'keep' | ImageFormat

const EXT: Record<ImageFormat, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }

/** "keep" stays with the source format when a canvas can write it, else PNG (GIF, SVG, AVIF…). */
export function targetFormat(choice: FormatChoice, sourceType: string): ImageFormat {
  if (choice !== 'keep') return choice
  return sourceType in EXT ? (sourceType as ImageFormat) : 'image/png'
}

/** Fit inside maxSide × maxSide, never enlarging. 0 = original size. */
export function fitWithin(w: number, h: number, maxSide: number): { w: number; h: number } {
  const longest = Math.max(w, h)
  if (maxSide <= 0 || longest <= maxSide) return { w, h }
  const k = maxSide / longest
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) }
}

export function outputName(name: string, format: ImageFormat): string {
  return `${name.replace(/\.[^.]+$/, '') || 'image'}.${EXT[format]}`
}

/** a.jpg, a.jpg → a.jpg, a-2.jpg (a ZIP can't hold two files with one name). */
export function uniqueNames(names: string[]): string[] {
  const used = new Set<string>()
  return names.map((name) => {
    let candidate = name
    for (let n = 2; used.has(candidate); n++) candidate = name.replace(/(\.[^.]+)?$/, `-${n}$1`)
    used.add(candidate)
    return candidate
  })
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  return bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(2)} MB`
}

/** Largest box of the given width ÷ height ratio cut from the middle. ratio 0 = keep everything. */
export function cropRect(w: number, h: number, ratio: number): { x: number; y: number; w: number; h: number } {
  if (!(ratio > 0) || !Number.isFinite(ratio)) return { x: 0, y: 0, w, h }
  const cw = Math.max(1, Math.min(w, Math.round(h * ratio)))
  const ch = Math.max(1, Math.min(h, Math.round(w / ratio)))
  return { x: Math.floor((w - cw) / 2), y: Math.floor((h - ch) / 2), w: cw, h: ch }
}

export type Turn = 0 | 90 | 180 | 270

/** Size after turning: a quarter turn swaps the sides. */
export const turned = (w: number, h: number, turn: Turn): { w: number; h: number } => (turn % 180 === 0 ? { w, h } : { w: h, h: w })

export interface Encoded { blob: Blob; scale: number; quality: number }
const MIN_QUALITY = 0.35
const ROUNDS = 8

/**
 * The best-looking encoding that weighs at most `maxBytes`: quality is lowered first, down to a floor below
 * which pictures fall apart, and only then is the picture made smaller. `encode(scale, quality)` does the
 * real work; a format without quality settings (PNG) can only be shrunk.
 * Gives the smallest result found when the limit cannot be met.
 */
export async function fitBytes(encode: (scale: number, quality: number) => Promise<Blob>, maxBytes: number, quality: number, lossy: boolean): Promise<Encoded> {
  const first = await encode(1, quality)
  let best: Encoded = { blob: first, scale: 1, quality }
  if (!(maxBytes > 0) || first.size <= maxBytes) return best
  const squeeze = lossy && quality > MIN_QUALITY
  let scale = 1
  for (let round = 0; round < ROUNDS; round++) {
    // The lightest this size can get: the quality floor, or for PNG the picture as it is.
    const quality0 = squeeze ? MIN_QUALITY : quality
    const blob = round === 0 && !squeeze ? first : await encode(scale, quality0)
    if (blob.size <= maxBytes) {
      let fit: Encoded = { blob, scale, quality: quality0 }
      // Somewhere between the floor and the asked quality lies the best one that still fits.
      let [lo, hi] = [quality0, quality]
      for (let step = 0; squeeze && step < 5; step++) {
        const mid = (lo + hi) / 2
        const tried = await encode(scale, mid)
        if (tried.size <= maxBytes) { fit = { blob: tried, scale, quality: mid }; lo = mid } else hi = mid
      }
      return fit
    }
    if (blob.size < best.blob.size) best = { blob, scale, quality: quality0 }
    // Bytes grow roughly with the number of pixels, so aim a little under the limit.
    scale *= Math.min(0.9, Math.sqrt(maxBytes / blob.size) * 0.95)
  }
  return best
}

export interface ProcessOptions {
  format: FormatChoice
  quality: number
  maxSide: number
  /** Width ÷ height to cut from the middle; 0 keeps the whole picture. */
  ratio?: number
  turn?: Turn
  /** Heaviest file allowed, in bytes; 0 = no limit. */
  maxBytes?: number
  /** Always re-encode, so location and camera details in the file are gone. */
  strip?: boolean
}
export interface ProcessedImage { blob: Blob; name: string; w: number; h: number; sourceW: number; sourceH: number; keptOriginal: boolean; overLimit: boolean }

export async function processImage(file: File, { format, quality, maxSide, ratio = 0, turn = 0, maxBytes = 0, strip = false }: ProcessOptions): Promise<ProcessedImage> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode().catch(() => { throw new Error('Không đọc được ảnh này') })
    const sourceW = img.naturalWidth
    const sourceH = img.naturalHeight
    if (!sourceW || !sourceH) throw new Error('Ảnh không có kích thước')
    const whole = turned(sourceW, sourceH, turn)
    const crop = cropRect(whole.w, whole.h, ratio)
    const full = fitWithin(crop.w, crop.h, maxSide)
    const wanted = targetFormat(format, file.type)
    let type = wanted
    let size = full

    const encode = async (scale: number, q: number): Promise<Blob> => {
      const w = Math.max(1, Math.round(full.w * scale))
      const h = Math.max(1, Math.round(full.h * scale))
      size = { w, h }
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Trình duyệt không xử lý được ảnh này')
      if (type === 'image/jpeg') {
        // JPEG has no transparency; without this, see-through areas turn black.
        ctx.fillStyle = '#FFFFFF'
        ctx.fillRect(0, 0, w, h)
      }
      ctx.imageSmoothingQuality = 'high'
      // Read from the end: turn the picture about its middle, slide the cut to the corner, scale to the output.
      ctx.scale(w / crop.w, h / crop.h)
      ctx.translate(-crop.x, -crop.y)
      ctx.translate(whole.w / 2, whole.h / 2)
      ctx.rotate((turn * Math.PI) / 180)
      ctx.drawImage(img, -sourceW / 2, -sourceH / 2)
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, type, q))
      canvas.width = canvas.height = 0 // iOS keeps canvas memory until the size is zeroed
      if (!blob) throw new Error('Ảnh quá lớn với trình duyệt này, hãy giảm kích thước')
      return blob
    }

    // PNG cannot trade quality for size, so a PNG that is still too heavy once re-encoded becomes a JPEG.
    // One that already fits stays a PNG: sharper, and often lighter than the JPEG would be.
    if (maxBytes > 0 && wanted === 'image/png' && format === 'keep' && (await encode(1, quality)).size > maxBytes) type = 'image/jpeg'
    const out = await fitBytes(encode, maxBytes, quality, type !== 'image/png')
    // The last encode is not always the one kept: work the size out again from the scale that won.
    size = { w: Math.max(1, Math.round(full.w * out.scale)), h: Math.max(1, Math.round(full.h * out.scale)) }
    // Browsers that can't write a format (WebP on old Safari) silently return PNG.
    const actual = (out.blob.type in EXT ? out.blob.type : type) as ImageFormat
    // Same picture, same format, yet bigger: re-encoding only lost quality — hand back the original.
    const untouched = turn === 0 && crop.w === sourceW && crop.h === sourceH && size.w === sourceW && !strip
    const keptOriginal = untouched && actual === file.type && out.blob.size >= file.size && (maxBytes <= 0 || file.size <= maxBytes)
    const blob = keptOriginal ? file : out.blob
    return { blob, name: outputName(file.name, actual), w: size.w, h: size.h, sourceW, sourceH, keptOriginal, overLimit: maxBytes > 0 && blob.size > maxBytes }
  } finally {
    URL.revokeObjectURL(url)
  }
}
