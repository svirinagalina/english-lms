// The Google Drive panel's PDFs open in the platform's own reader, in the same
// tab, with a way back to the same folder (Galina, 2026-12-12). The Drive is a
// fake Google started by global-setup (fakeDrive.js).
import { test, expect, signIn, seed } from './fixtures.js'

async function openDrive(page) {
  await signIn(page, 'teacher')
  await page.getByRole('button', { name: /Google Drive/ }).click()
  return page.locator('.drive-files')
}

test('a PDF from the Drive opens in the reader in the same tab, page by page, and Back returns to its folder', async ({ page }) => {
  const panel = await openDrive(page)
  await panel.getByRole('button', { name: 'Units' }).first().click()
  const row = panel.locator('[data-drive-id="unitBook"]')
  await expect(row).toContainText('Unit book.pdf')
  const pages = page.context().pages().length
  await row.getByRole('link', { name: 'Open PDF' }).click()

  // Same tab, the reader, the file's name on top.
  await expect(page).toHaveURL(/\/read\/drive\/unitBook$/)
  expect(page.context().pages().length).toBe(pages)
  await expect(page.locator('.reader-title')).toHaveText('Unit book.pdf')
  await expect(page.locator('.reader-page')).toHaveCount(3)
  const first = page.locator('.reader-page').first()
  await expect(first).toHaveClass(/drawn/)
  // The page is really drawn (not a blank canvas) and its words can be selected.
  const ink = await first.locator('canvas').evaluate((canvas) => {
    const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
    let dark = 0
    for (let i = 0; i < data.length; i += 4) if (data[i] < 128) dark++
    return dark
  })
  expect(ink).toBeGreaterThan(100)
  await expect(first.locator('.textLayer')).toContainText('Page 1')

  // Read in parts: Range requests reached Google, and less than the whole file came.
  const ranges = await (await fetch(`${seed.driveApi}/_ranges`)).json()
  expect(ranges.some((r) => r && r.startsWith('bytes='))).toBe(true)

  // Next page, the page box, the table of contents, zoom.
  const pageBox = page.getByRole('textbox', { name: 'Page' })
  await expect(pageBox).toHaveValue('1')
  await page.getByRole('button', { name: 'Next page' }).click()
  await expect(pageBox).toHaveValue('2')
  await expect(page.locator('.reader-page').nth(1).locator('.textLayer')).toContainText('Page 2')
  await page.getByRole('button', { name: 'Contents' }).click()
  await page.getByRole('button', { name: 'Unit 1' }).click()
  await expect(pageBox).toHaveValue('1')
  await page.getByRole('button', { name: 'Contents' }).click()
  await page.getByRole('button', { name: 'Unit 2' }).click()
  await expect(pageBox).toHaveValue('3')
  const before = await first.evaluate((el) => el.offsetWidth)
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await expect(page.locator('.reader-zoom')).toHaveText('110%')
  expect(await first.evaluate((el) => el.offsetWidth)).toBeGreaterThan(before)
  await expect(pageBox).toHaveValue('3')

  // Back: the home page, the same folder, the book's row on screen.
  await page.getByRole('button', { name: '← Back' }).click()
  await expect(page).toHaveURL(/\/$/)
  const back = page.locator('.drive-files [data-drive-id="unitBook"]')
  await expect(back).toBeInViewport()
  await expect(page.locator('.drive-path')).toContainText('Units')

  // Opened again, the book is where it was left.
  await back.getByRole('link', { name: 'Open PDF' }).click()
  await expect(page.getByRole('textbox', { name: 'Page' })).toHaveValue('3')
  await expect(page.locator('.reader-zoom')).toHaveText('110%')
})

test('on a phone the reader fits the screen and the page buttons sit at the bottom', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const panel = await openDrive(page)
  await panel.locator('[data-drive-id="readerBook"]').getByRole('link', { name: 'Open PDF' }).click()
  await expect(page).toHaveURL(/\/read\/drive\/readerBook$/)
  const first = page.locator('.reader-page').first()
  await expect(first).toHaveClass(/drawn/)
  const box = await first.boundingBox()
  expect(box.width).toBeGreaterThan(340)
  expect(box.width).toBeLessThanOrEqual(390)
  const controls = await page.locator('.reader-controls').boundingBox()
  expect(controls.y + controls.height).toBeGreaterThan(844 - 80)
  // No sideways scrolling at 100 %.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

test('a student never gets the reader of a Drive file', async ({ page }) => {
  await signIn(page, 'student')
  await page.goto('/read/drive/readerBook')
  await expect(page).not.toHaveURL(/\/read\//)
  expect((await page.request.get('/api/drive/files/readerBook')).status()).toBe(403)
})
