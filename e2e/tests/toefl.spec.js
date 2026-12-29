// TOEFL course: a running exercise or simulation test can be stopped in every
// mode (Galina, 2026-12-06: «возможность остановить упражнение … для всех
// режимов»). Stop asks first, then goes back to the start screen.
import { execFileSync } from 'node:child_process'
import { prisma, DATABASE_URL } from '../../server/test/helpers.js'
import { test, expect, seed, signIn } from './fixtures.js'

let courseId

test.beforeAll(async () => {
  const student = await prisma.user.findUnique({ where: { id: seed.people.student.id }, select: { schoolId: true } })
  execFileSync('node', ['scripts/add-toefl-course.js', student.schoolId], {
    cwd: new URL('../../server/', import.meta.url),
    env: { ...process.env, DATABASE_URL },
    stdio: 'pipe'
  })
  const course = await prisma.course.findFirst({ where: { title: 'TOEFL iBT 2026', skillset: { schoolId: student.schoolId } }, select: { id: true } })
  courseId = course.id
})

for (const mode of ['Test Mode', 'Study Mode']) {
  test(`a practice set in ${mode} can be stopped`, async ({ page }) => {
    await signIn(page, 'student')
    await page.goto(`/courses/${courseId}?lesson=5`) // Listening: Choose a Response
    const block = page.locator('.toefl-block').first()
    await block.getByRole('button', { name: mode }).click()
    await block.getByRole('button', { name: 'Start' }).click()
    await expect(block.locator('.toefl-task')).toBeVisible()
    // The mode can't change mid-run; Stop is the way out.
    await expect(block.getByRole('button', { name: mode === 'Test Mode' ? 'Study Mode' : 'Test Mode' })).toBeDisabled()

    // Cancelled: the exercise goes on.
    page.once('dialog', (d) => d.dismiss())
    await block.getByRole('button', { name: '■ Stop' }).click()
    await expect(block.locator('.toefl-task')).toBeVisible()

    page.once('dialog', (d) => d.accept())
    await block.getByRole('button', { name: '■ Stop' }).click()
    await expect(block.locator('.toefl-task')).toHaveCount(0)
    await expect(block.getByRole('button', { name: 'Start' })).toBeVisible()
    await expect(block.getByRole('button', { name: '■ Stop' })).toHaveCount(0)
    await expect(block.getByRole('button', { name: 'Study Mode' })).toBeEnabled()
  })
}

test('a simulation test can be stopped', async ({ page }) => {
  await signIn(page, 'student')
  await page.goto(`/courses/${courseId}?lesson=14`) // Simulation Test 1
  const block = page.locator('.toefl-block').first()
  await block.getByRole('button', { name: 'Start the test' }).click()
  await expect(block.getByRole('button', { name: '■ Stop' })).toBeVisible() // already on the section intro
  await block.getByRole('button', { name: 'Begin Reading' }).click()
  await expect(block.locator('.toefl-task')).toBeVisible()

  page.once('dialog', (d) => { expect(d.message()).toContain('Stop the test?'); d.accept() })
  await block.getByRole('button', { name: '■ Stop' }).click()
  await expect(block.locator('.toefl-task')).toHaveCount(0)
  await expect(block.getByRole('button', { name: 'Start the test' })).toBeVisible()

  // Starts again from the beginning.
  await block.getByRole('button', { name: 'Start the test' }).click()
  await expect(block.getByRole('button', { name: 'Begin Reading' })).toBeVisible()
})

// Take an Interview: in Test Mode the student only hears the questions; a
// teacher sees them as text (Galina, 2026-12-06: «для учителя сделай режим,
// что вопросы к интервью в виде текста видны»), hidden by «Hide answers».
test('a teacher sees the interview questions as text, a student does not', async ({ page }) => {
  const set = (await prisma.courseLessonBlock.findFirst({
    where: { type: 'toefl', lesson: { courseId, title: 'Speaking: Take an Interview' } },
    orderBy: { position: 'asc' }, select: { payload: true }
  })).payload
  const first = set.questions[0]

  await signIn(page, 'teacher')
  await page.goto(`/courses/${courseId}?lesson=13`)
  const block = page.locator('.toefl-block').first()
  const prompts = block.locator('.toefl-teacher-prompts')
  await expect(prompts).toContainText('Interview questions')
  await expect(prompts.locator('li')).toHaveCount(set.questions.length)
  await expect(prompts).toContainText(first)

  await block.getByRole('button', { name: 'Start' }).click() // Test Mode
  await expect(block.locator('.toefl-task')).toBeVisible()
  await expect(prompts.locator('li.on')).toHaveText(first)

  // The block's own switch (2026-12-13, next to Test/Study Mode): flipped
  // mid-exercise, the run goes on and the lesson's top button follows.
  await block.getByRole('button', { name: 'Hide answers' }).click()
  await expect(prompts).toHaveCount(0)
  await expect(block.locator('.toefl-task')).toBeVisible()
  await expect(page.locator('.answers-toggle')).toHaveText('Show answers')
  await block.getByRole('button', { name: 'Show answers' }).click()
  await expect(prompts).toBeVisible()
  // The button at the top of the lesson still does the same.
  await page.locator('.answers-toggle').click()
  await expect(prompts).toHaveCount(0)
  await expect(block.locator('.toefl-answers')).toHaveText('Show answers')
  await page.locator('.answers-toggle').click()
  await expect(prompts).toBeVisible()

  await page.context().clearCookies()
  await signIn(page, 'student')
  await page.goto(`/courses/${courseId}?lesson=13`)
  await expect(block.getByRole('button', { name: 'Start' })).toBeVisible()
  await expect(block.locator('.toefl-teacher-prompts')).toHaveCount(0)
  await expect(page.locator('.toefl-answers, .answers-toggle')).toHaveCount(0)
  await block.getByRole('button', { name: 'Start' }).click()
  await expect(block.locator('.toefl-task')).toBeVisible()
  await expect(page.getByText(first)).toHaveCount(0)
})

// 2026-12-06: the teacher prompts tried to render Reading/Listening
// multiple-choice questions as text, and every such lesson crashed for staff.
test('a teacher can open every lesson of the course', async ({ page }) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await signIn(page, 'teacher')
  const lessons = await prisma.courseLesson.count({ where: { courseId } })
  for (let n = 1; n <= lessons; n++) {
    await page.goto(`/courses/${courseId}?lesson=${n}`)
    await expect(page.locator('.toefl-block, .course-text').first()).toBeVisible()
    expect(errors, `lesson ${n}`).toEqual([])
  }
  // Only the speaking lessons show the prompts.
  await page.goto(`/courses/${courseId}?lesson=3`) // Reading: Read in Daily Life
  await expect(page.locator('.toefl-block').first()).toBeVisible()
  await expect(page.locator('.toefl-teacher-prompts')).toHaveCount(0)
})

// A dialogue is one file with natural pauses, not a file per line (Galina,
// 2026-12-29: «большие задержки между репликами»).
test('a dialogue plays as one file, then the questions appear', async ({ page }) => {
  const row = await prisma.courseLessonBlock.findFirst({
    where: { type: 'toefl', lesson: { courseId, title: 'Listening: Listen to a Conversation' } },
    orderBy: { position: 'asc' }, select: { id: true, payload: true }
  })
  const [first, ...rest] = row.payload.script.split('\n').map((line) => ({ speaker: line.split(': ')[0], text: line.slice(line.indexOf(': ') + 2) }))
  const audio = [{ ...first, url: '/uploads/toefl-tts/joined-test.wav' }, ...rest]
  await prisma.courseLessonBlock.update({ where: { id: row.id }, data: { payload: { ...row.payload, audio } } })
  // Half a second of silence.
  const data = 8000
  const wav = Buffer.alloc(44 + data)
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + data, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28)
  wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(data, 40)
  const played = new Set()
  await page.route(/toefl-tts|undefined$/, (route) => {
    played.add(new URL(route.request().url()).pathname)
    return route.fulfill({ contentType: 'audio/wav', body: wav })
  })

  await signIn(page, 'student')
  await page.goto(`/courses/${courseId}?lesson=6`)
  const block = page.locator('.toefl-block').first()
  await block.getByRole('button', { name: 'Test Mode' }).click()
  await block.getByRole('button', { name: 'Start' }).click()
  await expect(block.getByText('The questions appear after the audio.')).toBeVisible()
  await block.locator('.toefl-play').click()
  await expect(block.getByText(row.payload.questions[0].question)).toBeVisible({ timeout: 5000 })
  expect([...played]).toEqual(['/uploads/toefl-tts/joined-test.wav'])
})
