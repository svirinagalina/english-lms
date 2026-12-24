import Panel from './Panel'

// A student's work in the courses on their activity page: on their own and
// in a lesson, by course and by day.
const date = (v) => new Date(v).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
const dayLabel = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
export const doneText = (s) => [
  s.done ? `${s.done} ${s.done === 1 ? 'exercise' : 'exercises'}${s.total ? ` · ${s.correct} of ${s.total} right (${s.accuracy}%)` : ''}` : null,
  !s.done && s.opened ? 'opened, no exercises checked' : null
].filter(Boolean).join('')

export default function CourseWork({ id, work }) {
  if (!work.courses.length) return null
  return (
    <>
      <Panel id={`activity:courses:${id}`} title="Courses" hint="by lesson" count={work.courses.length} defaultOpen>
        <p className="muted">«On their own» is outside lessons held on the platform. Lessons opened and exercises are recorded from 24 December 2026, TOEFL from the start.</p>
        {work.courses.map((c) => (
          <div key={c.id} className="course-work">
            <div><strong>{c.title}</strong> <span className="muted">last {date(c.lastAt)}</span></div>
            <div className="list">
              {c.lessons.map((l) => (
                <div key={l.id} className="row">
                  <span>{l.position}. {l.title}</span>
                  <div className="muted course-work-sums">
                    {doneText(l.alone) && <div>On their own: {doneText(l.alone)}</div>}
                    {doneText(l.lesson) && <div>In a lesson: {doneText(l.lesson)}</div>}
                    <div>last {date(l.lastAt)}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </Panel>
      <Panel id={`activity:course-days:${id}`} title="Courses day by day" count={work.days.length} defaultOpen>
        <div className="list">
          {work.days.map((d) => (
            <div key={d.day} className="row course-work-day">
              <strong>{dayLabel(d.day)}</strong>
              <div>
                {d.items.map((i, n) => (
                  <div key={n}>
                    <span className={`activity-tag${i.alone ? ' ok' : ''}`}>{i.alone ? 'on their own' : 'in a lesson'}</span>{' '}
                    {i.course} · {i.position}. {i.lesson} <span className="muted">— {doneText(i)}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Panel>
    </>
  )
}
