import { prisma } from './db.js'

// What students do in the courses, and whether it was in a lesson or on their
// own (Galina, 2026-12-24: «не по урокам, а по курсам и самостоятельной работе»).
// Lessons opened and exercises checked come from CourseActivity; TOEFL work
// has always been kept in its own tables, so its history is here as well.

const HOUR = 60 * 60 * 1000
const dayKey = (date) => date.toISOString().slice(0, 10)
const VISIT_GAP_MS = 30 * 60 * 1000 // the same lesson opened again sooner is the same visit

export async function recordOpened(userId, lessonId) {
  const recent = await prisma.courseActivity.findFirst({ where: { userId, lessonId, itemId: null, createdAt: { gte: new Date(Date.now() - VISIT_GAP_MS) } }, select: { id: true } })
  if (!recent) await prisma.courseActivity.create({ data: { userId, lessonId } })
}

export const recordChecked = (userId, lessonId, itemId, correct, total) =>
  prisma.courseActivity.create({ data: { userId, lessonId, itemId, correct, total } })

// Every course event of these students, oldest first:
// { userId, at, alone, lesson: {id, title, position, course}, kind: open | check, correct, total }
// `alone` = not during a lesson held on the platform. A lesson marked by hand
// has no real start and end, so it can't be matched.
async function eventsOf(userIds) {
  const lessonSelect = { id: true, title: true, position: true, course: { select: { id: true, title: true } } }
  const [rows, results, works, sessions] = await Promise.all([
    prisma.courseActivity.findMany({ where: { userId: { in: userIds } }, include: { lesson: { select: lessonSelect } } }),
    prisma.toeflResult.findMany({ where: { userId: { in: userIds } }, select: { userId: true, blockId: true, correct: true, total: true, createdAt: true } }),
    prisma.toeflWork.findMany({ where: { userId: { in: userIds } }, select: { userId: true, blockId: true, createdAt: true } }),
    prisma.session.findMany({ where: { manual: false, classroom: { studentId: { in: userIds } } }, select: { startedAt: true, endedAt: true, classroom: { select: { studentId: true } } } })
  ])
  const blocks = await prisma.courseLessonBlock.findMany({ where: { id: { in: [...new Set([...results, ...works].map((r) => r.blockId))] } }, select: { id: true, lesson: { select: lessonSelect } } })
  const lessonOf = new Map(blocks.map((b) => [b.id, b.lesson]))
  const held = new Map()
  for (const s of sessions) held.set(s.classroom.studentId, [...(held.get(s.classroom.studentId) ?? []), s])
  // A lesson not closed yet (or left open by a restart) counts for three hours at most.
  const inLesson = (userId, at) => (held.get(userId) ?? []).some((s) => at >= s.startedAt && at <= (s.endedAt ?? new Date(s.startedAt.getTime() + 3 * HOUR)))
  const events = [
    ...rows.map((r) => ({ userId: r.userId, at: r.createdAt, lesson: r.lesson, kind: r.itemId ? 'check' : 'open', correct: r.correct, total: r.total })),
    ...results.map((r) => ({ userId: r.userId, at: r.createdAt, lesson: lessonOf.get(r.blockId), kind: 'check', correct: r.correct, total: r.total })),
    // Written and spoken answers: done, but not counted right or wrong.
    ...works.map((r) => ({ userId: r.userId, at: r.createdAt, lesson: lessonOf.get(r.blockId), kind: 'check', correct: null, total: null }))
  ].filter((e) => e.lesson)
  for (const e of events) e.alone = !inLesson(e.userId, e.at)
  return { events: events.sort((a, b) => a.at - b.at), held }
}

const empty = () => ({ opened: 0, done: 0, correct: 0, total: 0 })
const add = (sum, e) => {
  if (e.kind === 'open') sum.opened += 1
  else { sum.done += 1; sum.correct += e.correct ?? 0; sum.total += e.total ?? 0 }
}
const accuracy = (sum) => (sum.total ? Math.round((sum.correct / sum.total) * 100) : null)
const closed = (sum) => ({ ...sum, accuracy: accuracy(sum) })

// One student: by course and lesson, and day by day (the last 60 days with work).
export async function courseWork(userId) {
  const { events } = await eventsOf([userId])
  const all = { alone: empty(), lesson: empty() }
  const lessons = new Map()
  const days = new Map()
  for (const e of events) {
    const side = e.alone ? 'alone' : 'lesson'
    add(all[side], e)
    const l = lessons.get(e.lesson.id) ?? { id: e.lesson.id, title: e.lesson.title, position: e.lesson.position, course: e.lesson.course, alone: empty(), lesson: empty() }
    add(l[side], e)
    l.lastAt = e.at
    lessons.set(l.id, l)
    const key = `${dayKey(e.at)} ${side} ${e.lesson.id}`
    const d = days.get(key) ?? { day: dayKey(e.at), alone: e.alone, course: e.lesson.course.title, lesson: e.lesson.title, position: e.lesson.position, ...empty() }
    add(d, e)
    days.set(key, d)
  }
  const courses = new Map()
  for (const l of lessons.values()) {
    const c = courses.get(l.course.id) ?? { id: l.course.id, title: l.course.title, lastAt: l.lastAt, lessons: [] }
    if (l.lastAt > c.lastAt) c.lastAt = l.lastAt
    c.lessons.push({ id: l.id, title: l.title, position: l.position, lastAt: l.lastAt, alone: closed(l.alone), lesson: closed(l.lesson) })
    courses.set(c.id, c)
  }
  const timeline = []
  for (const { day, ...item } of [...days.values()].sort((a, b) => b.day.localeCompare(a.day) || a.position - b.position)) {
    if (timeline.at(-1)?.day !== day) timeline.push({ day, items: [] })
    timeline.at(-1).items.push(closed(item))
  }
  return {
    lastAt: events.at(-1)?.at ?? null,
    alone: closed(all.alone),
    lesson: closed(all.lesson),
    courses: [...courses.values()].sort((a, b) => b.lastAt - a.lastAt).map((c) => ({ ...c, lessons: c.lessons.sort((a, b) => a.position - b.position) })),
    days: timeline.slice(0, 60)
  }
}

// Many students, one line each: days in the courses and what they did on
// their own. Days before lessons were recorded come from the section visits
// (ActivityDay, since 6 October 2026) and count as «on their own» when there
// was no lesson that day.
export async function courseWorkOf(users) {
  const ids = users.map((u) => u.id)
  const [{ events, held }, visits] = await Promise.all([
    eventsOf(ids),
    prisma.activityDay.findMany({ where: { userId: { in: ids }, section: 'courses' }, select: { userId: true, day: true, lastAt: true } })
  ])
  const people = new Map(users.map((u) => [u.id, { id: u.id, name: u.name, days: new Map(), courses: new Set(), alone: empty(), lastAt: null }]))
  const seen = (p, at) => { if (!p.lastAt || at > p.lastAt) p.lastAt = at }
  for (const e of events) {
    const p = people.get(e.userId)
    p.days.set(dayKey(e.at), p.days.get(dayKey(e.at)) || e.alone)
    p.courses.add(e.lesson.course.title)
    if (e.alone) add(p.alone, e)
    seen(p, e.at)
  }
  for (const v of visits) {
    const p = people.get(v.userId)
    if (!p.days.has(v.day)) p.days.set(v.day, !(held.get(v.userId) ?? []).some((s) => dayKey(s.startedAt) === v.day))
    seen(p, v.lastAt)
  }
  return [...people.values()].filter((p) => p.lastAt).map((p) => ({
    id: p.id, name: p.name, lastAt: p.lastAt, courses: [...p.courses],
    days: p.days.size, daysAlone: [...p.days.values()].filter(Boolean).length, alone: closed(p.alone)
  })).sort((a, b) => b.lastAt - a.lastAt)
}
