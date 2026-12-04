import { Router } from 'express'
import { prisma } from '../db.js'
import { studentScope } from '../partnerScope.js'
import { requireAuth, requireRole, isAdmin } from '../auth.js'
import { topicLabel } from '../errorAnalysis.js'

export const statsRouter = Router()

statsRouter.use(requireAuth)

const RECENT_DAYS = 30

// Which students a teacher may look at: all of the school for the owner, only
// linked students for a teacher.
async function visibleStudentIds(user) {
  if (isAdmin(user)) {
    const students = await prisma.user.findMany({
      // The partner: only the students who came from his site.
      where: { schoolId: user.schoolId, role: 'STUDENT', ...(await studentScope(user)) },
      select: { id: true }
    })
    return students.map((s) => s.id)
  }
  const links = await prisma.teacherStudent.findMany({
    where: { teacherId: user.id },
    select: { studentId: true }
  })
  return links.map((l) => l.studentId)
}

// Turns raw attempts into the picture a teacher needs: accuracy, the topics
// that keep going wrong, and which chapters drill those topics.
async function analyse(attempts, schoolId) {
  const total = attempts.length
  const correct = attempts.filter((a) => a.correct).length
  const since = new Date(Date.now() - RECENT_DAYS * 86400000)

  const topicErrors = new Map()
  for (const attempt of attempts) {
    if (attempt.correct) continue
    const recent = attempt.createdAt >= since
    for (const topic of attempt.errorTopics) {
      const entry = topicErrors.get(topic) ?? { topic, count: 0, recent: 0 }
      entry.count++
      if (recent) entry.recent++
      topicErrors.set(topic, entry)
    }
  }

  // How often a topic *could* have gone wrong, so a topic met 40 times with 4
  // slips is not ranked above one met 5 times with 4 slips.
  const topicExposure = new Map()
  for (const attempt of attempts) {
    for (const tag of attempt.exercise.tags) {
      topicExposure.set(tag, (topicExposure.get(tag) ?? 0) + 1)
    }
  }

  const weakTopics = [...topicErrors.values()]
    .filter((entry) => entry.topic !== 'vocabulary')
    .map((entry) => {
      const exposure = topicExposure.get(entry.topic) ?? entry.count
      return {
        ...entry,
        label: topicLabel(entry.topic),
        errorRate: Math.round((entry.count / Math.max(exposure, entry.count)) * 100),
        exposure
      }
    })
    // Recent mistakes weigh more: a topic fixed last month should drop away.
    .sort((a, b) => b.recent * 2 + b.count - (a.recent * 2 + a.count))
    .slice(0, 5)

  // Chapters whose exercises carry the weak topics, for "what to revisit".
  const suggestions = []
  if (weakTopics.length) {
    const units = await prisma.unit.findMany({
      where: { schoolId },
      select: {
        id: true,
        title: true,
        exercises: { select: { tags: true } }
      },
      orderBy: { position: 'asc' }
    })

    for (const weak of weakTopics.slice(0, 3)) {
      const covering = units
        .map((unit) => ({
          id: unit.id,
          title: unit.title,
          hits: unit.exercises.filter((e) => e.tags.includes(weak.topic)).length
        }))
        .filter((unit) => unit.hits >= 5)
        .sort((a, b) => b.hits - a.hits)
        .slice(0, 2)

      if (covering.length) {
        suggestions.push({
          topic: weak.topic,
          label: weak.label,
          units: covering.map(({ id, title, hits }) => ({ id, title, exercises: hits }))
        })
      }
    }
  }

  const recentMistakes = attempts
    .filter((a) => !a.correct)
    .slice(0, 8)
    .map((a) => ({
      prompt: a.exercise.prompt,
      expected: a.exercise.answers[0],
      answer: a.answer,
      topics: a.errorTopics.map(topicLabel),
      at: a.createdAt
    }))

  const lastActive = attempts[0]?.createdAt ?? null

  return {
    total,
    correct,
    accuracy: total ? Math.round((correct / total) * 100) : null,
    recentTotal: attempts.filter((a) => a.createdAt >= since).length,
    lastActive,
    weakTopics,
    suggestions,
    recentMistakes
  }
}

const ATTEMPT_INCLUDE = {
  exercise: { select: { prompt: true, answers: true, tags: true, unitId: true } }
}

statsRouter.get('/students', requireRole('OWNER', 'PARTNER', 'TEACHER'), async (req, res) => {
  const ids = await visibleStudentIds(req.user)

  const students = await prisma.user.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true, email: true },
    orderBy: { name: 'asc' }
  })

  const rows = []
  for (const student of students) {
    const attempts = await prisma.attempt.findMany({
      where: { studentId: student.id },
      include: ATTEMPT_INCLUDE,
      orderBy: { createdAt: 'desc' }
    })
    const summary = await analyse(attempts, req.user.schoolId)
    rows.push({
      id: student.id,
      name: student.name,
      email: student.email,
      total: summary.total,
      accuracy: summary.accuracy,
      recentTotal: summary.recentTotal,
      lastActive: summary.lastActive,
      weakTopics: summary.weakTopics.slice(0, 3).map((t) => t.label)
    })
  }

  res.json({ students: rows })
})

statsRouter.get('/students/:id', requireRole('OWNER', 'PARTNER', 'TEACHER'), async (req, res) => {
  const ids = await visibleStudentIds(req.user)
  if (!ids.includes(req.params.id)) return res.status(404).json({ error: 'Student not found' })

  const student = await prisma.user.findUnique({
    where: { id: req.params.id },
    select: { id: true, name: true, email: true }
  })

  const attempts = await prisma.attempt.findMany({
    where: { studentId: student.id },
    include: ATTEMPT_INCLUDE,
    orderBy: { createdAt: 'desc' }
  })

  // Per-chapter accuracy.
  const units = await prisma.unit.findMany({
    where: { schoolId: req.user.schoolId },
    select: { id: true, title: true, _count: { select: { exercises: true } } },
    orderBy: { position: 'asc' }
  })

  const perUnit = new Map(units.map((u) => [u.id, { id: u.id, title: u.title, total: u._count.exercises, attempts: 0, correct: 0, solved: new Set() }]))
  for (const attempt of attempts) {
    const entry = perUnit.get(attempt.exercise.unitId)
    if (!entry) continue
    entry.attempts++
    if (attempt.correct) {
      entry.correct++
      entry.solved.add(attempt.exerciseId)
    }
  }

  const summary = await analyse(attempts, req.user.schoolId)

  res.json({
    student,
    ...summary,
    units: [...perUnit.values()]
      .filter((u) => u.attempts > 0)
      .map((u) => ({
        id: u.id,
        title: u.title,
        total: u.total,
        solved: u.solved.size,
        attempts: u.attempts,
        accuracy: Math.round((u.correct / u.attempts) * 100)
      }))
  })
})

// A student's own view of where they stand.
statsRouter.get('/me', async (req, res) => {
  const attempts = await prisma.attempt.findMany({
    where: { studentId: req.user.id },
    include: ATTEMPT_INCLUDE,
    orderBy: { createdAt: 'desc' }
  })
  const summary = await analyse(attempts, req.user.schoolId)
  res.json({
    total: summary.total,
    accuracy: summary.accuracy,
    weakTopics: summary.weakTopics.slice(0, 3),
    suggestions: summary.suggestions
  })
})

// --- The student's Progress page ---------------------------------------------
// Galina, 2026-12-04: students see their own progress, and teachers and admins
// open the very same page for their students («как видит студент»).
// `me` (or one's own id) is always allowed; anyone else's only for staff who
// can see that student.
const LEARNED_STREAK = 4 // a word reviewed right 4 times in a row: next review in 14+ days

async function progressFor(studentId, schoolId) {
  const since = new Date(Date.now() - RECENT_DAYS * 86400000)
  const now = new Date()
  const [student, attempts, units, sessions, reviews, savedWords, mistakes, toefl] = await Promise.all([
    prisma.user.findUnique({ where: { id: studentId }, select: { id: true, name: true, free: true } }),
    prisma.attempt.findMany({ where: { studentId }, include: ATTEMPT_INCLUDE, orderBy: { createdAt: 'desc' } }),
    prisma.unit.findMany({
      where: { schoolId },
      select: { id: true, title: true, _count: { select: { exercises: true } } },
      orderBy: { position: 'asc' }
    }),
    prisma.session.findMany({ where: { classroom: { studentId }, counted: true }, select: { startedAt: true, endedAt: true } }),
    prisma.cardReview.findMany({ where: { studentId }, select: { streak: true, dueAt: true } }),
    prisma.vocabCard.count({ where: { set: { ownerId: studentId } } }),
    prisma.lessonMistake.findMany({ where: { studentId }, select: { practicedCorrect: true } }),
    prisma.toeflResult.findMany({
      where: { userId: studentId },
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: { id: true, kind: true, title: true, correct: true, total: true, band: true, createdAt: true }
    })
  ])

  const perUnit = new Map(units.map((u) => [u.id, { id: u.id, title: u.title, total: u._count.exercises, attempts: 0, correct: 0, solved: new Set() }]))
  const solved = new Set()
  for (const attempt of attempts) {
    if (attempt.correct) solved.add(attempt.exerciseId)
    const entry = perUnit.get(attempt.exercise.unitId)
    if (!entry) continue
    entry.attempts++
    if (attempt.correct) {
      entry.correct++
      entry.solved.add(attempt.exerciseId)
    }
  }

  const accuracyOf = (list) => (list.length ? Math.round((list.filter((a) => a.correct).length / list.length) * 100) : null)
  const recent = attempts.filter((a) => a.createdAt >= since)
  const summary = await analyse(attempts, schoolId)
  const lastLesson = sessions.reduce((latest, s) => (!latest || s.startedAt > latest ? s.startedAt : latest), null)

  return {
    student,
    lessons: {
      held: sessions.length,
      minutes: sessions.reduce((sum, s) => sum + (s.endedAt ? Math.round((s.endedAt - s.startedAt) / 60000) : 0), 0),
      last: lastLesson
    },
    practice: {
      attempts: attempts.length,
      accuracy: summary.accuracy,
      // The last 30 days against everything before, to show the trend.
      accuracyRecent: accuracyOf(recent),
      accuracyBefore: accuracyOf(attempts.filter((a) => a.createdAt < since)),
      recentAttempts: recent.length,
      solved: solved.size,
      exercises: units.reduce((sum, u) => sum + u._count.exercises, 0),
      lastActive: summary.lastActive
    },
    units: [...perUnit.values()]
      .filter((u) => u.attempts > 0)
      .map((u) => ({
        id: u.id,
        title: u.title,
        total: u.total,
        solved: u.solved.size,
        attempts: u.attempts,
        accuracy: Math.round((u.correct / u.attempts) * 100)
      })),
    weakTopics: summary.weakTopics,
    suggestions: summary.suggestions,
    vocab: {
      saved: savedWords,
      studied: reviews.length,
      learned: reviews.filter((r) => r.streak >= LEARNED_STREAK).length,
      due: reviews.filter((r) => r.dueAt <= now).length
    },
    mistakes: {
      noted: mistakes.length,
      drilled: mistakes.filter((m) => m.practicedCorrect > 0).length
    },
    toefl
  }
}

statsRouter.get('/progress/:id', async (req, res) => {
  const self = req.params.id === 'me' || req.params.id === req.user.id
  if (!self) {
    if (req.user.role === 'STUDENT') return res.status(404).json({ error: 'Student not found' })
    const ids = await visibleStudentIds(req.user)
    if (!ids.includes(req.params.id)) return res.status(404).json({ error: 'Student not found' })
  }
  res.json(await progressFor(self ? req.user.id : req.params.id, req.user.schoolId))
})

// --- Activity heat map --------------------------------------------------------
// Per day, for the last `weeks` weeks: practice attempts, lessons, words
// saved, mistakes noted. The client draws the calendar.
async function activityFor(studentId, weeks = 26) {
  const since = new Date()
  since.setDate(since.getDate() - weeks * 7)
  since.setHours(0, 0, 0, 0)
  const [attempts, sessions, words, mistakes] = await Promise.all([
    prisma.attempt.findMany({ where: { studentId, createdAt: { gte: since } }, select: { createdAt: true, correct: true } }),
    prisma.session.findMany({ where: { classroom: { studentId }, counted: true, startedAt: { gte: since } }, select: { startedAt: true, endedAt: true } }),
    prisma.vocabCard.findMany({ where: { set: { ownerId: studentId }, createdAt: { gte: since } }, select: { createdAt: true } }),
    prisma.lessonMistake.findMany({ where: { studentId, createdAt: { gte: since } }, select: { createdAt: true } })
  ])
  const days = {}
  const day = (date) => {
    const d = new Date(date)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    return (days[key] ??= { attempts: 0, correct: 0, lessons: 0, minutes: 0, words: 0, mistakes: 0 })
  }
  for (const a of attempts) { const d = day(a.createdAt); d.attempts++; if (a.correct) d.correct++ }
  for (const s of sessions) { const d = day(s.startedAt); d.lessons++; if (s.endedAt) d.minutes += Math.round((s.endedAt - s.startedAt) / 60000) }
  for (const w of words) day(w.createdAt).words++
  for (const m of mistakes) day(m.createdAt).mistakes++
  // Streak: consecutive days with anything at all, ending today or yesterday.
  let streak = 0
  const cursor = new Date()
  cursor.setHours(0, 0, 0, 0)
  const keyOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  if (!days[keyOf(cursor)]) cursor.setDate(cursor.getDate() - 1)
  while (days[keyOf(cursor)]) { streak++; cursor.setDate(cursor.getDate() - 1) }
  return { since, days, streak, activeDays: Object.keys(days).length }
}

statsRouter.get('/activity/me', async (req, res) => {
  res.json(await activityFor(req.user.id))
})

statsRouter.get('/activity/:id', requireRole('OWNER', 'PARTNER', 'TEACHER'), async (req, res) => {
  const ids = await visibleStudentIds(req.user)
  if (!ids.includes(req.params.id)) return res.status(404).json({ error: 'Student not found' })
  res.json(await activityFor(req.params.id))
})
