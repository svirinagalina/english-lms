// A newly added student has no board, and the cabinet used to offer no way to
// make one (Galina, 2026-11-28). The first board can now be created right in
// the student's cabinet; further ones still come from My boards via Assign.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { migrate, seed, startServer, signedIn, prisma } from './helpers.js'

let server, school, teacher, teacher2, owner, partner, student

before(async () => {
  migrate()
  school = await seed()
  server = await startServer()
  teacher = await signedIn(server.base, school.people.teacher)
  teacher2 = await signedIn(server.base, school.people.teacher2)
  owner = await signedIn(server.base, school.people.owner)
  partner = await signedIn(server.base, school.people.partner)
  student = await signedIn(server.base, school.people.student)
})

after(async () => {
  await server?.stop()
  await prisma.$disconnect()
})

const boardsOf = (roomId) => prisma.board.findMany({
  where: { scratch: false, OR: [{ classroomId: roomId }, { sharedWith: { some: { id: roomId } } }] },
  select: { id: true, title: true, classroomId: true }
})

test('a teacher creates the first board for a new offline student', async () => {
  const added = await teacher.post('/api/users/offline-students', { name: 'Nina New' })
  assert.equal(added.status, 201, JSON.stringify(added.body))
  const room = added.body.classroomId
  assert.equal((await boardsOf(room)).length, 0)

  const made = await teacher.post(`/api/classrooms/${room}/boards`, { title: 'Nina — lessons' })
  assert.equal(made.status, 201, JSON.stringify(made.body))

  // It is the student's own board and the cabinet shows it.
  const boards = await boardsOf(room)
  assert.deepEqual(boards.map((b) => [b.title, b.classroomId]), [['Nina — lessons', room]])
  const cabinet = await teacher.get(`/api/classrooms/${room}`)
  assert.deepEqual(cabinet.body.classroom.boards.map((b) => b.id), [made.body.board.id])

  // A second one is refused here (Assign in My boards is for more).
  const again = await teacher.post(`/api/classrooms/${room}/boards`, { title: 'another' })
  assert.equal(again.status, 400)
  assert.equal((await boardsOf(room)).length, 1)
})

test('two clicks at once make one board, and an empty title gets the student\'s name', async () => {
  const room = school.rooms.student.id
  const [a, b] = await Promise.all([
    teacher.post(`/api/classrooms/${room}/boards`, { title: '' }),
    teacher.post(`/api/classrooms/${room}/boards`, { title: '' })
  ])
  assert.deepEqual([a.status, b.status].sort(), [201, 400], JSON.stringify([a.body, b.body]))
  const boards = await boardsOf(room)
  assert.equal(boards.length, 1)
  assert.equal(boards[0].title, 'student — lessons')
})

test('a student who already has an assigned board gets no extra one from the cabinet', async () => {
  const room = school.rooms.student2.id
  const shelf = await prisma.classroom.create({ data: { teacherId: school.people.teacher2.id, schoolId: school.schoolA.id } })
  const shared = await prisma.board.create({ data: { classroomId: shelf.id, title: 'pair board', sharedWith: { connect: { id: room } } } })
  const made = await teacher2.post(`/api/classrooms/${room}/boards`, { title: 'extra' })
  assert.equal(made.status, 400)
  assert.deepEqual((await boardsOf(room)).map((b) => b.id), [shared.id])
})

test('only the teacher or the owner may create it; not the student, the partner or another teacher', async () => {
  const added = await owner.post('/api/users/offline-students', { name: 'Olga Owner-added', teacherId: school.people.teacher.id })
  assert.equal(added.status, 201, JSON.stringify(added.body))
  const room = added.body.classroomId

  for (const [who, client] of [['student', student], ['partner', partner], ['teacher2', teacher2]]) {
    const res = await client.post(`/api/classrooms/${room}/boards`, { title: 'nope' })
    assert.ok([403, 404].includes(res.status), `${who}: ${res.status}`)
  }
  assert.equal((await boardsOf(room)).length, 0)

  // The owner, managing another teacher's student, can.
  const made = await owner.post(`/api/classrooms/${room}/boards`, { title: 'Olga — lessons' })
  assert.equal(made.status, 201, JSON.stringify(made.body))
  assert.equal((await boardsOf(room)).length, 1)
})

test('a cabinet the student has left behind (moved teacher) gets no new board', async () => {
  const added = await teacher.post('/api/users/offline-students', { name: 'Mark Moved' })
  const room = added.body.classroomId
  await prisma.teacherStudent.deleteMany({ where: { teacherId: school.people.teacher.id, studentId: added.body.student.id } })
  const made = await teacher.post(`/api/classrooms/${room}/boards`, { title: 'late' })
  assert.equal(made.status, 400)
  assert.equal((await boardsOf(room)).length, 0)
})

test('My boards still takes any number of boards', async () => {
  const shelf = await teacher.get('/api/classrooms/mine')
  const id = shelf.body.classroom?.id ?? shelf.body.id
  assert.ok(id, JSON.stringify(shelf.body))
  for (const title of ['one', 'two']) {
    const res = await teacher.post(`/api/classrooms/${id}/boards`, { title })
    assert.equal(res.status, 201, JSON.stringify(res.body))
  }
})
