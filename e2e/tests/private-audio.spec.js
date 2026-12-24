// A recording someone plays on their own device during a call stays theirs.
// Galina, 2026-12-07: «когда один студент проигрывает у себя аудио, у некоторых
// это слышно, а у некоторых нет — надо, чтобы у каждого проигрывалось, но
// другие не слышали». Echo cancelling does not remove a file played by the page
// from the microphone in every browser, so while it plays the call closes the
// microphone — what actually goes out over the connection is checked here.
import { test, expect, signIn } from './fixtures.js'

// 30 seconds of quiet, 8 kHz mono 8-bit.
function wav(seconds = 30, rate = 8000) {
  const n = seconds * rate
  const b = Buffer.alloc(44 + n, 128)
  b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVE', 8); b.write('fmt ', 12)
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24)
  b.writeUInt32LE(rate, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40)
  return b
}
const TRACK = wav()
const serveTrack = (page) => page.route('**/e2e-private.wav', (route) => route.fulfill({ status: 200, contentType: 'audio/wav', headers: { 'accept-ranges': 'bytes' }, body: TRACK }))

// Every RTCPeerConnection the page makes, so the test can see what it sends.
const keepConnections = () => {
  const Native = window.RTCPeerConnection
  window.__pcs = []
  window.RTCPeerConnection = function (...args) { const pc = new Native(...args); window.__pcs.push(pc); return pc }
  window.RTCPeerConnection.prototype = Native.prototype
}
// Whether each audio sender's track lets the microphone through.
const sending = (page) => page.evaluate(() => (window.__pcs ?? [])
  .filter((pc) => pc.connectionState !== 'closed')
  .flatMap((pc) => pc.getSenders())
  .filter((s) => s.track?.kind === 'audio')
  .map((s) => s.track.enabled))

// A recording played from the page the way a board card does: an <audio> on the page.
const playHere = (page) => page.evaluate(() => {
  const a = document.createElement('audio')
  a.id = 'e2e-private'
  a.src = '/e2e-private.wav'
  document.body.appendChild(a)
  return a.play().then(() => true)
})
const pauseHere = (page) => page.evaluate(() => document.getElementById('e2e-private').pause())

test('while a student plays a recording, their microphone does not reach the others', async ({ browser }) => {
  test.setTimeout(90_000)
  const media = { permissions: ['camera', 'microphone'] }
  const teacherContext = await browser.newContext(media)
  const studentContext = await browser.newContext(media)
  const errors = []
  try {
    const teacher = await teacherContext.newPage()
    const student = await studentContext.newPage()
    await student.addInitScript(keepConnections)
    for (const p of [teacher, student]) p.on('pageerror', (e) => errors.push(e.message))
    await serveTrack(student)

    await signIn(teacher, 'teacher')
    await teacher.getByRole('button', { name: 'Start a call' }).click()
    await teacher.waitForURL(/\/call\//)
    const link = new URL(teacher.url()).pathname
    await teacher.getByRole('button', { name: 'None' }).click()
    await teacher.getByRole('button', { name: 'Join call' }).click()

    await signIn(student, 'student')
    await student.goto(link)
    await student.getByRole('button', { name: 'None' }).click()
    await student.getByRole('button', { name: 'Join call' }).click()

    await expect.poll(() => sending(student), { message: "the student's microphone never went out", timeout: 20_000 }).toEqual([true])
    const banner = student.getByText('While the audio plays, your microphone is off')

    // ▶ — the microphone closes for the others; ⏸ — it opens again.
    await playHere(student)
    await expect.poll(() => sending(student), { message: 'the microphone stayed open while the recording played' }).toEqual([false])
    await expect(banner).toBeVisible()
    await expect(student.getByTitle('Mute microphone').first(), "the student's own Mic switch changed").toBeVisible()
    await pauseHere(student)
    await expect.poll(() => sending(student), { message: 'the microphone did not come back after the pause' }).toEqual([true])
    await expect(banner).toHaveCount(0)

    // Mic switched off by the student stays off after a recording.
    await student.getByTitle('Mute microphone').first().click()
    await expect.poll(() => sending(student)).toEqual([false])
    await student.evaluate(() => document.getElementById('e2e-private').play())
    await student.waitForTimeout(500)
    await pauseHere(student)
    await student.waitForTimeout(500)
    expect(await sending(student), 'the end of a recording switched on a muted microphone').toEqual([false])
    await student.getByTitle('Unmute microphone').first().click()
    await expect.poll(() => sending(student)).toEqual([true])

    // The board open in another tab counts too, and closing that tab lets go.
    const other = await studentContext.newPage()
    await serveTrack(other)
    await other.goto('/')
    await playHere(other)
    await expect.poll(() => sending(student), { message: 'a recording in another tab went out through the call' }).toEqual([false])
    await other.close()
    await expect.poll(() => sending(student), { message: 'the microphone stayed closed after the other tab was closed', timeout: 10_000 }).toEqual([true])
  } finally {
    await teacherContext.close()
    await studentContext.close()
  }
  expect(errors, 'uncaught errors on the call pages').toEqual([])
})
