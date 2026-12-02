// A teacher's message to Galina, 2026-12-02: pictures she puts on the board
// stay on her screen «но пропадают у студентов. Иногда наоборот». One download
// cut off on the way (the relay resets dozens a day) left an empty frame on
// that screen until the page was reloaded. A failed picture is asked for again.
import { createRequire } from 'node:module'
import { test, expect, seed, signIn } from './fixtures.js'
import { API_PORT } from '../playwright.config.js'

const { io } = createRequire(new URL('../../server/package.json', import.meta.url))('socket.io-client')

const RED = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGP4z8AARAwQCgAf7gP9i18U1AAAAABJRU5ErkJggg==', 'base64')
const SRC = `/uploads/${seed.boardId.toLowerCase()}/e2ered.png`

// Share of the board's canvas that is plain red.
const redShare = (page) => page.locator('canvas').first().evaluate((canvas) => {
  const { width, height } = canvas
  const { data } = canvas.getContext('2d').getImageData(0, 0, width, height)
  let red = 0
  for (let i = 0; i < data.length; i += 4) if (data[i] > 200 && data[i + 1] < 60 && data[i + 2] < 60) red += 1
  return red / (width * height)
})

test("a picture whose download was cut off still appears on the student's board", async ({ page, browser, baseURL }) => {
  test.setTimeout(60_000)
  await signIn(page, 'teacher')
  const cookie = (await page.context().cookies()).map((c) => `${c.name}=${c.value}`).join('; ')
  const context = await browser.newContext({ baseURL, viewport: page.viewportSize() })
  const student = await context.newPage()
  let socket = null
  let asked = 0
  try {
    // The first download is cut off, as the relay does; the next ones arrive.
    await student.route((url) => url.pathname.endsWith('/e2ered.png'), (route) => {
      asked += 1
      return asked === 1 ? route.abort('connectionreset') : route.fulfill({ status: 200, contentType: 'image/png', body: RED })
    })
    await signIn(student, 'student')
    await student.goto(`/classroom/${seed.rooms.student}`)
    await student.getByRole('button', { name: 'Open' }).click()
    await expect(student.locator('canvas').first()).toBeVisible()

    socket = io(`http://localhost:${API_PORT}`, { transports: ['websocket'], extraHeaders: { cookie } })
    await new Promise((resolve, reject) => { socket.once('connect', resolve); socket.once('connect_error', reject) })
    await new Promise((resolve) => socket.emit('board:open', seed.boardId, {}, resolve))
    // Big enough to cover whatever part of the board the student is looking at.
    socket.emit('board:add', { id: 'e2e-red', type: 'image', color: '#000000', width: 1, x: -20000, y: -20000, w: 40000, h: 40000, src: SRC })

    await expect.poll(() => asked, { message: 'the student never asked for the picture' }).toBeGreaterThan(0)
    await expect.poll(() => redShare(student), { message: 'the picture stayed missing after its download failed', timeout: 15_000 }).toBeGreaterThan(0.5)
    expect(asked).toBeGreaterThan(1)
  } finally {
    await context.close()
    const cleaner = io(`http://localhost:${API_PORT}`, { transports: ['websocket'], extraHeaders: { cookie } })
    await new Promise((resolve) => cleaner.once('connect', resolve))
    await new Promise((resolve) => cleaner.emit('board:open', seed.boardId, {}, resolve))
    cleaner.emit('board:delete', 'e2e-red')
    await new Promise((resolve) => setTimeout(resolve, 500))
    cleaner.close()
    socket?.close()
  }
})
