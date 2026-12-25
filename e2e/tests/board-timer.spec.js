// Timers on the board. The teacher's is shared: everyone with the board open
// sees it (server/test/board-timer.test.js covers the server side). Galina,
// 2026-12-16: «чтобы студенты тоже у себя видели и могли запускать таймер» —
// a student starts a timer of their own from the same button; it runs only on
// their device, nobody else gets it, and it is still there after a reload.
import { createRequire } from 'node:module'
import { test, expect, seed, signIn } from './fixtures.js'
import { API_PORT } from '../playwright.config.js'

const { io } = createRequire(new URL('../../server/package.json', import.meta.url))('socket.io-client')

const PHONE = { width: 360, height: 780 }

const openBoard = async (page) => {
  await page.goto(`/classroom/${seed.rooms.student}`)
  await page.getByRole('button', { name: 'Open' }).click()
  await expect(page.getByRole('button', { name: 'Timer', exact: true })).toBeVisible()
}

// The teacher's socket on the student's board: what the server sends about timers.
async function teacherSocket(page) {
  await signIn(page, 'teacher')
  const cookie = (await page.context().cookies()).map((c) => `${c.name}=${c.value}`).join('; ')
  const socket = io(`http://localhost:${API_PORT}`, { transports: ['websocket'], extraHeaders: { cookie } })
  await new Promise((resolve, reject) => { socket.once('connect', resolve); socket.once('connect_error', reject) })
  await new Promise((resolve) => socket.emit('board:open', seed.boardId, {}, resolve))
  const heard = []
  socket.on('board:timer', (state) => heard.push(state))
  const command = (action, seconds) => new Promise((resolve) => socket.emit('board:timer', { action, seconds }, resolve))
  return { socket, heard, command }
}

for (const [label, viewport] of [['computer', null], ['phone', PHONE]]) {
  test(`a student on a ${label} runs a timer only they see`, async ({ page, browser, baseURL }) => {
    test.setTimeout(60_000)
    const teacher = await teacherSocket(page)
    const context = await browser.newContext({ baseURL, ...(viewport ? { viewport, isMobile: true, hasTouch: true } : { viewport: page.viewportSize() }) })
    const student = await context.newPage()
    try {
      await signIn(student, 'student')
      await openBoard(student)

      await student.getByRole('button', { name: 'Timer', exact: true }).click()
      await expect(student.locator('.rail-timer')).toContainText('Only you see it')
      await student.locator('.rail-timer').getByRole('button', { name: '2 min', exact: true }).click()
      await expect(student.locator('.rail-timer')).toHaveCount(0)

      const own = student.getByRole('timer', { name: 'Your timer' })
      await expect(own).toContainText('only you')
      await expect(own.locator('.board-timer-time')).toHaveText(/^[12]:\d\d$/)
      await expect(own.getByRole('button', { name: 'Pause' })).toBeVisible()

      await own.getByRole('button', { name: 'Pause' }).click()
      await expect(own).toContainText('paused')
      const pausedAt = await own.locator('.board-timer-time').textContent()

      // Still there, still paused, after a reload.
      await student.reload()
      await student.getByRole('button', { name: 'Open' }).click()
      await expect(own.locator('.board-timer-time')).toHaveText(pausedAt)
      await expect(own).toContainText('paused')

      await own.getByRole('button', { name: 'One minute more' }).click()
      await expect(own.locator('.board-timer-time')).not.toHaveText(pausedAt)
      // A minute less brings it back; in the last minute the button is off.
      const less = own.getByRole('button', { name: 'One minute less' })
      await less.click()
      await expect(own.locator('.board-timer-time')).toHaveText(pausedAt)
      await less.click()
      await expect(own.locator('.board-timer-time')).toHaveText(/^(1:00|0:\d\d)$/)
      await expect(less).toBeDisabled()
      const box = await own.boundingBox()
      expect(box.x).toBeGreaterThanOrEqual(0)
      await student.screenshot({ path: test.info().outputPath('timer.png') })
      await own.getByRole('button', { name: 'Close the timer' }).click()
      await expect(own).toHaveCount(0)

      // Nothing of it went to the server: the teacher heard of no timer.
      expect(teacher.heard).toEqual([])
    } finally {
      await context.close()
      teacher.socket.close()
    }
  })
}

test("the teacher's timer and a student's own one are both on the student's board", async ({ page, browser, baseURL }) => {
  test.setTimeout(60_000)
  const teacher = await teacherSocket(page)
  const context = await browser.newContext({ baseURL, viewport: page.viewportSize() })
  const student = await context.newPage()
  try {
    await signIn(student, 'student')
    await openBoard(student)

    expect(await teacher.command('start', 300)).toEqual({ ok: true })
    const shared = student.getByRole('timer', { name: 'Timer', exact: true })
    await expect(shared.locator('.board-timer-time')).toHaveText(/^[45]:\d\d$/)
    // The teacher's timer is only shown to the student, not run by them.
    await expect(shared.getByRole('button')).toHaveCount(0)

    await student.getByRole('button', { name: 'Timer', exact: true }).click()
    await student.locator('.rail-timer').getByRole('button', { name: '1 min', exact: true }).click()
    const own = student.getByRole('timer', { name: 'Your timer' })
    await expect(own.locator('.board-timer-time')).toHaveText(/^[01]:\d\d$/)
    await expect(shared.locator('.board-timer-time')).toHaveText(/^[45]:\d\d$/)

    // The teacher closing theirs leaves the student's own one running.
    expect(await teacher.command('clear')).toEqual({ ok: true })
    await expect(shared).toHaveCount(0)
    await expect(own).toBeVisible()
  } finally {
    await teacher.command('clear')
    await context.close()
    teacher.socket.close()
  }
})
