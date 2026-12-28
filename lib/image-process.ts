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

export interface ProcessOptions { format: FormatChoice; quality: number; maxSide: number }
export interface ProcessedImage { blob: Blob; name: string; w: number; h: number; sourceW: number; sourceH: number; keptOriginal: boolean }

export async function processImage(file: File, { format, quality, maxSide }: ProcessOptions): Promise<ProcessedImage> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode().catch(() => { throw new Error('Không đọc được ảnh này') })
    const sourceW = img.naturalWidth
    const sourceH = img.naturalHeight
    if (!sourceW || !sourceH) throw new Error('Ảnh không có kích thước')
    const { w, h } = fitWithin(sourceW, sourceH, maxSide)
    const type = targetFormat(format, file.type)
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
    ctx.drawImage(img, 0, 0, w, h)
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, type, quality))
    canvas.width = canvas.height = 0 // iOS keeps canvas memory until the size is zeroed
    if (!blob) throw new Error('Ảnh quá lớn với trình duyệt này, hãy giảm kích thước')
    // Browsers that can't write a format (WebP on old Safari) silently return PNG.
    const actual = (blob.type in EXT ? blob.type : type) as ImageFormat
    // Same format and size, yet bigger: re-encoding only lost quality — hand back the original.
    const keptOriginal = actual === file.type && w === sourceW && blob.size >= file.size
    return { blob: keptOriginal ? file : blob, name: outputName(file.name, actual), w, h, sourceW, sourceH, keptOriginal }
  } finally {
    URL.revokeObjectURL(url)
  }
}
