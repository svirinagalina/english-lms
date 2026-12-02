import { Router } from 'express'
import { createHash } from 'crypto'
import { z } from 'zod'
import { Prisma } from '@prisma/client'
import { prisma } from '../db.js'
import { requireAuth, requireRole } from '../auth.js'
import { accessibleClassroom } from './classrooms.js'
import { HOMEWORK_PREFIX, loadDocument, splitTab } from '../docStore.js'
import { llmEnabled } from '../llm.js'
import { CHECK_VERSION, MAX_CHARS, MIN_WORDS, answerText, checkWriting, countWords } from '../writingFeedback.js'

// The AI feedback panel of Writing. Staff only: a student gets 403 here, and
// nothing of it ever goes over the document's socket. The partner reads what
// is stored; his POST is refused before any router (partnerReadOnly).
export const writingFeedbackRouter = Router()
writingFeedbackRouter.use(requireAuth, requireRole('OWNER', 'TEACHER'))

// One check at a time per document, and a new one no sooner than this after
// the last (the panel asks again by itself when the learner pauses).
const MIN_GAP_MS = 20_000
const running = new Map() // key → promise
const lastRun = new Map() // key → time of the last request to the AI

// Whoever may open the document over the socket (signaling.js docAllowed).
async function documentAllowed(user, key) {
  const { base } = splitTab(key)
  if (base.startsWith(HOMEWORK_PREFIX)) {
    const hw = await prisma.homeworkDoc.findUnique({ where: { id: base.slice(HOMEWORK_PREFIX.length) }, select: { classroomId: true } })
    return Boolean(hw && await accessibleClassroom(user, hw.classroomId))
  }
  return Boolean(await accessibleClassroom(user, base))
}

const keySchema = z.string().min(1).max(200)
const hashOf = (text) => createHash('sha256').update(`${CHECK_VERSION}\n${text}`).digest('hex')

// The document's text now, or null when it can't be opened.
async function currentText(req, key) {
  if (!(await documentAllowed(req.user, key))) return null
  try {
    return answerText(await loadDocument(key))
  } catch {
    return null
  }
}

// A row stored by an older kind of check (an exam score) is not shown.
const current = (row) => (row?.task === CHECK_VERSION ? row : null)
const view = (stored, text, extra = {}) => {
  const row = current(stored)
  return {
    result: row?.result ?? null,
    updatedAt: row?.updatedAt ?? null,
    fresh: Boolean(row?.result && row.textHash === hashOf(text)),
    words: countWords(text),
    ...extra,
  }
}

writingFeedbackRouter.get('/', async (req, res) => {
  const key = keySchema.safeParse(req.query.key)
  if (!key.success) return res.status(400).json({ error: 'Invalid data' })
  const text = await currentText(req, key.data)
  if (text === null) return res.status(404).json({ error: 'Document not found' })
  res.json(view(await prisma.writingFeedback.findUnique({ where: { key: key.data } }), text))
})

// A page opened before the exams were dropped still sends one: ignored.
const postSchema = z.object({ key: keySchema, task: z.string().max(20).optional() })

// Check the document, unless the stored check is already for this very text.
writingFeedbackRouter.post('/', async (req, res) => {
  const parsed = postSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'Invalid data' })
  const { key } = parsed.data
  const text = await currentText(req, key)
  if (text === null) return res.status(404).json({ error: 'Document not found' })
  const hash = hashOf(text)

  let row = await prisma.writingFeedback.findUnique({ where: { key } })
  if (current(row)?.result && row.textHash === hash) return res.json(view(row, text))
  if (row && !current(row)) {
    // An old exam check: it goes, so it is never shown again.
    const reset = { task: CHECK_VERSION, textHash: '', result: Prisma.DbNull }
    row = await prisma.writingFeedback.update({ where: { key }, data: reset })
  }

  const words = countWords(text)
  if (words < MIN_WORDS) return res.json(view(row, text, { state: 'short', minWords: MIN_WORDS }))
  if (text.length > MAX_CHARS) return res.json(view(row, text, { state: 'long' }))
  if (!llmEnabled()) return res.status(503).json({ error: 'AI is not set up — add a key in Settings' })

  const pending = running.get(key)
  if (pending) {
    await pending.catch(() => {})
    const now = await prisma.writingFeedback.findUnique({ where: { key } })
    return res.json(view(now, text, now?.textHash === hash ? {} : { state: 'wait', retryAfter: 3000 }))
  }
  const since = Date.now() - (lastRun.get(key) ?? 0)
  if (since < MIN_GAP_MS) return res.json(view(row, text, { state: 'wait', retryAfter: MIN_GAP_MS - since }))

  lastRun.set(key, Date.now())
  if (lastRun.size > 500) for (const [k, at] of lastRun) if (Date.now() - at > MIN_GAP_MS) lastRun.delete(k)
  const job = checkWriting(text)
  running.set(key, job)
  let result
  try {
    result = await job
  } catch (error) {
    console.error('Writing feedback failed:', error.status ?? '', error.message)
    return res.status(502).json({ error: error.status === 401 ? 'AI key is invalid' : 'AI request failed, try again' })
  } finally {
    running.delete(key)
  }
  if (!result) return res.status(502).json({ error: 'The AI could not analyse this text, try again' })

  const data = { task: CHECK_VERSION, textHash: hash, result }
  res.json(view(await prisma.writingFeedback.upsert({ where: { key }, create: { key, ...data }, update: data }), text))
})
