import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api'
import Nav from '../components/Nav'
import Panel from '../components/Panel'
import ActivityHeatmap from '../components/ActivityHeatmap'
import { SiteFooter } from '../components/Brand'

// The student's Progress page (Galina, 2026-12-04). A student opens it from
// the menu; teachers and admins open the same page for their student from the
// Progress report, the cabinet and the person page («Student's progress») — /progress/:id/view.
const formatDate = (value) => (value ? new Date(value).toLocaleDateString() : '—')

function Trend({ now, before }) {
  if (now == null || before == null || now === before) return null
  const up = now > before
  return (
    <span className={`paid-badge ${up ? 'active' : ''}`} title={`${before}% before the last 30 days`}>
      {up ? '↑' : '↓'} {Math.abs(now - before)}%
    </span>
  )
}

function Stat({ value, label, extra }) {
  return (
    <div className="stat-box">
      <strong>{value}</strong>
      <span className="muted">{label}</span>
      {extra}
    </div>
  )
}

// Staff: /progress/:id/view.
export function StudentProgressView() {
  const { id } = useParams()
  return <StudentProgress studentId={id} />
}

export default function StudentProgress({ studentId = null }) {
  const id = studentId
  const staffView = Boolean(id)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    setData(null)
    api.progress(id ?? 'me').then(setData).catch((err) => setError(err.message))
  }, [id])

  if (error) {
    return (
      <div className="centered">
        <div className="card">
          <h2>Cannot load</h2>
          <p className="error">{error}</p>
          <Link className="button" to={staffView ? '/progress' : '/'}>Back</Link>
        </div>
      </div>
    )
  }
  if (!data) return <div className="centered">Loading…</div>

  const { student, lessons, practice, units, weakTopics, suggestions, vocab, mistakes, toefl } = data
  const hours = Math.floor(lessons.minutes / 60)
  const showLessons = !student.free || lessons.held > 0

  return (
    <div className="page">
      <Nav title={staffView ? `${student.name}: progress` : 'My progress'} back={staffView ? `/progress/${id}` : undefined} />

      {staffView && (
        <div className="notice">
          This is the Progress page exactly as {student.name} sees it.
          <Link className="ghost button-link" to={`/progress/${id}`}>Teacher's report</Link>
        </div>
      )}

      <section>
        <div className="stat-row">
          {showLessons && (
            <Stat
              value={lessons.held}
              label={lessons.held === 1 ? 'lesson' : 'lessons'}
              extra={lessons.minutes > 0 && <span className="muted">{hours > 0 ? `${hours} h ` : ''}{lessons.minutes % 60} min in total</span>}
            />
          )}
          <Stat value={`${practice.solved}`} label={`of ${practice.exercises} exercises solved`} />
          <Stat
            value={practice.accuracy == null ? '—' : `${practice.accuracy}%`}
            label="correct answers"
            extra={<span><Trend now={practice.accuracyRecent} before={practice.accuracyBefore} /></span>}
          />
          <Stat value={vocab.learned} label={vocab.learned === 1 ? 'word learned' : 'words learned'} extra={vocab.studied > 0 && <span className="muted">of {vocab.studied} in review</span>} />
        </div>
      </section>

      <Panel id="progress:activity" title="Activity" defaultOpen>
        <ActivityHeatmap studentId={staffView ? student.id : null} />
        {showLessons && lessons.last && <p className="muted" style={{ marginTop: 8 }}>Last lesson {formatDate(lessons.last)}</p>}
      </Panel>

      <Panel id="progress:units" title="Grammar units" count={units.length} defaultOpen>
        {units.length === 0 ? (
          <p className="muted">No exercises done yet. {!staffView && <Link to="/practice">Start in Practice</Link>}</p>
        ) : (
          <div className="list">
            {units.map((unit) => {
              const percent = unit.total ? Math.round((unit.solved / unit.total) * 100) : 0
              return (
                <Link key={unit.id} className="row unit-row" to={`/practice/${unit.id}`}>
                  <div className="unit-main">
                    <strong>{unit.title}</strong>
                    <div className="muted">{unit.solved} of {unit.total} done · {unit.accuracy}% correct</div>
                    <div className="progress-track">
                      <div className="progress-fill" style={{ width: `${percent}%` }} />
                    </div>
                  </div>
                  <span className="unit-percent">{percent}%</span>
                </Link>
              )
            })}
          </div>
        )}
      </Panel>

      {weakTopics.length > 0 && (
        <Panel id="progress:topics" title="Worth practising" count={weakTopics.length} defaultOpen>
          <div className="mistake-tags" style={{ marginBottom: suggestions.length ? 10 : 0 }}>
            {/* A topic with chapters to revisit has its own row below. */}
            {weakTopics.filter((t) => !suggestions.some((s) => s.topic === t.topic)).map((t) => (
              <span key={t.topic} className="mistake-tag" title={`${t.count} mistakes, ${t.errorRate}% of the exercises on it`}>
                {t.label}
              </span>
            ))}
          </div>
          {suggestions.length > 0 && (
            <div className="list">
              {suggestions.map((item) => (
                <div key={item.topic} className="row column suggestion">
                  <strong>{item.label}</strong>
                  <div className="muted">
                    Revisit:{' '}
                    {item.units.map((unit, index) => (
                      <span key={unit.id}>
                        {index > 0 && ' · '}
                        <Link to={`/practice/${unit.id}`}>{unit.title}</Link>
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>
      )}

      <Panel id="progress:vocab" title="Vocabulary" defaultOpen hint={vocab.due > 0 ? `${vocab.due} to review` : undefined}>
        <div className="stat-row">
          <Stat value={vocab.saved} label="words saved from the board" />
          <Stat value={vocab.studied} label="in review" />
          <Stat value={vocab.learned} label="learned" />
          <Stat value={vocab.due} label="to review now" />
        </div>
        {!staffView && vocab.due > 0 && (
          <Link className="button" style={{ marginTop: 10 }} to="/vocabulary?review=1">Review {vocab.due} words</Link>
        )}
      </Panel>

      {mistakes.noted > 0 && (
        <Panel id="progress:mistakes" title="Mistakes from lessons" defaultOpen hint={`${mistakes.drilled} of ${mistakes.noted} drilled`}>
          <p className="muted">
            Your teacher noted {mistakes.noted} {mistakes.noted === 1 ? 'sentence' : 'sentences'} in lessons; {mistakes.drilled} already said right in Practice.
          </p>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${Math.round((mistakes.drilled / mistakes.noted) * 100)}%` }} />
          </div>
          {!staffView && <Link className="button" style={{ marginTop: 10 }} to="/practice/mistakes">Drill them</Link>}
        </Panel>
      )}

      {toefl.length > 0 && (
        <Panel id="progress:toefl" title="TOEFL results" count={toefl.length}>
          <div className="list">
            {toefl.map((r) => (
              <div key={r.id} className="row">
                <div>
                  <strong>{r.title}</strong>
                  <div className="muted">{formatDate(r.createdAt)} · {r.correct} of {r.total} correct</div>
                </div>
                {r.band != null && <span className="paid-badge active">band {r.band}</span>}
              </div>
            ))}
          </div>
        </Panel>
      )}

      <SiteFooter />
    </div>
  )
}
