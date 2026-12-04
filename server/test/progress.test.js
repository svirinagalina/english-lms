// The student's Progress page (Galina, 2026-12-04): a student sees their own,
// and teachers and admins open the same page for their students — nobody else's.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { migrate, seed, startServer, signedIn, prisma } from './helpers.js'

let server, school, as

before(async () => {
  migrate()
  school = await seed()
  server = await startServer()
  as = {}
  for (const key of ['owner', 'partner', 'teacher', 'teacher2', 'student', 'student2', 'teacherB']) {
    as[key] = await signedIn(server.base, school.people[key])
  }

  const { student } = school.people
  const unit = await prisma.unit.create({ data: { title: 'Unit 1', schoolId: school.schoolA.id, position: 1 } })
  const exercises = []
  for (let i = 0; i < 4; i++) {
    exercises.push(await prisma.exercise.create({ data: { type: 'TRANSLATE', prompt: `p${i}`, answers: [`a${i}`], unitId: unit.id, position: i } }))
  }
  const old = new Date(Date.now() - 60 * 86400000)
  await prisma.attempt.createMany({
    data: [
      { studentId: student.id, exerciseId: exercises[0].id, answer: 'x', correct: false, createdAt: old },
      { studentId: student.id, exerciseId: exercises[0].id, answer: 'a0', correct: true, createdAt: old },
      { studentId: student.id, exerciseId: exercises[1].id, answer: 'a1', correct: true },
      { studentId: student.id, exerciseId: exercises[2].id, answer: 'a2', correct: true }
    ]
  })
  const start = new Date(Date.now() - 2 * 86400000)
  await prisma.session.create({ data: { classroomId: school.rooms.student.id, startedAt: start, endedAt: new Date(start.getTime() + 50 * 60000) } })
  await prisma.session.create({ data: { classroomId: school.rooms.student.id, startedAt: start, endedAt: start, counted: false } })
  await prisma.lessonMistake.create({ data: { said: 'he go', correct: 'he goes', classroomId: school.rooms.student.id, studentId: student.id, practicedCorrect: 2 } })
  await prisma.lessonMistake.create({ data: { said: 'I am agree', correct: 'I agree', classroomId: school.rooms.student.id, studentId: student.id } })
  const set = await prisma.vocabSet.create({ data: { title: 'From my board', schoolId: school.schoolA.id, ownerId: student.id } })
  const card = await prisma.vocabCard.create({ data: { term: 'cat', translation: 'кошка', setId: set.id } })
  const card2 = await prisma.vocabCard.create({ data: { term: 'dog', translation: 'собака', setId: set.id } })
  await prisma.cardReview.create({ data: { cardId: card.id, studentId: student.id, streak: 5, dueAt: new Date(Date.now() + 10 * 86400000) } })
  await prisma.cardReview.create({ data: { cardId: card2.id, studentId: student.id, streak: 1, dueAt: new Date(Date.now() - 1000) } })
})

after(async () => {
  await server?.stop()
  await prisma.$disconnect()
})

test('a student sees their own progress', async () => {
  const res = await as.student.get('/api/stats/progress/me')
  assert.equal(res.status, 200, JSON.stringify(res.body))
  const p = res.body
  assert.equal(p.student.id, school.people.student.id)
  assert.equal(p.lessons.held, 1, 'a session not counted is not a lesson')
  assert.equal(p.lessons.minutes, 50)
  assert.equal(p.practice.attempts, 4)
  assert.equal(p.practice.solved, 3)
  assert.equal(p.practice.exercises, 4)
  assert.equal(p.practice.accuracy, 75)
  assert.equal(p.practice.accuracyRecent, 100)
  assert.equal(p.practice.accuracyBefore, 50)
  assert.deepEqual(p.units.map((u) => [u.title, u.solved, u.total]), [['Unit 1', 3, 4]])
  assert.deepEqual(p.vocab, { saved: 2, studied: 2, learned: 1, due: 1 })
  assert.deepEqual(p.mistakes, { noted: 2, drilled: 1 })
})

test('the same page by own id', async () => {
  const res = await as.student.get(`/api/stats/progress/${school.people.student.id}`)
  assert.equal(res.status, 200)
  assert.equal(res.body.practice.attempts, 4)
})

test('a student cannot open another student\'s progress', async () => {
  const res = await as.student2.get(`/api/stats/progress/${school.people.student.id}`)
  assert.equal(res.status, 404)
})

test('the student\'s teacher and the owner see the same page', async () => {
  const own = (await as.student.get('/api/stats/progress/me')).body
  for (const key of ['teacher', 'owner']) {
    const res = await as[key].get(`/api/stats/progress/${school.people.student.id}`)
    assert.equal(res.status, 200, `${key}: ${JSON.stringify(res.body)}`)
    assert.deepEqual(res.body, own, key)
  }
})

test('another teacher, another school and the partner (not a site student) do not', async () => {
  for (const key of ['teacher2', 'teacherB', 'partner']) {
    const res = await as[key].get(`/api/stats/progress/${school.people.student.id}`)
    assert.equal(res.status, 404, key)
  }
})
