// Questions on an outlined area (Galina, 2026-12-22: «выделяю область с
// грамматическим правилом или юнитом … генерирует по нему вопросы»): the
// teacher drags a box over part of a textbook picture; the words inside it,
// and only those, go to the AI and the questions land beside the page. No AI
// key here, so /api/assist is answered by the test; the recognition is real.
import { test, expect, seed, signIn } from './fixtures.js'
import { prisma } from '../../server/test/helpers.js'

test.afterAll(() => prisma.$disconnect())

const PAGE = `<body style="margin:0;background:#fff;color:#000;font:26px Arial;width:600px;height:560px">
  <div style="position:absolute;left:30px;top:30px;width:540px"><b>Present Perfect</b><br>We use since with a point in time<br>and for with a period of time.</div>
  <div style="position:absolute;left:30px;top:380px;width:540px"><b>Vocabulary</b><br>umbrella, kitchen, mountain</div></body>`

test('a box over a rule gives questions on that rule, beside the page', async ({ page, browser }) => {
  test.setTimeout(90_000)
  const painter = await browser.newPage({ viewport: { width: 600, height: 560 } })
  await painter.setContent(PAGE)
  const picture = await painter.screenshot()
  await painter.close()

  const board = await prisma.board.create({ data: {
    title: 'Area questions', classroomId: seed.rooms.student,
    elements: [{ id: 'page', type: 'image', x: 0, y: 0, w: 600, h: 560, color: '#000000', width: 1, src: '/uploads/e2e/area.png', authorId: seed.people.teacher.id }]
  } })
  try {
    await page.route((url) => url.pathname === '/uploads/e2e/area.png', (route) => route.fulfill({ status: 200, contentType: 'image/png', body: picture }))
    await page.route('**/api/assist/status', (route) => route.fulfill({ json: { enabled: true } }))
    const bodies = []
    await page.route((url) => url.pathname === '/api/assist', (route) => {
      bodies.push(route.request().postDataJSON())
      return route.fulfill({ json: { items: [{ question: 'What has changed since 2000?' }, { question: 'What have people used for centuries?' }] } })
    })
    await signIn(page, 'teacher')
    await page.goto(`/classroom/${seed.rooms.student}?board=${board.id}`)
    const canvas = page.locator('canvas.board-canvas')
    await expect(canvas).toBeVisible()

    // Where the picture is on the screen: the non-background pixels' box.
    const find = () => canvas.evaluate((c) => {
      const { width, height } = c
      const d = c.getContext('2d').getImageData(0, 0, width, height).data
      let x0 = width, y0 = height, x1 = 0, y1 = 0
      for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
        const i = (y * width + x) * 4
        if (d[i] < 60 && d[i + 1] < 60 && d[i + 2] < 60 && d[i + 3] > 200) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) }
      }
      const k = c.getBoundingClientRect().width / width
      return { x0: x0 * k, y0: y0 * k, x1: x1 * k, y1: y1 * k }
    })
    await expect.poll(async () => { const b = await find(); return b.y1 - b.y0 }, { timeout: 15_000 }).toBeGreaterThan(100)
    await page.waitForTimeout(500)
    const ink = await find()
    const at = await canvas.boundingBox()

    await page.getByRole('button', { name: 'Questions', exact: true }).click()
    await page.mouse.move(at.x + ink.x0 - 8, at.y + ink.y0 - 8)
    await page.mouse.down()
    await page.mouse.move(at.x + ink.x1 + 12, at.y + (ink.y0 + ink.y1) / 2, { steps: 6 })
    await page.mouse.up()

    await expect.poll(() => bodies.length, { timeout: 60_000 }).toBe(1)
    expect(bodies[0].mode).toBe('material')
    expect(bodies[0].text).toMatch(/Present Perfect\n.*since with a point in time/s)
    expect(bodies[0].text).not.toMatch(/umbrella|Vocabulary/)

    const saved = async () => (await prisma.board.findUnique({ where: { id: board.id } })).elements
    await expect.poll(async () => (await saved()).length, { timeout: 15_000 }).toBe(2)
    const [picked, questions] = await saved()
    expect(questions.text).toBe('What has changed since 2000?\n\nWhat have people used for centuries?')
    expect(questions.x).toBeGreaterThanOrEqual(600)
    expect(picked).toMatchObject({ x: 0, y: 0, w: 600, h: 560 }) // the page itself did not move
  } finally {
    await prisma.board.delete({ where: { id: board.id } })
  }
})

test('a student has no Questions tool', async ({ page }) => {
  await page.route('**/api/assist/status', (route) => route.fulfill({ json: { enabled: true } }))
  await signIn(page, 'student')
  await page.goto(`/classroom/${seed.rooms.student}`)
  await page.getByRole('button', { name: 'Open' }).first().click()
  await expect(page.locator('canvas.board-canvas')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Pen', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Questions', exact: true })).toHaveCount(0)
})
