import { Router } from 'express'
import { createHash } from 'crypto'
import { z } from 'zod'
import { prisma } from '../db.js'
import { requireAuth, requireRole } from '../auth.js'
import { accessibleClassroom } from './classrooms.js'
import { HOMEWORK_PREFIX, loadDocument, splitTab } from '../docStore.js'
import { llmEnabled } from '../llm.js'
import {
  CHECK_VERSION, MAX_CHARS, MAX_CHECKS, MIN_WORDS, answerText, checkPiece, countWords, squash, surroundings, unknownIn
} from '../writingFeedback.js'

// The AI check panel of Writing. Staff only: a student gets 403 here, and
// nothing of it ever goes over the document's socket. The partner reads what
// is stored; his POST and DELETE are refused before any router (partnerReadOnly).
// The teacher selects a piece of the learner's text and asks for it; every
// piece checked is stored, and its marks show for as long as the learner's
// text still holds that piece.
export const writingFeedbackRouter = Router()
writingFeedbackRouter.use(requireAuth, requireRole('OWNER', 'TEACHER'))

// One check at a time per document, and not twice within this (a double click).
const MIN_GAP_MS = 2_000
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
const hashOf = (piece) => createHash('sha256').update(`${CHECK_VERSION}\n${piece}`).digest('hex')

// The learner's text now (spaces squashed), or null when it can't be opened.
async function currentText(req, key) {
  if (!(await documentAllowed(req.user, key))) return null
  try {
    return squash(answerText(await loadDocument(key)))
  } catch {
    return null
  }
}

// The stored checks of this kind (older kinds — the whole-document marks, the
// exam scores — are not shown).
const checksOf = (row) => (row?.task === CHECK_VERSION && Array.isArray(row.result?.checks) ? row.result.checks : [])

// What the panel shows: the marks of every stored piece the text still holds,
// the latest piece first, so its marks win where two pieces overlap.
const view = (row, text, extra = {}) => {
  const live = checksOf(row).filter((c) => text.includes(c.piece)).sort((a, b) => b.at.localeCompare(a.at))
  return {
    result: live.length ? {
      version: CHECK_VERSION,
      mistakes: live.flatMap((c) => c.mistakes),
      academic: live.flatMap((c) => c.academic),
      pieces: live.length,
      words: live.reduce((sum, c) => sum + c.words, 0),
    } : null,
    updatedAt: live[0]?.at ?? null,
    words: countWords(text),
    ...extra,
  }
}

const summary = (check) => ({ words: check.words, mistakes: check.mistakes.length, academic: check.academic.length, at: check.at })

writingFeedbackRouter.get('/', async (req, res) => {
  const key = keySchema.safeParse(req.query.key)
  if (!key.success) return res.status(400).json({ error: 'Invalid data' })
  const text = await currentText(req, key.data)
  if (text === null) return res.status(404).json({ error: 'Document not found' })
  res.json(view(await prisma.writingFeedback.findUnique({ where: { key: key.data } }), text))
})

const postSchema = z.object({
  key: keySchema,
  text: z.string().max(MAX_CHARS * 2), // the selected piece of the learner's text
  unknown: z.array(z.object({ word: z.string().max(60), suggest: z.array(z.string().max(60)).max(5).optional() })).max(60).optional(),
})

// Check the selected piece, unless it has been checked already.
writingFeedbackRouter.post('/', async (req, res) => {
  const parsed = postSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'Select a piece of the student’s text first' })
  const { key } = parsed.data
  const text = await currentText(req, key)
  if (text === null) return res.status(404).json({ error: 'Document not found' })
  const piece = squash(parsed.data.text)
  const row = await prisma.writingFeedback.findUnique({ where: { key } })

  if (countWords(piece) < MIN_WORDS) return res.json(view(row, text, { state: 'empty' }))
  if (piece.length > MAX_CHARS) return res.json(view(row, text, { state: 'long' }))
  // Only the learner's text, as it stands now (not the teacher's suggestions).
  if (!text.includes(piece)) return res.status(409).json({ error: 'The text has changed — select it again' })
  const hash = hashOf(piece)
  const known = checksOf(row).find((c) => c.hash === hash)
  if (known) return res.json(view(row, text, { last: summary(known) }))
  if (!llmEnabled()) return res.status(503).json({ error: 'AI is not set up — add a key in Settings' })

  if (running.has(key)) return res.json(view(row, text, { state: 'busy' }))
  const since = Date.now() - (lastRun.get(key) ?? 0)
  if (since < MIN_GAP_MS) return res.json(view(row, text, { state: 'busy' }))
  lastRun.set(key, Date.now())
  if (lastRun.size > 500) for (const [k, at] of lastRun) if (Date.now() - at > MIN_GAP_MS) lastRun.delete(k)

  const job = checkPiece(piece, { ...surroundings(text, piece), unknown: unknownIn(piece, parsed.data.unknown) })
  running.set(key, job)
  let marks
  try {
    marks = await job
  } catch (error) {
    console.error('Writing check failed:', error.status ?? '', error.message)
    return res.status(502).json({ error: error.status === 401 ? 'AI key is invalid' : 'AI request failed, try again' })
  } finally {
    running.delete(key)
  }
  if (!marks) return res.status(502).json({ error: 'The AI could not check this text, try again' })

  // The new piece replaces the stored ones it overlaps and those the text no
  // longer holds; the oldest go past MAX_CHECKS.
  const now = await prisma.writingFeedback.findUnique({ where: { key } })
  const latest = (await currentText(req, key)) ?? text
  const span = (p) => { const at = latest.indexOf(p); return at < 0 ? null : [at, at + p.length] }
  const mine = span(piece)
  const kept = checksOf(now).filter((c) => {
    const other = span(c.piece)
    return other && !(mine && other[0] < mine[1] && other[1] > mine[0])
  })
  const check = { hash, piece, at: new Date().toISOString(), words: countWords(piece), ...marks }
  const checks = [...kept, check].slice(-MAX_CHECKS)
  const data = { task: CHECK_VERSION, textHash: hash, result: { checks } }
  const saved = await prisma.writingFeedback.upsert({ where: { key }, create: { key, ...data }, update: data })
  res.json(view(saved, latest, { last: summary(check) }))
})

// Clear every mark of the document.
writingFeedbackRouter.delete('/', async (req, res) => {
  const key = keySchema.safeParse(req.query.key)
  if (!key.success) return res.status(400).json({ error: 'Invalid data' })
  const text = await currentText(req, key.data)
  if (text === null) return res.status(404).json({ error: 'Document not found' })
  await prisma.writingFeedback.deleteMany({ where: { key: key.data } })
  res.json(view(null, text))
})
