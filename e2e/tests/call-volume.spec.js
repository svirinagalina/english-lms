// Turning one person up on your own screen (Galina, 2026-12-21: «можно
// усилить звук с телефона на платформе?»). The slider on their tile goes to
// 300%; past 100% their sound is played through a gain by an <audio> of its
// own and the other two elements are muted, so exactly one copy is heard.
import { test, expect, signIn } from './fixtures.js'

// Which elements on the remote tile are audible, and how loud each one's
// stream is (peak RMS over 3 s, measured by the page's own audio engine).
const tileSound = (page) => page.evaluate(async () => {
  const tile = document.querySelector('.video-tile.remote-tile')
  const video = tile.querySelector('video')
  const [cleaned, loud] = tile.querySelectorAll('audio')
  const ctx = new AudioContext()
  const meter = (stream) => {
    if (!stream?.getAudioTracks().length) return null
    const a = ctx.createAnalyser(); a.fftSize = 1024
    ctx.createMediaStreamSource(stream).connect(a)
    return a
  }
  const plain = meter(cleaned.srcObject ?? video.srcObject)
  const louder = meter(loud.srcObject)
  const peak = { plain: 0, louder: 0 }
  const data = new Float32Array(1024)
  const rms = (a) => { a.getFloatTimeDomainData(data); let s = 0; for (const v of data) s += v * v; return Math.sqrt(s / data.length) }
  await ctx.resume()
  const end = performance.now() + 3000
  while (performance.now() < end) {
    if (plain) peak.plain = Math.max(peak.plain, rms(plain))
    if (louder) peak.louder = Math.max(peak.louder, rms(louder))
    await new Promise((r) => setTimeout(r, 20))
  }
  ctx.close()
  return {
    videoMuted: video.muted,
    cleanedMuted: cleaned.muted,
    cleanedPlaying: Boolean(cleaned.srcObject),
    loudPlaying: Boolean(loud.srcObject) && !loud.paused,
    plain: peak.plain,
    louder: peak.louder
  }
})

// Both ways the sound is played: a computer that cleans what it hears (the
// cleaned copy is what gets louder) and a slow one or a phone that plays the
// peer's own track (isLowPower, ≤4 cores) — CI's runner is the second kind.
for (const [kind, cores] of [['a fast computer', 8], ['a slow computer', 2]]) test(`on ${kind}, the teacher turns a student to 50%, 200% and back to 100%`, async ({ browser }) => {
  test.setTimeout(90_000)
  const media = { permissions: ['camera', 'microphone'] }
  const teacherContext = await browser.newContext(media)
  const studentContext = await browser.newContext(media)
  const errors = []
  try {
    const teacher = await teacherContext.newPage()
    const student = await studentContext.newPage()
    for (const p of [teacher, student]) await p.addInitScript((n) => Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => n }), cores)
    for (const p of [teacher, student]) p.on('pageerror', (e) => errors.push(e.message))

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

    const volume = teacher.getByRole('button', { name: /^Volume for student/ })
    await expect(volume).toBeVisible({ timeout: 20_000 })
    await expect.poll(() => teacher.evaluate(() => {
      const tile = document.querySelector('.video-tile.remote-tile')
      return Boolean(tile?.querySelector('video')?.srcObject?.getAudioTracks().length)
    }), { message: "the student's sound never arrived", timeout: 20_000 }).toBe(true)

    // At 100% nothing is routed differently.
    const before = await tileSound(teacher)
    expect(before.loudPlaying, 'no louder copy at 100%').toBe(false)
    expect(before.plain, 'the fake microphone is audible').toBeGreaterThan(0.001)

    // 50% first: the gain itself, with nothing for the limiter to do.
    await volume.click()
    await teacher.getByRole('slider', { name: /^Volume for student/ }).fill('50')
    await teacher.getByRole('button', { name: 'Done' }).click()
    await expect(teacher.getByRole('button', { name: /^Volume for student: 50%/ })).toBeVisible()
    await expect.poll(async () => (await tileSound(teacher)).loudPlaying, { message: 'the adjusted copy never started', timeout: 15_000 }).toBe(true)
    const half = await tileSound(teacher)
    // Exactly one copy is heard: the adjusted one.
    expect(half.videoMuted, 'the <video> is muted while the adjusted copy plays').toBe(true)
    expect(half.cleanedMuted || !half.cleanedPlaying, 'the cleaned copy is muted while the adjusted copy plays').toBe(true)
    const halfRatio = half.louder / half.plain
    expect(halfRatio > 0.35 && halfRatio < 0.65, `50%: ${half.louder.toFixed(4)} vs plain ${half.plain.toFixed(4)}`).toBe(true)

    // 200%: twice as loud while that stays under the limiter. Chrome's fake
    // microphone is a beep near full scale when nothing cleans it first (the
    // slow computer); the limiter then holds it at the ceiling instead of
    // clipping, so there it only must not get quieter.
    await volume.click()
    await teacher.getByRole('slider', { name: /^Volume for student/ }).fill('200')
    await teacher.getByRole('button', { name: 'Done' }).click()
    await expect(teacher.getByRole('button', { name: /^Volume for student: 200%/ })).toBeVisible()
    await expect.poll(async () => (await tileSound(teacher)).loudPlaying, { message: 'the louder copy never started', timeout: 15_000 }).toBe(true)
    const loud = await tileSound(teacher)
    expect(loud.videoMuted && (loud.cleanedMuted || !loud.cleanedPlaying), 'only the louder copy is heard').toBe(true)
    const wanted = loud.plain < 0.15 ? 1.5 : 0.9
    expect(loud.louder / loud.plain, `200%: ${loud.louder.toFixed(4)} vs plain ${loud.plain.toFixed(4)}`).toBeGreaterThan(wanted)

    // Remembered for this person on this computer.
    const saved = await teacher.evaluate(() => JSON.parse(localStorage.getItem('call.volume') || '{}'))
    expect(Object.values(saved)).toEqual([2])

    // Back to 100%: the louder copy stops and the plain sound plays again.
    await volume.click()
    await teacher.getByRole('button', { name: 'Back to 100%' }).click()
    await expect(teacher.getByRole('slider', { name: /^Volume for student/ })).toHaveValue('100')
    await expect.poll(async () => {
      const s = await tileSound(teacher)
      return !s.loudPlaying && (s.cleanedPlaying ? !s.cleanedMuted : !s.videoMuted)
    }, { message: 'the plain sound did not come back at 100%', timeout: 15_000 }).toBe(true)
    expect(await teacher.evaluate(() => localStorage.getItem('call.volume'))).toBe('{}')
  } finally {
    await teacherContext.close()
    await studentContext.close()
  }
  expect(errors, 'uncaught errors on the call pages').toEqual([])
})
