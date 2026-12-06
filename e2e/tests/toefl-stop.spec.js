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
