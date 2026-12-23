import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import Panel from './Panel'

// The notebook: every mistake noted in lessons, newest lesson first, with
// the topics they add up to. Teachers can fix or drop an entry, or move it to
// another student's notebook.
export default function MistakeNotebook({ classroomId, canEdit = false, boardLink = null, student = false }) {
  const [mistakes, setMistakes] = useState(null)
  const [editing, setEditing] = useState(null) // { id, said, correct, classroomId }
  const [students, setStudents] = useState([]) // who the entry being edited can go to

  const refresh = () => api.listMistakes(classroomId).then(({ mistakes }) => setMistakes(mistakes)).catch(() => setMistakes([]))
  useEffect(() => { refresh() }, [classroomId])

  if (!mistakes) return null

  // Topic totals, most frequent first.
  const topics = new Map()
  for (const m of mistakes) for (const label of m.labels) topics.set(label, (topics.get(label) ?? 0) + 1)
  const topTopics = [...topics.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6)

  // Grouped by day (a lesson is a day, near enough).
  const byDay = new Map()
  for (const m of mistakes) {
    const day = new Date(m.createdAt).toLocaleDateString()
    if (!byDay.has(day)) byDay.set(day, [])
    byDay.get(day).push(m)
  }

  const edit = (m) => {
    setEditing({ id: m.id, said: m.said, correct: m.correct, classroomId: '' })
    setStudents([])
    api.mistakeStudents(m.id).then(({ classroomId: current, students }) => {
      setStudents(students)
      setEditing((e) => (e?.id === m.id && !e.classroomId ? { ...e, classroomId: current } : e))
    }).catch(() => {})
  }
  const save = async () => {
    try {
      await api.updateMistake(editing.id, { said: editing.said, correct: editing.correct, classroomId: editing.classroomId || undefined })
      setEditing(null)
      await refresh()
    } catch (err) {
      alert(err.message)
    }
  }
  const remove = async (m) => {
    if (!window.confirm('Remove this entry from the notebook?')) return
    await api.deleteMistake(m.id)
    await refresh()
  }

  return (
    <Panel id={`mistakes:${classroomId}`} title="Mistake notebook" count={mistakes?.length ?? 0}>
      {mistakes.length === 0 ? (
        <p className="muted">
          {student
            ? 'Mistakes your teacher notes during lessons appear here, with the correct version — and you can drill them in Practice.'
            : 'Nothing noted yet. On the board, use the Mistake tool (X): what the student said, and how it should be.'}
        </p>
      ) : (
        <>
          <p className="muted" style={{ marginBottom: 8 }}>
            {mistakes.length} {mistakes.length === 1 ? 'entry' : 'entries'}
            {topTopics.length > 0 && ' · most often:'}
          </p>
          {topTopics.length > 0 && (
            <div className="mistake-tags" style={{ marginBottom: 12 }}>
              {topTopics.map(([label, n]) => <span key={label} className="mistake-tag">{label} · {n}</span>)}
            </div>
          )}
          {student && (
            <Link className="button-link" to="/practice/mistakes" style={{ marginTop: 0, marginBottom: 14 }}>Drill my mistakes</Link>
          )}
          <div className="notebook">
            {[...byDay.entries()].map(([day, items]) => (
              <div key={day} className="notebook-day">
                <div className="muted notebook-date">{day}</div>
                {items.map((m) => (
                  <div key={m.id} className="notebook-entry">
                    {editing?.id === m.id ? (
                      <div className="notebook-edit">
                        <input value={editing.said} onChange={(e) => setEditing({ ...editing, said: e.target.value })} />
                        <input value={editing.correct} onChange={(e) => setEditing({ ...editing, correct: e.target.value })} />
                        {students.length > 1 && editing.classroomId && (
                          <label className="notebook-student">
                            <span className="muted">Student</span>
                            <select value={editing.classroomId} onChange={(e) => setEditing({ ...editing, classroomId: e.target.value })}>
                              {students.map((s) => <option key={s.classroomId} value={s.classroomId}>{s.name}</option>)}
                            </select>
                          </label>
                        )}
                        <div className="row-actions">
                          <button onClick={save}>Save</button>
                          <button className="ghost" onClick={() => setEditing(null)}>Cancel</button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="said">✗ {m.said}</div>
                        {m.correct ? (
                          <div className="correct">✓ {m.correct}</div>
                        ) : canEdit ? (
                          <button className="link-button muted" onClick={() => edit(m)}>+ add the correct form</button>
                        ) : (
                          <div className="muted">Correct form not added yet.</div>
                        )}
                        {m.prompt && <div className="muted" style={{ fontSize: 13 }}>Задание для дрилла: {m.prompt}</div>}
                        <div className="notebook-meta">
                          {m.labels.map((l) => <span key={l} className="mistake-tag">{l}</span>)}
                          {m.practicedCorrect > 0 && <span className="muted">drilled right {m.practicedCorrect}×</span>}
                          {m.units?.length > 0 && (
                            <span className="muted">practise: {m.units.map((u, i) => <span key={u.id}>{i > 0 && ', '}<Link to={`/practice/${u.id}`}>{u.title}</Link></span>)}</span>
                          )}
                          {boardLink && m.boardId && m.elementId && (
                            <Link className="muted" to={boardLink(m)}>on the board</Link>
                          )}
                          {canEdit && (
                            <>
                              <button className="link-button" onClick={() => edit(m)}>edit</button>
                              <button className="link-button" onClick={() => remove(m)}>remove</button>
                            </>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </>
      )}
    </Panel>
  )
}
