import { useState } from 'react'
import { api } from '../api'

// Every course of the school as one flat list, from GET /courses.
export const flatCourses = (skillsets) => skillsets.flatMap((s) => s.courses.map((c) => ({ id: c.id, title: c.title })))
const date = (value) => new Date(value).toLocaleDateString()

// Tick one or several courses (the invitation form).
// `all` / `onAll`: the «All courses» box, where there is a teacher.
export function CoursePicker({ courses, picked, onChange, all = false, onAll }) {
  return (
    <div className="course-picks">
      {onAll && (
        <label className={`course-pick${all ? ' on' : ''}`}>
          <input type="checkbox" checked={all} onChange={() => { onAll(!all); onChange([]) }} />
          <strong>All courses</strong>
        </label>
      )}
      {courses.map((c) => (
        <label key={c.id} className={`course-pick${picked.includes(c.id) ? ' on' : ''}`}>
          <input
            type="checkbox"
            checked={picked.includes(c.id)}
            onChange={() => { onAll?.(false); onChange(picked.includes(c.id) ? picked.filter((id) => id !== c.id) : [...picked, c.id]) }}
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
  // With a teacher an assigned course stays open past its date.
  const open = (person.courses ?? []).filter((c) => !person.free || new Date(c.until) > new Date())
  const all = !person.free && (person.allCourses ?? !open.length)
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
      {!person.free && (
        <div className="row-actions course-open">
          <span className="muted">{all
            ? 'Every course is open while they have a teacher. Pick a course below and they will see only the picked ones.'
            : open.length
              ? 'This student sees only the courses below. While they have a teacher the date doesn’t matter; without a teacher each course is open until its date.'
              : 'No courses are open: only lessons, boards and practice.'}</span>
          <button className="ghost" disabled={busy} onClick={() => run(() => api.setAllCourses(person.id, !all))}>{all ? (open.length ? 'Only the ones below' : 'Close all courses') : 'Open all courses'}</button>
        </div>
      )}
      {open.map((c) => (
        <div key={c.id} className="row-actions course-open">
          <span><strong>{c.title}</strong> <span className="muted">until {date(c.until)}</span></span>
          <button className="ghost" disabled={busy} onClick={() => close(c)}>Close course</button>
        </div>
      ))}
      {person.free && !open.length && <div className="muted">No courses opened yet.</div>}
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
