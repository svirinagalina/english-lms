// Galina, 2026-11-20: she pressed play on a Drive track on the board and the
// student heard nothing — the card played only on her own computer. Now the
// teacher's play and pause reach everyone with the board open; a student's own
// presses stay on the student's device.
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

test("the teacher's play on an audio card plays for the student", async ({ page, browser, baseURL }) => {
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

    await page.locator('.board-audio .audio-play').click()
    await expect.poll(() => playing(page)).toBe(true)
    await expect.poll(() => playing(student), { message: "the teacher's play did not reach the student" }).toBe(true)

    await page.locator('.board-audio .audio-play').click()
    await expect.poll(() => playing(student), { message: "the teacher's pause did not reach the student" }).toBe(false)

    // The student's own play is theirs alone.
    await student.locator('.board-audio .audio-play').click()
    await expect.poll(() => playing(student)).toBe(true)
    await page.waitForTimeout(1000)
    expect(await playing(page), "the student's play started the teacher's player").toBe(false)

    // The volume is each one's own, and is remembered on that device.
    const volume = (p) => p.locator('.board-audio audio').evaluate((a) => a.volume)
    await page.getByRole('slider', { name: 'Volume' }).fill('30')
    await expect.poll(() => volume(page)).toBeCloseTo(0.3)
    await page.waitForTimeout(500)
    expect(await volume(student), "the teacher's volume changed the student's").toBe(1)
    await page.screenshot({ path: 'test-results/audio-card.png', clip: { x: 0, y: 100, width: 800, height: 400 } })
    await page.getByRole('button', { name: 'Mute the audio' }).click()
    await expect.poll(() => volume(page)).toBe(0)
    await page.getByRole('button', { name: 'Unmute the audio' }).click()
    await expect.poll(() => volume(page)).toBeCloseTo(0.3)

    // What the student started alone, the teacher's jump does not move; the
    // teacher's play takes it over, and leaving the board stops it.
    await page.locator('.board-audio .audio-play').click()
    await expect.poll(() => playing(page)).toBe(true)
    await page.getByRole('button', { name: 'Forward 5 seconds' }).click()
    await expect.poll(async () => {
      const [a, b] = await Promise.all([page, student].map((p) => p.locator('.board-audio audio').evaluate((x) => x.currentTime)))
      return Math.abs(a - b)
    }, { message: "the teacher's jump did not reach the student" }).toBeLessThan(1)
    await page.getByRole('button', { name: /Back$/ }).first().click()
    await expect.poll(() => playing(student), { message: 'the recording went on after the teacher left the board' }).toBe(false)
  } finally {
    await context.close()
    // The other checks use this board too.
    socket.emit('board:delete', 'e2e-track')
    await new Promise((resolve) => setTimeout(resolve, 500))
    socket.close()
  }
})

// Galina, 2026-12-01: in a lesson held outside the platform's call one student
// heard the teacher's ▶ and the other did not — a browser does not start a
// sound on a page nobody has touched. Now any first touch is enough, and
// without one a big «Tap to listen» appears at the top of the screen.
//
// Playwright's own page reads count as touches in Chrome, so the strictest
// real rule — an iPhone's — is put in its place: a sound starts only inside a
// real press, or on a player that a press has started before.
const IPHONE_AUDIO_RULE = () => {
  let pressing = false
  for (const name of ['pointerup', 'touchend', 'click', 'keydown']) {
    window.addEventListener(name, (e) => { if (e.isTrusted) { pressing = true; setTimeout(() => { pressing = false }, 0) } }, true)
  }
  const unlocked = new WeakSet()
  const play = HTMLMediaElement.prototype.play
  const load = HTMLMediaElement.prototype.load
  HTMLMediaElement.prototype.load = function () {
    if (pressing) unlocked.add(this)
    return load.call(this)
  }
  HTMLMediaElement.prototype.play = function () {
    window.__plays = (window.__plays ?? 0) + 1
    if (pressing) unlocked.add(this)
    else if (!this.muted && !unlocked.has(this)) return Promise.reject(new DOMException('play() needs a press', 'NotAllowedError'))
    return play.call(this)
  }
}

test("an untouched student page gets «Tap to listen»; after any touch the teacher's play just plays", async ({ page, browser, baseURL }) => {
  test.setTimeout(90_000)
  await signIn(page, 'teacher')
  const cookie = (await page.context().cookies()).map((c) => `${c.name}=${c.value}`).join('; ')
  const socket = io(`http://localhost:${API_PORT}`, { transports: ['websocket'], extraHeaders: { cookie } })
  await new Promise((resolve, reject) => { socket.once('connect', resolve); socket.once('connect_error', reject) })
  await new Promise((resolve) => socket.emit('board:open', seed.boardId, {}, resolve))
  socket.emit('board:add', { id: 'e2e-touch', type: 'audio', color: '#000000', width: 1, x: 120, y: 220, w: 360, h: 112, src: SRC, name: 'SO_U07_R03.wav' })
  await new Promise((resolve) => setTimeout(resolve, 500))

  const context = await browser.newContext({ baseURL, viewport: page.viewportSize() })
  await context.addInitScript(IPHONE_AUDIO_RULE)
  // The board opened straight from its link, nothing pressed on it yet.
  const untouchedBoard = async () => {
    const tab = await context.newPage()
    await serveTrack(tab)
    await tab.goto(`/classroom/${seed.rooms.student}?board=${seed.boardId}`)
    await expect(tab.locator('.board-audio .audio-play')).toBeEnabled()
    return tab
  }
  const teacherPlay = () => page.locator('.board-audio .audio-play').click()
  try {
    await openBoard(page, 'teacher')
    const login = await context.newPage()
    await signIn(login, 'student')
    await login.close()

    // 1. Nothing pressed: the browser refuses, the big button shows and plays.
    let student = await untouchedBoard()
    const blockedLine = student.waitForRequest((r) => r.url().includes('/api/diag') && (r.postData() ?? '').includes('audio.blocked'))
    blockedLine.catch(() => {})
    await teacherPlay()
    await expect(student.locator('.audio-listen'), 'no «Tap to listen» on an untouched page').toBeVisible()
    await expect(student.locator('.audio-listen')).toContainText('SO_U07_R03.wav')
    expect(await playing(student)).toBe(false)
    await blockedLine
    await page.waitForTimeout(1500)
    await student.locator('.audio-listen').click()
    await expect.poll(() => playing(student)).toBe(true)
    await expect(student.locator('.audio-listen')).toHaveCount(0)
    // It joined the teacher where the recording was, not at the start.
    expect(await student.locator('.board-audio audio').evaluate((a) => a.currentTime)).toBeGreaterThan(1)
    await teacherPlay()
    await expect.poll(() => playing(student)).toBe(false)
    await student.close()

    // 2. One press anywhere on the board, then the teacher's ▶ plays by itself.
    student = await untouchedBoard()
    await page.locator('.board-audio .audio-wave').click({ position: { x: 2, y: 15 } }) // the teacher back to the start
    await student.mouse.click(900, 600)
    await student.waitForTimeout(800)
    // The press played nothing, not even muted, and left the card as it was.
    expect(await student.evaluate(() => window.__plays ?? 0), 'a touch on the board started the audio').toBe(0)
    expect(await student.locator('.board-audio audio').evaluate((a) => ({ paused: a.paused, muted: a.muted }))).toEqual({ paused: true, muted: false })
    await expect(student.locator('.board-audio .audio-play')).toHaveAttribute('aria-label', 'Play')
    await teacherPlay()
    await expect.poll(() => playing(student), { message: "the teacher's play did not start after a press" }).toBe(true)
    await expect(student.locator('.audio-listen')).toHaveCount(0)
    expect(await student.locator('.board-audio audio').evaluate((a) => a.muted)).toBe(false)
    await teacherPlay()
  } finally {
    await context.close()
    socket.emit('board:delete', 'e2e-touch')
    await new Promise((resolve) => setTimeout(resolve, 500))
    socket.close()
  }
})
