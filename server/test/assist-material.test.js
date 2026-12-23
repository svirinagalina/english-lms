// Speaking questions on a piece of a textbook page outlined on the board
// (2026-12-22): the text of the area goes to the AI as one material, the
// word-by-word mode works as before, students cannot ask. The AI is a fake
// Messages API on a local port, so the real provider code runs.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { migrate, seed, startServer, signedIn, prisma } from './helpers.js'

let server, ai, teacher, student
let answer
const asked = []

before(async () => {
  ai = http.createServer((req, res) => {
    let body = ''
    req.on('data', (chunk) => { body += chunk })
    req.on('end', () => {
      asked.push(JSON.parse(body))
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({
        id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-test',
        content: [{ type: 'text', text: JSON.stringify(answer) }],
        stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 }
      }))
    })
  })
  await new Promise((resolve) => ai.listen(0, '127.0.0.1', resolve))
  migrate()
  const school = await seed()
  server = await startServer({ ANTHROPIC_API_KEY: 'sk-ant-test-key', ANTHROPIC_BASE_URL: `http://127.0.0.1:${ai.address().port}` })
  teacher = await signedIn(server.base, school.people.teacher)
  student = await signedIn(server.base, school.people.student)
})

after(async () => {
  await server?.stop()
  ai?.closeAllConnections()
  await new Promise((resolve) => ai?.close(resolve))
  await prisma.$disconnect()
})

const RULE = 'Present Perfect\nWe use for with a period and since with a point in time.'

test('a rule goes to the AI whole and comes back as questions', async () => {
  answer = { kind: 'grammar', target: 'Present Perfect: for / since', items: [{ question: 'What has changed in cities since 2000?' }, { question: '  ' }] }
  const res = await teacher.post('/api/assist', { mode: 'material', text: RULE })
  assert.equal(res.status, 200, JSON.stringify(res.body))
  assert.deepEqual(res.body.items, [{ question: 'What has changed in cities since 2000?' }])
  assert.equal(asked.at(-1).messages[0].content, RULE)
})

test('a very long text is trimmed, an empty one refused', async () => {
  assert.equal((await teacher.post('/api/assist', { mode: 'material', text: 'word '.repeat(3000) })).status, 200)
  assert.equal(asked.at(-1).messages[0].content.length, 6000)
  const before = asked.length
  assert.equal((await teacher.post('/api/assist', { mode: 'material', text: '  ' })).status, 400)
  assert.equal((await teacher.post('/api/assist', { mode: 'material', words: ['cat'] })).status, 400)
  assert.equal(asked.length, before)
})

test('a word list still gets a question for each word', async () => {
  answer = { items: [{ word: 'cat', question: 'Why do people like cats?' }] }
  const res = await teacher.post('/api/assist', { mode: 'questions', words: ['cat'] })
  assert.deepEqual(res.body.items, answer.items)
})

test('a student is refused', async () => {
  const before = asked.length
  assert.equal((await student.post('/api/assist', { mode: 'material', text: RULE })).status, 403)
  assert.equal(asked.length, before)
})
