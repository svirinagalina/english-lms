// The board timer (Galina, 2026-12-11): the teacher sets it, everyone with
// the board open sees the same time, a student can't touch it, and someone
// opening the board later gets it with the board.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { io } from 'socket.io-client'
import { migrate, seed, startServer, prisma, PASSWORD } from './helpers.js'

let server, school, board, teacher, student
const sockets = []

before(async () => {
  migrate()
  school = await seed()
  server = await startServer()
  board = await prisma.board.create({ data: { title: 'Lessons', classroomId: school.rooms.student.id, elements: [] } })
  teacher = await connect(school.people.teacher)
  student = await connect(school.people.student)
  await open(teacher)
  await open(student)
})

after(async () => {
  for (const socket of sockets) socket.close()
  await server?.stop()
  await prisma.$disconnect()
})

async function connect(person) {
  const res = await fetch(`${server.base}/api/auth/login`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: person.email, password: PASSWORD })
  })
  const cookie = res.headers.get('set-cookie').split(';')[0]
  const socket = io(server.base, { transports: ['websocket'], extraHeaders: { cookie } })
  sockets.push(socket)
  await new Promise((resolve, reject) => { socket.once('connect', resolve); socket.once('connect_error', reject) })
  return socket
}

async function open(socket) {
  const opened = await new Promise((resolve) => socket.emit('board:open', board.id, {}, resolve))
  assert.ok(Array.isArray(opened?.elements), JSON.stringify(opened))
  return opened
}

const command = (socket, body) => new Promise((resolve) => socket.emit('board:timer', body, resolve))
const next = (socket) => new Promise((resolve) => socket.once('board:timer', resolve))

test('the teacher starts a timer and the student sees it', async () => {
  const seen = next(student)
  assert.deepEqual(await command(teacher, { action: 'start', seconds: 300 }), { ok: true })
  const state = await seen
  assert.equal(state.duration, 300000)
  assert.equal(state.running, true)
  assert.ok(state.remaining > 298000 && state.remaining <= 300000, String(state.remaining))
})

test('a student cannot start, pause or clear it', async () => {
  for (const action of ['start', 'pause', 'clear']) {
    const answer = await command(student, { action, seconds: 60 })
    assert.match(answer.error ?? '', /teacher/i, action)
  }
  const opened = await open(student)
  assert.equal(opened.timer.running, true)
})

test('pause keeps the time left; going on counts down again', async () => {
  const paused = next(student)
  await command(teacher, { action: 'pause' })
  const state = await paused
  assert.equal(state.running, false)
  assert.ok(state.remaining > 290000, String(state.remaining))

  const later = await open(await connect(school.people.student))
  assert.equal(later.timer.running, false)
  assert.equal(later.timer.remaining, state.remaining)

  const resumed = next(student)
  await command(teacher, { action: 'resume' })
  assert.equal((await resumed).running, true)
})

test('+1 min adds a minute', async () => {
  const before = (await open(student)).timer.remaining
  const added = next(student)
  await command(teacher, { action: 'add', seconds: 60 })
  const state = await added
  assert.ok(state.remaining > before + 55000, `${before} → ${state.remaining}`)
  assert.equal(state.duration, Math.max(300000, state.remaining))
})

test('−1 min takes a minute off', async () => {
  const before = (await open(student)).timer.remaining
  const taken = next(student)
  await command(teacher, { action: 'add', seconds: -60 })
  const state = await taken
  assert.equal(state.running, true)
  assert.ok(state.remaining <= before - 60000 && state.remaining > before - 65000, `${before} → ${state.remaining}`)
})

test('a short timer runs out and «+1 min» starts it again', async () => {
  await command(teacher, { action: 'start', seconds: 1 })
  await new Promise((resolve) => setTimeout(resolve, 1200))
  const ended = (await open(student)).timer
  assert.equal(ended.running, false)
  assert.equal(ended.remaining, 0)

  const again = next(student)
  await command(teacher, { action: 'add', seconds: 60 })
  const state = await again
  assert.equal(state.running, true)
  assert.ok(state.remaining > 59000, String(state.remaining))
})

test('wrong lengths are refused', async () => {
  for (const seconds of [0, -5, 100 * 60, 'abc']) {
    const answer = await command(teacher, { action: 'start', seconds })
    assert.ok(answer.error, `seconds=${seconds}`)
  }
})

test('the teacher takes it away for everyone', async () => {
  const cleared = next(student)
  await command(teacher, { action: 'clear' })
  assert.equal(await cleared, null)
  assert.equal((await open(student)).timer, null)
})
