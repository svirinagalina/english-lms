// A server that stops mid-lesson (a deploy, or the hosting switching the
// machine off — 2026-12-13) runs no 'disconnect', so the lesson's session
// stayed open and swallowed the next lesson, which then went uncounted.
// Now: people back within the resume window continue the same lesson;
// otherwise it ends when someone was last there, and the next call is a
// lesson of its own — group lessons too.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { io } from 'socket.io-client'
import { migrate, seed, startServer, prisma, PASSWORD } from './helpers.js'

let school, cookies
let server = null
const sockets = []
const FAST = { CALL_SWEEP_MS: '300' } // sweep and activity marks every 0.3 s
const MIN = 60 * 1000
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

before(async () => {
  migrate()
  school = await seed()
  server = await startServer()
  cookies = {}
  for (const who of ['teacher', 'student']) {
    const res = await fetch(`${server.base}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: school.people[who].email, password: PASSWORD }) })
    cookies[who] = res.headers.get('set-cookie').split(';')[0]
  }
})

after(async () => {
  for (const socket of sockets) socket.close()
  await server?.stop()
  await prisma.$disconnect()
})

// A server stops the way a deploy stops it (SIGTERM: no disconnect handlers
// run), then the browsers notice it is gone.
async function restart(env = {}) {
  await server.stop()
  for (const socket of sockets.splice(0)) socket.close()
  server = await startServer(env)
}

let calls = 0
const newCall = (data = {}) => prisma.call.create({
  data: { token: `stale-${++calls}`, hostId: school.people.teacher.id, schoolId: school.schoolA.id, classroomId: school.rooms.student.id, ...data }
})

async function join(who, call) {
  const socket = io(server.base, { transports: ['websocket'], extraHeaders: { cookie: cookies[who] }, reconnection: false })
  await new Promise((resolve, reject) => { socket.once('connect', resolve); socket.once('connect_error', reject) })
  sockets.push(socket)
  const answer = await new Promise((resolve) => socket.emit('join-call', call.token, resolve))
  assert.ok(!answer?.error, JSON.stringify(answer))
  return socket
}

const lessons = (classroomId = school.rooms.student.id) => prisma.session.findMany({ where: { classroomId }, orderBy: { startedAt: 'asc' } })
async function until(check, ms = 6000) {
  const deadline = Date.now() + ms
  while (Date.now() < deadline) {
    const value = await check()
    if (value) return value
    await wait(100)
  }
  return null
}
async function reset() {
  await prisma.session.deleteMany({})
  await prisma.call.deleteMany({})
}

test('a deploy mid-lesson: back within minutes, the same lesson goes on; nobody back, it ends where it stopped', async () => {
  await reset()
  await restart(FAST)
  const call = await newCall()
  await join('teacher', call)
  await join('student', call)
  const [lesson] = await lessons()
  assert.ok(lesson && !lesson.endedAt)

  // While they are in, the call's activity is written down all the time (not
  // only by the 5-minute sweep): that is where a stopped lesson ends.
  const first = await until(async () => (await prisma.call.findUnique({ where: { id: call.id } })).lastActiveAt)
  assert.ok(first, 'no activity written for a call people are in')
  assert.ok(await until(async () => (await prisma.call.findUnique({ where: { id: call.id } })).lastActiveAt > first), 'activity not kept current')

  // The server stops mid-lesson and comes back; a few sweeps run while
  // nobody is in yet — the lesson stays open for them.
  await restart(FAST)
  assert.equal((await prisma.session.findUnique({ where: { id: lesson.id } })).endedAt, null)
  await wait(1200)
  assert.equal((await prisma.session.findUnique({ where: { id: lesson.id } })).endedAt, null, 'closed while people could still come back')

  // They come back: one lesson, not two — the teacher first, then the student.
  await join('teacher', call)
  await join('student', call)
  await wait(300)
  let rows = await lessons()
  assert.equal(rows.length, 1, JSON.stringify(rows))
  assert.equal(rows[0].id, lesson.id)
  assert.equal(rows[0].endedAt, null)

  // It stops again and nobody returns: two hours pass (moved back in the DB).
  await server.stop()
  for (const socket of sockets.splice(0)) socket.close()
  const lastSeen = new Date(Date.now() - 2 * 60 * MIN)
  await prisma.call.update({ where: { id: call.id }, data: { lastActiveAt: lastSeen } })
  await prisma.session.update({ where: { id: lesson.id }, data: { startedAt: new Date(lastSeen.getTime() - 40 * MIN) } })
  server = await startServer(FAST)

  // The sweep ends it when someone was last there, not now, with a summary.
  const ended = await until(async () => (await prisma.session.findUnique({ where: { id: lesson.id } })).endedAt)
  assert.ok(ended, 'the left session was never closed')
  assert.equal(ended.getTime(), lastSeen.getTime())
  assert.ok(await until(() => prisma.lessonSummary.findUnique({ where: { sessionId: lesson.id } })), 'no lesson summary')

  // The next lesson is a lesson of its own.
  const next = await newCall()
  await join('teacher', next)
  await join('student', next)
  await wait(300)
  rows = await lessons()
  assert.equal(rows.length, 2, JSON.stringify(rows))
  assert.equal(rows[0].endedAt.getTime(), lastSeen.getTime())
  assert.equal(rows[1].endedAt, null)
  assert.equal(rows.filter((s) => s.counted).length, 2)
})

test('the next lesson before any sweep has run: still a lesson of its own, whoever joins first', async () => {
  for (const first of ['teacher', 'student']) {
    await reset()
    // Default sweep: the first one runs only a minute after the start.
    await restart()
    const lastSeen = new Date(Date.now() - 2 * 60 * MIN)
    const old = await newCall({ createdAt: new Date(lastSeen.getTime() - 45 * MIN), lastActiveAt: lastSeen })
    const left = await prisma.session.create({ data: { classroomId: school.rooms.student.id, startedAt: new Date(lastSeen.getTime() - 40 * MIN) } })
    assert.ok(old && left)

    const next = await newCall()
    await join(first, next)
    await join(first === 'teacher' ? 'student' : 'teacher', next)
    await wait(300)
    const rows = await lessons()
    assert.equal(rows.length, 2, `${first} first: ${JSON.stringify(rows)}`)
    assert.equal(rows[0].id, left.id)
    assert.equal(rows[0].endedAt?.getTime(), lastSeen.getTime(), `${first} first`)
    assert.equal(rows[1].endedAt, null)
  }
})

test('a group lesson left open ends for every student of the group; a lesson inside the resume window stays open', async () => {
  await reset()
  await restart(FAST)
  const lastSeen = new Date(Date.now() - 3 * 60 * MIN)
  const group = await newCall({ classroomId: null, createdAt: new Date(lastSeen.getTime() - 50 * MIN), lastActiveAt: lastSeen })
  const startedAt = new Date(lastSeen.getTime() - 45 * MIN)
  const groupLessons = await Promise.all([school.rooms.student, school.rooms.student2].map((room) =>
    prisma.session.create({ data: { classroomId: room.id, callId: group.id, startedAt } })))

  // Another student's lesson: the server stopped two minutes ago.
  const recent = await newCall({ classroomId: school.rooms.studentB.id, schoolId: school.schoolB.id, hostId: school.people.teacherB.id, lastActiveAt: new Date(Date.now() - 2 * MIN) })
  const going = await prisma.session.create({ data: { classroomId: school.rooms.studentB.id, startedAt: new Date(Date.now() - 30 * MIN) } })
  assert.ok(recent)

  for (const lesson of groupLessons) {
    const ended = await until(async () => (await prisma.session.findUnique({ where: { id: lesson.id } })).endedAt)
    assert.equal(ended?.getTime(), lastSeen.getTime())
  }
  await wait(600)
  assert.equal((await prisma.session.findUnique({ where: { id: going.id } })).endedAt, null, 'closed inside the resume window')
})
