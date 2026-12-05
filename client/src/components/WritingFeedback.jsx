import { useEffect, useRef, useState } from 'react'
import { api } from '../api'

// Writing's AI check, beside the page, for the teacher only (never rendered
// for a student, and the server refuses them too). The teacher selects a
// piece of the student's text with the mouse and presses «Check with AI»
// (next to the selection, or here); only that piece is checked, and its
// marks join the ones of the pieces checked before (Galina, 2026-12-05: «чтобы
// проверялся текст, который я выделяю мышкой … AI проверяет только выделенный
// кусок, но проверяет хорошо»). While this panel is open, her selection is not
// shown to the student (Writing keeps it to itself).
// Only marks in the text: grammar, vocabulary and spelling underlined red,
// phrases that could be more academic blue, the fix on hover. The panel hands
// the marks to Writing through onMarks.

const SHOWN = 'writing.aiMarks' // which underlines this browser shows

const shownMarks = () => {
  try { return { fix: true, style: true, ...JSON.parse(localStorage.getItem(SHOWN) ?? '{}') } } catch { return { fix: true, style: true } }
}

// What goes under the text: mistakes (`fix`) and the academic rewrites (`style`).
export function marksOf(result, shown) {
  if (!result) return []
  const out = []
  if (shown.fix) for (const m of result.mistakes ?? []) out.push({ ...m, type: 'fix', context: m.context ?? '' })
  if (shown.style) for (const m of result.academic ?? []) out.push({ ...m, type: 'style', context: m.context ?? '' })
  return out
}

const KINDS = [['grammar', 'grammar'], ['vocabulary', 'vocabulary'], ['spelling', 'spelling']]
const clock = (at) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
const plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`

// `ask` is { text, unknown, n } — a new n is a new request (from the button
// beside the selection, or from this panel's own button through onAsk).
// `selectedWords`: how many words of the student's text are selected now.
export default function WritingFeedback({ docKey, readOnly, ask, selectedWords, onAsk, onMarks, onApplyAll, onBusy, onClose }) {
  const [data, setData] = useState(null) // the server's view: { result, words, updatedAt, last, state }
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [off, setOff] = useState(false) // no AI on this server
  const [shown, setShown] = useState(shownMarks)
  const seq = useRef(0)

  useEffect(() => {
    let live = true
    seq.current++
    setData(null)
    setError('')
    setOff(false)
    setBusy(false)
    api.writingFeedback(docKey).then((view) => { if (live) setData(view) }).catch((err) => { if (live) setError(err.message) })
    return () => { live = false }
  }, [docKey])

  useEffect(() => { onBusy?.(busy) }, [busy]) // eslint-disable-line react-hooks/exhaustive-deps

  // A request for a selected piece.
  useEffect(() => {
    if (!ask || readOnly) return
    const mine = ++seq.current
    setBusy(true)
    setError('')
    api.checkWritingPiece(docKey, ask.text, ask.unknown).then((view) => {
      if (mine !== seq.current) return
      setData(view)
      if (view.state === 'busy') setError('Another check is still running — try again in a moment.')
    }).catch((err) => {
      if (mine !== seq.current) return
      setError(err.message)
      if (err.status === 503 || err.status === 403) setOff(true)
    }).finally(() => { if (mine === seq.current) setBusy(false) })
    // A new ask (its n) is what starts a check; the key change resets above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ask?.n])

  const clear = async () => {
    const mine = ++seq.current
    try {
      const view = await api.clearWritingMarks(docKey)
      if (mine === seq.current) { setData(view); setError('') }
    } catch (err) {
      if (mine === seq.current) setError(err.message)
    }
  }

  const result = data?.result ?? null

  // The underlines follow the check on screen; none once the panel closes.
  useEffect(() => { onMarks(marksOf(result, shown)) }, [result, shown]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onMarks([]), []) // eslint-disable-line react-hooks/exhaustive-deps
  const show = (which, on) => {
    setShown((was) => {
      const next = { ...was, [which]: on }
      try { localStorage.setItem(SHOWN, JSON.stringify(next)) } catch { /* storage unavailable */ }
      return next
    })
  }
  const mistakes = result?.mistakes ?? []
  const byKind = KINDS.map(([kind, label]) => [label, mistakes.filter((m) => m.kind === kind).length]).filter(([, n]) => n > 0)
  const academic = result?.academic?.length ?? 0
  const last = data?.last

  let status = null
  if (off) status = <span className="writing-ai-error">{error}</span>
  else if (error) status = <span className="writing-ai-error">{error}</span>
  else if (!data) status = 'Loading…'
  else if (busy) status = `Checking ${plural(ask?.words ?? 0, 'word')}… a long piece takes up to a minute.`
  else if (data.state === 'empty') status = 'Select some of the student’s own text.'
  else if (data.state === 'long') status = 'Too long to check at once: select less.'
  else if (last) status = `Checked ${plural(last.words, 'word')} at ${clock(last.at)}: ${plural(last.mistakes, 'mistake')}, ${last.academic} more academic.`
  else if (result && data.updatedAt) status = `Last checked at ${clock(data.updatedAt)}.`

  return (
    <aside className="writing-ai" aria-label="AI feedback">
      <div className="writing-ai-head">
        <strong>AI check</strong>
        <span className="muted">only teachers see this</span>
        <button className="writing-ai-close" onClick={onClose} title="Hide the AI check" aria-label="Hide the AI feedback">×</button>
      </div>

      {!readOnly && !off && (
        <div className="writing-ai-ask">
          <button
            type="button"
            className="writing-ai-check"
            onMouseDown={(e) => e.preventDefault()} // keeps the selection in the text
            onClick={onAsk}
            disabled={busy || !selectedWords}
          >
            {busy ? 'Checking…' : selectedWords ? `Check the selection with AI (${plural(selectedWords, 'word')})` : 'Check the selection with AI'}
          </button>
          <p className="muted writing-ai-note">
            Select a piece of the student’s text with the mouse — a sentence, a paragraph, or ⌘A for everything — and press Check.
            While this panel is open, the student does not see what you select.
          </p>
        </div>
      )}
      {status && <div className="writing-ai-status muted">{status}</div>}

      {result && (
        <div className={`writing-ai-result ${busy ? 'dim' : ''}`}>
          <div className="writing-ai-marks">
            <div className="writing-ai-toggle">
              <label>
                <input type="checkbox" checked={shown.fix} onChange={(e) => show('fix', e.target.checked)} />
                <span className="writing-ai-sample fix">abc</span>
                <span>
                  Mistakes <strong>{mistakes.length}</strong>
                  {byKind.length > 0 && <span className="muted"> · {byKind.map(([label, n]) => `${label} ${n}`).join(', ')}</span>}
                </span>
              </label>
              {!readOnly && shown.fix && mistakes.length > 0 && (
                <button type="button" className="writing-ai-apply" onClick={() => onApplyAll(['fix'])} title="Every underlined grammar, vocabulary and spelling fix becomes your suggestion in the text">Apply all</button>
              )}
            </div>
            <div className="writing-ai-toggle">
              <label>
                <input type="checkbox" checked={shown.style} onChange={(e) => show('style', e.target.checked)} />
                <span className="writing-ai-sample style">abc</span>
                <span>More academic <strong>{academic}</strong></span>
              </label>
              {!readOnly && shown.style && academic > 0 && (
                <button type="button" className="writing-ai-apply" onClick={() => onApplyAll(['style'])} title="Every more academic wording becomes your suggestion in the text">Apply all</button>
              )}
            </div>
            <p className="muted writing-ai-note">
              {mistakes.length || academic
                ? `${result.pieces > 1 ? `${result.pieces} checked pieces, ${plural(result.words, 'word')}. ` : ''}Hover over an underline to see the fix${readOnly ? '' : '; Apply makes it your suggestion'}.`
                : 'Nothing to correct in what was checked.'}
            </p>
            {!readOnly && <button type="button" className="writing-ai-retry" onClick={clear}>Clear the AI marks</button>}
          </div>
        </div>
      )}
    </aside>
  )
}
