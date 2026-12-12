// Copies pdf.js's helper files next to the app (public/pdfjs/), for the PDF
// reader (utils/pdf.js): the image decoders of scanned books (JBIG2, JPEG 2000)
// are wasm since pdf.js 5 and are fetched by name from one folder, and so are
// the character maps and the standard fonts. Without them a scanned page draws
// blank. Same reasoning as copy-tesseract.js: never from a CDN.
import { cpSync, mkdirSync } from 'fs'

const from = new URL('../node_modules/pdfjs-dist/', import.meta.url).pathname
const to = new URL('../public/pdfjs/', import.meta.url).pathname

mkdirSync(to, { recursive: true })
for (const dir of ['wasm', 'cmaps', 'standard_fonts', 'iccs']) {
  cpSync(`${from}${dir}`, `${to}${dir}`, { recursive: true })
}
