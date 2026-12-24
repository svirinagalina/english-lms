// Courses assigned by the administrator (Galina, 2026-12-24): when a student
// is invited, and to a student already here, at any time.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { migrate, seed, startServer, client, signedIn, prisma, PASSWORD } from './helpers.js'

const DAY = 24 * 60 * 60 * 1000
const daysLeft = (until) => (new Date(until) - Date.now()) / DAY
let server, people, general, toefl, ielts, foreign, owner

before(async () => {
  migrate()
  const s = await seed()
  ;({ people } = s)
  const make = async (school, titles) => {
    const skillset = await prisma.skillset.create({ data: { name: 'Courses', schoolId: school.id } })
    const list = []
    for (const [title, data] of titles) list.push(await prisma.course.create({ data: { title, skillsetId: skillset.id, priceRub: 19000, ...data, lessons: { create: [{ position: 1, title: 'One', type: 'text', blocks: { create: [{ position: 1, type: 'text', payload: { text: 'Hello' } }] } }] } } }))
    return list
  }
  ;[general, toefl, ielts] = await make(s.schoolA, [['General English B1-B2', {}], ['TOEFL', { accessDays: 30 }], ['IELTS', {}]])
  ;[foreign] = await make(s.schoolB, [['Other school', {}]])
  server = await startServer({ PUBLIC_SCHOOL_ID: s.schoolA.id })
  owner = await signedIn(server.base, people.owner)
})
after(async () => { await server?.stop(); await prisma.$disconnect() })

const invite = (c, body) => c.post('/api/invites', { role: 'STUDENT', name: 'New Student', ...body })
const accept = async (created, extra = {}) => {
  const c = client(server.base)
  const res = await c.post(`/api/invites/token/${created.body.invite.link.split('/join/')[1]}/accept`, { password: PASSWORD, ...extra })
  assert.equal(res.status, 201)
  return { c, id: res.body.user.id }
}
const isOpen = async (c, course) => {
  const { status, body } = await c.get(`/api/courses/${course.id}/full`)
  return status === 200 && !body.locked && body.lessons[0].blocks.length === 1
}
const lesson = async (c, course) => (await c.get(`/api/courses/${course.id}/lessons/1`)).status
const accessOf = (userId) => prisma.courseAccess.findMany({ where: { userId } })

test('invited without a teacher: the ticked courses open, the others stay closed', async () => {
  const created = await invite(owner, { email: 'solo@test.com', noTeacher: true, courseIds: [general.id, toefl.id, toefl.id] })
  assert.equal(created.status, 201)
  assert.equal(created.body.invite.teacher, undefined)
  const { c, id } = await accept(created)

  assert.equal(await prisma.teacherStudent.count({ where: { studentId: id } }), 0)
  const { user } = (await c.get('/api/auth/me')).body
  assert.equal(user.free, true)
  assert.equal(user.access.practice, true) // a course brings the platform
  assert.ok(Math.abs(daysLeft(user.access.courseUntil) - 183) < 0.01)
  assert.equal((await accessOf(id)).length, 2)
  const own = (await accessOf(id)).find((a) => a.courseId === toefl.id)
  assert.ok(Math.abs(daysLeft(own.until) - 30) < 0.01) // the course's own term

  assert.equal(await isOpen(c, general), true)
  assert.equal(await isOpen(c, toefl), true)
  assert.equal(await isOpen(c, ielts), false)
  assert.equal(await lesson(c, ielts), 403)
  const list = (await c.get('/api/courses')).body.flatMap((s) => s.courses)
  assert.deepEqual(Object.fromEntries(list.map((x) => [x.title, x.locked])), { 'General English B1-B2': false, TOEFL: false, IELTS: true })
})

test('invited by Telegram without a teacher works the same', async () => {
  const { c } = await accept(await invite(owner, { telegram: '@solo_tg', noTeacher: true, courseIds: [ielts.id] }), { login: 'solo.tg' })
  assert.equal(await isOpen(c, ielts), true)
  assert.equal(await isOpen(c, general), false)
})

test('invited to a teacher with a course: it stays after the teacher', async () => {
  const { c, id } = await accept(await invite(owner, { email: 'both@test.com', teacherId: people.teacher.id, courseIds: [general.id] }))
  assert.equal((await prisma.teacherStudent.findFirst({ where: { studentId: id } })).teacherId, people.teacher.id)
  // With a teacher too, only the assigned course is seen and opened.
  assert.equal(await isOpen(c, general), true)
  assert.equal(await isOpen(c, ielts), false)
  assert.equal(await lesson(c, ielts), 403)
  assert.deepEqual((await c.get('/api/courses')).body.flatMap((s) => s.courses.map((x) => x.id)), [general.id])
  assert.equal((await c.get('/api/auth/me')).body.user.access.practice, true)
  // The date matters only without a teacher.
  await prisma.courseAccess.updateMany({ where: { userId: id }, data: { until: new Date(Date.now() - DAY) } })
  assert.equal(await isOpen(c, general), true)
  await prisma.courseAccess.updateMany({ where: { userId: id }, data: { until: new Date(Date.now() + DAY) } })
  await owner.delete(`/api/users/links/${people.teacher.id}/${id}`)
  assert.equal(await isOpen(c, general), true)
  assert.equal(await isOpen(c, ielts), false)
})

test('an invitation without courses is as before', async () => {
  const { id } = await accept(await invite(owner, { email: 'plain@test.com', teacherId: people.teacher.id }))
  assert.equal((await accessOf(id)).length, 0)
  assert.equal((await prisma.user.findUnique({ where: { id } })).free, false)
  // None assigned: every course is open. One assigned, then closed: all again.
  const c = await signedIn(server.base, { email: 'plain@test.com' })
  assert.equal(await isOpen(c, ielts), true)
  await owner.post(`/api/users/${id}/courses`, { courseIds: [toefl.id] })
  assert.equal(await isOpen(c, ielts), false)
  assert.equal(await isOpen(c, toefl), true)
  await owner.delete(`/api/courses/${toefl.id}/sales/access/${id}`)
  assert.equal(await isOpen(c, ielts), false) // closing the last one doesn't open the rest
  assert.deepEqual((await c.get('/api/courses')).body, [])
  // Every course, and back.
  assert.equal((await owner.put(`/api/users/${id}/all-courses`, { all: true })).status, 200)
  assert.equal(await isOpen(c, ielts), true)
  assert.equal((await c.put(`/api/users/${id}/all-courses`, { all: true })).status, 403)
  const teacher = await signedIn(server.base, people.teacher)
  assert.equal((await teacher.put(`/api/users/${id}/all-courses`, { all: true })).status, 403)
  await owner.post(`/api/users/${id}/courses`, { courseIds: [toefl.id] })
  assert.equal(await isOpen(c, ielts), false)
  assert.equal(await isOpen(c, toefl), true)
})

test('invited to a teacher from People: no courses unless ticked, or all of them', async () => {
  const none = await accept(await invite(owner, { email: 'none@test.com', teacherId: people.teacher.id, allCourses: false }))
  assert.equal(await isOpen(none.c, general), false)
  assert.equal(await lesson(none.c, general), 403)
  const { user } = (await none.c.get('/api/auth/me')).body
  assert.equal(user.free, false)
  assert.equal(user.access.practice, true) // the platform itself is open with a teacher
  const all = await accept(await invite(owner, { email: 'all@test.com', teacherId: people.teacher.id, allCourses: true }))
  assert.equal(await isOpen(all.c, ielts), true)
  const teacher = await signedIn(server.base, people.teacher)
  assert.equal((await invite(teacher, { email: 'tt@test.com', allCourses: true })).status, 403)
  // A course only, a teacher later: still just that course.
  const later = await accept(await invite(owner, { email: 'later@test.com', noTeacher: true, courseIds: [general.id] }))
  await owner.post('/api/users/links', { teacherId: people.teacher.id, studentId: later.id })
  assert.equal(await isOpen(later.c, general), true)
  assert.equal(await isOpen(later.c, ielts), false)
})

test('a course for a student already here; People shows it', async () => {
  const c = await signedIn(server.base, people.free)
  assert.equal(await isOpen(c, general), false)
  const res = await owner.post(`/api/users/${people.free.id}/courses`, { courseIds: [general.id] })
  assert.equal(res.status, 201)
  assert.equal(await isOpen(c, general), true)
  assert.equal(await isOpen(c, toefl), false)
  await owner.post(`/api/users/${people.student.id}/courses`, { courseIds: [toefl.id] })
  const list = (await owner.get('/api/users')).body.people
  assert.deepEqual(list.find((p) => p.id === people.free.id).courses.map((x) => x.id), [general.id])
  assert.deepEqual(list.find((p) => p.id === people.student.id).courses.map((x) => x.id), [toefl.id])
  // Teachers don't get course sales.
  const teacher = await signedIn(server.base, people.teacher)
  assert.equal((await teacher.get('/api/users')).body.people.find((p) => p.id === people.student.id).courses, undefined)
})

test('assigning again: no second row, never a shorter access', async () => {
  const until = new Date(Date.now() + 300 * DAY)
  await prisma.courseAccess.updateMany({ where: { userId: people.free.id, courseId: general.id }, data: { until, source: 'stripe' } })
  const again = await Promise.all([1, 2, 3].map(() => owner.post(`/api/users/${people.free.id}/courses`, { courseIds: [general.id] })))
  assert.deepEqual(again.map((r) => r.status), [201, 201, 201])
  const rows = await accessOf(people.free.id)
  assert.equal(rows.length, 1)
  assert.equal(rows[0].until.getTime(), until.getTime())
  assert.equal(rows[0].source, 'stripe')
  // One that ended gets a full new term.
  await prisma.courseAccess.update({ where: { id: rows[0].id }, data: { until: new Date(Date.now() - DAY) } })
  await owner.post(`/api/users/${people.free.id}/courses`, { courseIds: [general.id] })
  assert.ok(Math.abs(daysLeft((await accessOf(people.free.id))[0].until) - 183) < 0.01)
  // The same new course pressed several times at once: one row.
  const race = await Promise.all([1, 2, 3, 4].map(() => owner.post(`/api/users/${people.free.id}/courses`, { courseIds: [ielts.id] })))
  assert.deepEqual(race.map((r) => r.status), [201, 201, 201, 201])
  assert.equal((await accessOf(people.free.id)).filter((a) => a.courseId === ielts.id).length, 1)
})

test('a student whose trial is over can open the assigned course', async () => {
  await prisma.user.update({ where: { id: people.student2.id }, data: { trialAccessUntil: new Date(Date.now() - DAY) } })
  const c = await signedIn(server.base, people.student2)
  assert.equal((await c.get(`/api/courses/${general.id}/full`)).status, 403)
  await owner.post(`/api/users/${people.student2.id}/courses`, { courseIds: [general.id] })
  assert.equal(await isOpen(c, general), true)
})

test('only the administrator assigns courses', async () => {
  const victim = people.free.id
  const before = await prisma.courseAccess.count()
  for (const who of ['free', 'student', 'teacher', 'partner', 'teacherB']) {
    const c = await signedIn(server.base, people[who])
    assert.equal((await c.post(`/api/users/${people[who].id}/courses`, { courseIds: [toefl.id] })).status, 403, who)
    assert.equal((await c.post(`/api/users/${victim}/courses`, { courseIds: [toefl.id] })).status, 403, who)
    assert.equal((await invite(c, { email: `x-${who}@test.com`, courseIds: [toefl.id] })).status, 403, who)
    assert.equal((await invite(c, { email: `x-${who}@test.com`, noTeacher: true, courseIds: [toefl.id] })).status, 403, who)
  }
  assert.equal((await client(server.base).post(`/api/users/${victim}/courses`, { courseIds: [toefl.id] })).status, 401)
  // Another school's student or course, staff, nothing picked.
  assert.equal((await owner.post(`/api/users/${people.studentB.id}/courses`, { courseIds: [toefl.id] })).status, 404)
  assert.equal((await owner.post(`/api/users/${victim}/courses`, { courseIds: [toefl.id, foreign.id] })).status, 404)
  assert.equal((await owner.post(`/api/users/${people.teacher.id}/courses`, { courseIds: [toefl.id] })).status, 404)
  assert.equal((await owner.post(`/api/users/${victim}/courses`, { courseIds: [] })).status, 400)
  assert.equal((await invite(owner, { email: 'f@test.com', noTeacher: true, courseIds: [foreign.id] })).status, 404)
  assert.equal((await invite(owner, { email: 'f@test.com', noTeacher: true })).status, 400)
  assert.equal((await invite(owner, { email: 'f@test.com', role: 'TEACHER', courseIds: [toefl.id] })).status, 400)
  assert.equal(await prisma.courseAccess.count(), before)
})
