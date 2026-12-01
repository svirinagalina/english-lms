// Ending a trial call drafts the report (when the teacher marked something)
// and reminds the teacher once. It used to throw on every trial end
// (findUnique on TrialReport.callId, which is not unique), so neither happened.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { migrate, seed, startServer, signedIn, prisma } from './helpers.js'

let server, school, teacher

before(async () => {
  migrate()
  school = await seed()
  server = await startServer()
  teacher = await signedIn(server.base, school.people.teacher)
})

after(async () => {
  await server?.stop()
  await prisma.$disconnect()
})

// trialCallEnded runs after /end has answered, so wait for its once-key.
async function reminded(reportId) {
  const deadline = Date.now() + 5000
  while (Date.now() < deadline) {
    if (await prisma.pushSent.findUnique({ where: { key: `trial-ended:${reportId}` } })) return true
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  return false
}

async function startTrial() {
  await prisma.call.updateMany({ data: { endedAt: new Date() } })
  const res = await teacher.post('/api/trials', { classroomId: school.rooms.student.id })
  assert.equal(res.status, 201, JSON.stringify(res.body))
  return res.body
}

test('ending a marked trial call drafts the report and reminds the teacher', async () => {
  const { call, reportId } = await startTrial()
  await prisma.trialReport.update({ where: { id: reportId }, data: { teacherLevel: 'A2' } })

  const end = await teacher.post(`/api/calls/${call.id}/end`)
  assert.equal(end.status, 200, JSON.stringify(end.body))

  assert.ok(await reminded(reportId), `no reminder; server said:\n${server.output()}`)
  const report = await prisma.trialReport.findUnique({ where: { id: reportId } })
  assert.ok(report.generated, 'the draft was not generated')
  assert.equal(report.generated.level, 'A2')
  assert.equal(report.publishedAt, null, 'nothing reaches the student before Send')
  assert.doesNotMatch(server.output(), /\[trial\] end/)
})

test('ending an unmarked trial call only reminds, and only once', async () => {
  const { call, reportId } = await startTrial()

  assert.equal((await teacher.post(`/api/calls/${call.id}/end`)).status, 200)
  assert.ok(await reminded(reportId), `no reminder; server said:\n${server.output()}`)
  // Ending is reported by more than one path; a second end must not fail.
  assert.equal((await teacher.post(`/api/calls/${call.id}/end`)).status, 200)
  await new Promise((resolve) => setTimeout(resolve, 300))

  const report = await prisma.trialReport.findUnique({ where: { id: reportId } })
  assert.equal(report.generated, null)
  assert.equal(await prisma.pushSent.count({ where: { key: `trial-ended:${reportId}` } }), 1)
  assert.doesNotMatch(server.output(), /\[trial\] end/)
})
