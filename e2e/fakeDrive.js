// A fake Google for the browser checks (the server reaches it through
// GOOGLE_DRIVE_TEST_API, as in server/test/driveBrowse.test.js): the folder
// «English LMS» with a subfolder and a real, readable PDF — three pages of
// text, a table of contents, and 3 MB of filler so that pdf.js has to read
// it in ranges. GET /_ranges tells a test which Range headers came in.
import http from 'node:http'

// A PDF with `pages` pages saying "Page N", an outline («Unit 1» → page 1,
// «Unit 2» → the last page) and an unused stream of `padding` bytes.
export function makeReadablePdf(pages = 3, padding = 3 * 1024 * 1024) {
  const pageIds = Array.from({ length: pages }, (_, i) => 7 + i * 2)
  const objects = {
    1: '<< /Type /Catalog /Pages 2 0 R /Outlines 4 0 R /PageMode /UseOutlines >>',
    2: `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages} >>`,
    3: '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    4: '<< /Type /Outlines /First 5 0 R /Last 6 0 R /Count 2 >>',
    5: `<< /Title (Unit 1) /Parent 4 0 R /Next 6 0 R /Dest [${pageIds[0]} 0 R /Fit] >>`,
    6: `<< /Title (Unit 2) /Parent 4 0 R /Prev 5 0 R /Dest [${pageIds[pages - 1]} 0 R /Fit] >>`
  }
  pageIds.forEach((id, i) => {
    const text = `BT /F1 32 Tf 60 720 Td (Page ${i + 1}) Tj ET\nBT /F1 14 Tf 60 680 Td (The quick brown fox jumps over the lazy dog.) Tj ET`
    objects[id] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${id + 1} 0 R >>`
    objects[id + 1] = `<< /Length ${text.length} >>\nstream\n${text}\nendstream`
  })
  const filler = 7 + pages * 2
  objects[filler] = `<< /Length ${padding} >>\nstream\n${'x'.repeat(padding)}\nendstream`

  const count = filler
  let body = '%PDF-1.4\n'
  const offsets = []
  for (let id = 1; id <= count; id++) {
    offsets[id] = body.length
    body += `${id} 0 obj\n${objects[id]}\nendobj\n`
  }
  const xref = body.length
  body += `xref\n0 ${count + 1}\n0000000000 65535 f \n`
  for (let id = 1; id <= count; id++) body += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`
  body += `trailer\n<< /Size ${count + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(body, 'latin1')
}

const FOLDER = 'application/vnd.google-apps.folder'

export function startFakeDrive() {
  const book = makeReadablePdf()
  const files = {
    root: { id: 'root', name: 'English LMS', mimeType: FOLDER, parents: ['myDrive'] },
    units: { id: 'units', name: 'Units', mimeType: FOLDER, parents: ['root'] },
    readerBook: { id: 'readerBook', name: 'Reader book.pdf', mimeType: 'application/pdf', size: String(book.length), parents: ['root'] },
    unitBook: { id: 'unitBook', name: 'Unit book.pdf', mimeType: 'application/pdf', size: String(book.length), parents: ['units'] }
  }
  const ranges = []
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x')
    const send = (body, status = 200) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)) }
    if (url.pathname === '/_ranges') return send(ranges)
    if (url.pathname === '/token') return send({ access_token: 'at', expires_in: 3600, scope: 'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.readonly' })
    const m = /^\/drive\/v3\/files(?:\/([^/]+))?$/.exec(url.pathname)
    if (!m) return send({ error: 'nope' }, 404)
    if (!m[1]) {
      const parent = /'([^']+)' in parents/.exec(url.searchParams.get('q') ?? '')?.[1]
      if (parent) return send({ files: Object.values(files).filter((f) => f.parents[0] === parent) })
      return send({ files: Object.values(files) })
    }
    const file = files[decodeURIComponent(m[1])]
    if (!file) return send({ error: 'notFound' }, 404)
    if (url.searchParams.get('alt') !== 'media') return send(file)
    const range = /bytes=(\d+)-(\d+)/.exec(req.headers.range ?? '')
    ranges.push(req.headers.range ?? null)
    if (range) {
      const from = Number(range[1])
      const to = Math.min(Number(range[2]), book.length - 1)
      res.writeHead(206, { 'content-type': 'application/pdf', 'content-length': to - from + 1, 'content-range': `bytes ${from}-${to}/${book.length}` })
      return res.end(book.subarray(from, to + 1))
    }
    res.writeHead(200, { 'content-type': 'application/pdf', 'content-length': book.length })
    res.end(book)
  })
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({
      url: `http://127.0.0.1:${server.address().port}`,
      bytes: book.length,
      stop: () => new Promise((done) => { server.closeAllConnections?.(); server.close(() => done()) })
    }))
  })
}
