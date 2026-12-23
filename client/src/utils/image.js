// Pictures on their way to the server. A pasted screenshot is a heavy PNG
// (about 1 MB), and through the relay some uploads took 10–40 s (Galina,
// 2026-12-23) — and every student then downloads the same file. So a picture
// is redrawn at most 2400 px on its long side and packed as WebP, which keeps
// print crisp at a fraction of the size; Safari cannot write WebP, there it
// is PNG while that stays small, else JPEG. A selection dragged out of Preview
// arrives as TIFF, which Chrome can't even show: decoded here. A GIF is kept
// as is so it still moves. The server takes PNG/JPEG/GIF/WebP up to 5 MB.
const MAX_SIDE = 2400
const MAX_UPLOAD = 3.5 * 1024 * 1024
const SMALL_PNG = 400 * 1024
const KEPT_AS_IS = new Set(['image/png', 'image/jpeg', 'image/webp'])

export const isImageFile = (file) => Boolean(file) && (file.type.startsWith('image/') || (!file.type && /\.(png|jpe?g|gif|webp|tiff?)$/i.test(file.name)))

const loadImage = (src) => new Promise((resolve, reject) => {
  const image = new Image()
  image.onload = () => resolve(image)
  image.onerror = reject
  image.src = src
})

const toBlob = (canvas, type, quality) => new Promise((resolve) => canvas.toBlob(resolve, type, quality))

async function decodeTiff(file) {
  const UTIF = (await import('utif')).default
  const buffer = await file.arrayBuffer()
  const pages = UTIF.decode(buffer)
  UTIF.decodeImage(buffer, pages[0])
  const rgba = UTIF.toRGBA8(pages[0])
  const canvas = document.createElement('canvas')
  canvas.width = pages[0].width
  canvas.height = pages[0].height
  canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.length), canvas.width, canvas.height), 0, 0)
  return canvas
}

async function pack(canvas) {
  const webp = await toBlob(canvas, 'image/webp', 0.9)
  if (webp?.type === 'image/webp' && webp.size <= MAX_UPLOAD) return webp
  // Asked for WebP, Safari answers with a PNG.
  if (webp?.type === 'image/png' && webp.size <= SMALL_PNG) return webp
  // JPEG has no transparency: put the picture on white first.
  const flat = document.createElement('canvas')
  flat.width = canvas.width
  flat.height = canvas.height
  const ctx = flat.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, flat.width, flat.height)
  ctx.drawImage(canvas, 0, 0)
  let jpeg = null
  for (const quality of [0.9, 0.8, 0.65, 0.5]) {
    jpeg = await toBlob(flat, 'image/jpeg', quality)
    if (jpeg && jpeg.size <= MAX_UPLOAD) break
  }
  if (!jpeg) throw new Error('unreadable')
  return jpeg
}

// → { blob, size: { w, h } }; throws when the file is not a readable picture.
export async function prepareImage(file) {
  let source
  const url = URL.createObjectURL(file)
  try { source = await loadImage(url) } catch {
    if (!/tiff?$/i.test(file.type) && !/\.tiff?$/i.test(file.name ?? '')) throw new Error('unreadable')
    source = await decodeTiff(file)
  } finally { URL.revokeObjectURL(url) }

  const w0 = source.naturalWidth ?? source.width
  const h0 = source.naturalHeight ?? source.height
  if (file.type === 'image/gif' && file.size <= MAX_UPLOAD) return { blob: file, size: { w: w0, h: h0 } }

  const scale = Math.min(1, MAX_SIDE / Math.max(w0, h0))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w0 * scale))
  canvas.height = Math.max(1, Math.round(h0 * scale))
  canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height)
  const packed = await pack(canvas)
  // Already light (a photo from a messenger, a tiny drawing): not redrawn.
  const blob = scale === 1 && KEPT_AS_IS.has(file.type) && file.size <= packed.size ? file : packed
  return { blob, size: { w: canvas.width, h: canvas.height } }
}
