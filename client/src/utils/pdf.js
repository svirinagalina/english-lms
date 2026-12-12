// PDF pages as pictures, rendered in the browser with pdf.js. A textbook is
// opened once per session and its pages drawn on demand.
// The legacy build: the plain one needs this year's browsers (Math.sumPrecise,
// Map.getOrInsertComputed) and simply fails on an older iPad or Chrome.
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'

// pdf.js is half a megabyte: it loads the first time a textbook is touched.
let libPromise = null
export function pdfLib() {
  if (!libPromise) {
    libPromise = import('pdfjs-dist/legacy/build/pdf.mjs').then((pdfjs) => { pdfjs.GlobalWorkerOptions.workerSrc = workerUrl; return pdfjs })
  }
  return libPromise
}
const lib = pdfLib

// Decoders of scanned pages (JBIG2, JPEG 2000), character maps and the
// standard fonts, copied into public/pdfjs by scripts/copy-pdfjs.js. Without
// them a scanned book's pages come out blank.
const ASSETS = {
  wasmUrl: '/pdfjs/wasm/',
  cMapUrl: '/pdfjs/cmaps/',
  cMapPacked: true,
  standardFontDataUrl: '/pdfjs/standard_fonts/',
  iccUrl: '/pdfjs/iccs/'
}

const open = new Map() // url → Promise<PDFDocumentProxy>

export function openPdf(url) {
  if (!open.has(url)) {
    open.set(url, lib().then((pdfjs) => pdfjs.getDocument({ url, withCredentials: true, ...ASSETS }).promise).catch((err) => { open.delete(url); throw err }))
  }
  return open.get(url)
}

// A book opened to be read (pages/PdfReader.jsx): only the parts the pages on
// screen need are fetched, 1 MiB at a time (the server answers Range — from
// the disk for a textbook, from Google Drive for a Drive file), never the
// whole file up front. Returns pdf.js's loading task: `.promise` is the
// document, `.destroy()` lets it all go when the reader closes.
export async function openPdfForReading(url, onProgress) {
  const pdfjs = await lib()
  const task = pdfjs.getDocument({
    url,
    withCredentials: true,
    rangeChunkSize: 1 << 20,
    disableAutoFetch: true,
    disableStream: true,
    ...ASSETS
  })
  if (onProgress) task.onProgress = onProgress
  return task
}

// A file on this computer is read a bit at a time, never whole: a book can be
// hundreds of megabytes, too much to hold in memory on a tablet.
async function pagesInFile(file) {
  const pdfjs = await lib()
  const start = new Uint8Array(await file.slice(0, 65536).arrayBuffer())
  const reader = new pdfjs.PDFDataRangeTransport(file.size, start)
  reader.requestDataRange = (begin, end) => {
    file.slice(begin, end).arrayBuffer().then((bytes) => reader.onDataRange(begin, new Uint8Array(bytes)))
  }
  const task = pdfjs.getDocument({ range: reader, disableAutoFetch: true, disableStream: true })
  // The count is a nicety: it must never hold the upload back.
  const tooSlow = new Promise((_, reject) => { setTimeout(() => reject(new Error('The PDF took too long to read')), 15_000) })
  try {
    return (await Promise.race([task.promise, tooSlow])).numPages
  } finally {
    task.destroy()
  }
}

export async function pdfPageCount(source) {
  if (source instanceof Blob) return pagesInFile(source)
  return (await openPdf(source)).numPages
}

// A page as a JPEG data URL, `width` pixels wide (a board page at ~1400 px
// stays readable when zoomed in; thumbnails at ~160).
export async function renderPdfPage(url, pageNumber, width = 1400, quality = 0.85) {
  const doc = await openPdf(url)
  const page = await doc.getPage(pageNumber)
  const base = page.getViewport({ scale: 1 })
  const viewport = page.getViewport({ scale: width / base.width })
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(viewport.width)
  canvas.height = Math.round(viewport.height)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  await page.render({ canvasContext: ctx, viewport }).promise
  return canvas.toDataURL('image/jpeg', quality)
}
