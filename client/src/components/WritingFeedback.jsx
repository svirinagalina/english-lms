import { useEffect, useRef, useState } from 'react'
import { api } from '../api'

// Writing's AI check, beside the page, for the teacher only (never rendered
// for a student, and the server refuses them too). It checks every text the
// learner wrote in the document as soon as it opens, and again a few seconds
// after the learner stops typing; the server answers from what it stored when
// the text has not changed, so reopening costs nothing.
// Only marks in the text: grammar, vocabulary and spelling underlined red,
// phrases that could be more academic blue, the fix on hover (Galina,
// 2026-12-02: «надо ии проверку по всем текстах на более академическую
// формулировку + орфографию неправильное употребление словаря и грамматики,
// остальное вообще все убери оттуда» — the exam picker, score, criteria and
// content advice are gone). The panel hands the marks to Writing through onMarks.

const SHOWN = 'writing.aiMarks' // which underlines this browser shows
const AFTER_TYPING_MS = 5000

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

export default function WritingFeedback({ docKey, text, readOnly, onMarks, onApplyAll, onClose }) {
  const [data, setData] = useState(null) // the server's view: { result, fresh, words, state, … }
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [off, setOff] = useState(false) // no AI on this server: stop asking
  const [retry, setRetry] = useState(0)
  const [shown, setShown] = useState(shownMarks)
  const seq = useRef(0)
  const retryTimer = useRef(null)
  const urgent = useRef(false) // just opened: ask at once, not after a pause
  const done = useRef(null) // the text of the last answer, so the same text is not asked twice

  useEffect(() => {
    let live = true
    seq.current++
    setData(null)
    setError('')
    setOff(false)
    setBusy(false)
    done.current = null
    api.writingFeedback(docKey).then((view) => {
      if (!live) return
      setData(view)
      urgent.current = true
    }).catch((err) => { if (live) setError(err.message) })
    return () => { live = false; clearTimeout(retryTimer.current) }
  }, [docKey])

  const run = async (forText) => {
    urgent.current = false
    clearTimeout(retryTimer.current)
    const mine = ++seq.current
    setBusy(true)
    try {
      const view = await api.analyseWriting(docKey)
      if (mine !== seq.current) return
      setData(view)
      setError('')
      if (view.state === 'wait') retryTimer.current = setTimeout(() => setRetry((n) => n + 1), (view.retryAfter ?? 5000) + 300)
      else done.current = forText
    } catch (err) {
      if (mine !== seq.current) return
      setError(err.message)
      if (err.status === 503 || err.status === 403) setOff(true)
      else done.current = forText // no retry loop: the next change or "Try again" asks again
    } finally {
      if (mine === seq.current) setBusy(false)
    }
  }

  // Ask when the text changes — after the learner pauses.
  useEffect(() => {
    if (readOnly || off || !data || text == null) return
    if (done.current === text) return
    const timer = setTimeout(() => run(text), urgent.current ? 200 : AFTER_TYPING_MS)
    return () => clearTimeout(timer)
    // run is recreated every render; what it needs is in the dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docKey, text, retry, data === null, readOnly, off])

  const result = data?.result ?? null
  const changed = Boolean(result && !data.fresh)
  const words = data?.words ?? 0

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

  let status = null
  if (off) status = <span className="writing-ai-error">{error}</span>
  else if (error) status = <><span className="writing-ai-error">{error}</span> {!readOnly && data && <button className="writing-ai-retry" onClick={() => run(text)}>Try again</button>}</>
  else if (!data) status = 'Loading…'
  else if (busy) status = result ? 'Updating…' : 'Checking the text…'
  else if (data.state === 'short') status = `Starts at ${data.minWords ?? 20} words — now ${words}.`
  else if (data.state === 'long') status = 'Too long to check at once: put some of the texts in a tab of their own.'
  else if (data.state === 'wait') status = 'Updating in a few seconds…'
  else if (changed) status = readOnly ? 'The text has changed since this check.' : 'The text has changed — updating when the student pauses.'
  else if (result && data.updatedAt) status = `Checked at ${clock(data.updatedAt)} · ${result.words} words`

  return (
    <aside className="writing-ai" aria-label="AI feedback">
      <div className="writing-ai-head">
        <strong>AI check</strong>
        <span className="muted">only teachers see this</span>
        <button className="writing-ai-close" onClick={onClose} title="Hide the AI check" aria-label="Hide the AI feedback">×</button>
      </div>
      {status && <div className="writing-ai-status muted">{status}</div>}

      {result && (
        <div className={`writing-ai-result ${changed || busy ? 'dim' : ''}`}>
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
                ? `All the texts in this tab are checked. Hover over an underline to see the fix${readOnly ? '' : '; Apply makes it your suggestion'}.`
                : 'Nothing to correct.'}
            </p>
          </div>
        </div>
      )}
    </aside>
  )
}
