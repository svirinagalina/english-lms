// Self-service plans for people who signed up by themselves (`User.free`).
// Staff and students with a teacher have everything; a free account gets
// what its active plan includes, on top of the free tier (freeTier.js).
//
//   practice — the whole grammar, every vocabulary set, unlimited AI checks,
//              the speaking trainer in full
//   calls    — hosting one's own video calls (guests join free)
//   all      — both
import { prisma } from './db.js'
import { advent, adventEnabled, enrollStudent } from './advent.js'

export const PLANS = {
  practice: { name: 'Practice', features: ['practice'], eur: { month: 490, year: 3900 }, rub: { month: 390, year: 3290 } },
  calls: { name: 'Calls', features: ['calls'], eur: { month: 590, year: 4900 }, rub: { month: 490, year: 3990 } },
  all: { name: 'Everything', features: ['practice', 'calls'], eur: { month: 890, year: 6900 }, rub: { month: 690, year: 5490 } }
}
export const PLAN_IDS = Object.keys(PLANS)
export const PERIODS = ['month', 'year']

// Free tier limits.
export const FREE_AI_CHECKS_PER_DAY = 20

export const planActive = (user) => Boolean(user?.plan && PLANS[user.plan] && user.planUntil && new Date(user.planUntil) > new Date())

// The free week (Galina, 2026-12-18: «доступ на неделю ко всей платформе»,
// from her landing trial.advent-academy.online → /signup?trial=week): plan
// `all` with planSource 'trial', and the courses too (canOpenCourse). Given
// only at sign-up; until the address is confirmed it waits with no end date,
// so the seven days are not spent on an unread letter. Not a payment:
// `paidPlan` is what "has paid" checks should ask.
export const TRIAL_DAYS = 7
export const trialEnd = () => new Date(Date.now() + TRIAL_DAYS * 24 * 60 * 60 * 1000)
export const onTrialWeek = (user) => planActive(user) && user.planSource === 'trial'
export const paidPlan = (user) => planActive(user) && user.planSource !== 'trial'

// The address is confirmed: the waiting week starts, once.
export async function startTrialWeek(userId) {
  const { count } = await prisma.user.updateMany({ where: { id: userId, free: true, planSource: 'trial', planUntil: null }, data: { planUntil: trialEnd() } })
  if (count) syncTrainer(userId)
  return count > 0
}

// Two rules (Galina, 2026-12-20): an individual student who takes any course
// gets the whole platform with it, for six months (`courseUntil`, kept in step
// with CourseAccess by coursePurchases.js); a student with a teacher has it
// while they have that teacher (`free` = false, see closeWithoutTeacher).
export const COURSE_DAYS = 183
export const courseActive = (user) => Boolean(user?.courseUntil && new Date(user.courseUntil) > new Date())

// What this person may use. `user` needs role, free, plan, planUntil, courseUntil.
export function entitlements(user) {
  if (!user) return { practice: false, calls: false }
  if (!user.free || courseActive(user)) return { practice: true, calls: true }
  const features = planActive(user) ? PLANS[user.plan].features : []
  return { practice: features.includes('practice'), calls: features.includes('calls') }
}

// The view of a plan sent to the browser.
export const planView = (user) => ({
  plan: planActive(user) ? user.plan : null,
  planUntil: planActive(user) ? user.planUntil : null,
  planSource: planActive(user) ? user.planSource ?? null : null,
  courseUntil: courseActive(user) ? user.courseUntil : null,
  canManage: Boolean(user?.stripeSubscriptionId && planActive(user)),
  ...entitlements(user)
})

// AI checks a free person without Practice has used today (in memory: a
// restart forgives the day, which is fine for a courtesy limit).
const aiUse = new Map() // userId → { day, count }
const today = () => new Date().toISOString().slice(0, 10)
export function aiChecksLeft(user) {
  if (entitlements(user).practice) return Infinity
  const entry = aiUse.get(user.id)
  const used = entry?.day === today() ? entry.count : 0
  return Math.max(0, FREE_AI_CHECKS_PER_DAY - used)
}
export function useAiCheck(user) {
  if (entitlements(user).practice) return
  const entry = aiUse.get(user.id)
  aiUse.set(user.id, { day: today(), count: (entry?.day === today() ? entry.count : 0) + 1 })
}

// The last day the platform's practice is open to a free account.
const practiceUntil = (user) => new Date(Math.max(
  courseActive(user) ? new Date(user.courseUntil).getTime() : 0,
  planActive(user) && PLANS[user.plan].features.includes('practice') ? new Date(user.planUntil).getTime() : 0
))

// The speaking trainer (Maxim's) follows the plan and the course: full access
// while either is open, back to its own trial when they end.
export async function syncTrainer(userId) {
  if (!adventEnabled()) return
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, name: true, free: true, plan: true, planUntil: true, courseUntil: true } })
  if (!user?.free || user.email.endsWith('.invalid')) return // students with a teacher are handled by enrollStudent
  try {
    if (entitlements(user).practice) {
      await advent('POST', '/session', { email: user.email, name: user.name })
      await advent('POST', '/access', { email: user.email, name: user.name, full: practiceUntil(user).toISOString().slice(0, 10), pro: null, order_id: 'platform-plan' })
    } else {
      await advent('POST', '/access', { email: user.email, full: null, pro: null })
    }
  } catch (error) {
    console.warn(`Trainer access sync failed: ${error.message}`)
  }
}

// Sets (or clears) a person's plan and keeps the trainer in step.
export async function setPlan(userId, { plan, planUntil, planSource, stripeCustomerId, stripeSubscriptionId }) {
  const data = { plan: plan ?? null, planUntil: planUntil ?? null, planSource: planSource ?? null }
  if (stripeCustomerId !== undefined) data.stripeCustomerId = stripeCustomerId
  if (stripeSubscriptionId !== undefined) data.stripeSubscriptionId = stripeSubscriptionId
  const user = await prisma.user.update({ where: { id: userId }, data })
  syncTrainer(userId)
  return user
}

// A student's link to a teacher is what keeps the platform open to them.
export async function openWithTeacher(studentId) {
  const student = await prisma.user.findUnique({ where: { id: studentId }, select: { email: true, name: true, free: true } })
  if (!student?.free) return
  await prisma.user.update({ where: { id: studentId }, data: { free: false, leftTeacherAt: null } })
  enrollStudent(student.email, student.name)
}

// The last teacher is gone: back to the free tier, the trainer's access too.
// A course or a plan of their own stays open to its last day. Boards, lessons
// and words are kept, and a new teacher opens everything again. Students
// counted without an account (`offline`) never sign in, so nothing changes.
export async function closeWithoutTeacher(studentId) {
  const { count } = await prisma.user.updateMany({
    where: { id: studentId, role: 'STUDENT', free: false, offline: false, studentLinks: { none: {} } },
    data: { free: true, leftTeacherAt: new Date() }
  })
  if (count) syncTrainer(studentId)
  return count > 0
}

// Once an hour: plans and courses that ran out lose the trainer's full access.
export function startPlanSweep() {
  const sweep = async () => {
    const expired = await prisma.user.findMany({ where: { free: true, plan: { not: null }, planUntil: { lt: new Date() } }, select: { id: true } })
    for (const { id } of expired) {
      await prisma.user.update({ where: { id }, data: { plan: null, planSource: null } })
      await syncTrainer(id)
    }
    const courseOver = await prisma.user.findMany({ where: { courseUntil: { lt: new Date() } }, select: { id: true } })
    for (const { id } of courseOver) {
      await prisma.user.update({ where: { id }, data: { courseUntil: null } })
      await syncTrainer(id)
    }
  }
  const cleanUnconfirmed = () => removeUnconfirmed()
  setInterval(() => cleanUnconfirmed().catch(() => {}), 6 * 60 * 60 * 1000)
  setTimeout(() => sweep().catch(() => {}), 60 * 1000)
  setInterval(() => sweep().catch(() => {}), 60 * 60 * 1000)
}

// Sign-ups never confirmed within a week are removed — but not a buyer who has
// not opened the letter yet (grantCourse makes such accounts), nor a student.
export const removeUnconfirmed = (now = new Date()) => prisma.user.deleteMany({
  where: {
    free: true, emailVerified: false, leftTeacherAt: null, createdAt: { lt: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000) },
    studentLinks: { none: {} }, courseAccess: { none: {} }
  }
})

// The promo code: whoever signed up by themselves and enters it gets
// Everything for good (planSource 'promo'). Case and spaces don't matter.
export const PROMO_CODE = 'svirina'
export const PROMO_UNTIL = new Date('2099-12-31T23:59:59Z')
export const isPromo = (code) => String(code ?? '').trim().toLowerCase() === PROMO_CODE
