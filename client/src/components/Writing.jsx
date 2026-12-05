import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { api } from '../api'
import { isEnglishWord, lookupWord, wordAt } from '../utils/dictionary'
import WordCard from './WordCard'
import DictionaryPanel from './DictionaryPanel'
import WritingFeedback from './WritingFeedback'
import { autocorrectWord } from '../utils/autocorrect'
import { initialVim, vimKey, clampNormal, lineStart, lineEnd } from '../utils/vim'
import { isMisspelled, loadSpeller, obviousFix, suggestFixes, unknownWords } from '../utils/spell'
import '../styles/writing.css'

// A shared writing document with tracked changes, Google-Docs style.
//
// The text is a list of runs: `base` is what stands, `ins` and `del` are
// the teacher's suggestions (green underline / red strikethrough) until
// someone accepts or rejects them. The student's own typing goes straight
// into base text; the teacher's typing is recorded as suggestions.
//
// Editing happens in a contentEditable whose native edits are intercepted
// (beforeinput) and replayed on the run model, so the marks stay exact.

// Besides kind/author a run can carry formatting that is never a
// suggestion: `h` (a heading line) and `hl` (a
// highlighter colour).
const sameStyle = (a, b) => a.kind === b.kind && a.author === b.author && (a.h ?? 0) === (b.h ?? 0) && (a.hl ?? '') === (b.hl ?? '')

const normalise = (runs) => {
  const out = []
  for (const run of runs) {
    if (!run.text) continue
    const last = out[out.length - 1]
    if (last && run.kind !== 'image' && last.kind !== 'image' && sameStyle(last, run)) last.text += run.text
    else out.push({ ...run })
  }
  return out
}

const totalLength = (runs) => runs.reduce((n, r) => n + r.text.length, 0)
const fullText = (runs) => runs.map((r) => r.text).join('')
const plainText = (runs) => runs.filter((r) => r.kind !== 'del' && r.kind !== 'image').map((r) => r.text).join('')

// The run holding the character at `offset`.
function runAt(runs, offset) {
  let pos = 0
  for (const run of runs) {
    if (offset < pos + run.text.length) return run
    pos += run.text.length
  }
  return null
}

// The text of [start, end) as it reads: no struck text, no pictures.
function readableText(runs, start, end) {
  let pos = 0
  let out = ''
  for (const run of runs) {
    const from = Math.max(start, pos)
    const to = Math.min(end, pos + run.text.length)
    if (to > from && run.kind !== 'del' && run.kind !== 'image') out += run.text.slice(from - pos, to - pos)
    pos += run.text.length
  }
  return out
}
const countWords = (text) => (text.match(/[A-Za-zА-Яа-яЁё0-9’'-]+/g) ?? []).length

// The learner's own text inside [start, end), widened to whole words — the
// piece the AI check is asked about, read the way the server reads the
// document (server/src/writingFeedback.js answerText): what stands plus what
// the teacher struck, without her insertions — or, with hardly any of the
// learner's text, the text as it reads.
function pieceOf(runs, start, end) {
  const all = fullText(runs)
  const letter = /[A-Za-z0-9'’-]/
  while (start > 0 && letter.test(all[start - 1]) && letter.test(all[start] ?? '')) start--
  while (end < all.length && end > 0 && letter.test(all[end]) && letter.test(all[end - 1])) end++
  const own = countWords(runs.filter((r) => r.kind === 'base' || r.kind === 'del').map((r) => r.text).join('')) >= 20
  const kinds = own ? ['base', 'del'] : ['base', 'ins']
  let pos = 0
  let out = ''
  for (const run of runs) {
    const from = Math.max(start, pos)
    const to = Math.min(end, pos + run.text.length)
    if (to > from && kinds.includes(run.kind)) out += run.text.slice(from - pos, to - pos)
    pos += run.text.length
  }
  return out.replaceAll(IMAGE_CHAR, '').replace(/\s+/g, ' ').trim()
}

// Where the AI feedback's underlines go. Each mark names the shortest
// fragment to change (`quote`) and a few words around it to find it by
// (`context`), searched the way the analysis reads the text (pieceOf): the
// learner's own words, ignoring case and how the spaces are written. A spot
// the teacher already struck or rewrote is not marked again, and marks never
// overlap — a mistake wins over a more academic wording.
const MARK_ORDER = { fix: 0, style: 1 }
const WORDLIKE = /[A-Za-z0-9'’]/
function locateMarks(runs, marks) {
  if (!marks.length) return []
  const own = countWords(runs.filter((r) => r.kind === 'base' || r.kind === 'del').map((r) => r.text).join('')) >= 20
  const kinds = own ? ['base', 'del'] : ['base', 'ins']
  const markable = own ? ['base'] : ['base', 'ins']
  // The searched text (lower case, a run of spaces as one), where each of its
  // characters sits in the document, and which document characters may carry a mark.
  let text = ''
  const at = []
  const ok = new Uint8Array(totalLength(runs))
  let pos = 0
  for (const run of runs) {
    if (markable.includes(run.kind)) ok.fill(1, pos, pos + run.text.length)
    if (kinds.includes(run.kind)) {
      for (let i = 0; i < run.text.length; i++) {
        const ch = run.text[i]
        if (/\s/.test(ch)) { if (!text.endsWith(' ')) { text += ' '; at.push(pos + i) } } else { text += ch.toLowerCase(); at.push(pos + i) }
      }
    }
    pos += run.text.length
  }
  const norm = (value) => String(value ?? '').replace(/\s+/g, ' ').trim().toLowerCase()
  const taken = []
  const spotOf = (quote, from, until) => {
    for (let k = text.indexOf(quote, from); k >= 0 && k + quote.length <= until; k = text.indexOf(quote, k + 1)) {
      // Whole words only: "start" is not the start of "started".
      if (WORDLIKE.test(quote[0]) && WORDLIKE.test(text[k - 1] ?? '')) continue
      if (WORDLIKE.test(quote.at(-1)) && WORDLIKE.test(text[k + quote.length] ?? '')) continue
      const start = at[k]
      const end = at[k + quote.length - 1] + 1
      if (taken.some((t) => start < t.end && end > t.start)) continue
      let fine = true
      for (let p = start; fine && p < end; p++) fine = ok[p] === 1
      if (fine) return { start, end }
    }
    return null
  }
  const out = []
  const order = marks.map((mark, id) => ({ mark, id })).sort((a, b) => (MARK_ORDER[a.mark.type] ?? 3) - (MARK_ORDER[b.mark.type] ?? 3) || a.id - b.id)
  for (const { mark, id } of order) {
    const quote = norm(mark.quote)
    if (!quote) continue
    const context = norm(mark.context)
    let spot = null
    if (context.includes(quote)) {
      for (let c = text.indexOf(context); c >= 0 && !spot; c = text.indexOf(context, c + 1)) spot = spotOf(quote, c, c + context.length)
    }
    spot ??= spotOf(quote, 0, text.length)
    if (!spot) continue
    taken.push(spot)
    out.push({ ...spot, mark, id })
  }
  return out.sort((a, b) => a.start - b.start)
}

const KIND_LABELS = { grammar: 'Grammar', vocabulary: 'Vocabulary', spelling: 'Spelling' }
const markLabel = (mark) => (mark.type === 'style' ? 'More academic' : KIND_LABELS[mark.kind] ?? 'Mistake')

// New text continues the heading/highlight of the text it's typed into.
function inheritedStyle(runs, start, end, text) {
  if (text.includes('\n')) return {}
  const all = fullText(runs)
  const source = start > 0 && all[start - 1] !== '\n' ? runAt(runs, start - 1)
    : end < all.length && all[end] !== '\n' ? runAt(runs, end) : null
  if (!source || source.kind === 'image') return {}
  const style = {}
  if (source.h) style.h = source.h
  if (source.hl) style.hl = source.hl
  return style
}

// Sets (or clears, with null) formatting on [start, end).
function restyle(runs, start, end, patch) {
  const next = runs.map((r) => ({ ...r }))
  const from = splitAt(next, start)
  const to = splitAt(next, end)
  for (let i = from; i < to; i++) {
    const run = next[i]
    if (run.kind === 'image') continue
    for (const [key, value] of Object.entries(patch)) {
      if (value == null) delete run[key]
      else run[key] = value
    }
  }
  return normalise(next)
}

// Splits runs so that `offset` falls on a run boundary; returns the index.
function splitAt(runs, offset) {
  let pos = 0
  for (let i = 0; i < runs.length; i++) {
    const run = runs[i]
    if (offset === pos) return i
    if (offset < pos + run.text.length) {
      const head = { ...run, text: run.text.slice(0, offset - pos) }
      const tail = { ...run, text: run.text.slice(offset - pos) }
      runs.splice(i, 1, head, tail)
      return i + 1
    }
    pos += run.text.length
  }
  return runs.length
}

// Applies an edit: replace [start, end) with `text`, as `actor` (teacher
// changes are tracked, student changes are plain).
function applyEdit(runs, start, end, text, actor) {
  const next = runs.map((r) => ({ ...r }))
  const from = splitAt(next, start)
  const to = splitAt(next, end)
  const removed = next.slice(from, to)
  const replacement = []

  for (const run of removed) {
    if (run.kind === 'image') continue // a screenshot is simply removed
    if (actor.tracked) {
      if (run.kind === 'ins' && run.author === actor.id) continue // own suggestion: really gone
      if (run.kind === 'del') { replacement.push(run); continue }  // already struck
      replacement.push({ text: run.text, kind: 'del', author: actor.id })
    } else if (run.kind !== 'del') {
      continue // the student really deletes; struck text stays struck
    } else {
      replacement.push(run)
    }
  }
  if (text) {
    const style = inheritedStyle(runs, start, end, text)
    replacement.push({ text, kind: actor.tracked ? 'ins' : 'base', author: actor.tracked ? actor.id : undefined, ...style })
  }

  next.splice(from, to - from, ...replacement)
  // Caret lands after the whole edit — past struck text too, so a
  // correction typed right after a deletion reads "~~old~~new".
  let caret = 0
  for (let i = 0; i < from; i++) caret += next[i].text.length
  for (const run of replacement) caret += run.text.length
  return { runs: normalise(next), caret }
}

// A settled suggestion becomes plain text but keeps its formatting.
const asBase = ({ author, ...run }) => ({ ...run, kind: 'base' })

function resolveAll(runs, accept) {
  return normalise(runs.flatMap((run) => {
    if (run.kind === 'base' || run.kind === 'image') return [run]
    if (run.kind === 'ins') return accept ? [asBase(run)] : []
    return accept ? [] : [asBase(run)]
  }))
}

function resolveOne(runs, index, accept) {
  const run = runs[index]
  if (!run || run.kind === 'base' || run.kind === 'image') return runs
  const next = runs.slice()
  if (run.kind === 'ins') next.splice(index, 1, ...(accept ? [asBase(run)] : []))
  else next.splice(index, 1, ...(accept ? [] : [asBase(run)]))
  return normalise(next)
}

// Backspace/Delete step over text that is already struck through, so a
// deleted line break can't trap the caret in front of it.
function skipStruck(runs, offset, direction) {
  let at = offset
  if (direction < 0) { while (at > 0 && runAt(runs, at - 1)?.kind === 'del') at-- }
  else { while (runAt(runs, at)?.kind === 'del') at++ }
  return at
}

// --- Caret ↔ text offsets in the contentEditable ------------------------------

function offsetOf(root, node, nodeOffset) {
  const range = document.createRange()
  range.setStart(root, 0)
  range.setEnd(node, nodeOffset)
  return range.toString().length
}

function selectionOffsets(root) {
  const selection = window.getSelection()
  if (!selection || !selection.rangeCount || !root.contains(selection.anchorNode)) return null
  const range = selection.getRangeAt(0)
  return {
    start: offsetOf(root, range.startContainer, range.startOffset),
    end: offsetOf(root, range.endContainer, range.endOffset)
  }
}

// A DOM range over text offsets [start, end).
function rangeOf(root, start, end) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  let pos = 0
  let startSet = false
  let node = walker.nextNode()
  while (node) {
    const len = node.textContent.length
    if (!startSet && start <= pos + len) { range.setStart(node, start - pos); startSet = true }
    if (startSet && end <= pos + len) { range.setEnd(node, end - pos); return range }
    pos += len
    node = walker.nextNode()
  }
  return startSet ? range : null
}

function setCaret(root, offset) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  let remaining = offset
  let node = walker.nextNode()
  let last = null
  while (node) {
    if (remaining <= node.textContent.length) {
      const range = document.createRange()
      range.setStart(node, remaining)
      range.collapse(true)
      const selection = window.getSelection()
      selection.removeAllRanges()
      selection.addRange(range)
      return
    }
    remaining -= node.textContent.length
    last = node
    node = walker.nextNode()
  }
  if (last) {
    const range = document.createRange()
    range.setStart(last, last.textContent.length)
    range.collapse(true)
    const selection = window.getSelection()
    selection.removeAllRanges()
    selection.addRange(range)
  }
}

// --- Component -----------------------------------------------------------------

const IMAGE_CHAR = '\uFFFC'

export default function Writing({ socketRef, classroomId, docKey, onHomework, user, title, subtitle, onClose, backLabel = '← Back', embedded = false, wordPicker = false }) {
  const [runs, setRuns] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  const [popover, setPopover] = useState(null)
  const editorRef = useRef(null)
  const caretRef = useRef(null)
  const runsRef = useRef(runs)
  runsRef.current = runs
  const historyRef = useRef({ undo: [], redo: [] })

  // Tabs, like Google Docs: each its own document. The document itself is
  // tab 1 (activeTab null); the others are "<key>#<tab id>" on the server.
  const baseKey = docKey ?? classroomId
  const [tabs, setTabs] = useState([])
  // Tabs' own names by tab id ('' = Tab 1); a tab without one is "Tab N".
  const [tabNames, setTabNames] = useState({})
  const [renaming, setRenaming] = useState(null)
  const [activeTab, setActiveTab] = useState(null)
  const key = activeTab ? `${baseKey}#${activeTab}` : baseKey

  // Teachers suggest; students write.
  const actor = { id: user.id, tracked: user.role !== 'STUDENT' }

  const broadcast = useCallback((next) => {
    socketRef.current?.emit('doc:update', next)
  }, [socketRef])

  // True from the moment an edit is made until a reconnect settles it one
  // way or the other — a local edit that reached the server before a drop
  // would come back unchanged in that resync anyway, so there's no harm in
  // holding it up over a legitimate remote edit that arrived while briefly
  // offline (see the reconnect handling below, which is what actually cares
  // about this).
  const dirtyRef = useRef(false)

  const commit = useCallback((next, caret) => {
    const history = historyRef.current
    history.undo.push(runsRef.current)
    if (history.undo.length > 200) history.undo.shift()
    history.redo = []
    dirtyRef.current = true
    runsRef.current = next
    setRuns(next)
    caretRef.current = caret ?? null
    broadcast(next)
  }, [broadcast])

  // Load and follow the document over the socket.
  useEffect(() => {
    const socket = socketRef.current
    // The cabinet's own Writing, or a homework document ("hw:<id>"), or one
    // of their tabs.
    if (!socket || !key) return
    setLoaded(false)
    setRuns([])
    runsRef.current = []
    historyRef.current = { undo: [], redo: [] }
    dirtyRef.current = false
    const open = (quiet) => socket.emit('doc:open', key, { quiet }, (response) => {
      if (response?.error) { setError(response.error); return }
      // A reconnect (quiet) whose local edits never got confirmed synced —
      // a deploy or a network blip dropped the socket mid-edit — used to
      // silently overwrite whatever was on screen with the server's older
      // copy, straight out from under someone still typing. Trust the
      // screen instead and make sure the server catches up with it; a
      // genuine remote edit made by the other side while this client was
      // briefly offline only wins when there was nothing unsynced here.
      if (quiet && dirtyRef.current) broadcast(runsRef.current)
      else setRuns(normalise(response.runs ?? []))
      dirtyRef.current = false
      setLoaded(true)
    })
    // After a reconnect the document is opened again, without leading others to it.
    let opened = false
    const reopen = () => { open(opened); opened = true }
    if (socket.connected) reopen()
    socket.on('connect', reopen)
    const onUpdate = ({ classroomId: id, runs: incoming, from }) => {
      if (id !== key || from === socket.id) return
      // Keep the caret where it was in the text if the other side edited.
      const root = editorRef.current
      const sel = root ? selectionOffsets(root) : null
      caretRef.current = sel ? Math.min(sel.start, totalLength(incoming)) : null
      setRuns(normalise(incoming))
    }
    socket.on('doc:update', onUpdate)
    return () => { socket.off('connect', reopen); socket.off('doc:update', onUpdate) }
  }, [socketRef, key])

  // The list of tabs, kept current when someone adds or deletes one.
  useEffect(() => {
    const socket = socketRef.current
    if (!socket || !baseKey) return
    setTabs([])
    setTabNames({})
    setActiveTab(null)
    const fetchTabs = () => socket.emit('doc:tabs', baseKey, (response) => { if (response?.tabs) { setTabs(response.tabs); setTabNames(response.names ?? {}) } })
    if (socket.connected) fetchTabs()
    socket.on('connect', fetchTabs)
    const onTabs = ({ base, tabs: next, names }) => { if (base === baseKey) { setTabs(next); setTabNames(names ?? {}) } }
    socket.on('doc:tabs', onTabs)
    return () => { socket.off('connect', fetchTabs); socket.off('doc:tabs', onTabs) }
  }, [socketRef, baseKey])
  // A tab deleted by the other side: back to tab 1.
  useEffect(() => {
    if (activeTab && !tabs.includes(activeTab)) setActiveTab(null)
  }, [tabs, activeTab])

  const addTab = () => socketRef.current?.emit('doc:tab:add', baseKey, (response) => {
    if (response?.error) { setError(response.error); return }
    setTabs(response.tabs)
    setTabNames(response.names ?? {})
    setActiveTab(response.id)
  })
  const removeTab = (tabId, label) => {
    if (!window.confirm(`Delete “${label}”? The text in it is lost.`)) return
    socketRef.current?.emit('doc:tab:delete', baseKey, tabId, (response) => {
      if (response?.error) { setError(response.error); return }
      setTabs(response.tabs)
      setTabNames(response.names ?? {})
    })
  }
  const tabLabel = (tabId, number) => tabNames[tabId ?? ''] || `Tab ${number}`
  const renameTab = (tabId, title) => {
    setRenaming(null)
    if (title.trim() === (tabNames[tabId ?? ''] ?? '')) return
    setTabNames((prev) => ({ ...prev, [tabId ?? '']: title.trim() }))
    socketRef.current?.emit('doc:tab:rename', baseKey, tabId, title, (response) => {
      if (response?.error) { setError(response.error); return }
      setTabs(response.tabs)
      setTabNames(response.names ?? {})
    })
  }

  const lastSelRef = useRef(null)
  // Restore the caret after every re-render caused by an edit.
  // Also after a render that only moved the caret: the spelling underline
  // is re-wrapped around the words then, which replaces the text node the
  // caret sat in — left alone, the next letter landed at the word's start.
  // Only when the text (or its spelling underline) was actually redrawn: a
  // render for something else — the hover translation appearing — used to
  // put the caret back where it was, undoing a click that the browser had
  // not yet reported (selectionchange comes a moment later).
  // New AI underlines replace the text nodes as well: the teacher's
  // selection (the piece she just sent to the check) is put back then.
  const drawnRef = useRef({ runs: null, caretAt: null, located: null })
  useLayoutEffect(() => {
    const root = editorRef.current
    const redrawn = drawnRef.current.runs !== runs || drawnRef.current.caretAt !== caretAt
    const marksRedrawn = drawnRef.current.located !== located && drawnRef.current.runs === runs
    drawnRef.current = { runs, caretAt, located }
    if (root && document.activeElement === root) {
      const last = lastSelRef.current
      if (caretRef.current !== null) setCaret(root, caretRef.current)
      else if (redrawn && last && last.start === last.end) {
        const now = selectionOffsets(root)
        if (!now || now.start !== last.start || now.end !== last.end) setCaret(root, last.end)
      } else if (marksRedrawn && last && last.end > last.start) {
        const now = selectionOffsets(root)
        const range = !now || now.start !== last.start || now.end !== last.end ? rangeOf(root, last.start, last.end) : null
        if (range) { const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(range) }
      }
    }
    caretRef.current = null
  })

  // Our highlight goes to the others in the document (at most ~8 times a
  // second while dragging); theirs is drawn over the page as a tinted band.
  const sharedSelRef = useRef('')
  const shareTimer = useRef(null)
  const privateSelRef = useRef(false) // the AI check is open: nothing is shared
  const shareSelection = (sel) => {
    clearTimeout(shareTimer.current)
    shareTimer.current = setTimeout(() => {
      const key = sel ? `${sel.start}:${sel.end}` : ''
      if (key === sharedSelRef.current) return
      sharedSelRef.current = key
      socketRef.current?.emit('doc:selection', sel ?? {})
    }, 120)
  }
  const [remoteSels, setRemoteSels] = useState({})
  useEffect(() => {
    const socket = socketRef.current
    if (!socket) return
    const onSel = ({ from, gone, name, start, end }) => {
      if (from === socket.id) return
      setRemoteSels((prev) => {
        const next = { ...prev }
        if (gone) delete next[from]
        else next[from] = { name, start, end }
        return next
      })
    }
    socket.on('doc:selection', onSel)
    setRemoteSels({})
    return () => socket.off('doc:selection', onSel)
  }, [socketRef, key])
  const [remoteRects, setRemoteRects] = useState([])
  useLayoutEffect(() => {
    const root = editorRef.current
    const wrap = root?.parentElement
    if (!root || !wrap) return
    const draw = () => {
      const base = wrap.getBoundingClientRect()
      const total = root.textContent.length
      const rects = []
      for (const [id, sel] of Object.entries(remoteSels)) {
        const range = sel.start < total ? rangeOf(root, sel.start, Math.min(sel.end, total)) : null
        if (!range) continue
        ;[...range.getClientRects()].filter((r) => r.width > 1).forEach((r, i) => rects.push({
          key: `${id}:${i}`, label: i === 0 ? sel.name : null,
          left: r.left - base.left + wrap.scrollLeft, top: r.top - base.top + wrap.scrollTop, width: r.width, height: r.height
        }))
      }
      setRemoteRects(rects)
    }
    draw()
    window.addEventListener('resize', draw)
    return () => window.removeEventListener('resize', draw)
  }, [remoteSels, runs])

  // The last place the caret was in the text, for tools that take focus
  // away (a file dialog, the screen picker) before they insert anything.
  const [selection, setSelection] = useState(null) // { start, end } while something is highlighted
  const [caretAt, setCaretAt] = useState(null) // the caret, while it's in the text
  useEffect(() => {
    const onChange = () => {
      const root = editorRef.current
      const sel = root ? selectionOffsets(root) : null
      if (sel) lastSelRef.current = sel
      setSelection(sel && sel.end > sel.start ? sel : null)
      setCaretAt(sel && sel.end === sel.start ? sel.end : null)
      // With the AI check open, the teacher's selection stays on her screen.
      shareSelection(sel && sel.end > sel.start && !privateSelRef.current ? sel : null)
    }
    document.addEventListener('selectionchange', onChange)
    return () => { document.removeEventListener('selectionchange', onChange); clearTimeout(shareTimer.current) }
  }, [])
  const currentSelection = () => {
    const root = editorRef.current
    return (root && selectionOffsets(root)) ?? lastSelRef.current
  }

  // Autocorrect: on for teachers by default, off for students (their
  // mistakes are the point of the exercise) — each can switch it.
  const autocorrectKey = `writing.autocorrect.${user.role === 'STUDENT' ? 'student' : 'staff'}`
  const [autocorrect, setAutocorrect] = useState(() => {
    try {
      const stored = localStorage.getItem(autocorrectKey)
      if (stored !== null) return stored === '1'
    } catch { /* storage unavailable */ }
    return user.role !== 'STUDENT'
  })
  // The dictionary behind the red underline and the one-letter fixes;
  // loaded the first time autocorrect is on.
  const [speller, setSpeller] = useState(null)
  useEffect(() => {
    if (!autocorrect || speller) return
    let live = true
    loadSpeller().then((sp) => live && setSpeller(() => sp)).catch(() => {})
    return () => { live = false }
  }, [autocorrect, speller])
  const spellCache = useRef(new Map())
  const misspelled = (word) => {
    if (!speller) return false
    let bad = spellCache.current.get(word)
    if (bad === undefined) {
      bad = isMisspelled(speller, word)
      if (spellCache.current.size > 20000) spellCache.current.clear()
      spellCache.current.set(word, bad)
    }
    return bad
  }
  // A run's text with every finished misspelled word wrapped for the red
  // underline. The word still being typed (the caret right at its end) is left alone.
  const withSpelling = (text, runStart, docText) => {
    if (!autocorrect || !speller) return text
    const parts = []
    let last = 0
    for (const m of text.matchAll(/[A-Za-z][A-Za-z']*/g)) {
      const end = runStart + m.index + m[0].length
      const after = docText[end]
      const before = docText[runStart + m.index - 1]
      // A piece of a word (the rest is in a struck or inserted run) is not a word.
      if (caretAt === end || /[A-Za-z']/.test(after ?? '') || /[A-Za-z']/.test(before ?? '') || !misspelled(m[0])) continue
      if (m.index > last) parts.push(text.slice(last, m.index))
      parts.push(<span key={m.index} className="spell-err">{m[0]}</span>)
      last = m.index + m[0].length
    }
    if (!parts.length) return text
    if (last < text.length) parts.push(text.slice(last))
    return parts
  }

  const toggleAutocorrect = () => {
    setAutocorrect((on) => {
      try { localStorage.setItem(autocorrectKey, on ? '0' : '1') } catch { /* storage unavailable */ }
      return !on
    })
  }

  // Vim mode: per browser, off by default. Starts in insert mode, so the
  // page behaves as usual until Esc.
  const [vimOn, setVimOn] = useState(() => { try { return localStorage.getItem('writing.vim') === '1' } catch { return false } })
  const vimRef = useRef(initialVim())
  // 'j' just typed in insert mode (where, when): a quick 'k' after it is Esc.
  const jkRef = useRef(null)
  const [vimMode, setVimMode] = useState('insert')
  const toggleVim = () => {
    setVimOn((on) => {
      try { localStorage.setItem('writing.vim', on ? '0' : '1') } catch { /* storage unavailable */ }
      vimRef.current = initialVim(); setVimMode('insert')
      return !on
    })
    editorRef.current?.focus()
  }
  const selectOffsets = (from, to) => {
    const range = rangeOf(editorRef.current, from, to)
    if (!range) return
    const selection = window.getSelection()
    selection.removeAllRanges()
    selection.addRange(range)
  }
  // Returns true when the key was Vim's.
  const handleVimKey = (event) => {
    const state = vimRef.current
    const plain = !event.metaKey && !event.ctrlKey && !event.altKey
    // Out of insert mode: Esc — or, since browser extensions such as Vimium
    // take Esc away from text fields (they blur the field), 'jk' typed
    // quickly and, on a Mac, Ctrl+C (as in Vim itself).
    const mac = /Mac/.test(navigator.platform)
    const jk = state.mode === 'insert' && plain && event.key === 'k' && jkRef.current && Date.now() - jkRef.current.time < 500
    if (state.mode === 'insert' && (event.key === 'Escape' || jk || (mac && event.ctrlKey && !event.metaKey && event.key.toLowerCase() === 'c'))) {
      const sel = selectionOffsets(editorRef.current)
      let text = fullText(runsRef.current)
      let at = sel?.start
      if (jk) {
        // Only when the caret sits right after that 'j': take it back out.
        if (!sel || sel.start !== sel.end || sel.start !== jkRef.current.at + 1 || text[sel.start - 1] !== 'j') { jkRef.current = null; return false }
        const runs = applyEdit(runsRef.current, sel.start - 1, sel.start, '', actor).runs
        text = fullText(runs)
        at = sel.start - 1
        commit(runs, clampNormal(text, Math.max(lineStart(text, at), at - 1)))
      }
      event.preventDefault()
      jkRef.current = null
      vimRef.current = { ...state, mode: 'normal' }; setVimMode('normal')
      if (!jk && at != null) setCaret(editorRef.current, clampNormal(text, Math.max(lineStart(text, at), at - 1)))
      return true
    }
    if (state.mode === 'insert') {
      const sel = plain && event.key === 'j' ? selectionOffsets(editorRef.current) : null
      jkRef.current = sel && sel.start === sel.end ? { at: sel.start, time: Date.now() } : null
      return false
    }
    if (event.ctrlKey && event.key.toLowerCase() === 'r') { event.preventDefault(); redo(); return true }
    if (event.metaKey || event.ctrlKey || event.altKey) return false // ⌘C, ⌘A… stay the browser's
    if (event.key.startsWith('Arrow') || event.key === 'Tab') return false
    const key = { Backspace: 'h', Enter: 'j', ' ': 'l' }[event.key] ?? event.key
    if (key.length !== 1 && key !== 'Escape') return true
    event.preventDefault()
    const text = fullText(runsRef.current)
    const sel = selectionOffsets(editorRef.current)
    const visual = state.mode === 'visual' || state.mode === 'vline'
    // The teacher's deletions stay in the text, struck through: step over them.
    const at = visual ? (state.cursor ?? sel?.end ?? 0) : skipStruck(runsRef.current, sel?.start ?? 0, 1)
    const result = vimKey(state, key, text, at)
    const next = result.state
    if (result.undo) for (let n = 0; n < result.undo; n++) undo()
    let cursor = result.cursor
    if (result.edits?.length) {
      let runs = runsRef.current
      for (const [from, to, insert] of result.edits) if (from !== to || insert) runs = applyEdit(runs, from, to, insert, actor).runs
      if (cursor != null) cursor = skipStruck(runs, Math.min(cursor, totalLength(runs)), 1)
      if (next.mode !== 'insert' && cursor != null) cursor = clampNormal(fullText(runs), cursor)
      commit(runs, cursor)
    } else if (result.select) {
      const [anchor, head] = result.select
      next.cursor = head
      let from = Math.min(anchor, head), to = Math.max(anchor, head) + 1
      if (next.mode === 'vline') { from = lineStart(text, from); to = lineEnd(text, to - 1) }
      selectOffsets(from, Math.min(to, text.length))
    } else if (cursor != null) {
      setCaret(editorRef.current, next.mode === 'insert' ? cursor : clampNormal(text, cursor))
    }
    // The caret-restoring effect trusts the last selection it saw; tell it
    // about the move now, before selectionchange would.
    if (!result.edits?.length) lastSelRef.current = selectionOffsets(editorRef.current)
    if (next.mode !== 'visual' && next.mode !== 'vline') { next.anchor = null; next.cursor = null }
    vimRef.current = next
    setVimMode(next.mode)
    return true
  }

  // After a space, punctuation or Enter, fixes the word just finished —
  // only when it's the actor's own text, never someone else's.
  const autocorrectBefore = (runs, at) => {
    const all = fullText(runs)
    let from = at
    while (from > 0 && /[A-Za-z']/.test(all[from - 1])) from--
    const word = all.slice(from, at).replace(/^'+/, '')
    from = at - word.length
    if (!word || !/[A-Za-z]/.test(word)) return null
    for (let i = from; i < at; i++) {
      const run = runAt(runs, i)
      const own = actor.tracked ? run?.kind === 'ins' && run.author === actor.id : run?.kind === 'base'
      if (!own) return null
    }
    const before = all.slice(Math.max(0, from - 40), from)
    let fixed = autocorrectWord(word, before)
    // Beyond the list of common typos: one missing, extra or swapped letter
    // the dictionary is sure about.
    if (!fixed && speller) {
      const spelled = obviousFix(speller, word)
      if (spelled) fixed = autocorrectWord(spelled, before) ?? spelled
    }
    return fixed ? { from, to: at, fixed } : null
  }

  // React's synthetic onBeforeInput is a partial polyfill (insertText only,
  // not cancelable everywhere), so the native event is used instead.
  const beforeInputRef = useRef(null)
  useEffect(() => {
    const root = editorRef.current
    if (!root) return
    const listener = (event) => beforeInputRef.current?.(event)
    root.addEventListener('beforeinput', listener)
    return () => root.removeEventListener('beforeinput', listener)
  }, [])

  const handleBeforeInput = (event) => {
    const root = editorRef.current
    const sel = selectionOffsets(root)
    if (!sel) return
    // Every native edit is either replayed on the model or blocked: the
    // browser must never change the DOM on its own (bold, native undo…),
    // or the marks would drift away from the text.
    event.preventDefault()
    // Vim normal/visual mode: keys are commands, nothing gets typed.
    if (vimOn && vimRef.current.mode !== 'insert') return
    let { start, end } = sel
    // The browser says exactly what it meant to replace (a word for
    // Option+Backspace, the misspelling for an autocorrect).
    const target = event.getTargetRanges?.()[0]
    if (target && root.contains(target.startContainer)) {
      start = offsetOf(root, target.startContainer, target.startOffset)
      end = offsetOf(root, target.endContainer, target.endOffset)
    }
    let text = ''
    const type = event.inputType
    if (type === 'historyUndo') { undo(); return }
    if (type === 'historyRedo') { redo(); return }
    if (type === 'insertText' || type === 'insertCompositionText' || type === 'insertReplacementText') {
      text = event.data ?? event.dataTransfer?.getData('text/plain') ?? ''
    } else if (type === 'insertParagraph' || type === 'insertLineBreak') {
      text = '\n'
    } else if (type === 'insertFromPaste' || type === 'insertFromDrop') {
      text = event.dataTransfer?.getData('text/plain') ?? ''
    } else if (type === 'deleteContentBackward') {
      if (start === end) start = Math.max(0, start - 1)
    } else if (type === 'deleteContentForward') {
      if (start === end) end = Math.min(totalLength(runsRef.current), end + 1)
    } else if (!type.startsWith('delete')) {
      return // formatting and anything else: not for this editor
    }
    if (start === end && !text) return
    text = text.replace(/\r\n?/g, '\n')
    const result = applyEdit(runsRef.current, start, end, text, actor)
    commit(result.runs, result.caret)
    if (autocorrect && start === end && /^[\s.,!?;:)]$/.test(text)) {
      const fix = autocorrectBefore(result.runs, start)
      if (fix) {
        // A second step, so one ⌘Z brings the original word back.
        const corrected = applyEdit(result.runs, fix.from, fix.to, fix.fixed, actor)
        commit(corrected.runs, fix.from + fix.fixed.length + text.length)
      }
    }
  }
  beforeInputRef.current = handleBeforeInput

  // ⌘Z / ⇧⌘Z work on the model, since the browser's own undo is blocked.
  const undo = () => {
    const prev = historyRef.current.undo.pop()
    if (!prev) return
    historyRef.current.redo.push(runsRef.current)
    setRuns(prev); caretRef.current = null; broadcast(prev)
  }
  const redo = () => {
    const next = historyRef.current.redo.pop()
    if (!next) return
    historyRef.current.undo.push(runsRef.current)
    setRuns(next); caretRef.current = null; broadcast(next)
  }

  // ⌘Z right after a button (Accept all, Reject all, a correction's
  // Accept/Reject) has to work too, though focus is then on the button, not
  // the text. Caught on window in the capture phase so the board kept
  // mounted under Writing in a call doesn't undo its own last step as well.
  useEffect(() => {
    const onKey = (event) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return
      const key = event.key.toLowerCase()
      if (key !== 'z' && key !== 'y') return
      const target = event.target
      if (editorRef.current?.contains(target)) return // the editor's own handler does it
      if (target?.closest?.('input, textarea, select, [contenteditable="true"]')) return
      event.preventDefault()
      event.stopPropagation()
      if (key === 'y' || event.shiftKey) redo()
      else undo()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })

  // Backspace and Delete are handled on keydown: it always fires, while some
  // browsers skip beforeinput for them in a contentEditable.
  const handleKeyDown = (event) => {
    if (event.key === 'Escape') setPopover(null)
    if (vimOn && handleVimKey(event)) return
    if (event.key === 'Escape') return
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault()
      event.shiftKey ? redo() : undo()
      return
    }
    if ((event.key !== 'Backspace' && event.key !== 'Delete') || event.altKey || event.metaKey || event.ctrlKey) return
    const sel = selectionOffsets(editorRef.current)
    if (!sel) return
    event.preventDefault()
    let { start, end } = sel
    if (start === end) {
      if (event.key === 'Backspace') start = Math.max(0, skipStruck(runsRef.current, start, -1) - 1)
      else end = Math.min(totalLength(runsRef.current), skipStruck(runsRef.current, end, 1) + 1)
    }
    if (start === end) return
    const result = applyEdit(runsRef.current, start, end, '', actor)
    commit(result.runs, result.caret)
  }

  // A screenshot goes in at the caret on its own line, as a base run.
  const insertImage = async (file, at = currentSelection()?.end ?? totalLength(runsRef.current)) => {
    if (!file || !file.type.startsWith('image/')) return
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result)
        reader.onerror = reject
        reader.readAsDataURL(file)
      })
      const { src } = await api.uploadWritingImage(classroomId, dataUrl)
      // The text may have changed while uploading; stay inside it.
      at = Math.min(at, totalLength(runsRef.current))
      const next = runsRef.current.map((r) => ({ ...r }))
      const index = splitAt(next, at)
      const before = next[index - 1]
      const after = next[index]
      const lead = before && !before.text.endsWith('\n') ? '\n' : ''
      const trail = after && after.text.startsWith('\n') ? '' : '\n'
      next.splice(index, 0, { text: lead, kind: 'base' }, { text: IMAGE_CHAR, kind: 'image', src }, { text: trail, kind: 'base' })
      commit(normalise(next), at + lead.length + 1 + trail.length)
      editorRef.current?.focus()
      requestAnimationFrame(() => {
        editorRef.current?.querySelector(`img[src="${src}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      })
    } catch (err) {
      setError(err.message)
    }
  }

  // Dropping a picture on the text: it goes exactly where it's dropped —
  // before or after the paragraph under the pointer (never splitting one),
  // shown by a line while dragging.
  const [dropLine, setDropLine] = useState(null) // { offset, top } in the page wrap
  // The line lives only while dragover keeps coming (every ~50 ms): a drag
  // that ends anywhere else — dropped outside, cancelled, the macOS
  // screenshot thumbnail pulled back — gave no dragleave and left it stuck.
  const dropLineTimer = useRef(null)
  useEffect(() => {
    if (!dropLine) return
    clearTimeout(dropLineTimer.current)
    dropLineTimer.current = setTimeout(() => setDropLine(null), 400)
    return () => clearTimeout(dropLineTimer.current)
  }, [dropLine])
  useEffect(() => {
    const clear = () => setDropLine(null)
    window.addEventListener('dragend', clear)
    window.addEventListener('drop', clear)
    window.addEventListener('pointerdown', clear)
    return () => {
      window.removeEventListener('dragend', clear)
      window.removeEventListener('drop', clear)
      window.removeEventListener('pointerdown', clear)
    }
  }, [])
  const dropSpot = (event) => {
    const root = editorRef.current
    if (!root) return null
    let node = null
    let nodeOffset = 0
    if (document.caretRangeFromPoint) {
      const r = document.caretRangeFromPoint(event.clientX, event.clientY)
      if (r) { node = r.startContainer; nodeOffset = r.startOffset }
    } else if (document.caretPositionFromPoint) {
      const pos = document.caretPositionFromPoint(event.clientX, event.clientY)
      if (pos) { node = pos.offsetNode; nodeOffset = pos.offset }
    }
    const all = fullText(runsRef.current)
    const wrap = root.parentElement
    const hostRect = wrap.getBoundingClientRect()
    // Positions inside the scrolling wrap, aligned with the page.
    const host = { top: hostRect.top - wrap.scrollTop }
    if (!node || !root.contains(node)) {
      // Above or below all the text.
      const box = root.getBoundingClientRect()
      const first = event.clientY < box.top + 40
      return { offset: first ? 0 : all.length, top: (first ? box.top + 30 : box.bottom - 30) - host.top }
    }
    const at = offsetOf(root, node, nodeOffset)
    const start = all.lastIndexOf('\n', at - 1) + 1
    let end = all.indexOf('\n', at)
    if (end < 0) end = all.length
    // The paragraph's box decides before/after by the pointer's height.
    const range = rangeOf(root, start, Math.max(start, end))
    const rect = range?.getBoundingClientRect()
    if (!rect || (!rect.width && !rect.height)) return { offset: start, top: event.clientY - host.top }
    const before = event.clientY < rect.top + rect.height / 2
    return { offset: before ? start : end, top: (before ? rect.top - 4 : rect.bottom + 4) - host.top }
  }

  const handlePaste = (event) => {
    const file = [...(event.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'))
    if (file) { event.preventDefault(); insertImage(file) }
  }

  // A screenshot place: an image run with no picture yet (a dashed box in
  // the text). Made first, filled later — drag a screenshot onto it, or
  // click it and paste. Slots are told apart by their order in the text.
  const isMac = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform)
  const [activeSlot, setActiveSlot] = useState(null) // ordinal of the clicked slot
  const [overSlot, setOverSlot] = useState(null)
  const [fillingSlot, setFillingSlot] = useState(null)
  const addSlot = () => {
    const at = Math.min(currentSelection()?.end ?? totalLength(runsRef.current), totalLength(runsRef.current))
    const next = runsRef.current.map((r) => ({ ...r }))
    const index = splitAt(next, at)
    const before = next[index - 1]
    const after = next[index]
    const lead = before && !before.text.endsWith('\n') ? '\n' : ''
    const trail = after && after.text.startsWith('\n') ? '' : '\n'
    next.splice(index, 0, { text: lead, kind: 'base' }, { text: IMAGE_CHAR, kind: 'image' }, { text: trail, kind: 'base' })
    commit(normalise(next), at + lead.length + 1 + trail.length)
  }
  const slotIndex = (ordinal) => {
    let n = -1
    return runsRef.current.findIndex((r) => r.kind === 'image' && !r.src && ++n === ordinal)
  }
  const fillSlot = async (ordinal, file) => {
    if (!file || !file.type.startsWith('image/')) return false
    setFillingSlot(ordinal)
    setActiveSlot(null)
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result)
        reader.onerror = reject
        reader.readAsDataURL(file)
      })
      const { src } = await api.uploadWritingImage(classroomId, dataUrl)
      const index = slotIndex(ordinal)
      if (index < 0) return true // the box was deleted meanwhile
      const next = runsRef.current.map((r, i) => (i === index ? { ...r, src } : r))
      commit(next, null)
    } catch (err) {
      setError(err.message)
    } finally {
      setFillingSlot(null)
    }
    return true
  }
  const removeSlot = (ordinal) => {
    const index = slotIndex(ordinal)
    if (index < 0) return
    let start = 0
    for (let i = 0; i < index; i++) start += runsRef.current[i].text.length
    const result = applyEdit(runsRef.current, start, start + 1, '', actor)
    commit(result.runs, result.caret)
  }
  // A clicked box takes the next pasted picture (Esc lets it go).
  useEffect(() => {
    if (activeSlot === null) return
    const onPaste = (event) => {
      const file = [...(event.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'))
      if (file) { event.preventDefault(); event.stopPropagation(); fillSlot(activeSlot, file) }
    }
    const onKey = (event) => { if (event.key === 'Escape') setActiveSlot(null) }
    const onDown = (event) => { if (!event.target.closest?.('.run.slot')) setActiveSlot(null) }
    document.addEventListener('paste', onPaste, true)
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('paste', onPaste, true)
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }) // eslint-disable-line react-hooks/exhaustive-deps

  // Heading: the whole line(s) under the caret, toggled.
  const toggleHeading = () => {
    const sel = currentSelection()
    if (!sel) return
    const all = fullText(runsRef.current)
    const from = all.lastIndexOf('\n', sel.start - 1) + 1
    let to = all.indexOf('\n', Math.max(sel.end, from))
    if (sel.end > sel.start && all[sel.end - 1] === '\n') to = sel.end - 1
    if (to < 0) to = all.length
    if (to <= from) return
    const isHeading = [...all.slice(from, to)].every((ch, i) => ch === '\n' || runAt(runsRef.current, from + i)?.h)
    // Line breaks inside a multi-line selection stay plain.
    let next = runsRef.current
    let lineStart = from
    for (const line of all.slice(from, to).split('\n')) {
      if (line) next = restyle(next, lineStart, lineStart + line.length, { h: isHeading ? null : 1 })
      lineStart += line.length + 1
    }
    commit(next, sel.end)
  }

  // Highlighter: paints the selection; painting it again in the same
  // colour (or with the eraser) takes it off.
  const HIGHLIGHTS = ['yellow', 'green', 'pink', 'blue']
  const [marker, setMarker] = useState('yellow')
  const [markerMenu, setMarkerMenu] = useState(false)
  const highlight = (color) => {
    setMarkerMenu(false)
    const sel = currentSelection()
    if (!sel || sel.start === sel.end) return
    const already = color && [...fullText(runsRef.current).slice(sel.start, sel.end)].every((ch, i) => ch === '\n' || runAt(runsRef.current, sel.start + i)?.hl === color)
    commit(restyle(runsRef.current, sel.start, sel.end, { hl: color && !already ? color : null }), sel.end)
  }

  // Word count of the highlighted fragment (or, with nothing highlighted, the whole text).
  const [countOpen, setCountOpen] = useState(false)
  const selectedText = selection ? readableText(runs, selection.start, selection.end) : ''

  // The highlighted word or phrase goes into the vocabulary as one card:
  // the student's own, or (for the teacher) this classroom's student's.
  const [notice, setNotice] = useState('')
  const noticeTimer = useRef(null)
  const say = (text) => { setNotice(text); clearTimeout(noticeTimer.current); noticeTimer.current = setTimeout(() => setNotice(''), 4000) }
  const [addingTerm, setAddingTerm] = useState(false)
  const addToVocabulary = async (term) => {
    const clean = term.trim().replace(/\s+/g, ' ').replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, '')
    if (!clean) { say('Highlight an English word or phrase first'); return }
    if (clean.split(' ').length > 10) { say('That is too long for a card: up to 10 words'); return }
    setAddingTerm(true)
    try {
      const result = await api.addBoardWords([clean], classroomId)
      const where = result.student ? `${result.student}'s vocabulary` : 'your vocabulary'
      say(result.added ? `“${clean}” added to ${where}` : result.skipped?.length ? `No dictionary entry for “${clean}”` : `“${clean}” is already in ${where}`)
    } catch (err) {
      say(err.message)
    } finally {
      setAddingTerm(false)
    }
  }
  const [dictionaryOpen, setDictionaryOpen] = useState(false)

  // The AI feedback beside the page: staff only (the partner reads it), on
  // unless the teacher hid it in this browser.
  const showsFeedback = user.role !== 'STUDENT'
  const [feedbackOn, setFeedbackOn] = useState(() => { try { return localStorage.getItem('writing.aiPanel') !== '0' } catch { return true } })
  const toggleFeedback = (on) => {
    setFeedbackOn(on)
    try { localStorage.setItem('writing.aiPanel', on ? '1' : '0') } catch { /* storage unavailable */ }
  }
  privateSelRef.current = showsFeedback && feedbackOn
  // Opening the AI check takes back a selection already shown to the others.
  useEffect(() => { if (showsFeedback && feedbackOn) shareSelection(null) }, [feedbackOn]) // eslint-disable-line react-hooks/exhaustive-deps

  // The AI checks the piece the teacher selects (Galina, 2026-12-05).
  const canAskAi = showsFeedback && feedbackOn && user.role !== 'PARTNER'
  const selectedPiece = useMemo(() => (canAskAi && selection ? pieceOf(runs, selection.start, selection.end) : ''), [canAskAi, selection, runs])
  const [aiAsk, setAiAsk] = useState(null) // { text, unknown, words, n }
  const [aiBusy, setAiBusy] = useState(false)
  const askAi = async () => {
    const sel = currentSelection()
    const piece = sel && sel.end > sel.start ? pieceOf(runsRef.current, sel.start, sel.end) : ''
    if (!countWords(piece)) { say('Select a piece of the student’s text first'); return }
    // Words the dictionary does not know go to the AI as a hint.
    let unknown = []
    try { unknown = unknownWords(await loadSpeller(), piece) } catch { /* no dictionary: the AI still checks */ }
    setAiAsk({ text: piece, unknown, words: countWords(piece), n: Date.now() })
  }
  // «Check with AI» right under the end of the selection.
  const [aiChip, setAiChip] = useState(null)
  useLayoutEffect(() => {
    const root = editorRef.current
    const wrap = root?.parentElement
    const range = root && wrap && selection && countWords(selectedPiece) ? rangeOf(root, selection.start, selection.end) : null
    const r = range ? [...range.getClientRects()].filter((rect) => rect.width > 1).at(-1) : null
    if (!r) { setAiChip(null); return }
    const host = wrap.getBoundingClientRect()
    setAiChip({
      x: Math.max(8, Math.min(r.right - host.left - 40, wrap.clientWidth - 180)),
      y: r.bottom - host.top + wrap.scrollTop + 6,
    })
  }, [selection, runs, selectedPiece])
  // The analysis' grammar, vocabulary and style marks, underlined in the text.
  const [aiMarks, setAiMarks] = useState([])
  const located = useMemo(() => locateMarks(runs, aiMarks), [runs, aiMarks])
  const canApply = actor.tracked && user.role !== 'PARTNER'
  const applyMark = (id) => {
    const spot = locateMarks(runsRef.current, aiMarks).find((m) => m.id === id)
    setAiTip(null)
    if (!spot) { say('That phrase is no longer in the text'); return }
    commit(applyEdit(runsRef.current, spot.start, spot.end, spot.mark.fix, actor).runs, null)
  }
  // Every mark of these types becomes the teacher's suggestion — one ⌘Z undoes it.
  const applyAllMarks = (types) => {
    const spots = locateMarks(runsRef.current, aiMarks).filter((m) => types.includes(m.mark.type))
    setAiTip(null)
    if (!spots.length) { say('Nothing left to apply'); return }
    let next = runsRef.current
    for (const spot of [...spots].reverse()) next = applyEdit(next, spot.start, spot.end, spot.mark.fix, actor).runs
    commit(next, null)
    say(`${spots.length} suggestion${spots.length === 1 ? '' : 's'} added — accept or reject them as usual`)
  }
  const [aiTip, setAiTip] = useState(null)
  const aiTipTimer = useRef(null)
  const showAiTip = (el) => {
    clearTimeout(aiTipTimer.current)
    const id = Number(el.dataset.ai)
    if (aiTip?.id === id) return
    const wrap = editorRef.current.parentElement
    const host = wrap.getBoundingClientRect()
    const rect = el.getBoundingClientRect()
    const below = rect.bottom - host.top + 140 < wrap.clientHeight
    setAiTip({
      id,
      above: !below,
      x: Math.max(8, Math.min(rect.left - host.left, wrap.clientWidth - 340)),
      y: (below ? rect.bottom + 6 : rect.top - 6) - host.top + wrap.scrollTop,
    })
  }
  const hideAiTipSoon = () => { clearTimeout(aiTipTimer.current); aiTipTimer.current = setTimeout(() => setAiTip(null), 300) }
  useEffect(() => () => clearTimeout(aiTipTimer.current), [])
  // A run's text with the AI's underlines and, outside them, the spelling ones.
  const decorate = (run, runStart, doc) => {
    const runEnd = runStart + run.text.length
    const inside = located.filter((m) => m.start < runEnd && m.end > runStart)
    if (!inside.length) return withSpelling(run.text, runStart, doc)
    const parts = []
    let at = runStart
    for (const m of inside) {
      const from = Math.max(m.start, runStart)
      const to = Math.min(m.end, runEnd)
      if (from > at) parts.push(<Fragment key={`t${at}`}>{withSpelling(run.text.slice(at - runStart, from - runStart), at, doc)}</Fragment>)
      parts.push(<span key={`m${from}`} className={`ai-mark ${m.mark.type}`} data-ai={m.id}>{run.text.slice(from - runStart, to - runStart)}</span>)
      at = to
    }
    if (at < runEnd) parts.push(<Fragment key={`t${at}`}>{withSpelling(run.text.slice(at - runStart), at, doc)}</Fragment>)
    return parts
  }

  // A click on a mark offers accept/reject; anywhere else the browser's own
  // caret, double-click-word and triple-click-line behaviour applies.
  const handleClick = (event) => {
    const markEl = event.target.closest?.('[data-ai]')
    if (markEl) showAiTip(markEl)
    const index = Number(event.target.closest?.('[data-run]')?.dataset.run ?? event.target.dataset?.run)
    const run = runsRef.current[index]
    if (!run || run.kind === 'base' || run.kind === 'image') { setPopover(null); return }
    const rect = event.target.getBoundingClientRect()
    const host = editorRef.current.parentElement.getBoundingClientRect()
    setPopover({ index, x: rect.left - host.left, y: rect.bottom - host.top + 6 })
  }

  // Next to a picture or a screenshot box there is no text for the browser to
  // put the caret into, and a click there sent it to the very start of the
  // document — typing "under the screenshot" landed at the top. A click that
  // doesn't land in text goes to the line right under the picture above it.
  const handleMouseUp = (event) => {
    const root = editorRef.current
    if (!root || event.button !== 0 || !window.getSelection()?.isCollapsed) return
    const r = document.caretRangeFromPoint?.(event.clientX, event.clientY)
    const node = r?.startContainer
    if (node?.nodeType === Node.TEXT_NODE && root.contains(node) && !node.parentElement.closest('.run.image')) {
      const box = r.getBoundingClientRect()
      if (box.height && event.clientY >= box.top - 4 && event.clientY <= box.bottom + 4) return // real text: the browser got it right
      // An empty line between paragraphs is only a line break, whose caret
      // box has no height: the browser still put the caret on that line,
      // unless it fell back to the very start of the document.
      if (offsetOf(root, node, r.startOffset) > 0) return
    }
    // Only a picture right above the click (its row, or the gap just under
    // it) — a click far below must never pull the caret up to it.
    const pictures = [...root.querySelectorAll('.run.image')].filter((el) => {
      const box = el.getBoundingClientRect()
      return box.bottom <= event.clientY + 2 && event.clientY - box.bottom < 40
    })
    const above = pictures[pictures.length - 1]
    if (!above) return
    const index = Number(above.dataset.run)
    let at = 0
    for (let i = 0; i <= index; i++) at += runsRef.current[i].text.length
    if (fullText(runsRef.current)[at] === '\n') at += 1
    setCaret(root, at)
  }

  const resolve = (index, accept) => {
    commit(resolveOne(runsRef.current, index, accept), null)
    setPopover(null)
  }

  // A student's double-click on a word opens its card ("Add to my words").
  const [wordCard, setWordCard] = useState(null)
  const handleDoubleClick = (event) => {
    if (!wordPicker) return
    const selection = window.getSelection()
    const node = selection?.anchorNode
    if (!node || node.nodeType !== Node.TEXT_NODE) return
    const found = wordAt(node.textContent, Math.min(selection.anchorOffset, node.textContent.length - 1))
    if (!found || !isEnglishWord(found.word)) return
    const host = editorRef.current.parentElement.getBoundingClientRect()
    setTip(null)
    setWordCard({ word: found.word.toLowerCase(), x: Math.max(8, Math.min(event.clientX - host.left, host.width - 300)), y: Math.max(8, Math.min(event.clientY - host.top + 14, host.height - 270)) })
  }

  // A word underlined as misspelt: its spelling first — the closest words from
  // the dictionary, a click puts one in — and the translation of the first,
  // not of the misspelt word (Galina, 2026-12-05: «переводит слово, даже если
  // оно написано неправильно, и не исправляет написание»).
  const [spellTip, setSpellTip] = useState(null)
  const spellTipTimer = useRef(null)
  const showSpellTip = (el) => {
    clearTimeout(spellTipTimer.current)
    const root = editorRef.current
    const word = el.textContent
    const from = offsetOf(root, el.firstChild ?? el, 0)
    if (spellTip?.from === from && spellTip.word === word) return
    const wrap = root.parentElement
    const host = wrap.getBoundingClientRect()
    const rect = el.getBoundingClientRect()
    const below = rect.bottom - host.top + 120 < wrap.clientHeight
    const fixes = speller ? suggestFixes(speller, word).map((s) => s.word) : []
    setSpellTip({
      word, from, fixes, entry: null,
      above: !below,
      x: Math.max(8, Math.min(rect.left - host.left, wrap.clientWidth - 300)),
      y: (below ? rect.bottom + 6 : rect.top - 6) - host.top + wrap.scrollTop,
    })
    if (fixes[0]) {
      lookupWord(fixes[0]).then((entry) => {
        if (entry) setSpellTip((t) => (t && t.from === from && t.word === word ? { ...t, entry } : t))
      })
    }
  }
  const hideSpellTipSoon = () => { clearTimeout(spellTipTimer.current); spellTipTimer.current = setTimeout(() => setSpellTip(null), 300) }
  useEffect(() => () => clearTimeout(spellTipTimer.current), [])
  const canSpellFix = loaded && user.role !== 'PARTNER'
  const applySpelling = (fix) => {
    const t = spellTip
    setSpellTip(null)
    if (!t) return
    if (fullText(runsRef.current).slice(t.from, t.from + t.word.length) !== t.word) { say('That word has changed'); return }
    commit(applyEdit(runsRef.current, t.from, t.from + t.word.length, fix, actor).runs, null)
  }

  // Hover dictionary over the document.
  const [tip, setTip] = useState(null)
  const tipTimer = useRef(null)
  const tipWordRef = useRef(null)
  const handleMouseMove = (event) => {
    // Over an AI underline its fix shows, not the dictionary.
    const markEl = event.target.closest?.('[data-ai]')
    if (markEl) { tipWordRef.current = null; clearTimeout(tipTimer.current); setTip(null); setSpellTip(null); showAiTip(markEl); return }
    if (aiTip) hideAiTipSoon()
    // Over a misspelt word its spelling shows, not the dictionary.
    const spellEl = event.target.closest?.('.spell-err')
    if (spellEl) { tipWordRef.current = null; clearTimeout(tipTimer.current); setTip(null); showSpellTip(spellEl); return }
    if (spellTip) hideSpellTipSoon()
    let range = null
    if (document.caretRangeFromPoint) range = document.caretRangeFromPoint(event.clientX, event.clientY)
    else if (document.caretPositionFromPoint) {
      const pos = document.caretPositionFromPoint(event.clientX, event.clientY)
      if (pos) { range = { startContainer: pos.offsetNode, startOffset: pos.offset } }
    }
    const node = range?.startContainer
    const found = node && node.nodeType === Node.TEXT_NODE ? wordAt(node.textContent, Math.min(range.startOffset, node.textContent.length - 1)) : null
    const word = found?.word ?? null
    if (!word) { if (tipWordRef.current) { tipWordRef.current = null; clearTimeout(tipTimer.current); setTip(null) } return }
    if (word === tipWordRef.current) return
    tipWordRef.current = word
    clearTimeout(tipTimer.current)
    setTip(null)
    // The tip is absolutely positioned inside the scrolling wrap, so the
    // wrap's scroll offset has to be added, or it lands above the visible
    // area for any word that sits higher than the scroll position.
    const wrap = editorRef.current.parentElement
    const host = wrap.getBoundingClientRect()
    const pointerY = event.clientY - host.top + wrap.scrollTop
    const below = event.clientY - host.top + 80 < wrap.clientHeight
    const at = {
      x: Math.max(8, Math.min(event.clientX - host.left + 12, wrap.clientWidth - 280)),
      y: below ? pointerY + 18 : pointerY - 60,
    }
    tipTimer.current = setTimeout(async () => {
      const entry = await lookupWord(word)
      if (tipWordRef.current === word && entry) setTip({ ...at, word, entry })
    }, 350)
  }

  const pending = runs.filter((r) => r.kind !== 'base').length
  const words = plainText(runs).trim().split(/\s+/).filter(Boolean).length

  return (
    <div className={`writing ${embedded ? 'embedded' : ''}`}>
      <div className="writing-bar">
        <div className="writing-title">
          {onClose && <button className="chip-back" onClick={onClose} title="Back">{backLabel}</button>}
          <strong>{title ?? 'Writing'}</strong>
          {subtitle && <span className="muted"> · {subtitle}</span>}
          <span className="muted writing-stats"> · {words} words{selectedText ? ` (${countWords(selectedText)} selected)` : ''}{pending ? ` · ${pending} suggestion${pending === 1 ? '' : 's'}` : ''}</span>
          {notice && <span className="writing-notice"> {notice}</span>}
        </div>
        <div className="row-actions">
          {!docKey && classroomId && (
            // The cabinet's homework documents; in a call they open in a new
            // tab so the lesson stays where it is.
            <button className="tool" onMouseDown={(e) => e.preventDefault()} onClick={() => (onHomework ? onHomework() : window.open(`/classroom/${classroomId}/homework`, '_blank'))} title="Homework documents — one per assignment, edited together live">Homework</button>
          )}
          {pending > 0 && (
            <>
              <button className="tool accept" onClick={() => commit(resolveAll(runsRef.current, true), null)} title="Apply every correction to the text">Accept all changes</button>
              <button className="tool" onClick={() => commit(resolveAll(runsRef.current, false), null)} title="Discard every correction">Reject all</button>
            </>
          )}
          {/* mousedown is swallowed so the text selection survives the click. */}
          <span className="marker-tool">
            <button className={`tool ${countOpen ? 'active' : ''}`} onMouseDown={(e) => e.preventDefault()} onClick={() => setCountOpen((v) => !v)} title="How many words are in the highlighted fragment">Word count</button>
            {countOpen && (
              <span className="marker-menu word-count-menu" onMouseDown={(e) => e.preventDefault()}>
                {selectedText
                  ? <span><strong>{countWords(selectedText)}</strong> words · {selectedText.replace(/\s/g, '').length} characters (no spaces) in the selection</span>
                  : <span>Highlight a fragment to count it · the whole text: <strong>{words}</strong> words</span>}
              </span>
            )}
          </span>
          <button className="tool" onMouseDown={(e) => e.preventDefault()} onClick={() => addToVocabulary(selectedText)} disabled={addingTerm || !selectedText} title="Put the highlighted word or phrase into the vocabulary, as one card">
            {addingTerm ? 'Adding…' : '+ Vocabulary'}
          </button>
          <button className={`tool ${dictionaryOpen ? 'active' : ''}`} onMouseDown={(e) => e.preventDefault()} onClick={() => setDictionaryOpen((v) => !v)} title="Dictionary: any word or phrase, Russian ⇄ English">Dictionary</button>
          {showsFeedback && (
            <button className={`tool ${feedbackOn ? 'active' : ''}`} onMouseDown={(e) => e.preventDefault()} onClick={() => toggleFeedback(!feedbackOn)} title="The AI checks the piece of text you select: mistakes and more academic wording — only teachers see it">AI feedback</button>
          )}
          <button className="tool" onMouseDown={(e) => e.preventDefault()} onClick={toggleHeading} title="Make the line a heading">Heading</button>
          <span className="marker-tool">
            <button className="tool" onMouseDown={(e) => e.preventDefault()} onClick={() => highlight(marker)} title="Highlight the selected text">
              <span className={`marker-swatch hl-${marker}`} />Marker
            </button>
            <button className="tool marker-more" onMouseDown={(e) => e.preventDefault()} onClick={() => setMarkerMenu((v) => !v)} title="Marker colour" aria-label="Marker colour">▾</button>
            {markerMenu && (
              <span className="marker-menu" onMouseDown={(e) => e.preventDefault()}>
                {HIGHLIGHTS.map((color) => (
                  <button key={color} className={`marker-swatch big hl-${color} ${color === marker ? 'on' : ''}`} onClick={() => { setMarker(color); highlight(color) }} title={color} aria-label={color} />
                ))}
                <button className="tool" onClick={() => highlight(null)} title="Remove highlighting from the selection">Clear</button>
              </span>
            )}
          </span>
          <button className={`tool ${autocorrect ? 'active' : ''}`} onMouseDown={(e) => e.preventDefault()} onClick={toggleAutocorrect} title="Fix common typos as you type (teh → the, i → I, capital letters) and underline misspellings">
            Autocorrect {autocorrect ? 'on' : 'off'}
          </button>
          <button className={`tool ${vimOn ? 'active' : ''}`} onMouseDown={(e) => e.preventDefault()} onClick={toggleVim} title="Vim keys: Esc (or jk quickly; Ctrl+C on a Mac) for normal mode — hjkl, w b e, dd, yy, p, u, v for visual, V for lines; i to type again">
            {vimOn ? `Vim: ${{ insert: 'INSERT', normal: 'NORMAL', visual: 'VISUAL', vline: 'V-LINE' }[vimMode]}` : 'Vim off'}
          </button>
          <button className="tool" onMouseDown={(e) => e.preventDefault()} onClick={addSlot} title="Make a place for a screenshot where the caret is — drag a screenshot onto it later, or click it and paste">Screenshot</button>
        </div>
      </div>

      {error && <div className="error">{error}</div>}

      <div className="writing-body">
      <nav className="writing-outline" aria-label="Tabs">
        <div className="writing-outline-title">Contents</div>
        {[null, ...tabs].map((tabId, i) => (
          <div key={tabId ?? 'first'} className={`writing-tab ${tabId === activeTab ? 'active' : ''}`}>
            {renaming === (tabId ?? '') ? (
              <input
                className="writing-tab-name"
                autoFocus
                defaultValue={tabNames[tabId ?? ''] ?? ''}
                placeholder={`Tab ${i + 1}`}
                maxLength={80}
                onFocus={(e) => e.target.select()}
                onBlur={(e) => (e.target.dataset.cancel ? setRenaming(null) : renameTab(tabId, e.target.value))}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') e.target.dataset.cancel = '1'
                  if (e.key === 'Enter' || e.key === 'Escape') e.target.blur()
                }}
              />
            ) : (
              <button
                className="writing-outline-item"
                onClick={() => setActiveTab(tabId)}
                onDoubleClick={() => user.role !== 'PARTNER' && setRenaming(tabId ?? '')}
                title={user.role !== 'PARTNER' ? 'Double-click to rename' : undefined}
              >
                {tabLabel(tabId, i + 1)}
              </button>
            )}
            {renaming !== (tabId ?? '') && user.role !== 'PARTNER' && (
              <button className="writing-tab-rename" onClick={() => setRenaming(tabId ?? '')} title="Rename" aria-label={`Rename ${tabLabel(tabId, i + 1)}`}>✎</button>
            )}
            {tabId && user.role !== 'STUDENT' && renaming !== tabId && (
              <button className="writing-tab-remove" onClick={() => removeTab(tabId, tabLabel(tabId, i + 1))} title={`Delete ${tabLabel(tabId, i + 1)}`} aria-label={`Delete ${tabLabel(tabId, i + 1)}`}>×</button>
            )}
          </div>
        ))}
        {user.role !== 'PARTNER' && (
          <button className="writing-outline-item writing-tab-add" onClick={addTab} title="A new tab — a separate page with its own text">+ New tab</button>
        )}
      </nav>
      <div className="writing-page-wrap" onClick={(e) => { if (e.target === e.currentTarget) setPopover(null) }}>
        {remoteRects.map((r) => (
          <div key={r.key} className="writing-remote-sel" style={{ left: r.left, top: r.top, width: r.width, height: r.height }}>
            {r.label && <span className="writing-remote-sel-name">{r.label}</span>}
          </div>
        ))}
        <div
          ref={editorRef}
          className={`writing-page notranslate${vimOn && vimMode !== 'insert' ? ' vim-normal' : ''}`}
          translate="no"
          contentEditable={loaded}
          suppressContentEditableWarning
          spellCheck={false}
          onClick={handleClick}
          onMouseUp={handleMouseUp}
          onDoubleClick={handleDoubleClick}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => { tipWordRef.current = null; clearTimeout(tipTimer.current); setTip(null); if (aiTip) hideAiTipSoon(); if (spellTip) hideSpellTipSoon() }}
          onDragOver={(e) => {
            if (![...(e.dataTransfer?.types ?? [])].includes('Files')) return
            e.preventDefault()
            const spot = dropSpot(e)
            if (spot) setDropLine(spot)
          }}
          onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setDropLine(null) }}
          onDrop={(e) => {
            const f = [...(e.dataTransfer?.files ?? [])].find((file) => file.type.startsWith('image/'))
            if (!f) { setDropLine(null); return }
            e.preventDefault()
            const spot = dropSpot(e)
            setDropLine(null)
            insertImage(f, spot?.offset ?? totalLength(runsRef.current))
          }}
          data-placeholder={actor.tracked ? 'The student has not written anything yet.' : 'Write your text here…'}
        >
          {(() => { let at = 0; let slotCount = 0; const doc = fullText(runs); return runs.map((run, index) => { const start = at; at += run.text.length; const ordinal = run.kind === 'image' && !run.src ? slotCount++ : null; return ordinal !== null ? (
            <span key={index} data-run={index} contentEditable={false}
              className={`run image slot ${activeSlot === ordinal ? 'active' : ''} ${overSlot === ordinal ? 'over' : ''}`}
              onClick={(e) => { e.stopPropagation(); setActiveSlot(ordinal) }}
              onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setOverSlot(ordinal) }}
              onDragLeave={() => setOverSlot(null)}
              onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setOverSlot(null); fillSlot(ordinal, e.dataTransfer?.files?.[0]) }}>
              {/* Label and × are drawn by CSS (::before), never as text nodes:
                  anything textual in here would count as characters of the
                  document and shift every offset after the box. */}
              <span className="slot-label" data-label={fillingSlot === ordinal ? 'Uploading…' : activeSlot === ordinal ? `Now paste the screenshot: ${isMac ? '⌘V' : 'Ctrl+V'}` : 'Screenshot — drag it here, or click and paste'} />
              <button type="button" className="slot-remove" title="Remove this box" aria-label="Remove this box" onClick={(e) => { e.stopPropagation(); removeSlot(ordinal) }} />
              <span className="obj">{run.text}</span>
            </span>
          ) : run.kind === 'image' ? (
            // The placeholder character keeps text offsets honest; the picture is decoration.
            <span key={index} data-run={index} className="run image" contentEditable={false}>
              <img src={run.src} alt="" draggable={false} />
              <span className="obj">{run.text}</span>
            </span>
          ) : (
            <span key={index} data-run={index} className={`run ${run.kind}${run.h ? ' h1' : ''}${run.hl ? ` hl-${run.hl}` : ''}`}>
              {/* A struck line break is shown as ↵ (same length), so the lines it joins already read as joined. */}
              {run.kind === 'del' ? run.text.replace(/\n/g, '↵') : decorate(run, start, doc)}
            </span>
          ) }) })()}
          {/* A line break at the very end only shows (and takes the caret) with something after it. */}
          {fullText(runs).endsWith('\n') && <br />}
        </div>

        {dropLine && (() => {
          const page = editorRef.current?.getBoundingClientRect()
          const wrap = editorRef.current?.parentElement.getBoundingClientRect()
          return <div className="writing-drop-line" style={{ top: dropLine.top, left: page && wrap ? page.left - wrap.left + 12 : 24, width: page ? page.width - 24 : undefined }} />
        })()}
        {wordCard && <WordCard word={wordCard.word} x={wordCard.x} y={wordCard.y} onClose={() => setWordCard(null)} />}
        {aiTip && (() => {
          const spot = located.find((m) => m.id === aiTip.id)
          if (!spot) return null
          return (
            <div
              className={`writing-popover ai-tip ${spot.mark.type}${aiTip.above ? ' above' : ''}`}
              style={{ left: aiTip.x, top: aiTip.y }}
              role="tooltip"
              onMouseEnter={() => clearTimeout(aiTipTimer.current)}
              onMouseLeave={hideAiTipSoon}
              onMouseDown={(e) => e.preventDefault()}
            >
              <span className="ai-tip-label">{markLabel(spot.mark)}</span>
              <span className="ai-tip-change">
                <span className="ai-tip-quote">{fullText(runs).slice(spot.start, spot.end)}</span> → <strong className="ai-tip-fix">{spot.mark.fix}</strong>
              </span>
              {spot.mark.why && <span className="ai-tip-why">{spot.mark.why}</span>}
              {canApply && <button type="button" className="ai-tip-apply" onClick={() => applyMark(spot.id)}>Apply</button>}
            </div>
          )
        })()}
        {spellTip && !aiTip && !wordCard && (
          <div
            className={`writing-popover ai-tip spell-tip${spellTip.above ? ' above' : ''}`}
            style={{ left: spellTip.x, top: spellTip.y }}
            role="tooltip"
            onMouseEnter={() => clearTimeout(spellTipTimer.current)}
            onMouseLeave={hideSpellTipSoon}
            onMouseDown={(e) => e.preventDefault()}
          >
            <span className="ai-tip-label">Spelling</span>
            {spellTip.fixes.length ? (
              <span className="ai-tip-change">
                <span className="ai-tip-quote">{spellTip.word}</span> →{' '}
                {spellTip.fixes.map((fix) => (canSpellFix
                  ? <button key={fix} type="button" className="spell-tip-fix" onClick={() => applySpelling(fix)} title="Put this word in">{fix}</button>
                  : <strong key={fix} className="ai-tip-fix">{fix} </strong>))}
              </span>
            ) : (
              <span className="ai-tip-why">No such word in the dictionary, and nothing close to it.</span>
            )}
            {spellTip.entry && (
              <span className="ai-tip-why"><strong>{spellTip.fixes[0]}</strong>{spellTip.entry.transcription ? ` ${spellTip.entry.transcription}` : ''} — {spellTip.entry.translation}</span>
            )}
          </div>
        )}
        {aiChip && (
          <button
            type="button"
            className="writing-ai-chip"
            style={{ left: aiChip.x, top: aiChip.y }}
            onMouseDown={(e) => e.preventDefault()} // the selection stays
            onClick={askAi}
            disabled={aiBusy}
            title="The AI checks only the selected text; the student does not see your selection"
          >
            {aiBusy ? 'Checking…' : 'Check with AI'}
          </button>
        )}
        {tip && !wordCard && !aiTip && !spellTip && (
          <div className="writing-popover word-tip" style={{ left: tip.x, top: tip.y }}>
            <span><strong>{tip.word}</strong>{tip.entry.transcription ? ` ${tip.entry.transcription}` : ''} — {tip.entry.translation}</span>
          </div>
        )}
        {popover && (
          <div className="writing-popover" style={{ left: popover.x, top: popover.y }}>
            <span className="muted">{runs[popover.index]?.kind === 'ins' ? 'Suggested insertion' : 'Suggested deletion'}</span>
            <button className="tool" onClick={() => resolve(popover.index, true)}>Accept</button>
            <button className="tool" onClick={() => resolve(popover.index, false)}>Reject</button>
          </div>
        )}
      </div>
      {showsFeedback && feedbackOn && (
        <WritingFeedback
          docKey={key}
          readOnly={user.role === 'PARTNER'}
          ask={aiAsk}
          selectedWords={countWords(selectedPiece)}
          onAsk={askAi}
          onBusy={setAiBusy}
          onMarks={setAiMarks}
          onApplyAll={applyAllMarks}
          onClose={() => toggleFeedback(false)}
        />
      )}
      </div>

      {dictionaryOpen && <DictionaryPanel onClose={() => setDictionaryOpen(false)} onAdd={(term) => addToVocabulary(term)} />}

      <div className="writing-hint muted">
        {actor.tracked
          ? 'Type to suggest: your insertions show green, deletions strike through. Click a mark to accept or reject it.'
          : 'Your teacher’s corrections appear as marks. Click one to accept or reject it, or use Accept all.'}
      </div>
    </div>
  )
}
