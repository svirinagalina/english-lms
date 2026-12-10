// Phrases and collocations in the vocabulary (Galina, 2026-12-10): a student
// keeps "take into account" as one card, from the word card, the dictionary
// or the add form with the translation left empty.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { migrate, seed, startServer, signedIn, prisma } from './helpers.js'

// A stand-in for Google's dictionary data and Wiktionary.
const ENTRIES = {
  'take into account': { main: 'учитывать' },
  'give up': { main: 'сдаваться', senses: [['phrasal verb', ['сдаваться', 'бросать', 'отказываться']]] },
  'it\'s up to you': { main: 'решать тебе' },
  beutiful: { main: 'красивый', correction: 'beautiful' }
}
let fake, server, school

before(async () => {
  fake = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://fake')
    res.setHeader('content-type', 'application/json')
    if (url.pathname === '/translate_a/single') {
      const q = url.searchParams.get('q')
      const entry = ENTRIES[q]
      // Unknown text comes back as itself, as Google does.
      const data = [[[entry?.main ?? q, q]], entry?.senses ?? null]
      if (entry?.correction) data[7] = [`<b>${entry.correction}</b>`, entry.correction]
      return res.end(JSON.stringify(data))
    }
    if (url.pathname === '/w/api.php') return res.end(JSON.stringify({ parse: { wikitext: '' } }))
    if (url.pathname === '/get') return res.end(JSON.stringify({ responseData: { translatedText: 'MYMEMORY WARNING' } }))
    res.statusCode = 404
    res.end('{}')
  })
  await new Promise((resolve) => fake.listen(0, '127.0.0.1', resolve))
  migrate()
  school = await seed()
  server = await startServer({ DICTIONARY_TEST_API: `http://127.0.0.1:${fake.address().port}` })
})

after(async () => {
  await server?.stop()
  await new Promise((resolve) => fake?.close(resolve) ?? resolve())
  await prisma.$disconnect()
})

test('the word card looks up a phrase, and «Add to my words» keeps it whole', async () => {
  const student = await signedIn(server.base, school.people.student)
  const looked = await student.get(`/api/dictionary?word=${encodeURIComponent('Take into account.')}`)
  assert.equal(looked.status, 200, JSON.stringify(looked.body))
  assert.equal(looked.body.translation, 'учитывать')
  assert.equal(looked.body.saved, false)

  const added = await student.post('/api/vocab/my/words', { word: 'Take  into\naccount,' })
  assert.equal(added.status, 201, JSON.stringify(added.body))
  assert.equal(added.body.card.term, 'take into account')
  assert.equal(added.body.card.translation, 'учитывать')
  assert.match(added.body.card.audio, /word=take%20into%20account$/)

  const again = await student.post('/api/vocab/my/words', { word: 'take into account' })
  assert.equal(again.body.added, false)
  assert.equal((await student.get('/api/dictionary?word=take%20into%20account')).body.saved, true)
})

test('more than ten words is not a card', async () => {
  const student = await signedIn(server.base, school.people.student)
  const res = await student.post('/api/vocab/my/words', { word: 'one two three four five six seven eight nine ten eleven' })
  assert.equal(res.status, 400)
  assert.equal((await student.get('/api/dictionary?word=one%20two%20three%20four%20five%20six%20seven%20eight%20nine%20ten%20eleven')).status, 400)
})

test('the add form fills in a phrase\'s translation when it is left empty', async () => {
  const student = await signedIn(server.base, school.people.student)
  const { setId } = (await student.post('/api/vocab/my/words', { word: 'take into account' })).body

  const filled = await student.post(`/api/vocab/${setId}/cards`, { term: 'Give up', translation: '' })
  assert.equal(filled.status, 201, JSON.stringify(filled.body))
  assert.equal(filled.body.card.term, 'Give up')
  assert.equal(filled.body.card.translation, 'phrasal verb: сдаваться, бросать, отказываться')
  assert.match(filled.body.card.audio, /word=give%20up$/)

  // Nothing the dictionary knows: the student types the translation.
  const unknown = await student.post(`/api/vocab/${setId}/cards`, { term: 'zzq xxv' })
  assert.equal(unknown.status, 400)
  assert.match(unknown.body.error, /type the translation/)
  const typed = await student.post(`/api/vocab/${setId}/cards`, { term: 'zzq xxv', translation: 'моё слово' })
  assert.equal(typed.status, 201)
  assert.equal(typed.body.card.translation, 'моё слово')
  assert.equal(typed.body.card.audio, null)
})

test('a teacher puts a phrase into the student\'s words; a misspelt word is skipped, not saved', async () => {
  const teacher = await signedIn(server.base, school.people.teacher)
  const res = await teacher.post('/api/vocab/board-words', { words: ["It's up to you!", 'beutiful'], classroomId: school.rooms.student.id })
  assert.equal(res.status, 200, JSON.stringify(res.body))
  assert.equal(res.body.added, 1)
  assert.deepEqual(res.body.skipped, ['beutiful'])
  const card = await prisma.vocabCard.findFirst({ where: { setId: res.body.setId, term: "it's up to you" } })
  assert.equal(card?.translation, 'решать тебе')
})

test('a student cannot add to another person\'s words', async () => {
  const other = await signedIn(server.base, school.people.student2)
  const mine = (await (await signedIn(server.base, school.people.student)).post('/api/vocab/my/words', { word: 'give up' })).body
  const res = await other.post(`/api/vocab/${mine.setId}/cards`, { term: 'give up' })
  assert.equal(res.status, 404)
})
