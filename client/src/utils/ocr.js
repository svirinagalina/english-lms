// OCR for images pasted onto the board (screenshots, photos of a page), so
// the same hover-dictionary / "add to vocabulary" flow as a text element can
// work on a word that only exists as pixels. Runs fully client-side via
// Tesseract.js, self-hosted under public/tesseract (no CDN, no per-lookup
// cost) — see scripts/copy-tesseract.js.
import { createWorker } from 'tesseract.js'
import { lightTextImage } from './lightText'

let workerPromise = null
function getWorker() {
  if (!workerPromise) {
    workerPromise = createWorker('eng', 1, {
      workerPath: '/tesseract/worker.min.js',
      corePath: '/tesseract/core/',
      langPath: '/tesseract/lang-data/'
    })
  }
  return workerPromise
}

// Low-confidence words are mostly background noise (icons, photos) rather
// than a bad read of real text, so they're dropped rather than shown wrong.
const MIN_CONFIDENCE = 45

// src -> [{ text, x0, y0, x1, y1 }] in the image's own natural pixel
// coordinates, once recognition finishes. One recognition per image, ever,
// however many times (and however many boards) it's hovered or clicked.
const resolved = new Map()
const inFlight = new Map()

const wordsOf = (data, scale = 1) => (data.words ?? [])
  .filter((w) => w.text?.trim() && w.confidence >= MIN_CONFIDENCE)
  .map((w) => ({ text: w.text, x0: w.bbox.x0 / scale, y0: w.bbox.y0 / scale, x1: w.bbox.x1 / scale, y1: w.bbox.y1 / scale }))

const overlaps = (a, b) => Math.min(a.x1, b.x1) > Math.max(a.x0, b.x0) && Math.min(a.y1, b.y1) > Math.max(a.y0, b.y0)

// The second pass works on a copy of the image; past this many pixels the
// copy is scaled down (boxes scaled back up), so a huge photo can't stall it.
const MAX_LIGHT_PIXELS = 8_000_000

// The image as a canvas where only light lettering is dark (lightText.js),
// Throws when the picture can't be read back (a cross-origin one taints the
// canvas); the first pass's words then stand alone.
async function lightTextCanvas(src) {
  const image = new Image()
  image.src = src
  await image.decode()
  const scale = Math.min(1, Math.sqrt(MAX_LIGHT_PIXELS / (image.naturalWidth * image.naturalHeight)))
  const width = Math.max(1, Math.round(image.naturalWidth * scale))
  const height = Math.max(1, Math.round(image.naturalHeight * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(image, 0, 0, width, height)
  const pixels = ctx.getImageData(0, 0, width, height)
  pixels.data.set(lightTextImage(pixels.data, width, height))
  ctx.putImageData(pixels, 0, 0)
  return { canvas, scale }
}

// Two passes. The image as it is reads dark text; then a copy where light
// text is made dark reads white words on coloured cards, banners and
// buttons, which the first pass loses (see lightText.js). A word from the
// second pass is added only where the first found nothing, so the first
// pass's reading of ordinary text is never replaced. The first pass's
// words are usable as soon as it's done.
function recognize(src) {
  if (!inFlight.has(src)) {
    inFlight.set(src, getWorker()
      .then(async (worker) => {
        const words = wordsOf((await worker.recognize(src)).data)
        resolved.set(src, words)
        try {
          const { canvas, scale } = await lightTextCanvas(src)
          const light = wordsOf((await worker.recognize(canvas)).data, scale)
          const all = [...words, ...light.filter((w) => !words.some((d) => overlaps(d, w)))]
          resolved.set(src, all)
          return all
        } catch {
          return words
        }
      })
      .catch((err) => { inFlight.delete(src); throw err }))
  }
  return inFlight.get(src)
}

// Synchronous read: the words if recognition has already finished, else
// null — and, the first time a src is asked about, starts recognizing it.
export function ocrWords(src) {
  if (resolved.has(src)) return resolved.get(src)
  recognize(src).catch(() => {})
  return null
}

// The same picture under a second address (a pasted one, once its file is
// saved): what was recognized, or is being recognized, counts for both.
export function sameImage(from, to) {
  if (resolved.has(from)) resolved.set(to, resolved.get(from))
  const running = inFlight.get(from)
  if (!running || inFlight.has(to)) return
  inFlight.set(to, running)
  running.then((words) => resolved.set(to, words), () => inFlight.delete(to))
}

// Resolves once recognition for this src finishes (immediately if it
// already has). Used to re-run a hover check for a pointer that hasn't
// moved since OCR started, since nothing else would trigger that recheck.
export function whenOcrReady(src) {
  return recognize(src)
}
