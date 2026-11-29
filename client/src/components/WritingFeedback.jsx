import { useEffect, useRef, useState } from 'react'
import { api } from '../api'

// Writing's AI feedback, beside the page, for the teacher only (never
// rendered for a student, and the server refuses them too). It checks the
// learner's text against the chosen exam as soon as it opens, and again a few
// seconds after the learner stops typing; the server answers from what it
// stored when the text has not changed, so reopening costs nothing.

export const FEEDBACK_TASKS = [
  { id: 'ielts1', label: 'IELTS Task 1', title: 'IELTS Writing Task 1: a report on a chart, or a letter — at least 150 words' },
  { id: 'ielts2', label: 'IELTS Task 2', title: 'IELTS Writing Task 2: an essay — at least 250 words' },
  { id: 'toefl', label: 'TOEFL Discussion', title: 'TOEFL iBT Writing for an Academic Discussion' }
]

const LAST_TASK = 'writing.aiTask' // the exam picked last, for documents that have none yet
const AFTER_TYPING_MS = 5000

const lastTask = () => {
  try { return FEEDBACK_TASKS.some((t) => t.id === localStorage.getItem(LAST_TASK)) ? localStorage.getItem(LAST_TASK) : null } catch { return null }
}
const clock = (at) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

export default function WritingFeedback({ docKey, text, readOnly, onFind, onClose }) {
  const [data, setData] = useState(null) // the server's view: { task, result, fresh, words, state, … }
  const [task, setTask] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [off, setOff] = useState(false) // no AI on this server: stop asking
  const [retry, setRetry] = useState(0)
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

          <h4>Mistakes{result.mistakes.length ? ` (${result.mistakes.length})` : ''}</h4>
          {result.mistakes.length ? (
            <ol className="writing-ai-mistakes">
              {result.mistakes.map((m) => (
                <li key={m.quote}>
                  <button onClick={() => onFind(m.quote)} title="Show it in the text">
                    <span className="writing-ai-quote">{m.quote}</span> → <span className="writing-ai-fix">{m.fix}</span>
                    {m.why && <span className="writing-ai-why">{m.why}</span>}
                  </button>
                </li>
              ))}
            </ol>
          ) : <p className="muted">No mistakes found.</p>}

          {result.improve?.length > 0 && (
            <>
              <h4>To improve</h4>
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
