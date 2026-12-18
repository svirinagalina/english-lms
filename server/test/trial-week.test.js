// The free week from the landing (/signup?trial=week): everything is open for
// seven days from the confirmed address, courses included; then the free tier.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { migrate, seed, startServer, client, prisma, PASSWORD } from './helpers.js'
import { paidPlan, onTrialWeek } from '../src/plans.js'

const DAY = 24 * 60 * 60 * 1000
const daysLeft = (until) => (new Date(until) - Date.now()) / DAY
let server, course

before(async () => {
  migrate()
  const { schoolA } = await seed()
  const skillset = await prisma.skillset.create({ data: { name: 'Grammar', schoolId: schoolA.id } })
  course = await prisma.course.create({
    data: { title: 'General English B1-B2', skillsetId: skillset.id, lessons: { create: [{ position: 1, title: 'Present Simple', type: 'text' }] } }
  })
  server = await startServer({ PUBLIC_SCHOOL_ID: schoolA.id })
})
after(async () => { await server?.stop(); await prisma.$disconnect() })

const signUp = async (email, extra = {}) => {
  const c = client(server.base)
  const res = await c.post('/api/auth/signup', { name: 'Visitor', email, password: PASSWORD, ...extra })
  return { c, res }
}

test('the week opens plans, calls and every course, for seven days', async () => {
  const { c, res } = await signUp('week@test.com', { trial: 'week' })
  assert.equal(res.status, 201)
  const { access } = res.body.user
  assert.equal(access.plan, 'all')
  assert.equal(access.planSource, 'trial')
  assert.equal(access.practice && access.calls, true)
  assert.ok(Math.abs(daysLeft(access.planUntil) - 7) < 0.01)

  const list = await c.get('/api/courses')
  assert.deepEqual(list.body.flatMap((s) => s.courses.map((x) => [x.title, x.locked])), [['General English B1-B2', false]])
  const full = await c.get(`/api/courses/${course.id}/full`)
  assert.equal(full.status, 200)
  assert.equal(full.body.locked, undefined)
  assert.equal(full.body.accessUntil, access.planUntil)
  assert.equal((await c.get(`/api/courses/${course.id}/lessons/1`)).status, 200)
})

test('when the week is over, only the free tier stays', async () => {
  await prisma.user.update({ where: { email: 'week@test.com' }, data: { planUntil: new Date(Date.now() - 1000) } })
  const c = client(server.base)
  await c.login('week@test.com')
  const me = await c.get('/api/auth/me')
  assert.equal(me.body.user.access.plan, null)
  assert.equal(me.body.user.access.practice, false)
  assert.equal((await c.get(`/api/courses/${course.id}/full`)).status, 403)
})

test('an ordinary sign-up gets no week, and an unknown value is ignored', async () => {
  for (const [email, extra] of [['plain@test.com', {}], ['odd@test.com', { trial: 'year' }]]) {
    const { c, res } = await signUp(email, extra)
    assert.equal(res.status, 201)
    assert.equal(res.body.user.access.plan, null)
    assert.equal((await c.get(`/api/courses/${course.id}/full`)).status, 403)
  }
})

test('with mail on, the week starts at the confirmation, once', async () => {
  const school = await prisma.school.findFirst({ where: { name: 'School A' } })
  const user = await prisma.user.create({ data: { email: 'waiting@test.com', name: 'Waiting', passwordHash: 'x', role: 'STUDENT', free: true, schoolId: school.id, emailVerified: false, plan: 'all', planSource: 'trial' } })
  const letter = (token) => prisma.emailVerification.create({ data: { tokenHash: createHash('sha256').update(token).digest('hex'), userId: user.id, expiresAt: new Date(Date.now() + DAY) } })

  await letter('first')
  const c = client(server.base)
  const res = await c.post('/api/auth/verify/first')
  assert.equal(res.status, 200)
  assert.ok(Math.abs(daysLeft(res.body.user.access.planUntil) - 7) < 0.01)

  // Another confirmation later does not give a second week.
  await prisma.user.update({ where: { id: user.id }, data: { planUntil: new Date(Date.now() - 1000) } })
  await letter('second')
  const again = await c.post('/api/auth/verify/second')
  assert.equal(again.status, 200)
  assert.equal(again.body.user.access.plan, null)
})

test('the free week is not a payment', () => {
  const planUntil = new Date(Date.now() + DAY)
  assert.equal(onTrialWeek({ plan: 'all', planUntil, planSource: 'trial' }), true)
  assert.equal(paidPlan({ plan: 'all', planUntil, planSource: 'trial' }), false)
  assert.equal(paidPlan({ plan: 'all', planUntil, planSource: 'stripe' }), true)
  assert.equal(paidPlan(null), false)
})
