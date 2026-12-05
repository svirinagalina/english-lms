// The AI check of Writing (2026-11-28; marks only since 2026-12-02; since
// 2026-12-05 only the piece the teacher selects): staff get grammar,
// vocabulary and spelling mistakes and more academic wordings for the
// selected piece of the learner's text, a student never does — not over
// HTTP, not over the document's socket. The AI is a fake Messages API on a
// local port (ANTHROPIC_BASE_URL), so the real provider code runs without a
// key or a network.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { createHash } from 'node:crypto'
import { io } from 'socket.io-client'
import { migrate, seed, startServer, signedIn, prisma, PASSWORD } from './helpers.js'
import { CHECK_VERSION, answerText, missedChanges, shapeMarks } from '../src/writingFeedback.js'

const ESSAY =
  'Some people think that childrens should learn foreign languages at primary school. In my opinion this is a good idea, ' +
  'because young learners remember new words easily and they are not afraid of making mistakes. Moreover, early start give ' +
  'them more time to reach a high level before they finish school.'
const FIRST = 'Some people think that childrens should learn foreign languages at primary school.'
const SECOND = 'In my opinion this is a good idea, because young learners remember new words easily'

// What the fake AI answers for the first sentence: a quote that is not in
// the piece, a "fix" identical to its quote, a repeated spot and a
// punctuation mistake, all of which must be dropped; a collocation is
// vocabulary. `corrected` also changes "at primary school" — not listed, so
// the safety net adds it.
let aiAnswer = {
  corrected: 'Some people think that children should learn foreign languages in primary school.',
  mistakes: [
    { quote: 'childrens', context: 'think that childrens should', fix: 'children', why: 'children — уже множественное число.', kind: 'grammar' },
    { quote: 'early start give', context: 'Moreover, early start give them', fix: 'an early start gives', why: 'Не в этом куске.', kind: 'grammar' },
    { quote: 'should learn', context: '', fix: 'should learn', why: 'Ничего не меняет.', kind: 'grammar' },
    { quote: 'childrens', context: 'think that childrens should', fix: 'kids', why: 'Повтор.', kind: 'odd' },
    { quote: 'Some people think', context: '', fix: 'Some people, think', why: 'Запятая.', kind: 'punctuation' },
  ],
  academic: [{ quote: 'Some people think', context: 'Some people think that', fix: 'It is often argued', why: 'формальнее' }],
}

let server, school, ai, teacher, teacher2, partner, student, teacherB
const aiRequests = []
const sockets = []
const emit = (socket, ...args) => new Promise((resolve) => socket.emit(...args, resolve))
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

before(async () => {
  ai = http.createServer((req, res) => {
    let body = ''
    req.on('data', (chunk) => { body += chunk })
    req.on('end', () => {
      aiRequests.push({ url: req.url, body: JSON.parse(body || '{}') })
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({
        id: `msg_${aiRequests.length}`, type: 'message', role: 'assistant', model: 'claude-test',
        content: [{ type: 'text', text: JSON.stringify(aiAnswer) }],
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
const check = (client, key, text, unknown) => client.post('/api/writing-feedback', { key, text, ...(unknown ? { unknown } : {}) })

test('a student gets 403 and the AI is never asked', async () => {
  const key = school.rooms.student.id
  assert.equal((await student.get(url(key))).status, 403)
  assert.equal((await check(student, key, FIRST)).status, 403)
  assert.equal(aiRequests.length, 0)
})

test('the teacher gets marks for the selected piece only; the student\'s socket hears nothing of it', async () => {
  const key = school.rooms.student.id
  const watcher = await socketOf(school.people.student)
  const heard = []
  watcher.onAny((event, ...args) => heard.push([event, JSON.stringify(args)]))
  await emit(watcher, 'doc:open', key, {})

  const res = await check(teacher, key, `  ${FIRST.replace(' ', '\n')} `, [{ word: 'childrens', suggest: ['children'] }, { word: 'Galina', suggest: ['Galena'] }])
  assert.equal(res.status, 200, JSON.stringify(res.body))
  assert.equal(aiRequests.length, 1)
  assert.match(aiRequests[0].url, /\/v1\/messages/)
  const { system, messages } = aiRequests[0].body
  assert.match(system, /FRAGMENT/)
  assert.match(system, /does not exist/)
  assert.match(system, /overnormal/)
  assert.match(system, /academic/)
  const asked = JSON.stringify(messages)
  // The piece is what is checked; the rest only helps to understand it.
  assert.match(asked, /FRAGMENT \(12 words\) — check this:\\nSome people think that childrens should learn foreign languages at primary school\./)
  assert.match(asked, /Text after the fragment \(only for understanding, do not mark\):\\nIn my opinion/)
  assert.doesNotMatch(asked, /Text before the fragment/)
  // Only words that are in the piece go to the AI as a hint.
  assert.match(asked, /does not know these words of the fragment: childrens \(it suggests: children\)\./)
  assert.doesNotMatch(asked, /Galina/)

  const { result, last } = res.body
  assert.equal(result.version, CHECK_VERSION)
  assert.deepEqual(result.mistakes, [
    { quote: 'childrens', context: 'think that childrens should', fix: 'children', why: 'children — уже множественное число.', kind: 'grammar' },
    { quote: 'at', context: 'foreign languages at primary school.', fix: 'in', why: '', kind: 'grammar' },
  ])
  assert.deepEqual(result.academic.map((a) => [a.quote, a.fix]), [['Some people think', 'It is often argued']])
  assert.deepEqual(last && [last.words, last.mistakes, last.academic], [12, 2, 1])

  await wait(300)
  watcher.close()
  assert.ok(!heard.some(([, payload]) => payload.includes('argued') || payload.includes('mistakes')), JSON.stringify(heard))
})

test('the same piece is not sent again, the teacher\'s corrections change nothing, a piece not in the text is refused', async () => {
  const key = school.rooms.student.id
  const again = await check(teacher, key, FIRST)
  assert.equal(again.status, 200)
  assert.equal(again.body.result.mistakes.length, 2)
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
  await wait(300)
  assert.equal((await check(teacher, key, FIRST)).body.result.mistakes.length, 2)
  // Her own words are not the learner's text.
  assert.equal((await check(teacher, key, 'think that children should')).status, 409)
  assert.equal((await check(teacher, key, ' ,. ')).body.state, 'empty')
  assert.equal((await teacher.post('/api/writing-feedback', { key })).status, 400)
  assert.equal(aiRequests.length, 1)
  socket.close()
})

test('pieces add up; a piece checked again replaces the one it overlaps; a piece the learner changed loses its marks; Clear removes all', async () => {
  const key = school.rooms.student.id
  aiAnswer = {
    corrected: 'In my opinion, this is a good idea, because young learners memorise new words easily',
    mistakes: [{ quote: 'remember', context: 'learners remember new words', fix: 'memorise', why: 'точнее', kind: 'word choice' }],
    academic: [],
  }
  await wait(2100) // one check per document every 2 s
  const second = await check(teacher, key, SECOND)
  assert.equal(second.status, 200, JSON.stringify(second.body))
  assert.equal(aiRequests.length, 2)
  // Both pieces' marks; the newest first.
  assert.deepEqual(second.body.result.mistakes.map((m) => [m.quote, m.kind]), [['remember', 'vocabulary'], ['childrens', 'grammar'], ['at', 'grammar']])
  assert.equal(second.body.result.pieces, 2)

  // The same sentence and a bit more: it replaces the first piece.
  aiAnswer = { corrected: 'In my opinion this is a good idea', mistakes: [], academic: [{ quote: 'a good idea', context: '', fix: 'a beneficial approach', why: '' }] }
  await wait(2100)
  const wider = await check(teacher, key, 'In my opinion this is a good idea')
  assert.equal(wider.status, 200)
  assert.equal(wider.body.result.pieces, 2)
  assert.deepEqual(wider.body.result.mistakes.map((m) => m.quote), ['childrens', 'at'])
  assert.deepEqual(wider.body.result.academic.map((m) => m.fix), ['a beneficial approach', 'It is often argued'])

  // The learner rewrites the first sentence: its marks go.
  const socket = await socketOf(school.people.student)
  await emit(socket, 'doc:open', key, {})
  socket.emit('doc:update', [{ text: ESSAY.replace('childrens', 'kids'), kind: 'base' }])
  await wait(300)
  const read = await teacher.get(url(key))
  assert.deepEqual(read.body.result.mistakes, [])
  assert.deepEqual(read.body.result.academic.map((m) => m.fix), ['a beneficial approach'])
  socket.close()

  // The partner reads but cannot ask or clear; other teachers and other schools see nothing.
  assert.equal((await partner.get(url(key))).status, 200)
  assert.equal((await check(partner, key, SECOND)).status, 403)
  assert.equal((await partner.delete(url(key))).status, 403)
  for (const [who, client] of [['teacher2', teacher2], ['teacherB', teacherB]]) {
    assert.equal((await client.get(url(key))).status, 404, who)
    assert.equal((await check(client, key, SECOND)).status, 404, who)
    assert.equal((await client.delete(url(key))).status, 404, who)
  }

  const cleared = await teacher.delete(url(key))
  assert.equal(cleared.status, 200)
  assert.equal(cleared.body.result, null)
  assert.equal((await teacher.get(url(key))).body.result, null)
  assert.equal(aiRequests.length, 3)
})

// The whole-document checks of 2026-12-02 and the old exam scores are not shown.
test('an older kind of check of the same document is not shown', async () => {
  const hw = await prisma.homeworkDoc.create({ data: { classroomId: school.rooms.student.id, title: 'Essay', runs: [{ text: ESSAY, kind: 'base' }] } })
  const key = `hw:${hw.id}`
  await prisma.writingFeedback.create({
    data: {
      key,
      task: 'marks-2',
      textHash: createHash('sha256').update(`marks-2\n${ESSAY}`).digest('hex'),
      result: { version: 'marks-2', words: 50, mistakes: [{ quote: 'childrens', context: '', fix: 'Старая отметка', why: '', kind: 'grammar' }], academic: [] }
    }
  })
  const read = await teacher.get(url(key))
  assert.equal(read.status, 200)
  assert.equal(read.body.result, null)
  assert.equal(JSON.stringify(read.body).includes('Старая отметка'), false)
})

test('the learner\'s own text is checked, not the teacher\'s suggestions; an essay the teacher pasted in is checked as it reads', () => {
  const teacherId = 'teacher-id'
  assert.equal(answerText([{ text: ESSAY, kind: 'base' }, { text: ' Finally.', kind: 'ins', author: teacherId }]), ESSAY)
  assert.equal(answerText([{ text: 'Hi. ', kind: 'base' }, { text: 'Ho.', kind: 'del', author: teacherId }, { text: ESSAY, kind: 'ins', author: teacherId }]), `Hi. ${ESSAY}`)
})

// Galina, 2026-12-05: in this piece the AI left «overnormal», a word that does
// not exist. What the AI corrected but did not list is still underlined.
test('a change the AI made in its corrected text but did not list becomes a mark', () => {
  const piece = 'This process demands a wide array of efforts and overnormal strenght for average individual, such as overnormal working day, ' +
    'fast - growing job requirements and sharp changes in every day life.'
  const corrected = 'This process demands a great deal of effort and exceptional strength from the average individual, such as excessively long ' +
    'working days, fast-growing job requirements and drastic changes in everyday life.'
  const listed = [
    { quote: 'a wide array of efforts', context: 'demands a wide array of efforts and', fix: 'a great deal of effort', why: '', kind: 'vocabulary' },
    { quote: 'strenght', context: 'overnormal strenght for', fix: 'strength', why: '', kind: 'spelling' },
  ]
  const missed = missedChanges(piece, corrected, listed)
  assert.deepEqual(missed.map((m) => [m.quote, m.fix, m.kind]), [
    ['overnormal', 'exceptional', 'vocabulary'],
    ['for', 'from the', 'grammar'],
    ['overnormal', 'excessively long', 'vocabulary'],
    ['day', 'days', 'grammar'],
    ['fast - growing', 'fast-growing', 'spelling'],
    ['sharp', 'drastic', 'vocabulary'],
    ['every day', 'everyday', 'spelling'],
  ])
  // Each mark can be found in the piece by its context.
  for (const m of missed) assert.ok(piece.includes(m.context) && m.context.includes(m.quote), m.context)
  // A full rewrite is not taken word by word.
  assert.deepEqual(missedChanges(piece, 'Work is hard nowadays and people get tired.', []), [])

  // A misspelt word the AI ignored is marked when the dictionary has one answer; a name never.
  const out = shapeMarks({ corrected: piece, mistakes: [], academic: [] }, piece, [{ word: 'strenght', suggest: ['strength'] }, { word: 'overnormal', suggest: [] }])
  assert.deepEqual(out.mistakes.map((m) => [m.quote, m.fix, m.kind]), [['strenght', 'strength', 'spelling']])
  assert.deepEqual(shapeMarks({ corrected: 'Ask Galina.', mistakes: [], academic: [] }, 'Ask Galina.', [{ word: 'Galina', suggest: ['Galena'] }]).mistakes, [])
})

test('up to 60 mistakes and 40 rewrites in one piece', () => {
  const filler = Array.from({ length: 90 }, (_, i) => `word${i}`).join(' ')
  const many = Array.from({ length: 90 }, (_, i) => ({ quote: `word${i}`, context: '', fix: `x${i}`, why: '', kind: 'spelling' }))
  const rewrites = many.map(({ kind, ...m }) => m)
  assert.equal(shapeMarks({ corrected: filler, mistakes: many.slice(0, 70), academic: [] }, filler).mistakes.length, 60)
  assert.equal(shapeMarks({ corrected: filler, mistakes: [], academic: rewrites }, filler).academic.length, 40)
})
