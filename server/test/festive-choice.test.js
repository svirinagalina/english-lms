// The New Year look is chosen in My profile and kept with the account
// (Galina, 2026-12-06: «убрать новогоднюю тему в профиле у студента и учителя
// и у каждого человека»): it follows the person to every device.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { migrate, seed, startServer, prisma, signedIn } from './helpers.js'

let server, school

before(async () => {
  migrate()
  school = await seed()
  server = await startServer()
})

after(async () => {
  await server?.stop()
  await prisma.$disconnect()
})

test('a student and a teacher each turn the New Year look off, and every device sees it', async () => {
  for (const person of [school.people.student, school.people.teacher]) {
    const phone = await signedIn(server.base, person)
    assert.equal((await phone.get('/api/auth/me')).body.user.festive, null, 'nothing chosen yet')

    const saved = await phone.patch('/api/profile', { festive: 'off', festiveSnow: false })
    assert.equal(saved.status, 200)

    const laptop = await signedIn(server.base, person)
    const { user } = (await laptop.get('/api/auth/me')).body
    assert.equal(user.festive, 'off')
    assert.equal(user.festiveSnow, false)
  }
  // Someone else's choice is untouched.
  const other = await signedIn(server.base, school.people.student2)
  assert.equal((await other.get('/api/auth/me')).body.user.festive, null)
})

test('only auto, on and off are accepted', async () => {
  const c = await signedIn(server.base, school.people.student2)
  assert.equal((await c.patch('/api/profile', { festive: 'always' })).status, 400)
  assert.equal((await c.patch('/api/profile', { festive: 'on' })).status, 200)
  assert.equal((await c.get('/api/auth/me')).body.user.festive, 'on')
})
