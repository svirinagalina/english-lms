import { useState } from 'react'
import { api } from '../api'

// Every course of the school as one flat list, from GET /courses.
export const flatCourses = (skillsets) => skillsets.flatMap((s) => s.courses.map((c) => ({ id: c.id, title: c.title })))
const date = (value) => new Date(value).toLocaleDateString()

// Tick one or several courses (the invitation form).
export function CoursePicker({ courses, picked, onChange }) {
  return (
    <div className="course-picks">
      {courses.map((c) => (
        <label key={c.id} className={`course-pick${picked.includes(c.id) ? ' on' : ''}`}>
          <input
            type="checkbox"
            checked={picked.includes(c.id)}
            onChange={() => onChange(picked.includes(c.id) ? picked.filter((id) => id !== c.id) : [...picked, c.id])}
          />
          {c.title}
        </label>
      ))}
    </div>
  )
}

// The courses open to a student already here: open one more, or close one.
export function CourseEditor({ person, courses, onChanged }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const open = (person.courses ?? []).filter((c) => new Date(c.until) > new Date())
  const others = courses.filter((c) => !open.some((o) => o.id === c.id))

  const run = async (action) => {
    setError('')
    setBusy(true)
    try {
      await action()
      await onChanged?.()
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  const close = (course) => {
    if (!window.confirm(`Close «${course.title}» for ${person.name}?\n\nIt is open until ${date(course.until)}. You can open it again later, for a full new term.`)) return
    run(() => api.revokeCourse(course.id, person.id))
  }

  return (
    <div className="link-editor">
      {error && <div className="error">{error}</div>}
      {!person.free && <div className="muted">Every course is open to this student while they have a teacher. A course opened here stays theirs until its date, even without a teacher.</div>}
      {open.map((c) => (
        <div key={c.id} className="row-actions course-open">
          <span><strong>{c.title}</strong> <span className="muted">until {date(c.until)}</span></span>
          <button className="ghost" disabled={busy} onClick={() => close(c)}>Close course</button>
        </div>
      ))}
      {!open.length && <div className="muted">No courses opened yet.</div>}
      {others.length > 0 && (
        <>
          <div className="muted">Open a course (the student gets an email):</div>
          <div className="course-picks">
            {others.map((c) => (
              <button key={c.id} className="ghost" disabled={busy} onClick={() => run(() => api.assignCourses(person.id, [c.id]))}>+ {c.title}</button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
