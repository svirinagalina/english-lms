import express from 'express'
// Lets a rejected promise in a route reach the error handler below instead
// of taking the whole process (and every call on it) down.
import 'express-async-errors'
import { createServer } from 'http'
import { Server } from 'socket.io'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import fs from 'node:fs'
import path from 'path'
import { fileURLToPath } from 'url'

import { authRouter } from './routes/auth.js'
import { partnerReadOnly, userFromCookie, userFromBearer } from './auth.js'
import { activityRouter } from './routes/activity.js'
import { leadsRouter } from './routes/leads.js'
import { courseShopRouter } from './coursePurchases.js'
import { usersRouter } from './routes/users.js'
import { invitesRouter } from './routes/invites.js'
import { classroomsRouter } from './routes/classrooms.js'
import { billingRouter } from './routes/billing.js'
import { unitsRouter } from './routes/units.js'
import { vocabRouter } from './routes/vocab.js'
import { statsRouter } from './routes/stats.js'
import { financeRouter } from './routes/finance.js'
import { callsRouter } from './routes/calls.js'
import { assistRouter } from './routes/assist.js'
import { contentRouter } from './routes/content.js'
import { dictionaryRouter } from './routes/dictionary.js'
import { mistakesRouter } from './routes/mistakes.js'
import { lessonsRouter } from './routes/lessons.js'
import { trialsRouter } from './routes/trials.js'
import { settingsRouter } from './routes/settings.js'
import { diagRouter } from './routes/diag.js'
import { serverError, droppedError } from './alerts.js'
import { adventRouter } from './routes/advent.js'
import { profileRouter } from './routes/profile.js'
import { textbooksRouter, startTextbookUploadSweep } from './routes/textbooks.js'
import { startDriveSync } from './drive.js'
import { driveRouter } from './routes/drive.js'
import { boardMediaRouter } from './routes/boardMedia.js'
import { personalRouter } from './routes/personal.js'
import { coursesRouter } from './routes/courses.js'
import { toeflRouter } from './routes/toefl.js'
import { writingFeedbackRouter } from './routes/writingFeedback.js'
import { speakingRouter } from './routes/speaking.js'
import { pushRouter } from './routes/push.js'
import { sleepStoriesRouter } from './routes/sleepStories.js'
import { startPushJobs } from './push.js'
import { loadAiSettings } from './settings.js'
import { prisma } from './db.js'
import { rateLimit, breakerStatus } from './resilience.js'
import { stripeWebhook, plansRouter, loadSubscriptionSettings } from './subscriptions.js'
import { startPlanSweep } from './plans.js'
import { setupSignaling } from './signaling.js'
import { flushBoards, failingBoardSaves } from './boardStore.js'
import { adventWebhook, lessonLinkRouter, startAdventJobs } from './adventLessons.js'
import { startPurchaseJobs } from './purchases.js'
import { telegramRouter } from './routes/telegram.js'
import { loadBotSettings } from './telegram.js'
import { startBotJobs } from './bot.js'
import { bookingRouter, startBookingJobs } from './booking.js'
import { trialContactsRouter, startArchiveJobs } from './trialArchive.js'
import { startFreeCleanup } from './freeCleanup.js'
import { adventSyncRouter, startSyncJobs } from './adventSync.js'
import { startWelcomeJobs } from './afterPayment.js'
import { flushDocuments, failingDocumentSaves } from './docStore.js'

const app = express()
const httpServer = createServer(app)
// Behind Caddy: the client's address comes from X-Forwarded-For.
app.set('trust proxy', 1)
const clientOrigin = process.env.CLIENT_ORIGIN ?? 'http://localhost:5173'

app.use(cors({ origin: clientOrigin, credentials: true }))
// No other site may show the platform inside its own page (a hidden frame
// that tricks someone into clicking) — Maxim confirmed on 2026-10-22 that his
// site does not embed it. Links out (YouTube, the trainer) learn only that
// the visitor came from the platform, not which page.
app.use((req, res, next) => {
  res.set({
    'Content-Security-Policy': "frame-ancestors 'self'",
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'strict-origin-when-cross-origin'
  })
  next()
})
// Advent's lesson webhook reads its raw body (signed), so it comes first.
app.use('/api/advent/webhook', adventWebhook)
// Stripe signs the raw body too.
app.use('/api/stripe/webhook', stripeWebhook)
// A change made with the sign-in cookie must come from the platform's own
// pages: the browser names the page's origin (Origin, else Sec-Fetch-Site),
// so a form or script on another site cannot act as a signed-in teacher.
// Requests without the cookie (API tokens, the bot) or not sent by a browser
// (no Origin) are left alone; the webhooks above are mounted before this.
const CHANGES = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])
const ownOrigin = (origin) => origin === clientOrigin ||
  (process.env.NODE_ENV !== 'production' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))
app.use('/api', (req, res, next) => {
  if (!CHANGES.has(req.method) || !/(?:^|;\s*)lms_token=/.test(req.headers.cookie ?? '')) return next()
  const origin = req.get('origin')
  if (origin ? ownOrigin(origin) : req.get('sec-fetch-site') !== 'cross-site') return next()
  console.warn(`[csrf] refused ${req.method} ${req.originalUrl} origin=${origin ?? '-'} fetch-site=${req.get('sec-fetch-site') ?? '-'}`)
  res.status(403).json({ error: 'This request did not come from the platform' })
})
// Requests per address. Generous for normal use (a whole school can share
// one address), tight where a flood costs money or guesses passwords.
app.use('/api/auth/login', rateLimit({ windowMs: 10 * 60_000, max: 30 }))
app.use('/api/auth/signup', rateLimit({ windowMs: 60 * 60_000, max: 20 }))
app.use(['/api/auth/forgot', '/api/auth/verify-resend', '/api/auth/reset'], rateLimit({ windowMs: 10 * 60_000, max: 20 }))
app.use(['/api/assist', '/api/dictionary'], rateLimit({ windowMs: 60_000, max: 120 }))
app.use('/api/diag', rateLimit({ windowMs: 60_000, max: 240 }))
app.use('/api', rateLimit({ windowMs: 60_000, max: 900 }))
app.use(express.json({ limit: '8mb' }))
app.use(cookieParser())

app.use('/api', partnerReadOnly)
app.use('/api/auth', authRouter)
app.use('/api/users', usersRouter)
app.use('/api/invites', invitesRouter)
app.use('/api/classrooms', classroomsRouter)
app.use('/api/billing', billingRouter)
app.use('/api/units', unitsRouter)
app.use('/api/vocab', vocabRouter)
app.use('/api/stats', statsRouter)
app.use('/api/finance', financeRouter)
app.use('/api/calls', callsRouter)
app.use('/api/assist', assistRouter)
app.use('/api/content', contentRouter)
app.use('/api/dictionary', dictionaryRouter)
app.use('/api/mistakes', mistakesRouter)
app.use('/api/lessons', lessonsRouter)
app.use('/api/trials', trialsRouter)
app.use('/api/settings', settingsRouter)
app.use('/api/diag', diagRouter)
app.use('/api/advent', adventRouter)
app.use('/api/profile', profileRouter)
app.use('/api/textbooks', textbooksRouter)
app.use('/api/drive', driveRouter)
app.use('/api/boards', boardMediaRouter)
app.use('/api/personal', personalRouter)
app.use('/api/courses', coursesRouter)
app.use('/api/toefl', toeflRouter)
app.use('/api/writing-feedback', writingFeedbackRouter)
app.use('/api/speaking', speakingRouter)
app.use('/api/push', pushRouter)
app.use('/api/sleep-stories', sleepStoriesRouter)
app.use('/api/plans', plansRouter)
app.use('/api/leads', leadsRouter)
app.use('/api/course-shop', courseShopRouter)
app.use('/api/activity', activityRouter)
// The waiting room asks every 5 s (120 per 10 min alone): a late teacher must not lock the student out.
app.use('/api/lesson-link', rateLimit({ windowMs: 10 * 60_000, max: 600 }), lessonLinkRouter)
app.use('/api/telegram', telegramRouter)
app.use('/api/booking', rateLimit({ windowMs: 60_000, max: 60 }), bookingRouter)
app.use('/api/trial-contacts', trialContactsRouter)
app.use('/api/advent-sync', adventSyncRouter)

// For the deploy script and Docker: the database must answer within 3 s.
app.get('/api/health', async (req, res) => {
  try {
    await Promise.race([prisma.$queryRaw`SELECT 1`, new Promise((_, reject) => setTimeout(() => reject(new Error('database timeout')), 3000))])
    // unsaved: boards/documents whose last write failed and is being retried.
    res.json({ ok: true, breakers: breakerStatus().filter((b) => b.open).map((b) => b.name), unsaved: failingBoardSaves() + failingDocumentSaves() })
  } catch (error) {
    res.status(503).json({ ok: false, error: error.message })
  }
})

// Changes with every deploy; the client reloads itself when it sees a new one.
const BUILD_ID = process.env.BUILD_ID ?? String(Date.now())
app.get('/api/version', (req, res) => res.json({ build: BUILD_ID }))

const uploadDir = process.env.UPLOAD_DIR
  ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../uploads')
// Folders of the uploads volume that are never served: textbooks and their
// audio are copyrighted (they go out only through /api/textbooks), diagnostics
// hold names, devices and camera thumbnails. The folder is judged on the path
// as the file server will resolve it — /uploads//diag/… used to slip past a
// plain '/uploads/diag' prefix.
// Every other file there is the school's too — board pictures, Writing
// images, avatars, course audio, recordings — so only someone signed in (or
// holding an API token, as the Content tools do) gets one; to anyone else it
// does not exist (Galina, 2026-10-21). The bare /uploads/ is left alone: a
// monitor of Maxim's polls it.
const PRIVATE_UPLOADS = new Set(['textbooks', 'textbook-audio', 'textbook-incoming', 'diag'])
app.use('/uploads', async (req, res, next) => {
  let folder
  try { folder = decodeURIComponent(req.path).split(/[\\/]+/).find((part) => part && part !== '.') } catch { return res.status(400).end() }
  if (folder && PRIVATE_UPLOADS.has(folder.toLowerCase())) return res.status(404).end()
  if (folder && !((await userFromCookie(req)) ?? (await userFromBearer(req)))) return res.status(404).end()
  next()
})
// Board pictures, Writing images and avatars belong to a lesson: only the
// viewer's own browser keeps them, for a day — never a shared proxy cache
// (Maxim's relay kept /uploads for 30 days when this said public).
app.use('/uploads', express.static(uploadDir, {
  setHeaders: (res) => res.set('Cache-Control', 'private, max-age=86400')
}))

if (process.env.NODE_ENV === 'production') {
  const clientDist = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../public'
  )

  // A brotli twin made at build time is sent when the browser takes it:
  // a fifth of the bytes for scripts and the 12 MB blur runtime, which
  // matters on slow routes and phones. The proxy leaves it untouched.
  const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.tflite': 'application/octet-stream', '.svg': 'image/svg+xml', '.json': 'application/json', '.html': 'text/html' }
  const precompressed = (dir) => (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next()
    if (!/\bbr\b/.test(req.headers['accept-encoding'] ?? '')) return next()
    const ext = path.extname(req.path)
    if (!TYPES[ext]) return next()
    const file = path.join(dir, path.normalize(req.path))
    if (!file.startsWith(dir)) return next()
    fs.stat(`${file}.br`, (err, info) => {
      if (err || !info.isFile()) return next()
      res.set('Content-Encoding', 'br')
      res.set('Content-Type', `${TYPES[ext]}${ext === '.js' || ext === '.css' || ext === '.html' ? '; charset=utf-8' : ''}`)
      res.set('Vary', 'Accept-Encoding')
      res.sendFile(`${file}.br`, { maxAge: req.path.startsWith('/assets/') ? 31536000000 : req.path.startsWith('/mediapipe/') ? 2592000000 : 0, immutable: req.path.startsWith('/assets/') })
    })
  }
  app.use(precompressed(clientDist))
  // Hashed assets and the blur model/runtime never change under one name.
  app.use('/assets', express.static(path.join(clientDist, 'assets'), { maxAge: '365d', immutable: true }))
  app.use('/mediapipe', express.static(path.join(clientDist, 'mediapipe'), { maxAge: '30d' }))
  app.use('/backgrounds', express.static(path.join(clientDist, 'backgrounds'), { maxAge: '7d' }))
  // The page itself must never be cached, or a browser keeps running an
  // old bundle after a deploy.
  app.use(express.static(clientDist, { index: false }))
  app.get('*', (req, res) => {
    res.set('Cache-Control', 'no-store')
    res.sendFile(path.join(clientDist, 'index.html'))
  })
}

// Last resort for anything a route did not handle itself.
app.use((error, req, res, next) => {
  console.error(`${req.method} ${req.originalUrl} failed:`, error)
  serverError(req, error)
  if (res.headersSent) return next(error)
  res.status(500).json({ error: 'Something went wrong on the server. Please try again.' })
})
process.on('unhandledRejection', (reason) => { console.error('Unhandled rejection:', reason); droppedError(reason) })

const io = new Server(httpServer, {
  cors: { origin: clientOrigin, credentials: true }
})
setupSignaling(io)
startPushJobs()
startAdventJobs()
startPurchaseJobs()
startBotJobs()
startBookingJobs()
startArchiveJobs()
startFreeCleanup()
startSyncJobs()
startWelcomeJobs()
startTextbookUploadSweep()

// The AI key saved from the Settings page, before the first request.
loadAiSettings().catch((error) => console.error('Could not load AI settings:', error.message))
loadSubscriptionSettings().catch((error) => console.error('Could not load subscription settings:', error.message))
startPlanSweep()
// The school's Telegram bot: its key, then listening for /start.
loadBotSettings().catch((error) => console.error('Could not load the Telegram bot:', error.message))

// A whole request must arrive within 5 min (big content uploads included).
// Slow clients are cut by Caddy in front (read_header 15 s); here the
// header timeout stays above keep-alive, as Node requires, so Caddy's
// reused connections are never dropped mid-request.
httpServer.keepAliveTimeout = 65_000
httpServer.headersTimeout = 70_000
httpServer.requestTimeout = 5 * 60_000

const port = process.env.PORT ?? 4000
httpServer.listen(port, () => {
  console.log(`LMS server running on http://localhost:${port}`)
})
startDriveSync() // no-op unless GOOGLE_DRIVE_* are set

// A deploy stops the container with SIGTERM: write out the boards and
// documents that are still waiting for their debounced save, then leave.
let stopping = false
const shutdown = async (signal) => {
  if (stopping) return
  stopping = true
  console.log(`${signal}: saving pending work before exit`)
  const deadline = setTimeout(() => process.exit(1), 8000)
  try {
    await Promise.all([flushBoards(), flushDocuments()])
  } finally {
    clearTimeout(deadline)
    process.exit(0)
  }
}
process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))
