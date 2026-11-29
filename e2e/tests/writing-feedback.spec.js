// Writing's AI feedback panel (2026-11-28): the teacher sees the analysis
// beside the student's text and a click on a mistake selects it in the text;
// the student has no panel and never asks for one. There is no AI key here, so
// the analysis itself is answered by the test (the server side has its own
// test with a fake AI: server/test/writing-feedback.test.js).
import { test, expect, signIn, seed } from './fixtures.js'
import { prisma } from '../../server/test/helpers.js'

test.afterAll(() => prisma.$disconnect())

const ESSAY =
  'Some people think that childrens should learn foreign languages at primary school. In my opinion this is a good idea, ' +
  'because young learners remember new words easily and they are not afraid of making mistakes.'

const analysis = (task) => ({
  task,
  fresh: true,
  words: 32,
  updatedAt: new Date().toISOString(),
  result: task === 'toefl'
    ? { task, words: 32, score: 2.5, band: 3.5, criteria: [], summary: 'Слишком коротко для TOEFL.', mistakes: [], improve: [] }
    : {
        task,
        words: 32,
        score: 6.5,
        criteria: [
          { name: 'Task Response', short: 'TR', score: 6, comment: 'Позиция ясна.' },
          { name: 'Coherence and Cohesion', short: 'CC', score: 7, comment: 'Логично.' },
          { name: 'Lexical Resource', short: 'LR', score: 6, comment: 'Простой словарь.' },
          { name: 'Grammatical Range and Accuracy', short: 'GRA', score: 7, comment: 'Мелкие ошибки.' }
        ],
        summary: 'Хорошее начало, но эссе короткое.',
        mistakes: [{ quote: 'childrens should', fix: 'children should', why: 'children — уже множественное число.' }],
        improve: [{ point: 'Добавьте второй аргумент.', example: 'For instance, …' }]
      }
})

async function homework(title) {
  const doc = await prisma.homeworkDoc.create({ data: { classroomId: seed.rooms.student, title, runs: [{ text: ESSAY, kind: 'base' }] } })
  return `/classroom/${seed.rooms.student}/homework/${doc.id}`
}

test('the teacher sees the analysis beside the text, picks the exam, and a mistake is found in the text', async ({ page }) => {
  const asked = []
  await page.route('**/api/writing-feedback**', (route) => {
    if (route.request().method() !== 'POST') return route.continue()
    const body = route.request().postDataJSON()
    asked.push(body)
    return route.fulfill({ json: analysis(body.task) })
  })
  const address = await homework('Essay for the AI')
  await signIn(page, 'teacher')
  await page.goto(address)
  await expect(page.locator('.writing-page[contenteditable="true"]')).toContainText('childrens should learn')

  const panel = page.getByRole('complementary', { name: 'AI feedback' })
  await expect(panel).toBeVisible()
  await expect(panel.getByRole('radio', { name: 'IELTS Task 2' })).toHaveAttribute('aria-checked', 'true')
  await expect(panel.getByText('6.5', { exact: true })).toBeVisible()
  await expect(panel.getByText('Хорошее начало, но эссе короткое.')).toBeVisible()
  expect(asked[0]).toEqual({ key: expect.stringMatching(/^hw:/), task: 'ielts2' })

  await panel.getByRole('button', { name: /childrens should/ }).click()
  await expect.poll(() => page.evaluate(() => window.getSelection().toString())).toBe('childrens should')

  await panel.getByRole('radio', { name: 'TOEFL Discussion' }).click()
  await expect(panel.getByText('band 3.5 of 6', { exact: false })).toBeVisible()
  expect(asked.at(-1).task).toBe('toefl')

  // Hidden from the toolbar, it stays hidden after a reload in this browser.
  await panel.getByRole('button', { name: 'Hide the AI feedback' }).click()
  await expect(panel).toHaveCount(0)
  await page.reload()
  await expect(page.locator('.writing-page[contenteditable="true"]')).toContainText('childrens should learn')
  await expect(page.getByRole('complementary', { name: 'AI feedback' })).toHaveCount(0)
  await page.getByRole('button', { name: 'AI feedback', exact: true }).click()
  await expect(page.getByRole('complementary', { name: 'AI feedback' })).toBeVisible()
})

test('the student has no AI feedback and never asks for it', async ({ page }) => {
  const asked = []
  page.on('request', (request) => { if (request.url().includes('/api/writing-feedback')) asked.push(request.url()) })
  const address = await homework('Essay the student writes')
  await signIn(page, 'student')
  await page.goto(address)
  await expect(page.locator('.writing-page[contenteditable="true"]')).toContainText('childrens should learn')
  await page.locator('.writing-page').click()
  await page.keyboard.type(' I like it.')
  await page.waitForTimeout(6000) // longer than the panel waits after typing
  await expect(page.getByRole('complementary', { name: 'AI feedback' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'AI feedback', exact: true })).toHaveCount(0)
  expect(asked).toEqual([])
})
