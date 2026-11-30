import { useEffect, useRef, useState } from 'react'
import { api } from '../api'

// Writing's AI feedback, beside the page, for the teacher only (never
// rendered for a student, and the server refuses them too). It checks the
// learner's text against the chosen exam as soon as it opens, and again a few
// seconds after the learner stops typing; the server answers from what it
// stored when the text has not changed, so reopening costs nothing.
// The panel holds the score and the points on content; grammar, vocabulary
// and academic style are underlined in the text itself (Galina, 2026-11-30:
// «исправления по содержанию справа … по грамматике и словарь сразу
// подчеркивается в тексте красным, по наведению мыши дает вариант
// исправления … максимально академический стиль … колокации / идиомы») —
// the panel hands them to Writing through onMarks.

export const FEEDBACK_TASKS = [
  { id: 'ielts1', label: 'IELTS Task 1', title: 'IELTS Writing Task 1: a report on a chart, or a letter — at least 150 words' },
  { id: 'ielts2', label: 'IELTS Task 2', title: 'IELTS Writing Task 2: an essay — at least 250 words' },
  { id: 'toefl', label: 'TOEFL Discussion', title: 'TOEFL iBT Writing for an Academic Discussion' }
]

const LAST_TASK = 'writing.aiTask' // the exam picked last, for documents that have none yet
const SHOWN = 'writing.aiMarks' // which underlines this browser shows
const AFTER_TYPING_MS = 5000

const shownMarks = () => {
  try { return { fix: true, style: true, ...JSON.parse(localStorage.getItem(SHOWN) ?? '{}') } } catch { return { fix: true, style: true } }
}

// What goes under the text: mistakes (`fix`, or `better` for a weak but not
// wrong choice) and the academic-style rewrites (`style`).
export function marksOf(result, shown) {
  if (!result) return []
  const out = []
  if (shown.fix) {
    for (const m of result.mistakes ?? []) out.push({ ...m, type: m.level === 'better' ? 'better' : 'fix', context: m.context ?? '' })
  }
  if (shown.style) for (const m of result.academic ?? []) out.push({ ...m, type: 'style', context: m.context ?? '' })
  return out
}

const lastTask = () => {
  try { return FEEDBACK_TASKS.some((t) => t.id === localStorage.getItem(LAST_TASK)) ? localStorage.getItem(LAST_TASK) : null } catch { return null }
}
const clock = (at) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

export default function WritingFeedback({ docKey, text, readOnly, onMarks, onApplyAll, onClose }) {
  const [data, setData] = useState(null) // the server's view: { task, result, fresh, words, state, … }
  const [task, setTask] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [off, setOff] = useState(false) // no AI on this server: stop asking
  const [retry, setRetry] = useState(0)
  const [shown, setShown] = useState(shownMarks)
  const seq = useRef(0)
  const retryTimer = useRef(null)
  const urgent = useRef(false) // just opened or another exam chosen: ask at once, not after a pause
  const done = useRef(null) // the exam and text of the last answer, so the same text is not asked twice

  useEffect(() => {
    let live = true
    seq.current++
    setData(null)
    setTask(null)
    setError('')
    setOff(false)
    setBusy(false)
    done.current = null
    api.writingFeedback(docKey).then((view) => {
      if (!live) return
      setData(view)
      setTask(view.task ?? lastTask() ?? 'ielts2')
      urgent.current = true
    }).catch((err) => { if (live) setError(err.message) })
    return () => { live = false; clearTimeout(retryTimer.current) }
  }, [docKey])

  const run = async (forTask, forText) => {
    urgent.current = false
    clearTimeout(retryTimer.current)
    const mine = ++seq.current
    setBusy(true)
    try {
      const view = await api.analyseWriting(docKey, forTask)
      if (mine !== seq.current) return
      setData(view)
      setError('')
      if (view.state === 'wait') retryTimer.current = setTimeout(() => setRetry((n) => n + 1), (view.retryAfter ?? 5000) + 300)
      else done.current = `${forTask}\n${forText}`
    } catch (err) {
      if (mine !== seq.current) return
      setError(err.message)
      if (err.status === 503 || err.status === 403) setOff(true)
      else done.current = `${forTask}\n${forText}` // no retry loop: the next change or "Try again" asks again
    } finally {
      if (mine === seq.current) setBusy(false)
    }
  }

  // Ask when the text or the exam changes — after the learner pauses.
  useEffect(() => {
    if (readOnly || off || !data || !task || text == null) return
    if (done.current === `${task}\n${text}`) return
    const timer = setTimeout(() => run(task, text), urgent.current ? 200 : AFTER_TYPING_MS)
    return () => clearTimeout(timer)
    // run is recreated every render; what it needs is in the dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docKey, task, text, retry, data === null, readOnly, off])

  const choose = (id) => {
    if (readOnly || id === task) return
    try { localStorage.setItem(LAST_TASK, id) } catch { /* storage unavailable */ }
    setTask(id)
    seq.current++ // an answer still on its way is for the other exam
    setBusy(false)
    clearTimeout(retryTimer.current)
    // The old analysis is on another exam's scale.
    setData((view) => ({ ...view, task: id, result: null, fresh: false, state: undefined }))
    setError('')
    done.current = null
    urgent.current = true
  }

  const result = data?.result && data.result.task === (task ?? data.task) ? data.result : null
  const changed = Boolean(result && !data.fresh)
  const words = data?.words ?? 0

  // The underlines follow the analysis on screen; none once the panel closes.
  useEffect(() => { onMarks(marksOf(result, shown)) }, [result, shown]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onMarks([]), []) // eslint-disable-line react-hooks/exhaustive-deps
  const show = (which, on) => {
    setShown((was) => {
      const next = { ...was, [which]: on }
      try { localStorage.setItem(SHOWN, JSON.stringify(next)) } catch { /* storage unavailable */ }
      return next
    })
  }
  const errors = (result?.mistakes ?? []).filter((m) => m.level !== 'better').length
  const better = (result?.mistakes ?? []).length - errors
  const academic = result?.academic?.length ?? 0

  let status = null
  if (off) status = <span className="writing-ai-error">{error}</span>
  else if (error) status = <><span className="writing-ai-error">{error}</span> {!readOnly && data && <button className="writing-ai-retry" onClick={() => run(task, text)}>Try again</button>}</>
  else if (!data) status = 'Loading…'
  else if (busy) status = result ? 'Updating…' : 'Checking the text…'
  else if (data.state === 'short') status = `Starts at ${data.minWords ?? 20} words — now ${words}.`
  else if (data.state === 'long') status = 'Too long for one answer: put each essay in a tab of its own.'
  else if (data.state === 'wait') status = 'Updating in a few seconds…'
  else if (changed) status = readOnly ? 'The text has changed since this check.' : 'The text has changed — updating when the student pauses.'
  else if (result && data.updatedAt) status = `Checked at ${clock(data.updatedAt)} · ${result.words} words`

  return (
    <aside className="writing-ai" aria-label="AI feedback">
      <div className="writing-ai-head">
        <strong>AI feedback</strong>
        <span className="muted">only teachers see this</span>
        <button className="writing-ai-close" onClick={onClose} title="Hide the AI feedback" aria-label="Hide the AI feedback">×</button>
      </div>
      <div className="writing-ai-tasks" role="radiogroup" aria-label="Exam">
        {FEEDBACK_TASKS.map((t) => (
          <button
            key={t.id}
            role="radio"
            aria-checked={task === t.id}
            className={task === t.id ? 'on' : ''}
            onClick={() => choose(t.id)}
            disabled={readOnly || !data}
            title={t.title}
          >
            {t.label}
          </button>
        ))}
      </div>
      {status && <div className="writing-ai-status muted">{status}</div>}

      {result && (
        <div className={`writing-ai-result ${changed || busy ? 'dim' : ''}`}>
          <div className="writing-ai-score">
            {result.task === 'toefl'
              ? <><strong>{result.score}</strong><span> / 5</span><span className="muted"> · band {result.band} of 6</span></>
              : <><span className="muted">Band </span><strong>{result.score}</strong><span className="muted"> of 9</span></>}
          </div>
          {result.criteria?.length > 0 && (
            <ul className="writing-ai-criteria">
              {result.criteria.map((c) => (
                <li key={c.short}>
                  <span className="writing-ai-crit" title={c.name}>{c.short} <strong>{c.score}</strong></span>
                  <span>{c.comment}</span>
                </li>
              ))}
            </ul>
          )}
          {result.summary && <p className="writing-ai-summary">{result.summary}</p>}

          <h4>In the text</h4>
          <div className="writing-ai-marks">
            <div className="writing-ai-toggle">
              <label>
                <input type="checkbox" checked={shown.fix} onChange={(e) => show('fix', e.target.checked)} />
                <span className="writing-ai-sample fix">abc</span>
                <span>Grammar &amp; vocabulary <strong>{errors}</strong>{better ? <span className="muted"> + {better} better word{better === 1 ? '' : 's'}</span> : null}</span>
              </label>
              {!readOnly && shown.fix && errors + better > 0 && (
                <button type="button" className="writing-ai-apply" onClick={() => onApplyAll(['fix', 'better'])} title="Every underlined grammar and vocabulary fix becomes your suggestion in the text">Apply all</button>
              )}
            </div>
            <div className="writing-ai-toggle">
              <label>
                <input type="checkbox" checked={shown.style} onChange={(e) => show('style', e.target.checked)} />
                <span className="writing-ai-sample style">abc</span>
                <span>Academic style <strong>{academic}</strong></span>
              </label>
              {!readOnly && shown.style && academic > 0 && (
                <button type="button" className="writing-ai-apply" onClick={() => onApplyAll(['style'])} title="Every academic-style rewrite becomes your suggestion in the text">Apply all</button>
              )}
            </div>
            <p className="muted writing-ai-note">
              {result.mistakes?.length || academic
                ? `Hover over an underline to see the fix${readOnly ? '' : '; Apply makes it your suggestion'}.`
                : 'No mistakes found.'}
            </p>
          </div>

          {result.improve?.length > 0 && (
            <>
              <h4>Content &amp; structure</h4>
              <ul className="writing-ai-improve">
                {result.improve.map((i) => (
                  <li key={i.point}>
                    {i.point}
                    {i.example && <span className="writing-ai-example">{i.example}</span>}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </aside>
  )
}
