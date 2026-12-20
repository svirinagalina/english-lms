// Who has the platform (Galina, 2026-12-20): an individual student who takes
// any course has all of it for six months; a student with a teacher, for as
// long as they have that teacher.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { migrate, seed, startServer, client, signedIn, prisma, PASSWORD, DATABASE_URL } from './helpers.js'

// The clean-ups run in this process, so they need the test database too.
process.env.DATABASE_URL = DATABASE_URL
const { removeOldFreeUsers } = await import('../src/freeCleanup.js')
const { removeUnconfirmed } = await import('../src/plans.js')

const DAY = 24 * 60 * 60 * 1000
const daysLeft = (until) => (new Date(until) - Date.now()) / DAY
let server, people, rooms, general, ielts, lastUnit, owner

before(async () => {
  migrate()
  const s = await seed()
  ;({ people, rooms } = s)
  const skillset = await prisma.skillset.create({ data: { name: 'Courses', schoolId: s.schoolA.id } })
  const course = (title) => prisma.course.create({ data: { title, skillsetId: skillset.id, lessons: { create: [{ position: 1, title: 'One', type: 'text' }] } } })
  general = await course('General English B1-B2')
  ielts = await course('IELTS')
  // Ten units: the free tier opens the first three, the last is locked.
  for (let i = 1; i <= 10; i++) lastUnit = await prisma.unit.create({ data: { title: `Unit ${i}`, theory: 'Theory', position: i, schoolId: s.schoolA.id } })
  server = await startServer({ PUBLIC_SCHOOL_ID: s.schoolA.id })
  owner = await signedIn(server.base, people.owner)
})
after(async () => { await server?.stop(); await prisma.$disconnect() })

const signUp = async (email) => {
  const c = client(server.base)
  assert.equal((await c.post('/api/auth/signup', { name: 'Visitor', email, password: PASSWORD })).status, 201)
  return c
}
const me = async (c) => (await c.get('/api/auth/me')).body.user
const lastUnitLocked = async (c) => (await c.get('/api/units')).body.units.find((u) => u.id === lastUnit.id).locked ?? false
const courseStatus = async (c, course) => (await c.get(`/api/courses/${course.id}/full`)).status

test('any course opens the whole platform for six months', async () => {
  for (const [course, other, email] of [[general, ielts, 'solo@test.com'], [ielts, general, 'exam@test.com']]) {
    const c = await signUp(email)
    assert.equal((await me(c)).access.practice, false)
    assert.equal(await lastUnitLocked(c), true)

    const grant = await owner.post(`/api/courses/${course.id}/sales/grant`, { email })
    assert.equal(grant.status, 200)
    assert.ok(Math.abs(daysLeft(grant.body.until) - 183) < 0.01)

    const { access, free } = await me(c)
    assert.equal(free, true)
    assert.equal(access.practice && access.calls, true)
    assert.equal(access.courseUntil, grant.body.until)
    assert.equal(access.plan, null)
    assert.equal(await lastUnitLocked(c), false)
    assert.equal(await courseStatus(c, course), 200)
    // The other course is a purchase of its own.
    assert.equal(await courseStatus(c, other), 403)
  }
})

test('when the six months are over, or the course is closed, the free plan stays', async () => {
  const c = await signedIn(server.base, { email: 'solo@test.com' })
  const { id } = await me(c)
  const past = new Date(Date.now() - 1000)
  await prisma.user.update({ where: { id }, data: { courseUntil: past } })
  assert.equal((await me(c)).access.practice, false)
  assert.equal((await me(c)).access.courseUntil, null)
  assert.equal(await lastUnitLocked(c), true)

  const exam = await signedIn(server.base, { email: 'exam@test.com' })
  const examId = (await me(exam)).id
  // Two courses: closing one leaves the platform open with the other.
  await owner.post(`/api/courses/${general.id}/sales/grant`, { email: 'exam@test.com' })
  assert.equal((await owner.delete(`/api/courses/${general.id}/sales/access/${examId}`)).status, 200)
  assert.equal((await me(exam)).access.practice, true)
  assert.equal((await owner.delete(`/api/courses/${ielts.id}/sales/access/${examId}`)).status, 200)
  assert.equal((await me(exam)).access.practice, false)
})

test('a student has the platform while they have a teacher', async () => {
  const c = await signedIn(server.base, people.student)
  assert.equal((await me(c)).free, false)
  assert.equal(await lastUnitLocked(c), false)
  assert.equal(await courseStatus(c, general), 200)

  // Two teachers: losing one changes nothing.
  await owner.post('/api/users/links', { teacherId: people.teacher2.id, studentId: people.student.id })
  await owner.delete(`/api/users/links/${people.teacher.id}/${people.student.id}`)
  assert.equal((await me(c)).free, false)

  // The last one: the platform closes, the cabinets stay.
  await owner.delete(`/api/users/links/${people.teacher2.id}/${people.student.id}`)
  assert.equal((await me(c)).free, true)
  assert.equal((await me(c)).access.practice, false)
  assert.equal(await lastUnitLocked(c), true)
  assert.equal(await courseStatus(c, general), 403)
  assert.ok(await prisma.classroom.findUnique({ where: { id: rooms.student.id } }))

  // A teacher again: open again.
  await owner.post('/api/users/links', { teacherId: people.teacher.id, studentId: people.student.id })
  assert.equal((await me(c)).free, false)
  assert.equal((await prisma.user.findUnique({ where: { id: people.student.id } })).leftTeacherAt, null)
  assert.equal(await lastUnitLocked(c), false)
})

test('changing the teacher keeps the platform open', async () => {
  const c = await signedIn(server.base, people.student)
  assert.equal((await owner.post(`/api/users/${people.student.id}/change-teacher`, { from: people.teacher.id, to: people.teacher2.id })).status, 200)
  assert.equal((await me(c)).free, false)
  await owner.post(`/api/users/${people.student.id}/change-teacher`, { from: people.teacher2.id, to: people.teacher.id })
})

test('a course of their own outlives the teacher', async () => {
  const c = await signedIn(server.base, people.student)
  await owner.post(`/api/courses/${general.id}/sales/grant`, { email: people.student.email })
  await owner.delete(`/api/users/links/${people.teacher.id}/${people.student.id}`)
  const { free, access } = await me(c)
  assert.equal(free, true)
  assert.equal(access.practice, true)
  assert.equal(await courseStatus(c, general), 200)
  assert.equal(await courseStatus(c, ielts), 403)
})

test('a teacher removed from the school: their students close, nobody else', async () => {
  const teacher3 = await prisma.user.create({ data: { email: 'teacher3@test.com', name: 'teacher3', role: 'TEACHER', schoolId: people.teacher.schoolId, passwordHash: 'x' } })
  const make = (key) => prisma.user.create({ data: { email: `${key}@test.com`, name: key, role: 'STUDENT', schoolId: people.teacher.schoolId, passwordHash: 'x' } })
  const only = await make('only3'), both = await make('both3')
  await prisma.teacherStudent.createMany({ data: [{ teacherId: teacher3.id, studentId: only.id }, { teacherId: teacher3.id, studentId: both.id }, { teacherId: people.teacher2.id, studentId: both.id }] })
  assert.equal((await owner.delete(`/api/users/${teacher3.id}`)).status, 200)
  assert.equal((await prisma.user.findUnique({ where: { id: only.id } })).free, true)
  assert.equal((await prisma.user.findUnique({ where: { id: both.id } })).free, false)
})

test('the clean-ups never take a former student or a buyer who has not opened the letter', async () => {
  const old = new Date(Date.now() - 400 * DAY)
  const schoolId = people.teacher.schoolId
  const make = (key, data) => prisma.user.create({ data: { email: `${key}@test.com`, name: key, role: 'STUDENT', free: true, schoolId, passwordHash: 'x', createdAt: old, ...data } })
  const former = await make('former', { leftTeacherAt: old })
  const visitor = await make('visitor', {})
  const buyer = await make('buyer', { emailVerified: false, courseAccess: { create: { courseId: general.id, until: new Date(Date.now() + 100 * DAY), source: 'stripe' } } })
  const ghost = await make('ghost', { emailVerified: false })

  await removeUnconfirmed()
  await removeOldFreeUsers()
  const left = new Set((await prisma.user.findMany({ where: { id: { in: [former.id, visitor.id, buyer.id, ghost.id] } }, select: { id: true } })).map((u) => u.id))
  assert.deepEqual([former, visitor, buyer, ghost].map((u) => left.has(u.id)), [true, false, true, false])
})
