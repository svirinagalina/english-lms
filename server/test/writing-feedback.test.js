// The AI check of Writing (2026-11-28; since 2026-12-02 marks only): staff
// get grammar, vocabulary and spelling mistakes and more academic wordings
// for every text of the learner in the document, a student never does — not
// over HTTP, not over the document's socket. The AI is a fake Messages API on
// a local port (ANTHROPIC_BASE_URL), so the real provider code runs without a
// key or a network.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { createHash } from 'node:crypto'
import { io } from 'socket.io-client'
import { migrate, seed, startServer, signedIn, prisma, PASSWORD } from './helpers.js'
import { CHECK_VERSION, answerText, shapeMarks } from '../src/writingFeedback.js'

const ESSAY =
  'Some people think that childrens should learn foreign languages at primary school. In my opinion this is a good idea, ' +
  'because young learners remember new words easily and they are not afraid of making mistakes. Moreover, early start give ' +
  'them more time to reach a high level before they finish school.'

// What the fake AI answers: a quote that is not in the text, a "fix"
// identical to its quote, a repeated spot and a punctuation mistake, all of
// which must be dropped; a context that is not in the text is dropped, the
// quote kept; a collocation is vocabulary, an unknown kind grammar.
const AI_ANSWER = {
  mistakes: [
    { quote: 'childrens', context: 'think that childrens should', fix: 'children', why: 'children — уже множественное число.', kind: 'grammar' },
    { quote: 'early start give', context: 'Moreover, early start give them', fix: 'an early start gives', why: 'Артикль и -s.', kind: 'Grammar' },
    { quote: 'reach a high level', context: 'to reach a high level of something', fix: 'attain a high level', why: 'Точнее.', kind: 'collocation' },
    { quote: 'words that are not there', context: '', fix: 'something', why: 'Нет в тексте.', kind: 'grammar' },
    { quote: 'they are not afraid', context: 'and they are not afraid', fix: 'they are not afraid', why: 'Ничего не меняет.', kind: 'grammar' },
    { quote: 'childrens', context: 'think that childrens should', fix: 'kids', why: 'Повтор.', kind: 'odd' },
    { quote: 'In my opinion this', context: '', fix: 'In my opinion, this', why: 'Запятая.', kind: 'punctuation' },
    { quote: 'foreign languages', context: '', fix: 'foreign language', why: 'Странно.', kind: 'whatever' }
  ],
  academic: [
    { quote: 'a good idea', context: 'this is a good idea,', fix: 'a beneficial approach', why: 'точнее и формальнее' },
    { quote: 'finish school', context: 'before they finish school', fix: 'complete their schooling', why: 'формальнее' }
  ]
}

let server, school, ai, teacher, teacher2, partner, student, teacherB
const aiRequests = []
const sockets = []
const emit = (socket, ...args) => new Promise((resolve) => socket.emit(...args, resolve))

before(async () => {
  ai = http.createServer((req, res) => {
    let body = ''
    req.on('data', (chunk) => { body += chunk })
    req.on('end', () => {
      aiRequests.push({ url: req.url, body: JSON.parse(body || '{}') })
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({
        id: `msg_${aiRequests.length}`, type: 'message', role: 'assistant', model: 'claude-test',
        content: [{ type: 'text', text: JSON.stringify(AI_ANSWER) }],
        stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 }
      }))
    })
  })
  await new Promise((resolve) => ai.listen(0, '127.0.0.1', resolve))

  migrate()
  school = await seed()
  await prisma.document.create({ data: { classroomId: school.rooms.student.id, runs: [{ text: ESSAY, kind: 'base' }] } })
  // The partner sees the cabinets of students who came from the site only.
  await prisma.adventLesson.create({
    data: {
      adventId: 'wf-1', kind: 'regular', title: 'Lesson', startsAt: new Date(Date.now() - 86400000), durationMin: 60, status: 'scheduled',
      teacherId: school.people.teacher.id, studentUserId: school.people.student.id, studentToken: 'wf-student-token', teacherToken: 'wf-teacher-token'
    }
  })
  server = await startServer({ ANTHROPIC_API_KEY: 'sk-ant-test-key', ANTHROPIC_BASE_URL: `http://127.0.0.1:${ai.address().port}` })
  teacher = await signedIn(server.base, school.people.teacher)
  teacher2 = await signedIn(server.base, school.people.teacher2)
  partner = await signedIn(server.base, school.people.partner)
  student = await signedIn(server.base, school.people.student)
  teacherB = await signedIn(server.base, school.people.teacherB)
})

after(async () => {
  for (const socket of sockets) socket.close()
  await server?.stop()
  ai?.closeAllConnections()
  await new Promise((resolve) => ai?.close(resolve))
  await prisma.$disconnect()
})

async function socketOf(person) {
  const res = await fetch(`${server.base}/api/auth/login`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: person.email, password: PASSWORD })
  })
  const cookie = res.headers.get('set-cookie').split(';')[0]
  const socket = io(server.base, { transports: ['websocket'], extraHeaders: { cookie } })
  sockets.push(socket)
  await new Promise((resolve, reject) => { socket.once('connect', resolve); socket.once('connect_error', reject) })
  return socket
}

const url = (key) => `/api/writing-feedback?key=${encodeURIComponent(key)}`

test('a student gets 403 and the AI is never asked', async () => {
  const key = school.rooms.student.id
  assert.equal((await student.get(url(key))).status, 403)
  assert.equal((await student.post('/api/writing-feedback', { key })).status, 403)
  assert.equal(aiRequests.length, 0)
})

test('the teacher gets the marks for every text, nothing else; the student\'s socket hears nothing of it', async () => {
  const key = school.rooms.student.id
  const watcher = await socketOf(school.people.student)
  const heard = []
  watcher.onAny((event, ...args) => heard.push([event, JSON.stringify(args)]))
  await emit(watcher, 'doc:open', key, {})

  const res = await teacher.post('/api/writing-feedback', { key })
  assert.equal(res.status, 200, JSON.stringify(res.body))
  assert.equal(aiRequests.length, 1)
  assert.match(aiRequests[0].url, /\/v1\/messages/)
  const { system } = aiRequests[0].body
  assert.match(system, /EVERY text the learner wrote/)
  assert.match(system, /spelling/)
  assert.match(system, /academic/)
  assert.doesNotMatch(system, /IELTS Writing Task|band|score/i)
  assert.match(JSON.stringify(aiRequests[0].body.messages), /childrens should learn/)

  const { result } = res.body
  assert.equal(res.body.fresh, true)
  assert.deepEqual(Object.keys(result).sort(), ['academic', 'mistakes', 'version', 'words'])
  assert.equal(result.version, CHECK_VERSION)
  assert.deepEqual(result.mistakes, [
    { quote: 'childrens', context: 'think that childrens should', fix: 'children', why: 'children — уже множественное число.', kind: 'grammar' },
    { quote: 'early start give', context: 'Moreover, early start give them', fix: 'an early start gives', why: 'Артикль и -s.', kind: 'grammar' },
    { quote: 'reach a high level', context: '', fix: 'attain a high level', why: 'Точнее.', kind: 'vocabulary' },
    { quote: 'foreign languages', context: '', fix: 'foreign language', why: 'Странно.', kind: 'grammar' }
  ])
  assert.deepEqual(result.academic.map((a) => [a.quote, a.fix, a.context]), [
    ['a good idea', 'a beneficial approach', 'this is a good idea,'],
    ['finish school', 'complete their schooling', 'before they finish school']
  ])

  await new Promise((resolve) => setTimeout(resolve, 300))
  watcher.close()
  assert.ok(!heard.some(([, payload]) => payload.includes('beneficial') || payload.includes('mistakes')), JSON.stringify(heard))
})

test('the same text is not sent again, and the teacher\'s corrections do not count as a new text', async () => {
  const key = school.rooms.student.id
  // A page opened before the exams were dropped still sends one: ignored.
  const again = await teacher.post('/api/writing-feedback', { key, task: 'ielts2' })
  assert.equal(again.status, 200)
  assert.equal(again.body.fresh, true)
  assert.equal(aiRequests.length, 1)

  // The teacher suggests a correction: the learner's text is the same.
  const socket = await socketOf(school.people.teacher)
  await emit(socket, 'doc:open', key, {})
  socket.emit('doc:update', [
    { text: 'Some people think that ', kind: 'base' },
    { text: 'childrens', kind: 'del', author: school.people.teacher.id },
    { text: 'children', kind: 'ins', author: school.people.teacher.id },
    { text: ESSAY.slice('Some people think that childrens'.length), kind: 'base' }
  ])
  await new Promise((resolve) => setTimeout(resolve, 300))
  const corrected = await teacher.post('/api/writing-feedback', { key })
  assert.equal(corrected.body.fresh, true)
  assert.equal(aiRequests.length, 1)

  // The learner writes on: a new text, but too soon after the last check.
  socket.emit('doc:update', [{ text: `${ESSAY} Finally, it is fun.`, kind: 'base' }])
  await new Promise((resolve) => setTimeout(resolve, 300))
  const soon = await teacher.post('/api/writing-feedback', { key })
  assert.equal(soon.body.state, 'wait')
  assert.ok(soon.body.retryAfter > 0 && soon.body.retryAfter <= 20_000)
  assert.equal(soon.body.fresh, false)
  assert.equal(aiRequests.length, 1)
  socket.close()

  // What is stored is read back.
  const stored = await teacher.get(url(key))
  assert.equal(stored.status, 200)
  assert.equal(stored.body.result.mistakes.length, 4)
  assert.equal(stored.body.fresh, false)
})

test('the partner reads but cannot ask; other teachers and other schools see nothing', async () => {
  const key = school.rooms.student.id
  const read = await partner.get(url(key))
  assert.equal(read.status, 200)
  assert.equal(read.body.result.mistakes.length, 4)
  assert.equal((await partner.post('/api/writing-feedback', { key })).status, 403)

  for (const [who, client] of [['teacher2', teacher2], ['teacherB', teacherB]]) {
    assert.equal((await client.get(url(key))).status, 404, who)
    assert.equal((await client.post('/api/writing-feedback', { key })).status, 404, who)
  }
  assert.equal(aiRequests.length, 1)
})

// Galina, 2026-12-02: after the change the panel still showed the old exam
// check — the text had not changed, so the stored analysis came back.
test('an old exam check of the very same text is not shown and is done again; a short text is not sent', async () => {
  const hw = await prisma.homeworkDoc.create({ data: { classroomId: school.rooms.student.id, title: 'Essay and chart', runs: [{ text: ESSAY, kind: 'base' }] } })
  const key = `hw:${hw.id}`
  await prisma.writingFeedback.create({
    data: {
      key,
      task: 'ielts2',
      textHash: createHash('sha256').update(`ielts2\n${ESSAY}`).digest('hex'),
      result: { task: 'ielts2', score: 6.5, criteria: [], summary: 'Старый разбор', mistakes: [], academic: [], improve: [] }
    }
  })
  const before = await teacher.get(url(key))
  assert.equal(before.body.result, null)
  assert.equal(JSON.stringify(before.body).includes('Старый разбор'), false)

  const res = await teacher.post('/api/writing-feedback', { key })
  assert.equal(res.status, 200, JSON.stringify(res.body))
  assert.equal(aiRequests.length, 2)
  assert.equal(res.body.result.version, CHECK_VERSION)
  assert.equal(res.body.result.mistakes.length, 4)
  assert.equal((await prisma.writingFeedback.findUnique({ where: { key } })).task, CHECK_VERSION)

  const short = await prisma.homeworkDoc.create({ data: { classroomId: school.rooms.student.id, title: 'Short', runs: [{ text: 'I agree with Anna.', kind: 'base' }] } })
  const tiny = await teacher.post('/api/writing-feedback', { key: `hw:${short.id}` })
  assert.equal(tiny.status, 200)
  assert.equal(tiny.body.state, 'short')
  assert.equal(tiny.body.result, null)
  assert.equal(aiRequests.length, 2)
})

test('the learner\'s own text is checked, not the teacher\'s suggestions; an essay the teacher pasted in is checked as it reads', () => {
  const teacherId = 'teacher-id'
  assert.equal(answerText([{ text: ESSAY, kind: 'base' }, { text: ' Finally.', kind: 'ins', author: teacherId }]), ESSAY)
  assert.equal(answerText([{ text: 'Hi. ', kind: 'base' }, { text: 'Ho.', kind: 'del', author: teacherId }, { text: ESSAY, kind: 'ins', author: teacherId }]), `Hi. ${ESSAY}`)
})

// Galina, 2026-12-02: a Task 1 report under a Task 2 essay in the same tab got
// no marks at all. Marks cover every text of the learner, with room for several.
test('marks in both texts of one document are kept, up to 60 mistakes and 40 rewrites', () => {
  const report = 'The diagram show how bamboo fabric is made. People usually use a machete in a big plantation. Then the strips is crushed.'
  const essay = 'There is an opinion that tall buildings is the best way. In my view they kill the old style of cities. Also, they is not comfortable.'
  const filler = Array.from({ length: 90 }, (_, i) => `word${i}`).join(' ')
  const full = `${essay}\n\n${report}\n\n${filler}`
  const mistakes = [
    { quote: 'buildings is', context: 'tall buildings is the', fix: 'buildings are', why: 'Согласование.', kind: 'grammar' },
    { quote: 'diagram show', context: 'The diagram show how', fix: 'diagram shows', why: '-s.', kind: 'grammar' },
    { quote: 'strips is', context: 'the strips is crushed', fix: 'strips are', why: 'Множественное.', kind: 'grammar' },
    ...Array.from({ length: 48 }, (_, i) => ({ quote: `word${i}`, context: '', fix: `term${i}`, why: '', kind: 'vocabulary' }))
  ]
  const academic = [
    { quote: 'There is an opinion that', context: '', fix: 'It is often argued that', why: '' },
    { quote: 'People usually use a machete', context: '', fix: 'A machete is used', why: '' },
    { quote: 'big', context: 'in a big plantation', fix: 'large', why: '' }
  ]
  const out = shapeMarks({ mistakes, academic }, full)
  assert.equal(out.mistakes.length, 51)
  assert.deepEqual(out.mistakes.slice(0, 3).map((m) => m.fix), ['buildings are', 'diagram shows', 'strips are'])
  assert.deepEqual(out.academic.map((a) => a.fix), ['It is often argued that', 'A machete is used', 'large'])
  const many = Array.from({ length: 90 }, (_, i) => ({ quote: `word${i}`, context: '', fix: `x${i}`, why: '', kind: 'spelling' }))
  const rewrites = many.map(({ kind, ...m }) => m)
  assert.equal(shapeMarks({ mistakes: many.slice(0, 70), academic: [] }, full).mistakes.length, 60)
  assert.equal(shapeMarks({ mistakes: [], academic: rewrites }, full).academic.length, 40)
})
