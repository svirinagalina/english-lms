import { Router } from 'express'
import { createHash } from 'crypto'
import { z } from 'zod'
import { Prisma } from '@prisma/client'
import { prisma } from '../db.js'
import { requireAuth, requireRole } from '../auth.js'
import { accessibleClassroom } from './classrooms.js'
import { HOMEWORK_PREFIX, loadDocument, splitTab } from '../docStore.js'
import { llmEnabled } from '../llm.js'
import { MAX_CHARS, MIN_WORDS, WRITING_TASKS, analyseWriting, answerText, countWords } from '../writingFeedback.js'

// The AI feedback panel of Writing. Staff only: a student gets 403 here, and
// nothing of it ever goes over the document's socket. The partner reads what
// is stored; his POST is refused before any router (partnerReadOnly).
export const writingFeedbackRouter = Router()
writingFeedbackRouter.use(requireAuth, requireRole('OWNER', 'TEACHER'))

// One analysis at a time per document, and for the same exam a new one no
// sooner than this after the last (the panel asks again by itself when the
// learner pauses; picking another exam is answered at once).
const MIN_GAP_MS = 20_000
const running = new Map() // key → promise
const lastRun = new Map() // key + exam → time of the last request to the AI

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
const hashOf = (task, text) => createHash('sha256').update(`${task}\n${text}`).digest('hex')

// The document's text now, or null when it can't be opened.
async function currentText(req, key) {
  if (!(await documentAllowed(req.user, key))) return null
  try {
    return answerText(await loadDocument(key))
  } catch {
    return null
  }
}

const view = (row, text, extra = {}) => ({
  task: row?.task ?? null,
  result: row?.result ?? null,
  updatedAt: row?.updatedAt ?? null,
  fresh: Boolean(row?.result && row.textHash === hashOf(row.task, text)),
  words: countWords(text),
  ...extra,
})

writingFeedbackRouter.get('/', async (req, res) => {
  const key = keySchema.safeParse(req.query.key)
  if (!key.success) return res.status(400).json({ error: 'Invalid data' })
  const text = await currentText(req, key.data)
  if (text === null) return res.status(404).json({ error: 'Document not found' })
  res.json(view(await prisma.writingFeedback.findUnique({ where: { key: key.data } }), text))
})

const postSchema = z.object({ key: keySchema, task: z.enum(WRITING_TASKS) })

// Analyse the document for this exam, unless the stored analysis is already
// for this very text. Choosing another exam is remembered for the document.
writingFeedbackRouter.post('/', async (req, res) => {
  const parsed = postSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'Invalid data' })
  const { key, task } = parsed.data
  const text = await currentText(req, key)
  if (text === null) return res.status(404).json({ error: 'Document not found' })
  const hash = hashOf(task, text)

  let row = await prisma.writingFeedback.findUnique({ where: { key } })
  if (row?.result && row.task === task && row.textHash === hash) return res.json(view(row, text))
  if (row?.task !== task) {
    // Another exam: the old analysis is for a different scale and goes.
    const reset = { task, textHash: '', result: Prisma.DbNull }
    row = await prisma.writingFeedback.upsert({ where: { key }, create: { key, ...reset }, update: reset })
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
  const since = Date.now() - (lastRun.get(`${key}\n${task}`) ?? 0)
  if (since < MIN_GAP_MS) return res.json(view(row, text, { state: 'wait', retryAfter: MIN_GAP_MS - since }))

  lastRun.set(`${key}\n${task}`, Date.now())
  if (lastRun.size > 500) for (const [k, at] of lastRun) if (Date.now() - at > MIN_GAP_MS) lastRun.delete(k)
  const job = analyseWriting({ task, text })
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

  // Kept only if nobody chose another exam meanwhile.
  await prisma.writingFeedback.updateMany({ where: { key, task }, data: { textHash: hash, result } })
  res.json(view(await prisma.writingFeedback.findUnique({ where: { key } }), text))
})
