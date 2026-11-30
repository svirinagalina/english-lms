// Writing's AI feedback (2026-11-28, marks in the text 2026-11-30): the
// teacher sees the score and the content points beside the student's text,
// grammar/vocabulary underlined red and academic style blue in the text, the
// fix on hover and Apply turning it into her suggestion; the student has no
// panel, no underlines, and never asks for any. There is no AI key here, so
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
        mistakes: [
          { quote: 'childrens', context: 'think that childrens should', fix: 'children', why: 'children — уже множественное число', kind: 'grammar', level: 'error' },
          { quote: 'remember new words easily', context: 'young learners remember new words easily and', fix: 'memorise new vocabulary easily', why: 'точнее', kind: 'vocabulary', level: 'better' }
        ],
        academic: [{ quote: 'a good idea', context: 'this is a good idea,', fix: 'a beneficial approach', why: 'формальнее' }],
        improve: [{ point: 'Добавьте второй аргумент.', example: 'For instance, …' }]
      }
})

async function homework(title) {
  const doc = await prisma.homeworkDoc.create({ data: { classroomId: seed.rooms.student, title, runs: [{ text: ESSAY, kind: 'base' }] } })
  return `/classroom/${seed.rooms.student}/homework/${doc.id}`
}

test('the teacher sees the score beside the text, the mistakes underlined in it, and applies the fixes', async ({ page }) => {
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
  const text = page.locator('.writing-page[contenteditable="true"]')
  await expect(text).toContainText('childrens should learn')

  const panel = page.getByRole('complementary', { name: 'AI feedback' })
  await expect(panel).toBeVisible()
  await expect(panel.getByRole('radio', { name: 'IELTS Task 2' })).toHaveAttribute('aria-checked', 'true')
  await expect(panel.getByText('6.5', { exact: true })).toBeVisible()
  await expect(panel.getByText('Хорошее начало, но эссе короткое.')).toBeVisible()
  await expect(panel.getByText('Добавьте второй аргумент.')).toBeVisible()
  expect(asked[0]).toEqual({ key: expect.stringMatching(/^hw:/), task: 'ielts2' })

  // Underlined in the text, exactly the words to change.
  await expect(text.locator('.ai-mark.fix')).toHaveText('childrens')
  await expect(text.locator('.ai-mark.better')).toHaveText('remember new words easily')
  await expect(text.locator('.ai-mark.style')).toHaveText('a good idea')

  // Hover: the fix, why, and Apply — which makes it the teacher's suggestion.
  await text.locator('.ai-mark.fix').hover()
  const tip = page.getByRole('tooltip')
  await expect(tip).toContainText('Grammar')
  await expect(tip).toContainText('children — уже множественное число')
  await tip.getByRole('button', { name: 'Apply' }).click()
  await expect(text.locator('.run.del', { hasText: 'childrens' })).toBeVisible()
  await expect(text.locator('.run.ins', { hasText: 'children' })).toBeVisible()
  await expect(text.locator('.ai-mark.fix')).toHaveCount(0)
  expect(asked).toHaveLength(1) // her correction is not new text to check

  // Academic style: all at once; the toggle hides an underline kind.
  await panel.getByRole('button', { name: 'Apply all' }).last().click()
  await expect(text.locator('.run.ins', { hasText: 'a beneficial approach' })).toBeVisible()
  await expect(text.locator('.ai-mark.style')).toHaveCount(0)
  await panel.getByRole('checkbox').first().uncheck()
  await expect(text.locator('.ai-mark')).toHaveCount(0)
  await panel.getByRole('checkbox').first().check()
  await expect(text.locator('.ai-mark.better')).toHaveText('remember new words easily')

  await panel.getByRole('radio', { name: 'TOEFL Discussion' }).click()
  await expect(panel.getByText('band 3.5 of 6', { exact: false })).toBeVisible()
  expect(asked.at(-1).task).toBe('toefl')

  // Hidden from the toolbar, it stays hidden after a reload in this browser — underlines too.
  await panel.getByRole('button', { name: 'Hide the AI feedback' }).click()
  await expect(panel).toHaveCount(0)
  await page.reload()
  await expect(text).toContainText('childrens')
  await expect(page.getByRole('complementary', { name: 'AI feedback' })).toHaveCount(0)
  await expect(text.locator('.ai-mark')).toHaveCount(0)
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
  await expect(page.locator('.ai-mark')).toHaveCount(0)
  expect(asked).toEqual([])
})
