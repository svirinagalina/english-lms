import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { api } from '../api'
import { openPdfForReading, pdfLib } from '../utils/pdf'
import { isHandheld } from '../utils/device'
import '../styles/reader.css'

// A PDF read on the platform, in the same tab, with a way back (2026-12-12,
// Galina: «когда я открываю файл через google drive он открывал в той же
// вкладке… рендерил в удобном для чтения и браузинга формате, как в bookclub»).
// Like the book club's reader: one column at a comfortable width, the name on
// top, page by page — but drawn by pdf.js, so it is the same on a phone (an
// iPhone shows only the first page of a PDF in a frame, Android none at all).
// Only the pages near the screen are drawn and fetched (Range, 1 MiB pieces),
// so a 500-page textbook opens as fast as a short one. Text can be selected.

// The Google Drive panel's «Open PDF» (staff of the Drive's school only: the
// server's /api/drive/files/:id decides).
export function DriveReader() {
  const { id } = useParams()
  const { state } = useLocation()
  return <PdfReader key={id} src={api.driveFileUrl(id)} name={state?.name} placeKey={`drive:${id}`} from="Google Drive" />
}

// The Textbooks panel's «Open PDF» (2026-12-14, Galina: «переключи Textbooks
// на ту же читалку»). The book's uploader and the school's admins only: the
// server's /api/textbooks/:id/file decides. Opened by its address, without
// the panel's name, the title comes from the list of books.
export function TextbookReader() {
  const { id } = useParams()
  const { state } = useLocation()
  const [listed, setListed] = useState(null)
  useEffect(() => {
    if (state?.name) return undefined
    let gone = false
    api.textbooks()
      .then(({ textbooks }) => { if (!gone) setListed(textbooks.find((book) => book.id === id)?.title ?? null) })
      .catch(() => {})
    return () => { gone = true }
  }, [id, state?.name])
  return <PdfReader key={id} src={api.textbookFileUrl(id)} name={state?.name ?? listed} placeKey={`textbook:${id}`} from="The platform" />
}

const READING_WIDTH = 920 // px, the column at 100 %
const ZOOMS = [0.5, 0.67, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3]
const PLACES = 'lms-reader-places' // localStorage: where each book was left

function readPlace(key) {
  try { return JSON.parse(localStorage.getItem(PLACES) || '{}')[key] ?? {} } catch { return {} }
}
function savePlace(key, place) {
  try {
    const all = JSON.parse(localStorage.getItem(PLACES) || '{}')
    all[key] = { ...place, at: Date.now() }
    // The 40 most recent books are enough.
    const keep = Object.entries(all).sort((a, b) => (b[1].at ?? 0) - (a[1].at ?? 0)).slice(0, 40)
    localStorage.setItem(PLACES, JSON.stringify(Object.fromEntries(keep)))
  } catch { /* private mode: the place is just not kept */ }
}

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))

function reason(err, from) {
  if (err?.status === 404) return 'The file is not there any more — it may have been moved or deleted.'
  if (err?.status === 502 || err?.status === 503 || err?.status === 504) return `${from} did not answer. Try again in a minute.`
  if (err?.status === 401 || err?.status === 403) return 'You have no access to this file.'
  if (err?.name === 'InvalidPDFException') return 'This file is not a readable PDF.'
  if (err?.name === 'PasswordException') return 'This PDF is protected with a password.'
  return 'The PDF could not be opened. Check the connection and try again.'
}

export default function PdfReader({ src, name, placeKey, from = 'The server' }) {
  const navigate = useNavigate()
  const location = useLocation()
  const saved = useMemo(() => readPlace(placeKey), [placeKey])
  const [attempt, setAttempt] = useState(0)
  const [doc, setDoc] = useState(null)
  const [error, setError] = useState(null)
  // The name it was opened with; else the PDF's own title.
  const [ownTitle, setOwnTitle] = useState('')
  const title = name || ownTitle
  const [sizes, setSizes] = useState(null) // per page at scale 1: { w, h }
  const [zoom, setZoom] = useState(() => (ZOOMS.includes(saved.zoom) ? saved.zoom : 1))
  const [page, setPage] = useState(1)
  const [typed, setTyped] = useState(null) // the page box while being edited
  const [near, setNear] = useState(() => new Set())
  const [outline, setOutline] = useState(null)
  const [contents, setContents] = useState(false)
  const [width, setWidth] = useState(() => document.documentElement.clientWidth)
  const barRef = useRef(null)
  const pagesRef = useRef([])
  const anchorRef = useRef(null)
  const restoredRef = useRef(false)

  // Back to where the reader was opened from (the Drive folder, the book's
  // row in Textbooks); straight
  // to the home page when the reader was opened by its address.
  const back = useCallback(() => {
    if (location.key !== 'default') navigate(-1)
    else navigate('/')
  }, [location.key, navigate])

  useLayoutEffect(() => { window.scrollTo(0, 0) }, [])

  useEffect(() => {
    const before = document.title
    if (title) document.title = title
    return () => { document.title = before }
  }, [title])

  useEffect(() => {
    let task = null
    let gone = false
    setDoc(null)
    setError(null)
    openPdfForReading(src)
      .then(async (t) => {
        task = t
        if (gone) { t.destroy(); return }
        const pdf = await t.promise
        const first = await pdf.getPage(1)
        if (gone) return
        const base = first.getViewport({ scale: 1 })
        setSizes(Array.from({ length: pdf.numPages }, () => ({ w: base.width, h: base.height })))
        restoredRef.current = false
        setDoc(pdf)
        pdf.getOutline().then((items) => { if (!gone) setOutline(items?.length ? items : null) }).catch(() => {})
        pdf.getMetadata().then(({ info }) => { if (!gone && info?.Title) setOwnTitle(info.Title) }).catch(() => {})
      })
      .catch((err) => { if (!gone) { console.warn('PDF did not open', err); setError(err ?? {}) } })
    return () => { gone = true; task?.destroy() }
  }, [src, attempt])

  const numPages = sizes?.length ?? 0
  const narrow = width <= 720
  const fit = Math.max(200, Math.min(READING_WIDTH, width - (narrow ? 12 : 48)))
  const scale = sizes ? (fit * zoom) / sizes[0].w : 1

  const barHeight = () => (barRef.current?.offsetHeight ?? 0) + 8

  // The page a third of the way down the reading area is the current one.
  const pageAtLine = useCallback(() => {
    const els = pagesRef.current
    if (!els.length || !els[0]) return 1
    const line = barHeight() + (window.innerHeight - barHeight()) / 3
    let lo = 0
    let hi = els.length - 1
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if (els[mid] && els[mid].getBoundingClientRect().top <= line) lo = mid
      else hi = mid - 1
    }
    return lo + 1
  }, [])

  const goTo = useCallback((n) => {
    if (!numPages) return
    const i = clamp(Math.round(n) || 1, 1, numPages) - 1
    const el = pagesRef.current[i]
    if (!el) return
    window.scrollTo({ top: i === 0 ? 0 : el.getBoundingClientRect().top + window.scrollY - barHeight() })
    setPage(i + 1)
  }, [numPages])

  // Keep the same spot of the same page in view when the scale changes
  // (zoom, a turned phone, a resized window).
  const holdPlace = useCallback(() => {
    const i = pageAtLine() - 1
    const el = pagesRef.current[i]
    if (!el) return
    const r = el.getBoundingClientRect()
    anchorRef.current = { i, frac: (barHeight() - r.top) / r.height }
  }, [pageAtLine])
  useLayoutEffect(() => {
    const a = anchorRef.current
    anchorRef.current = null
    const el = a && pagesRef.current[a.i]
    if (!el) return
    const r = el.getBoundingClientRect()
    window.scrollTo({ top: window.scrollY + r.top + a.frac * r.height - barHeight() })
  }, [scale])

  useEffect(() => {
    const onResize = () => {
      const w = document.documentElement.clientWidth
      setWidth((old) => { if (old !== w) holdPlace(); return w })
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [holdPlace])

  const changeZoom = (z) => {
    if (z === zoom) return
    holdPlace()
    setZoom(z)
  }
  const zoomIn = () => changeZoom(ZOOMS.find((z) => z > zoom + 0.001) ?? zoom)
  const zoomOut = () => changeZoom([...ZOOMS].reverse().find((z) => z < zoom - 0.001) ?? zoom)

  // Open at the page where this book was left.
  useLayoutEffect(() => {
    if (!doc || restoredRef.current) return
    restoredRef.current = true
    if (saved.page > 1) goTo(saved.page)
  }, [doc, goTo, saved.page])

  // Where the book is left: written a moment after scrolling stops, and at
  // once when the reader closes (Back) or the tab goes away.
  const placeRef = useRef(null)
  useEffect(() => {
    if (!doc) return
    placeRef.current = { page, zoom }
    const t = setTimeout(() => savePlace(placeKey, { page, zoom }), 500)
    return () => clearTimeout(t)
  }, [doc, page, zoom, placeKey])
  useEffect(() => {
    const flush = () => { if (placeRef.current) savePlace(placeKey, placeRef.current) }
    window.addEventListener('pagehide', flush)
    return () => { window.removeEventListener('pagehide', flush); flush() }
  }, [placeKey])

  // Which pages are near the screen: only those are drawn.
  useEffect(() => {
    if (!doc) return
    const io = new IntersectionObserver((entries) => {
      setNear((prev) => {
        const next = new Set(prev)
        for (const e of entries) {
          const i = Number(e.target.dataset.index)
          if (e.isIntersecting) next.add(i)
          else next.delete(i)
        }
        return next
      })
    }, { rootMargin: '120% 0px 120% 0px' })
    for (const el of pagesRef.current) if (el) io.observe(el)
    return () => { io.disconnect(); setNear(new Set()) }
  }, [doc, numPages])

  useEffect(() => {
    if (!doc) return
    let raf = 0
    const onScroll = () => {
      if (raf) return
      raf = requestAnimationFrame(() => { raf = 0; setPage(pageAtLine()) })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    onScroll()
    return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf) }
  }, [doc, pageAtLine])

  useEffect(() => {
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === 'Escape' && contents) { setContents(false); return }
      if (e.target.closest?.('input, textarea, select, [contenteditable="true"]')) return
      const wide = document.documentElement.scrollWidth > document.documentElement.clientWidth + 1 ||
        (document.querySelector('.reader-pages')?.scrollWidth ?? 0) > (document.querySelector('.reader-pages')?.clientWidth ?? 0) + 1
      if (e.key === 'ArrowRight' && !wide) { e.preventDefault(); goTo(page + 1) }
      else if (e.key === 'ArrowLeft' && !wide) { e.preventDefault(); goTo(page - 1) }
      else if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomIn() }
      else if (e.key === '-') { e.preventDefault(); zoomOut() }
      else if (e.key === '0') { e.preventDefault(); changeZoom(1) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const onSize = useCallback((index, w, h) => {
    setSizes((old) => {
      if (!old || (Math.abs(old[index].w - w) < 0.5 && Math.abs(old[index].h - h) < 0.5)) return old
      const next = old.slice()
      next[index] = { w, h }
      return next
    })
  }, [])

  const submitPage = (e) => {
    e.preventDefault()
    if (typed !== null) goTo(Number(typed))
    setTyped(null)
    e.target.querySelector('input')?.blur()
  }

  return (
    <div className="reader">
      <header className="reader-bar" ref={barRef}>
        <button type="button" className="reader-back" onClick={back}>← Back</button>
        <div className="reader-title" title={title}>{title || 'PDF'}</div>
        {outline && <button type="button" className="reader-tool reader-contents-button" aria-expanded={contents} onClick={() => setContents(!contents)}>Contents</button>}
        {doc && (
          <div className="reader-controls">
            <button type="button" className="reader-tool" aria-label="Previous page" title="Previous page (←)" disabled={page <= 1} onClick={() => goTo(page - 1)}>‹</button>
            <form className="reader-page-no" onSubmit={submitPage}>
              <input
                inputMode="numeric"
                aria-label="Page"
                value={typed ?? String(page)}
                onFocus={(e) => { setTyped(String(page)); e.target.select() }}
                onChange={(e) => setTyped(e.target.value.replace(/\D/g, '').slice(0, 5))}
                onBlur={() => setTyped(null)}
              />
              <span>/ {numPages}</span>
            </form>
            <button type="button" className="reader-tool" aria-label="Next page" title="Next page (→)" disabled={page >= numPages} onClick={() => goTo(page + 1)}>›</button>
            <span className="reader-sep" aria-hidden="true" />
            <button type="button" className="reader-tool" aria-label="Zoom out" title="Zoom out (−)" disabled={zoom <= ZOOMS[0]} onClick={zoomOut}>−</button>
            <button type="button" className="reader-tool reader-zoom" title="Back to the reading width (0)" onClick={() => changeZoom(1)}>{Math.round(zoom * 100)}%</button>
            <button type="button" className="reader-tool" aria-label="Zoom in" title="Zoom in (+)" disabled={zoom >= ZOOMS[ZOOMS.length - 1]} onClick={zoomIn}>+</button>
          </div>
        )}
      </header>

      {error && (
        <div className="reader-message">
          <p>{reason(error, from)}</p>
          <div className="row-actions">
            <button type="button" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
            <button type="button" className="ghost" onClick={back}>Back</button>
          </div>
        </div>
      )}
      {!error && !doc && <div className="reader-message"><p className="muted">Opening the PDF…</p></div>}

      {doc && (
        <div className="reader-pages">
          <div className="reader-column">
            {sizes.map((size, i) => (
              <ReaderPage
                key={i}
                doc={doc}
                index={i}
                size={size}
                scale={scale}
                near={near.has(i)}
                onSize={onSize}
                setRef={(el) => { pagesRef.current[i] = el }}
              />
            ))}
          </div>
        </div>
      )}

      {contents && outline && (
        <Contents
          doc={doc}
          items={outline}
          onGo={(n) => { setContents(false); goTo(n) }}
          onClose={() => setContents(false)}
        />
      )}
    </div>
  )
}

// A phone has little memory for pictures: a page's canvas stays under ~6
// megapixels there (16 on a computer, Safari's limit for one canvas).
const MAX_PIXELS = isHandheld() ? 6_000_000 : 16_000_000
function pixelRatio(viewport) {
  const dpr = window.devicePixelRatio || 1
  return Math.max(0.5, Math.min(dpr, Math.sqrt(MAX_PIXELS / (viewport.width * viewport.height))))
}

function freeCanvas(box) {
  for (const canvas of box?.querySelectorAll('canvas') ?? []) { canvas.width = 0; canvas.height = 0 }
  box?.replaceChildren()
}

function ReaderPage({ doc, index, size, scale, near, onSize, setRef }) {
  const canvasBox = useRef(null)
  const textBox = useRef(null)
  const [state, setState] = useState('blank') // blank | drawn | failed

  useEffect(() => {
    if (!near) {
      freeCanvas(canvasBox.current)
      textBox.current?.replaceChildren()
      setState('blank')
      return
    }
    let cancelled = false
    let renderTask = null
    let textLayer = null
    // A short wait: pages that only flash past while scrolling fast are not fetched.
    const timer = setTimeout(async () => {
      try {
        const page = await doc.getPage(index + 1)
        if (cancelled) return
        const base = page.getViewport({ scale: 1 })
        // Pages of another size than the first: placed right, then drawn.
        if (Math.abs(base.width - size.w) >= 0.5 || Math.abs(base.height - size.h) >= 0.5) { onSize(index, base.width, base.height); return }
        const viewport = page.getViewport({ scale })
        const ratio = pixelRatio(viewport)
        const canvas = document.createElement('canvas')
        canvas.width = Math.floor(viewport.width * ratio)
        canvas.height = Math.floor(viewport.height * ratio)
        renderTask = page.render({
          canvasContext: canvas.getContext('2d'),
          canvas,
          viewport,
          transform: ratio === 1 ? null : [ratio, 0, 0, ratio, 0, 0],
          background: '#ffffff'
        })
        await renderTask.promise
        if (cancelled) { canvas.width = 0; canvas.height = 0; return }
        // The old picture stays until the new one is ready (no flash on zoom).
        freeCanvas(canvasBox.current)
        canvasBox.current?.append(canvas)
        setState('drawn')
        const pdfjs = await pdfLib()
        const layer = document.createElement('div')
        layer.className = 'textLayer'
        textLayer = new pdfjs.TextLayer({ textContentSource: page.streamTextContent(), container: layer, viewport })
        await textLayer.render()
        if (!cancelled) textBox.current?.replaceChildren(layer)
      } catch (err) {
        if (cancelled || err?.name === 'RenderingCancelledException' || err?.name === 'AbortException') return
        console.warn(`PDF page ${index + 1} failed`, err)
        setState('failed')
      }
    }, 60)
    return () => {
      cancelled = true
      clearTimeout(timer)
      renderTask?.cancel()
      textLayer?.cancel()
    }
  }, [near, scale, size.w, size.h, doc, index, onSize])

  const style = {
    width: `${Math.floor(size.w * scale)}px`,
    height: `${Math.floor(size.h * scale)}px`,
    '--scale-factor': scale,
    '--user-unit': 1,
    '--total-scale-factor': 'calc(var(--scale-factor) * var(--user-unit))',
    '--scale-round-x': '1px',
    '--scale-round-y': '1px'
  }
  return (
    <div className={`reader-page${state === 'drawn' ? ' drawn' : ''}`} style={style} ref={setRef} data-index={index} aria-label={`Page ${index + 1}`}>
      <div className="reader-canvas" ref={canvasBox} />
      <div className="reader-text" ref={textBox} />
      {state === 'failed' && <div className="reader-page-failed">This page could not be drawn.</div>}
    </div>
  )
}

// The book's own table of contents, when it has one.
async function pageOfDest(doc, dest) {
  const explicit = typeof dest === 'string' ? await doc.getDestination(dest) : dest
  if (!Array.isArray(explicit)) return null
  const ref = explicit[0]
  if (ref && typeof ref === 'object') return (await doc.getPageIndex(ref)) + 1
  return Number.isInteger(ref) ? ref + 1 : null
}

function Contents({ doc, items, onGo, onClose }) {
  const go = (item) => { pageOfDest(doc, item.dest).then((n) => { if (n) onGo(n) }).catch(() => {}) }
  return (
    <div className="reader-contents-shade" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <nav className="reader-contents" aria-label="Contents">
        <div className="reader-contents-head">
          <strong>Contents</strong>
          <button type="button" className="reader-tool" aria-label="Close" onClick={onClose}>×</button>
        </div>
        <OutlineList items={items} go={go} />
      </nav>
    </div>
  )
}

function OutlineList({ items, go }) {
  return (
    <ul>
      {items.map((item, i) => (
        <li key={i}>
          {item.dest
            ? <button type="button" className="link-button" onClick={() => go(item)}>{item.title || 'Untitled'}</button>
            : <span className="muted">{item.title || 'Untitled'}</span>}
          {item.items?.length > 0 && <OutlineList items={item.items} go={go} />}
        </li>
      ))}
    </ul>
  )
}
