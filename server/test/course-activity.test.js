// A student's work in the courses, in a lesson and on their own (Galina, 2026-12-24).
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { migrate, seed, startServer, signedIn, prisma } from './helpers.js'

let server, people, owner, student, course, foreign, studentId
before(async () => {
  migrate()
  const s = await seed()
  ;({ people } = s)
  const make = (school) => prisma.course.create({
    data: {
      title: 'General', skillset: { create: { name: 'S', schoolId: school.id } },
      lessons: { create: [1, 2].map((position) => ({ position, title: `Lesson ${position}`, type: 'theory', blocks: { create: [{ position: 1, type: 'choice', payload: {} }] }, exercises: { create: [{ position: 1, type: 'FILL_BLANK', question: 'q', payload: {} }] } })) }
    },
    include: { lessons: { orderBy: { position: 'asc' }, include: { blocks: true, exercises: true } } }
  })
  course = await make(s.schoolA)
  foreign = await make(s.schoolB)
  server = await startServer({ PUBLIC_SCHOOL_ID: s.schoolA.id })
  owner = await signedIn(server.base, people.owner)
  student = await signedIn(server.base, people.student)
  studentId = people.student.id
})
after(async () => { await server?.stop(); await prisma.$disconnect() })
const send = (c, body) => c.post('/api/courses/activity', body)
const page = async (c = owner) => (await c.get(`/api/activity/people/${studentId}`))

test('opened lessons and checked exercises are saved; a quick reopen is one visit', async () => {
  const [one] = course.lessons
  assert.equal((await send(student, { lessonId: one.id })).status, 200)
  await send(student, { lessonId: one.id })
  await send(student, { itemId: one.blocks[0].id, correct: 3, total: 5 })
  await send(student, { itemId: one.exercises[0].id, correct: 1, total: 1 })
  const { courseWork } = (await page()).body
  assert.deepEqual(courseWork.alone, { opened: 1, done: 2, correct: 4, total: 6, accuracy: 67 })
  assert.equal(courseWork.lesson.done, 0)
  assert.equal(courseWork.courses[0].lessons[0].title, 'Lesson 1')
  assert.equal(courseWork.days[0].items[0].alone, true)
})

test('during a lesson on the platform it counts as «in a lesson»; one marked by hand does not', async () => {
  const classroom = await prisma.classroom.findFirst({ where: { studentId } })
  const at = new Date(Date.now() - 3 * 86400000)
  const two = course.lessons[1]
  await prisma.session.create({ data: { classroomId: classroom.id, startedAt: at, endedAt: new Date(at.getTime() + 3600000) } })
  await prisma.courseActivity.create({ data: { userId: studentId, lessonId: two.id, itemId: two.blocks[0].id, correct: 2, total: 2, createdAt: new Date(at.getTime() + 60000) } })
  const manual = new Date(Date.now() - 5 * 86400000)
  await prisma.session.create({ data: { classroomId: classroom.id, startedAt: manual, endedAt: new Date(manual.getTime() + 3600000), manual: true } })
  await prisma.courseActivity.create({ data: { userId: studentId, lessonId: two.id, itemId: two.blocks[0].id, correct: 0, total: 2, createdAt: new Date(manual.getTime() + 60000) } })
  // TOEFL results come from their own table.
  await prisma.toeflResult.create({ data: { userId: studentId, blockId: two.blocks[0].id, kind: 'set', task: 'x', title: 'x', correct: 4, total: 4 } })
  const { courseWork } = (await page()).body
  assert.equal(courseWork.lesson.done, 1)
  assert.equal(courseWork.alone.done, 4)
  assert.equal(courseWork.days.length, 3)

  // The list of everyone; a day known only as a section visit counts too.
  await prisma.activityDay.create({ data: { userId: studentId, day: '2026-10-10', section: 'courses' } })
  const row = (await owner.get('/api/activity/courses')).body.people.find((p) => p.id === studentId)
  assert.equal(row.days, 4)
  assert.equal(row.daysAlone, 3)
  assert.deepEqual(row.courses, ['General'])
})

test('wrong results, closed courses and other people are refused', async () => {
  const item = course.lessons[0].blocks[0].id
  const before = await prisma.courseActivity.count()
  assert.equal((await send(student, { itemId: item, correct: 6, total: 5 })).status, 400)
  assert.equal((await send(student, {})).status, 400)
  assert.equal((await send(student, { lessonId: foreign.lessons[0].id })).status, 404)
  await prisma.user.update({ where: { id: studentId }, data: { allCourses: false } })
  assert.equal((await send(student, { itemId: item, correct: 1, total: 5 })).status, 403)
  await prisma.user.update({ where: { id: studentId }, data: { allCourses: null } })
  await send(owner, { itemId: item, correct: 1, total: 5 }) // staff are not recorded
  assert.equal(await prisma.courseActivity.count(), before)
  assert.equal((await student.get('/api/activity/courses')).status, 403)
  assert.equal((await page(student)).status, 403)
  const teacher = await signedIn(server.base, people.teacher)
  assert.equal((await teacher.get('/api/activity/courses')).status, 403)
  assert.ok((await page(teacher)).body.courseWork)
})
