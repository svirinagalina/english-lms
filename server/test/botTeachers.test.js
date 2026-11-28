// The student's teachers hear in the bot that lessons were paid and that the
// package is used up — once, with the lesson count only. Runs the bot's sweep
// in this process against a fake Telegram API.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { migrate, seed, prisma, DATABASE_URL } from './helpers.js'

let school, fake, runBotOnce
const sent = []
const CHAT = { owner: 7001, teacher: 7002, teacher2: 7003 }
const to = (who) => sent.filter((m) => String(m.chat_id) === String(CHAT[who]))

before(async () => {
  fake = http.createServer((req, res) => {
    let body = ''
    req.on('data', (c) => { body += c })
    req.on('end', () => {
      if (req.url.endsWith('/sendMessage')) sent.push(JSON.parse(body))
      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify({ ok: true, result: { message_id: sent.length } }))
    })
  }).listen(0)
  migrate()
  school = await seed()
  for (const [who, chat] of Object.entries(CHAT)) await prisma.user.update({ where: { id: school.people[who].id }, data: { telegramChatId: String(chat) } })
  process.env.DATABASE_URL = DATABASE_URL
  process.env.TELEGRAM_BOT_TOKEN = '123:test'
  process.env.TELEGRAM_API_URL = `http://127.0.0.1:${fake.address().port}`
  ;({ runBotOnce } = await import('../src/bot.js'))
  // The first look only remembers what is there.
  await runBotOnce()
  sent.length = 0
})

after(async () => {
  // loadBotSettings (the partner test) starts polling; no token ends the loop.
  delete process.env.TELEGRAM_BOT_TOKEN
  fake?.closeAllConnections?.()
  fake?.close()
  await prisma.$disconnect()
  const { prisma: appPrisma } = await import('../src/db.js')
  await appPrisma.$disconnect()
})

test('a new package: the teacher hears «Оплата пришла», another teacher nothing', async () => {
  const { student } = school.people
  await prisma.user.update({ where: { id: student.id }, data: { lessonsPaid: 8, packageStartedAt: new Date(Date.now() - 60_000), heldAdjust: 0 } })
  await runBotOnce()
  const mine = to('teacher')
  assert.equal(mine.length, 1)
  assert.match(mine[0].text, /Оплата пришла: student — уроков в пакете: 8/)
  assert.doesNotMatch(mine[0].text, /₽|€|карт/i)
  assert.match(mine[0].reply_markup.inline_keyboard[0][0].url, new RegExp(`/classroom/${school.rooms.student.id}$`))
  assert.equal(to('owner').length, 1)
  assert.match(to('owner')[0].text, /Оплата засчитана/)
  assert.equal(to('teacher2').length, 0)
  // Nothing new: nothing sent again.
  await runBotOnce()
  assert.equal(to('teacher').length, 1)
})

test('the package used up: the teacher hears it once; an owner who teaches gets one message', async () => {
  const { student, owner } = school.people
  await prisma.teacherStudent.create({ data: { teacherId: owner.id, studentId: student.id } })
  sent.length = 0
  await prisma.user.update({ where: { id: student.id }, data: { lessonsPaid: 1, packageStartedAt: new Date(Date.now() - 60_000), heldAdjust: 0, telegramPaidSeen: null } })
  await runBotOnce() // remembers the package again
  sent.length = 0
  await prisma.session.create({ data: { classroomId: school.rooms.student.id, startedAt: new Date(Date.now() + 60_000), endedAt: new Date(Date.now() + 120_000) } })
  await runBotOnce()
  const mine = to('teacher').filter((m) => /Пакет закончился/.test(m.text))
  assert.equal(mine.length, 1)
  assert.match(mine[0].text, /student — проведено 1 из 1/)
  assert.equal(to('owner').filter((m) => /Пакет закончился/.test(m.text)).length, 1)
  await runBotOnce()
  assert.equal(to('teacher').filter((m) => /Пакет закончился/.test(m.text)).length, 1)
})

// The daily clean-up of the once-only log forgot «Пакет закончился» after 30
// days, and the bot said it again (Milana, 2026-11-26).
test('a month later the clean-up keeps «Пакет закончился»: no second message', async () => {
  const { forgetOldSent } = await import('../src/push.js')
  const monthAgo = new Date(Date.now() - 31 * 24 * 3600_000)
  await prisma.pushSent.create({ data: { key: 'tg:lessonrep:old-session' } })
  await prisma.pushSent.updateMany({ data: { createdAt: monthAgo } })
  await forgetOldSent()
  assert.equal(await prisma.pushSent.count({ where: { key: 'tg:lessonrep:old-session' } }), 0, 'an ordinary old key goes')
  assert.ok(await prisma.pushSent.count({ where: { key: { startsWith: 'tg:pkgend:' } } }) > 0, 'the package notice stays')
  await runBotOnce()
  assert.equal(to('teacher').filter((m) => /Пакет закончился/.test(m.text)).length, 1)
  assert.equal(to('owner').filter((m) => /Пакет закончился/.test(m.text)).length, 1)
})

test('lessons added to a brand-new student before the bot ever looked are announced', async () => {
  sent.length = 0
  // Made after the bot was connected (its "since" is now in this process).
  const fresh = await prisma.user.create({ data: { email: 'fresh@test.com', name: 'Fresh Student', role: 'STUDENT', schoolId: school.people.teacher.schoolId, passwordHash: 'x', offline: true, createdAt: new Date(Date.now() + 60_000), lessonsPaid: 8 } })
  await prisma.teacherStudent.create({ data: { teacherId: school.people.teacher.id, studentId: fresh.id } })
  await runBotOnce()
  assert.equal(to('owner').filter((m) => /Оплата засчитана: Fresh Student/.test(m.text)).length, 1)
  assert.equal(to('teacher').filter((m) => /Оплата пришла: Fresh Student — уроков в пакете: 8/.test(m.text)).length, 1)
  await runBotOnce()
  assert.equal(to('owner').filter((m) => /Fresh Student/.test(m.text)).length, 1)
})

test('a student from before the bot is only remembered on the first look', async () => {
  sent.length = 0
  const old = await prisma.user.create({ data: { email: 'old@test.com', name: 'Old Student', role: 'STUDENT', schoolId: school.people.teacher.schoolId, passwordHash: 'x', createdAt: new Date(Date.now() - 30 * 24 * 3600_000), lessonsPaid: 8 } })
  await prisma.teacherStudent.create({ data: { teacherId: school.people.teacher.id, studentId: old.id } })
  await runBotOnce()
  assert.equal(sent.filter((m) => /Old Student/.test(m.text)).length, 0)
})

test('every connected teacher gets the «Отметить урок» hint once; one who connected with it in the welcome does not', async () => {
  sent.length = 0
  const schoolId = school.people.teacher.schoolId
  const earlier = await prisma.user.create({ data: { email: 'hint1@test.com', name: 'Earlier Teacher', role: 'TEACHER', schoolId, passwordHash: 'x', telegramChatId: '7101' } })
  const welcomed = await prisma.user.create({ data: { email: 'hint2@test.com', name: 'New Teacher', role: 'TEACHER', schoolId, passwordHash: 'x', telegramChatId: '7102' } })
  await prisma.pushSent.create({ data: { key: `tg:heldhint:v1:${welcomed.id}` } })
  await runBotOnce()
  const mine = sent.filter((m) => m.chat_id === '7101')
  assert.equal(mine.length, 1)
  assert.match(mine[0].text, /не на платформе/)
  assert.deepEqual(mine[0].reply_markup.keyboard, [[{ text: '✅ Отметить урок' }]])
  assert.equal(sent.filter((m) => m.chat_id === '7102').length, 0)
  // The owner is not a «teacher» here.
  assert.equal(sent.filter((m) => m.chat_id === String(7001) && /Как отмечать/.test(m.text)).length, 0)
  await runBotOnce()
  assert.equal(sent.filter((m) => m.chat_id === '7101').length, 1)
  assert.ok(earlier)
})

test('a student with the bot hears that the payment is in — lessons only, once', async () => {
  const { student } = school.people
  await prisma.user.update({ where: { id: student.id }, data: { telegramChatId: '7004' } })
  await runBotOnce() // remembers the current package
  sent.length = 0
  await prisma.user.update({ where: { id: student.id }, data: { lessonsPaid: 8, packageStartedAt: new Date(Date.now() - 30_000), heldAdjust: 0 } })
  await runBotOnce()
  const mine = sent.filter((m) => m.chat_id === '7004')
  assert.equal(mine.length, 1)
  assert.match(mine[0].text, /Оплата получена, спасибо! student — в пакете 8 уроков/)
  assert.doesNotMatch(mine[0].text, /₽|€|RUB|EUR|карт/i)
  await runBotOnce()
  assert.equal(sent.filter((m) => m.chat_id === '7004').length, 1)
})

test('the partner hears of a new trial from Maxim\'s site once; not of a platform booking', async () => {
  const { partner, teacher } = school.people
  await prisma.user.update({ where: { id: partner.id }, data: { telegramChatId: '7005' } })
  await prisma.platformSetting.upsert({ where: { key: 'telegram.on' }, create: { key: 'telegram.on', value: 'on' }, update: { value: 'on' } })
  await prisma.platformSetting.upsert({ where: { key: 'telegram.onSince' }, create: { key: 'telegram.onSince', value: new Date(Date.now() - 60_000).toISOString() }, update: { value: new Date(Date.now() - 60_000).toISOString() } })
  const { loadBotSettings } = await import('../src/telegram.js')
  await loadBotSettings()
  sent.length = 0
  const startsAt = new Date(Date.now() + 5 * 3600_000)
  const base = { kind: 'trial', title: 'Trial', startsAt, durationMin: 40, status: 'scheduled', teacherId: teacher.id }
  await prisma.adventLesson.create({ data: { ...base, adventId: 'site-1', source: 'advent', studentName: 'Irina', studentTelegram: '@irina_tg' } })
  await prisma.adventLesson.create({ data: { ...base, adventId: 'platform-1', source: 'platform', studentName: 'Olga' } })
  await runBotOnce()
  const mine = sent.filter((m) => m.chat_id === '7005')
  assert.equal(mine.length, 1)
  assert.match(mine[0].text, /Новый пробный урок с сайта: Irina, @irina_tg — .+ МСК, преподаватель teacher/)
  await runBotOnce()
  assert.equal(sent.filter((m) => m.chat_id === '7005').length, 1)
})
