// Audio cards on the board. Galina, 2026-12-02: «каждый может запустить аудио у
// себя, даже если он не на звонке» — everyone with the board open plays a card
// on their own device by pressing ▶; nobody's press starts anyone else's, and a
// touch on the board makes no sound.
import { createRequire } from 'node:module'
import { test, expect, seed, signIn } from './fixtures.js'
import { API_PORT } from '../playwright.config.js'

const { io } = createRequire(new URL('../../server/package.json', import.meta.url))('socket.io-client')

// 20 seconds of quiet, 8 kHz mono 8-bit: enough for a player to run.
function wav(seconds = 20, rate = 8000) {
  const n = seconds * rate
  const b = Buffer.alloc(44 + n, 128)
  b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVE', 8); b.write('fmt ', 12)
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24)
  b.writeUInt32LE(rate, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40)
  return b
}
const SRC = `/uploads/${seed.boardId.toLowerCase()}/e2etrack.wav`
// With Range, as the real server sends it: without it Chrome cannot jump into the recording.
const TRACK = wav()
const serveTrack = (page) => page.route('**/uploads/**/e2etrack.wav', (route) => {
  const range = /bytes=(\d+)-(\d*)/.exec(route.request().headers().range ?? '')
  if (!range) return route.fulfill({ status: 200, contentType: 'audio/wav', headers: { 'accept-ranges': 'bytes' }, body: TRACK })
  const from = Number(range[1])
  const to = range[2] ? Math.min(Number(range[2]), TRACK.length - 1) : TRACK.length - 1
  return route.fulfill({ status: 206, contentType: 'audio/wav', headers: { 'accept-ranges': 'bytes', 'content-range': `bytes ${from}-${to}/${TRACK.length}` }, body: TRACK.subarray(from, to + 1) })
})

const openBoard = async (page, who) => {
  await serveTrack(page)
  await signIn(page, who)
  await page.goto(`/classroom/${seed.rooms.student}`)
  await page.getByRole('button', { name: 'Open' }).click()
  await expect(page.locator('.board-audio .audio-play')).toBeEnabled()
}
const playing = (page) => page.locator('.board-audio audio').evaluate((a) => !a.paused && a.currentTime > 0)

// Galina, 2026-12-01: «студенты тоже видят эту запись и могут её запускать без
// меня». The card the teacher adds shows up on the student's open board at once,
// and the student plays it with no teacher anywhere — on a computer and a phone.
for (const [label, viewport] of [['computer', null], ['phone', { width: 390, height: 844 }]]) {
  test(`a student on a ${label} sees a new audio card and plays it alone`, async ({ page, browser, baseURL }) => {
    test.setTimeout(60_000)
    await signIn(page, 'teacher')
    const cookie = (await page.context().cookies()).map((c) => `${c.name}=${c.value}`).join('; ')
    const context = await browser.newContext({ baseURL, ...(viewport ? { viewport, isMobile: true, hasTouch: true } : { viewport: page.viewportSize() }) })
    const student = await context.newPage()
    let socket = null
    try {
      // The student's board is open before the card exists.
      await serveTrack(student)
      await signIn(student, 'student')
      await student.goto(`/classroom/${seed.rooms.student}`)
      await student.getByRole('button', { name: 'Open' }).click()
      await expect(student.locator('.board-audio')).toHaveCount(0)

      socket = io(`http://localhost:${API_PORT}`, { transports: ['websocket'], extraHeaders: { cookie } })
      await new Promise((resolve, reject) => { socket.once('connect', resolve); socket.once('connect_error', reject) })
      await new Promise((resolve) => socket.emit('board:open', seed.boardId, {}, resolve))
      socket.emit('board:add', { id: 'e2e-alone', type: 'audio', color: '#000000', width: 1, x: 40, y: 220, w: 360, h: 112, src: SRC, name: 'SO_U07_R03.wav' })
      await expect(student.locator('.board-audio .audio-play'), 'the new card did not appear for the student').toBeEnabled()
      // The teacher leaves: nobody but the student is on the board.
      socket.close()

      await student.locator('.board-audio .audio-play').click()
      await expect.poll(() => playing(student), { message: 'the student could not play the card alone' }).toBe(true)
      await student.locator('.board-audio .audio-play').click()
      await expect.poll(() => playing(student)).toBe(false)

      // Later, on a fresh visit, the card is still there and still plays.
      await student.reload()
      await student.getByRole('button', { name: 'Open' }).click()
      await student.locator('.board-audio .audio-play').click()
      await expect.poll(() => playing(student), { message: 'the card did not play after a reload' }).toBe(true)
    } finally {
      await context.close()
      const cleaner = io(`http://localhost:${API_PORT}`, { transports: ['websocket'], extraHeaders: { cookie } })
      await new Promise((resolve) => cleaner.once('connect', resolve))
      await new Promise((resolve) => cleaner.emit('board:open', seed.boardId, {}, resolve))
      cleaner.emit('board:delete', 'e2e-alone')
      await new Promise((resolve) => setTimeout(resolve, 500))
      cleaner.close()
      socket?.close()
    }
  })
}

test("the teacher's play does not start the student's card, and a touch on the board makes no sound", async ({ page, browser, baseURL }) => {
  test.setTimeout(60_000)
  // The card, put on the board the way the Drive picker does.
  await signIn(page, 'teacher')
  const cookie = (await page.context().cookies()).map((c) => `${c.name}=${c.value}`).join('; ')
  const socket = io(`http://localhost:${API_PORT}`, { transports: ['websocket'], extraHeaders: { cookie } })
  await new Promise((resolve, reject) => { socket.once('connect', resolve); socket.once('connect_error', reject) })
  await new Promise((resolve) => socket.emit('board:open', seed.boardId, {}, resolve))
  socket.emit('board:add', { id: 'e2e-track', type: 'audio', color: '#000000', width: 1, x: 120, y: 220, w: 360, h: 112, src: SRC, name: 'SO_U07_R03.wav' })
  await new Promise((resolve) => setTimeout(resolve, 500))

  const context = await browser.newContext({ baseURL, viewport: page.viewportSize() })
  const student = await context.newPage()
  try {
    await openBoard(page, 'teacher')
    await openBoard(student, 'student')

    // The student touches the board, then the teacher plays: silence at the student's.
    await student.mouse.click(900, 600)
    await page.locator('.board-audio .audio-play').click()
    await expect.poll(() => playing(page)).toBe(true)
    await student.waitForTimeout(1500)
    expect(await playing(student), "the teacher's play started the student's card").toBe(false)
    await expect(student.locator('.board-audio .audio-play')).toHaveAttribute('aria-label', 'Play')
    await expect(student.locator('.audio-listen')).toHaveCount(0)

    // The student plays it alone; the teacher's pause does not stop it.
    await student.locator('.board-audio .audio-play').click()
    await expect.poll(() => playing(student)).toBe(true)
    await page.locator('.board-audio .audio-play').click()
    await expect.poll(() => playing(page)).toBe(false)
    await student.waitForTimeout(1000)
    expect(await playing(student), "the teacher's pause stopped the student's card").toBe(true)

    // And the student's own play does not start the teacher's.
    await student.locator('.board-audio .audio-play').click()
    await expect.poll(() => playing(student)).toBe(false)
    await student.locator('.board-audio .audio-play').click()
    await expect.poll(() => playing(student)).toBe(true)
    await page.waitForTimeout(1000)
    expect(await playing(page), "the student's play started the teacher's player").toBe(false)
  } finally {
    await context.close()
    // The other checks use this board too.
    socket.emit('board:delete', 'e2e-track')
    await new Promise((resolve) => setTimeout(resolve, 500))
    socket.close()
  }
})
