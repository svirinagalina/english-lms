import { Router } from 'express'
import { createHash, randomBytes } from 'crypto'
import { z } from 'zod'
import { prisma } from './db.js'
import { hashPassword, isAdmin } from './auth.js'
import { onTrialWeek, syncTrainer, COURSE_DAYS } from './plans.js'
import { stripeKey, supportContact } from './settings.js'
import { guardedFetch, rateLimit } from './resilience.js'
import { eurRate } from './routes/billing.js'
import { sendCourseOpenedEmail, sendCourseTransferEmail, sendPaymentReportedEmail } from './mailer.js'
import { notify } from './push.js'
import { sendTo, esc, tg, startLink, onCourseStart } from './telegram.js'

// Courses sold on their own (Galina, 2026-10-16: the IELTS page's "Купить"
// — Stripe or a rouble transfer, then access). A course with `priceRub` is
// for sale; a purchase opens it for `accessDays` to the buyer's email:
//  · Stripe: credited at once (return from Checkout, the webhook, or the
//    10-minute sweep in purchases.js — whichever comes first, once).
//  · Transfer: the buyer reports it, the owners get a note, an admin presses
//    "Открыть доступ" on the course page.
// No account yet → one is made (a free student, no teacher) and the letter
// carries a "choose a password" link; an existing account just gets access.

const APP_URL = () => (process.env.APP_URL ?? process.env.CLIENT_ORIGIN ?? 'https://lms.advent-academy.online').replace(/\/$/, '')
const PASSWORD_LINK_DAYS = 14
const DEFAULT_ACCESS_DAYS = COURSE_DAYS // six months, whichever course
const hashToken = (token) => createHash('sha256').update(token).digest('hex')
const cleanEmail = (email) => String(email ?? '').trim().toLowerCase()
const validEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)

// Open to this person? Staff have every course, and so does the free week.
// A student with a teacher (`free` = false): every course or just the assigned
// ones, as the administrator chose (`allCourses`, see assignedOnly) — for as
// long as they have the teacher, whatever the date (Galina, 2026-12-24). Anyone else needs a
// purchased or assigned course that hasn't ended.
export async function canOpenCourse(user, courseId) {
  if (user.role !== 'STUDENT') return true
  if (!user.free) {
    const assigned = await assignedOnly(user)
    return !assigned || assigned.has(courseId)
  }
  if (onTrialWeek(user)) return true
  const access = await prisma.courseAccess.findUnique({ where: { courseId_userId: { courseId, userId: user.id } }, select: { until: true } })
  return Boolean(access && access.until > new Date())
}

// The courses a student with a teacher is limited to; null = no limit.
export async function assignedOnly(user) {
  if (user.role !== 'STUDENT' || user.free) return null
  const { allCourses, courseAccess } = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { allCourses: true, courseAccess: { select: { courseId: true } } } })
  if (allCourses || (allCourses === null && !courseAccess.length)) return null
  return new Set(courseAccess.map((r) => r.courseId))
}

// The whole platform is open with a course, until the last of their courses
// ends (plans.js → entitlements). Called whenever a course opens or closes.
export async function refreshCourseUntil(userId) {
  await saveCourseUntil(prisma, userId)
  syncTrainer(userId)
}
async function saveCourseUntil(db, userId) {
  const last = await db.courseAccess.findFirst({ where: { userId, until: { gt: new Date() } }, orderBy: { until: 'desc' }, select: { until: true } })
  await db.user.updateMany({ where: { id: userId }, data: { courseUntil: last?.until ?? null } })
}

// The school's own courses among these ids; null if any of them isn't one.
export async function schoolCourses(schoolId, ids) {
  const wanted = [...new Set(ids)]
  const courses = await prisma.course.findMany({ where: { id: { in: wanted }, skillset: { schoolId } } })
  return courses.length === wanted.length ? courses : null
}

// Courses assigned by the administrator (People, an accepted invitation):
// the course's full term from today. Assigning again never makes a second
// row and never shortens what is open — unlike a purchase (grantCourse),
// which adds its days to what is left. `db` may be a transaction; the
// trainer is told by the caller (refreshCourseUntil / syncTrainer).
export async function assignCourses(db, userId, courses) {
  const opened = []
  for (const course of courses) {
    const until = new Date(Date.now() + (course.accessDays ?? DEFAULT_ACCESS_DAYS) * 86400000)
    const where = { courseId_userId: { courseId: course.id, userId } }
    const existing = await db.courseAccess.findUnique({ where })
    if (existing && existing.until >= until) { opened.push({ course, until: existing.until }); continue }
    await db.courseAccess.upsert({ where, create: { courseId: course.id, userId, until, source: 'manual' }, update: { until } })
    opened.push({ course, until })
  }
  await saveCourseUntil(db, userId)
  return opened
}

// The letter about a course opened from People.
export async function tellCourseOpened(user, { course, until }) {
  const mail = await sendCourseOpenedEmail({ to: user.email, name: user.name, courseTitle: course.title, until, passwordLink: await passwordLinkFor(user), courseLink: `${APP_URL()}/courses/${course.id}`, support: supportContact(), assigned: true })
  if (!mail.sent) console.warn('[course] access letter not sent:', mail.reason)
  return mail.sent
}

// A fresh "choose a password" link for an account that never set one
// (made by a purchase); null once they have signed in with their own.
async function passwordLinkFor(user) {
  if (user.emailVerified) return null
  const token = randomBytes(32).toString('base64url')
  await prisma.passwordReset.create({ data: { tokenHash: hashToken(token), userId: user.id, expiresAt: new Date(Date.now() + PASSWORD_LINK_DAYS * 86400000) } })
  return `${APP_URL()}/reset/${token}`
}

// The access message in the buyer's Telegram (they pressed Start in the bot).
async function telegramAccess(chatId, { course, user, until }) {
  const passwordLink = await passwordLinkFor(user)
  const untilText = new Date(until).toLocaleDateString('ru-RU')
  const text = [
    `<b>Курс «${esc(course.title)}» открыт</b> 🎉 Доступ до ${untilText}.`,
    passwordLink ? `Придумайте пароль по кнопке ниже — дальше входите по почте <b>${esc(user.email)}</b>.` : `Входите по почте <b>${esc(user.email)}</b> и своему паролю.`,
    'Ссылки также отправлены на почту.'
  ].join('\n')
  const buttons = [...(passwordLink ? [[{ text: 'Придумать пароль', url: passwordLink }]] : []), [{ text: 'Открыть курс', url: `${APP_URL()}/courses/${course.id}` }]]
  try {
    await tg('sendMessage', { chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true, reply_markup: { inline_keyboard: buttons } })
    // Reminders and the rest of the school's messages can reach them too.
    await prisma.user.updateMany({ where: { id: user.id, telegramChatId: null }, data: { telegramChatId: chatId, telegramLinkedAt: new Date() } })
    return true
  } catch (error) {
    console.error('[course] telegram', error.message)
    return false
  }
}

// t.me/<bot>?start=co_<orderId>, shown right after paying.
// Bought courses of these people, for People and Activity: which course, until
// when, how it was paid (and how much, from the order that opened it).
export async function coursesOf(userIds) {
  const result = new Map()
  if (!userIds.length) return result
  const [accesses, orders] = await Promise.all([
    prisma.courseAccess.findMany({ where: { userId: { in: userIds } }, orderBy: { until: 'desc' }, select: { userId: true, courseId: true, until: true, source: true, course: { select: { title: true } } } }),
    prisma.courseOrder.findMany({ where: { userId: { in: userIds }, status: 'granted' }, orderBy: { createdAt: 'desc' }, select: { userId: true, courseId: true, method: true, rub: true, amountCents: true, currency: true, createdAt: true } })
  ])
  for (const a of accesses) {
    const order = orders.find((o) => o.userId === a.userId && o.courseId === a.courseId)
    const list = result.get(a.userId) ?? []
    list.push({
      id: a.courseId,
      title: a.course.title,
      until: a.until,
      source: a.source,
      paidAt: order?.createdAt ?? null,
      amount: order?.amountCents != null && order.currency ? `${(order.amountCents / 100).toFixed(2)} ${order.currency.toUpperCase()}` : order ? `${order.rub} ₽` : null
    })
    result.set(a.userId, list)
  }
  return result
}

export const telegramLinkFor = (orderId) => startLink(`co_${orderId}`)

onCourseStart(async ({ chatId, orderId }) => {
  const order = await prisma.courseOrder.findUnique({ where: { id: orderId }, include: { course: true } })
  if (!order) return null
  await prisma.courseOrder.update({ where: { id: order.id }, data: { telegramChatId: chatId } })
  if (order.status === 'granted' && order.userId) {
    const [user, access] = await Promise.all([
      prisma.user.findUnique({ where: { id: order.userId } }),
      prisma.courseAccess.findUnique({ where: { courseId_userId: { courseId: order.courseId, userId: order.userId } } })
    ])
    if (user && access && await telegramAccess(chatId, { course: order.course, user, until: access.until })) return 'Готово ✅'
  }
  if (order.status === 'dismissed') return 'Мы не нашли этот перевод. Напишите нам — разберёмся.'
  return `Спасибо, ${esc(order.name)}! Как только перевод подтвердится, пришлём сюда доступ к курсу «${esc(order.course.title)}».`
})

export async function grantCourse({ course, email, name, source }) {
  email = cleanEmail(email)
  if (!validEmail(email)) throw new Error('Check the email address')
  let user = await prisma.user.findUnique({ where: { email } })
  let passwordLink = null
  if (!user) {
    user = await prisma.user.create({
      data: {
        email,
        name: String(name ?? '').trim().slice(0, 100) || email.split('@')[0],
        // Nobody knows this password: the letter's link sets the real one.
        passwordHash: await hashPassword(randomBytes(24).toString('hex')),
        role: 'STUDENT',
        free: true,
        emailVerified: false,
        schoolId: course.skillset.schoolId
      }
    })
    const token = randomBytes(32).toString('base64url')
    await prisma.passwordReset.create({ data: { tokenHash: hashToken(token), userId: user.id, expiresAt: new Date(Date.now() + PASSWORD_LINK_DAYS * 86400000) } })
    passwordLink = `${APP_URL()}/reset/${token}`
  }
  // A second purchase extends what is left.
  const days = course.accessDays ?? DEFAULT_ACCESS_DAYS
  const existing = await prisma.courseAccess.findUnique({ where: { courseId_userId: { courseId: course.id, userId: user.id } } })
  const from = existing && existing.until > new Date() ? existing.until : new Date()
  const until = new Date(from.getTime() + days * 86400000)
  await prisma.courseAccess.upsert({
    where: { courseId_userId: { courseId: course.id, userId: user.id } },
    create: { courseId: course.id, userId: user.id, until, source },
    update: { until, source }
  })
  await refreshCourseUntil(user.id)
  const mail = await sendCourseOpenedEmail({ to: email, name: user.name, courseTitle: course.title, until, passwordLink, courseLink: `${APP_URL()}/courses/${course.id}`, support: supportContact() })
  if (!mail.sent) console.warn('[course] access letter not sent:', mail.reason)
  return { user, until, mailed: mail.sent, passwordLink }
}

const loadCourse = (id) => prisma.course.findUnique({ where: { id }, include: { skillset: true } })

async function tellOwners(schoolId, { title, body, url, email }) {
  // Course sales are Galina's: the owner only (2026-10-17).
  const owners = await prisma.user.findMany({ where: { schoolId, role: 'OWNER' }, select: { id: true, email: true, telegramChatId: true } })
  if (email) await email(owners.map((o) => o.email)).catch(() => {})
  notify(owners.map((o) => o.id), { title, body, url }).catch(() => {})
  for (const owner of owners) sendTo(owner, `<b>${esc(title)}</b>\n${esc(body)}`, [[{ text: 'Открыть курс', url: `${APP_URL()}${url}` }]]).catch(() => {})
}

// A Checkout session for a course that Stripe says is paid: credited once.
export async function creditCoursePurchase(session) {
  if (!session || session.mode !== 'payment' || session.payment_status !== 'paid' || !session.metadata?.courseId) return null
  const course = await loadCourse(session.metadata.courseId)
  if (!course) return null
  const email = cleanEmail(session.customer_details?.email ?? session.customer_email)
  const name = session.customer_details?.name ?? ''
  let order
  try {
    order = await prisma.courseOrder.create({
      data: { courseId: course.id, method: 'stripe', status: 'granted', name: name || email, email, rub: Number(session.metadata.rub) || course.priceRub || 0, amountCents: session.amount_total ?? null, currency: String(session.currency ?? 'eur').toUpperCase(), stripeSessionId: session.id, handledAt: new Date() }
    })
  } catch {
    return { already: true }
  }
  const result = await grantCourse({ course, email, name, source: 'stripe' })
  await prisma.courseOrder.update({ where: { id: order.id }, data: { userId: result.user.id } })
  const note = `Оплачено через Stripe: курс «${course.title}» — ${((session.amount_total ?? 0) / 100).toFixed(2)} ${String(session.currency).toUpperCase()}, ${email}. Доступ открыт автоматически до ${result.until.toLocaleDateString('ru-RU')}.`
  await tellOwners(course.skillset.schoolId, { title: `Курс куплен: ${name || email}`, body: note, url: `/courses/${course.id}`, email: (to) => sendPaymentReportedEmail({ to, studentName: name || email, note }) })
  return { credited: true, orderId: order.id }
}

const stripeCall = async (path, params) => {
  const key = stripeKey()
  if (!key) throw new Error('Stripe is not configured')
  const response = await guardedFetch('stripe', `https://api.stripe.com/v1${path}`, {
    method: params ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${key}`, ...(params ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
    body: params ? new URLSearchParams(params).toString() : undefined
  }, { timeoutMs: 15000 })
  const data = await response.json()
  if (!response.ok) throw new Error(data?.error?.message ?? `Stripe returned ${response.status}`)
  return data
}

// --- Public: the buy dialog on the website ------------------------------------------
export const courseShopRouter = Router()

courseShopRouter.get('/:id', async (req, res) => {
  const course = await prisma.course.findUnique({
    where: { id: req.params.id },
    include: { skillset: { include: { school: { select: { paymentDetails: true } } } } }
  })
  if (!course?.priceRub) return res.status(404).json({ error: 'This course is not for sale' })
  res.json({
    id: course.id,
    title: course.title,
    priceRub: course.priceRub,
    accessDays: course.accessDays ?? DEFAULT_ACCESS_DAYS,
    stripe: Boolean(stripeKey()),
    paymentDetails: course.skillset.school.paymentDetails
  })
})

// Back from Stripe (no sign-in needed: the session id is the proof).
courseShopRouter.get('/checkout/verify', async (req, res) => {
  const id = typeof req.query.session_id === 'string' ? req.query.session_id : ''
  if (!id || !stripeKey()) return res.status(400).json({ error: 'No session' })
  try {
    const session = await stripeCall(`/checkout/sessions/${encodeURIComponent(id)}`)
    if (!session.metadata?.courseId) return res.status(404).json({ error: 'Not a course payment' })
    const paid = session.payment_status === 'paid'
    if (paid) await creditCoursePurchase(session)
    const order = paid ? await prisma.courseOrder.findUnique({ where: { stripeSessionId: session.id }, select: { id: true } }) : null
    res.json({ paid, email: session.customer_details?.email ?? null, telegramLink: order ? telegramLinkFor(order.id) : null })
  } catch (error) {
    res.status(502).json({ error: `Stripe: ${error.message}` })
  }
})

courseShopRouter.post('/:id/checkout', rateLimit({ windowMs: 10 * 60_000, max: 20 }), async (req, res) => {
  const course = await loadCourse(req.params.id)
  if (!course?.priceRub) return res.status(404).json({ error: 'This course is not for sale' })
  if (!stripeKey()) return res.status(503).json({ error: 'Оплата картой пока не настроена — выберите перевод в рублях' })
  let rate
  try { rate = await eurRate() } catch { return res.status(502).json({ error: 'Курс валют сейчас недоступен, попробуйте через минуту' }) }
  const cents = Math.ceil((course.priceRub / rate.rate) * 100)
  const origin = process.env.CLIENT_ORIGIN ?? `${req.protocol}://${req.get('host')}`
  const back = typeof req.body?.back === 'string' && /^\/[\w\-/]*$/.test(req.body.back) ? req.body.back : '/ielts'
  try {
    const session = await stripeCall('/checkout/sessions', {
      mode: 'payment',
      'line_items[0][price_data][currency]': 'eur',
      'line_items[0][price_data][unit_amount]': String(cents),
      'line_items[0][price_data][product_data][name]': `Advent Academy — курс «${course.title}»`,
      'line_items[0][price_data][product_data][description]': `${course.priceRub.toLocaleString('ru-RU')} ₽ по курсу ЦБ РФ ${rate.rate} ₽/€ на ${rate.date}`,
      'line_items[0][quantity]': '1',
      'metadata[courseId]': course.id,
      'metadata[rub]': String(course.priceRub),
      success_url: `${origin}${back}?paid=1&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}${back}#tariffs`
    })
    res.json({ url: session.url })
  } catch (error) {
    res.status(502).json({ error: `Stripe: ${error.message}` })
  }
})

const transferSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().max(160).transform(cleanEmail).refine(validEmail, 'Проверьте почту'),
  messenger: z.string().trim().max(120).optional().transform((v) => v || null),
  note: z.string().trim().max(500).optional().transform((v) => v || null),
  website: z.string().optional()
})

courseShopRouter.post('/:id/transfer', rateLimit({ windowMs: 60 * 60_000, max: 8, message: 'Слишком много заявок с этого адреса, попробуйте позже' }), async (req, res) => {
  const parsed = transferSchema.safeParse(req.body ?? {})
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Проверьте форму' })
  const { website, ...data } = parsed.data
  if (website) return res.status(201).json({ ok: true })
  const course = await loadCourse(req.params.id)
  if (!course?.priceRub) return res.status(404).json({ error: 'This course is not for sale' })
  const order = await prisma.courseOrder.create({ data: { ...data, courseId: course.id, method: 'transfer', rub: course.priceRub } })
  const url = `/courses/${course.id}`
  await tellOwners(course.skillset.schoolId, {
    title: `Перевод за курс: ${order.name}`,
    body: `${order.rub.toLocaleString('ru-RU')} ₽, ${order.email}${order.messenger ? `, ${order.messenger}` : ''}. Проверьте и откройте доступ.`,
    url,
    email: (to) => sendCourseTransferEmail({ to, order, courseTitle: course.title, link: `${APP_URL()}${url}` })
  })
  res.status(201).json({ ok: true, telegramLink: telegramLinkFor(order.id) })
})

// --- Admin: on the course page ------------------------------------------------------
export const courseSalesRouter = Router({ mergeParams: true })
const adminOnly = (req, res, next) => (isAdmin(req.user) ? next() : res.status(403).json({ error: 'Not allowed' }))
courseSalesRouter.use(adminOnly)

async function ownCourse(req, res) {
  const course = await loadCourse(req.params.courseId)
  if (!course || course.skillset.schoolId !== req.user.schoolId) { res.status(404).json({ error: 'Course not found' }); return null }
  return course
}

courseSalesRouter.get('/', async (req, res) => {
  const course = await ownCourse(req, res)
  if (!course) return
  const [orders, accesses] = await Promise.all([
    prisma.courseOrder.findMany({ where: { courseId: course.id }, orderBy: { createdAt: 'desc' }, take: 200 }),
    prisma.courseAccess.findMany({ where: { courseId: course.id }, orderBy: { until: 'desc' }, include: { user: { select: { id: true, name: true, email: true } } } })
  ])
  res.json({ priceRub: course.priceRub, accessDays: course.accessDays ?? DEFAULT_ACCESS_DAYS, orders, accesses })
})

courseSalesRouter.patch('/', async (req, res) => {
  const course = await ownCourse(req, res)
  if (!course) return
  const parsed = z.object({ priceRub: z.number().int().min(1).max(10_000_000).nullable(), accessDays: z.number().int().min(1).max(3650) }).safeParse(req.body ?? {})
  if (!parsed.success) return res.status(400).json({ error: 'Check the price and the days' })
  await prisma.course.update({ where: { id: course.id }, data: parsed.data })
  res.json(parsed.data)
})

// Open the course to an email (a transfer that arrived, or by hand).
courseSalesRouter.post('/grant', async (req, res) => {
  const course = await ownCourse(req, res)
  if (!course) return
  const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId : null
  const order = orderId ? await prisma.courseOrder.findFirst({ where: { id: orderId, courseId: course.id } }) : null
  const email = order?.email ?? req.body?.email
  const name = order?.name ?? req.body?.name
  try {
    const result = await grantCourse({ course, email, name, source: order ? order.method : 'manual' })
    if (order) await prisma.courseOrder.update({ where: { id: order.id }, data: { status: 'granted', handledAt: new Date(), userId: result.user.id } })
    const telegram = order?.telegramChatId ? await telegramAccess(order.telegramChatId, { course, user: result.user, until: result.until }) : false
    res.json({ until: result.until, mailed: result.mailed, telegram, passwordLink: result.mailed || telegram ? null : result.passwordLink })
  } catch (error) {
    res.status(400).json({ error: error.message })
  }
})

courseSalesRouter.post('/orders/:orderId/dismiss', async (req, res) => {
  const course = await ownCourse(req, res)
  if (!course) return
  await prisma.courseOrder.updateMany({ where: { id: req.params.orderId, courseId: course.id, status: 'pending' }, data: { status: 'dismissed', handledAt: new Date() } })
  res.json({ ok: true })
})

courseSalesRouter.delete('/access/:userId', async (req, res) => {
  const course = await ownCourse(req, res)
  if (!course) return
  const { count } = await prisma.courseAccess.deleteMany({ where: { courseId: course.id, userId: req.params.userId } })
  // Closing the last one must not open every course to a student with a teacher.
  if (count) await prisma.user.updateMany({ where: { id: req.params.userId, allCourses: null }, data: { allCourses: false } })
  await refreshCourseUntil(req.params.userId)
  res.json({ ok: true })
})
