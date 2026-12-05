// Writing's AI check (2026-11-28; marks only since 2026-12-02; the selected
// piece only since 2026-12-05): the teacher selects a piece of the student's
// text, presses «Check with AI» beside it, and sees grammar, vocabulary and
// spelling underlined red and more academic wordings blue, the fix on hover
// and Apply turning it into her suggestion. While the panel is open, the
// student does not see her selection. The student has no panel, no
// underlines, and never asks for any. A word underlined as misspelt shows its
// spelling, not a translation of the wrong word. There is no AI key here, so
// the check itself is answered by the test (the server side has its own test
// with a fake AI: server/test/writing-feedback.test.js).
import { test, expect, signIn, seed } from './fixtures.js'
import { prisma } from '../../server/test/helpers.js'

test.afterAll(() => prisma.$disconnect())

const FIRST = 'Some people think that childrens should learn foreign languages at primary school.'
const ESSAY = `${FIRST} In my opinion this is a good idea, because young learners remember new words easily and they are not afraid of making mistakes.`

const analysis = () => ({
  words: 32,
  updatedAt: new Date().toISOString(),
  last: { words: 12, mistakes: 2, academic: 1, at: new Date().toISOString() },
  result: {
    version: 'piece-1',
    pieces: 1,
    words: 12,
    mistakes: [
      { quote: 'childrens', context: 'think that childrens should', fix: 'children', why: 'children — уже множественное число', kind: 'grammar' },
      { quote: 'at', context: 'languages at primary school', fix: 'in', why: 'in primary school', kind: 'grammar' }
    ],
    academic: [{ quote: 'Some people think', context: 'Some people think that', fix: 'It is often argued', why: 'формальнее' }]
  }
})

async function homework(title, text = ESSAY) {
  const doc = await prisma.homeworkDoc.create({ data: { classroomId: seed.rooms.student, title, runs: [{ text, kind: 'base' }] } })
  return `/classroom/${seed.rooms.student}/homework/${doc.id}`
}

// Selects `fragment` in the text, as a drag with the mouse would.
async function select(page, fragment) {
  await page.locator('.writing-page').evaluate((root, fragment) => {
    root.focus()
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    let text = ''
    const nodes = []
    for (let node = walker.nextNode(); node; node = walker.nextNode()) { nodes.push([node, text.length]); text += node.textContent }
    const at = text.indexOf(fragment)
    const place = (offset) => { const [node, start] = nodes.findLast(([, s]) => s <= offset); return [node, offset - start] }
    const range = document.createRange()
    range.setStart(...place(at))
    range.setEnd(...place(at + fragment.length))
    window.getSelection().removeAllRanges()
    window.getSelection().addRange(range)
  }, fragment)
}

test('the teacher checks the selected piece: its mistakes and academic wordings are underlined, and she applies the fixes', async ({ page }) => {
  const asked = []
  await page.route('**/api/writing-feedback**', (route) => {
    if (route.request().method() !== 'POST') return route.continue()
    asked.push(route.request().postDataJSON())
    return route.fulfill({ json: analysis() })
  })
  const address = await homework('Essay for the AI')
  await signIn(page, 'teacher')
  await page.goto(address)
  const text = page.locator('.writing-page[contenteditable="true"]')
  await expect(text).toContainText('childrens should learn')

  const panel = page.getByRole('complementary', { name: 'AI feedback' })
  await expect(panel).toBeVisible()
  await expect(panel.getByRole('button', { name: 'Check the selection with AI' })).toBeDisabled()
  await page.waitForTimeout(1000)
  expect(asked, 'nothing is checked before the teacher asks').toEqual([])

  // Half a word selected at each end: the whole words go to the check.
  await select(page, FIRST.slice(2, -3))
  await expect(panel.getByRole('button', { name: 'Check the selection with AI (12 words)' })).toBeEnabled()
  await page.locator('.writing-ai-chip').click()
  await expect(panel).toContainText('Checked 12 words')
  expect(asked).toEqual([{ key: expect.stringMatching(/^hw:/), text: FIRST.slice(0, -1), unknown: expect.any(Array) }])
  await expect(panel).toContainText('Mistakes 2')
  await expect(panel).toContainText('grammar 2')
  await expect(panel).toContainText('More academic 1')
  await expect(panel).not.toContainText(/band|IELTS|TOEFL|Content/i)

  // Underlined in the text, exactly the words to change.
  await expect(text.locator('.ai-mark.fix')).toHaveText(['childrens', 'at'])
  await expect(text.locator('.ai-mark.style')).toHaveText('Some people think')

  // Hover: the fix, why, and Apply — which makes it the teacher's suggestion.
  await text.locator('.ai-mark.fix').first().hover()
  const tip = page.getByRole('tooltip')
  await expect(tip).toContainText('Grammar')
  await expect(tip).toContainText('children — уже множественное число')
  await tip.getByRole('button', { name: 'Apply' }).click()
  await expect(text.locator('.run.del', { hasText: 'childrens' })).toBeVisible()
  await expect(text.locator('.run.ins', { hasText: 'children' })).toBeVisible()
  await expect(text.locator('.ai-mark.fix')).toHaveText(['at'])
  expect(asked).toHaveLength(1) // her correction is not a new check

  // More academic: all at once; the toggle hides an underline kind.
  await panel.getByRole('button', { name: 'Apply all' }).last().click()
  await expect(text.locator('.run.ins', { hasText: 'It is often argued' })).toBeVisible()
  await expect(text.locator('.ai-mark.style')).toHaveCount(0)
  await panel.getByRole('checkbox').first().uncheck()
  await expect(text.locator('.ai-mark')).toHaveCount(0)
  await panel.getByRole('checkbox').first().check()
  await expect(text.locator('.ai-mark.fix')).toHaveText('at')

  // Hidden from the toolbar, it stays hidden after a reload in this browser — underlines too.
  await panel.getByRole('button', { name: 'Hide the AI feedback' }).click()
  await expect(panel).toHaveCount(0)
  await page.reload()
  await expect(text).toContainText('childrens')
  await expect(page.getByRole('complementary', { name: 'AI feedback' })).toHaveCount(0)
  await expect(text.locator('.ai-mark')).toHaveCount(0)
  await select(page, 'In my opinion this is a good idea')
  await expect(page.locator('.writing-ai-chip')).toHaveCount(0)
  await page.getByRole('button', { name: 'AI feedback', exact: true }).click()
  await expect(page.getByRole('complementary', { name: 'AI feedback' })).toBeVisible()
})

// Galina, 2026-12-05: «убедись, что студент не видит, когда я выделяю текст».
test('while the AI check is open, the student does not see what the teacher selects', async ({ page, browser, baseURL }) => {
  const address = await homework('Essay the two of them open')
  const context = await browser.newContext({ baseURL, viewport: page.viewportSize() })
  const student = await context.newPage()
  try {
    await signIn(page, 'teacher')
    await page.goto(address)
    await signIn(student, 'student')
    await student.goto(address)
    await expect(student.locator('.writing-page')).toContainText('childrens should learn')
    await expect(page.getByRole('complementary', { name: 'AI feedback' })).toBeVisible()

    await select(page, FIRST)
    await expect(page.locator('.writing-ai-chip')).toBeVisible()
    await student.waitForTimeout(1500)
    await expect(student.locator('.writing-remote-sel')).toHaveCount(0)

    // With the panel closed, a selection is shared as before — so the check above can see one.
    await page.getByRole('button', { name: 'Hide the AI feedback' }).click()
    await select(page, FIRST)
    await expect(student.locator('.writing-remote-sel').first()).toBeVisible()
    // Opening the AI check takes it back.
    await page.getByRole('button', { name: 'AI feedback', exact: true }).click()
    await expect(student.locator('.writing-remote-sel')).toHaveCount(0)
  } finally {
    await context.close()
  }
})

test('a misspelt word shows its spelling first, and a click puts the right word in', async ({ page }) => {
  const address = await homework('Spelling', 'Office work demands great strenght from people every day.')
  await signIn(page, 'teacher')
  await page.goto(address)
  const text = page.locator('.writing-page[contenteditable="true"]')
  await expect(text.locator('.spell-err')).toHaveText('strenght')
  await text.locator('.spell-err').hover()
  const tip = page.getByRole('tooltip')
  await expect(tip).toContainText('Spelling')
  await tip.getByRole('button', { name: 'strength' }).click()
  await expect(text.locator('.run.del', { hasText: 'strenght' })).toBeVisible()
  await expect(text.locator('.run.ins', { hasText: 'strength' })).toBeVisible()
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
  await select(page, FIRST)
  await page.waitForTimeout(1500)
  await expect(page.getByRole('complementary', { name: 'AI feedback' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'AI feedback', exact: true })).toHaveCount(0)
  await expect(page.locator('.writing-ai-chip')).toHaveCount(0)
  await expect(page.locator('.ai-mark')).toHaveCount(0)
  expect(asked).toEqual([])
})
