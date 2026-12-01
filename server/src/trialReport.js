import { z } from 'zod'
import { prisma } from './db.js'
import { assistantEnabled } from './assistant.js'
import { structured } from './llm.js'
import { TEST_ITEMS, LEVELS, estimateLevel } from './placementTest.js'
import { topicLabel } from './errorAnalysis.js'
import { notify } from './push.js'

// Builds the student's level report from the marked placement test, the
// teacher's assessment and comments, the mistake notebook and practice
// stats. With the AI key the prose is written by Claude; without it, from
// templates. The report is in Russian — it goes to the student.

const LEVEL_TEXT = {
  A1: { name: 'Beginner / Elementary', can: 'строить простые фразы в настоящем и прошедшем времени, рассказать о себе и о повседневных делах' },
  A2: { name: 'Pre-Intermediate', can: 'уверенно пользоваться основными временами, говорить о планах, опыте и обязанностях, задавать вопросы' },
  B1: { name: 'Intermediate', can: 'связно рассказывать о событиях в разных временах, использовать условные предложения, герундий и фразовые глаголы' },
  B2: { name: 'Upper-Intermediate', can: 'свободно выражать мысли, используя сложные времена, модальные конструкции в прошедшем и условные предложения третьего типа' }
}

const AiSchema = z.object({
  summary: z.string(),
  strengths: z.array(z.string()).max(5),
  focus: z.array(z.object({ topic: z.string(), why: z.string(), example: z.string() })).max(6),
  recommendations: z.array(z.string()).max(6),
  plan: z.array(z.string()).max(6)
})

function gather(report, answers) {
  const wrong = TEST_ITEMS.filter((i) => answers[i.n] === 'no')
  const partly = TEST_ITEMS.filter((i) => answers[i.n] === 'partly')
  const right = TEST_ITEMS.filter((i) => answers[i.n] === 'ok')
  // Topics needing attention, weighted: wrong counts twice, partly once.
  const weight = new Map()
  const example = new Map()
  for (const i of wrong) { weight.set(i.topic, (weight.get(i.topic) ?? 0) + 2); example.set(i.topic, i) }
  for (const i of partly) { weight.set(i.topic, (weight.get(i.topic) ?? 0) + 1); if (!example.has(i.topic)) example.set(i.topic, i) }
  const focus = [...weight.entries()].sort((a, b) => b[1] - a[1]).map(([topic]) => ({ topic, item: example.get(topic) }))
  return { wrong, partly, right, focus }
}

async function unitTitles(schoolId, positions) {
  if (!positions.length) return []
  const units = await prisma.unit.findMany({ where: { schoolId, position: { in: positions } }, select: { position: true, title: true }, orderBy: { position: 'asc' } })
  return units.map((u) => u.title)
}

export async function buildTrialReport(reportId) {
  const report = await prisma.trialReport.findUnique({ where: { id: reportId }, include: { classroom: { select: { schoolId: true, student: { select: { id: true, name: true } }, teacher: { select: { name: true } } } } } })
  if (!report) return null
  const answers = report.answers ?? {}
  const estimate = estimateLevel(answers)
  const { wrong, partly, right, focus } = gather(report, answers)
  const level = report.teacherLevel || (estimate.plus ? `${estimate.estimated}+` : estimate.estimated)
  const base = level.replace('+', '')

  const mistakes = await prisma.lessonMistake.findMany({ where: { studentId: report.studentId }, orderBy: { createdAt: 'desc' }, take: 30 })
  const mistakeTopics = [...new Set(mistakes.flatMap((m) => m.topics.map(topicLabel)))].slice(0, 6)

  const unitPositions = [...new Set(focus.slice(0, 5).flatMap((f) => f.item.units))]
  const units = await unitTitles(report.classroom.schoolId, unitPositions)

  let generated = null
  if (assistantEnabled()) {
    try {
      const material = [
        `Student: ${report.classroom.student?.name ?? 'student'}. Teacher's level assessment: ${report.teacherLevel ?? 'not given'}; test estimate: ${estimate.estimated}${estimate.plus ? '+' : ''} (A1 ${estimate.rates.A1 ?? '-'}%, A2 ${estimate.rates.A2 ?? '-'}%, B1 ${estimate.rates.B1 ?? '-'}%, B2 ${estimate.rates.B2 ?? '-'}%).`,
        `Teacher's comments: ${report.comments || '—'}`,
        `Grammar topics the teacher chose to work on first (put them first in focus, in this order): ${report.focusTopics?.length ? report.focusTopics.join('; ') : '—'}`,
        '', 'CORRECT:', ...right.map((i) => `${i.n}. ${i.ru} → ${i.en} [${i.topic}, ${i.level}]`),
        '', 'PARTLY CORRECT:', ...partly.map((i) => `${i.n}. ${i.ru} → ${i.en} [${i.topic}, ${i.level}]`),
        '', 'WRONG:', ...wrong.map((i) => `${i.n}. ${i.ru} → ${i.en} [${i.topic}, ${i.level}]`),
        '', 'MISTAKES NOTED IN LESSONS (said → correct):', ...mistakes.slice(0, 15).map((m) => `${m.said} → ${m.correct}`),
        '', 'TEXTBOOK CHAPTERS THAT COVER THE WEAK TOPICS:', ...units
      ].join('\n')
      const ai = await structured({
        name: 'trial_report',
        schema: AiSchema,
        maxTokens: 4000,
        system:
          'You write a level report for an adult Russian-speaking learner of English after a trial lesson at Advent Academy (a private English school, warm and professional tone, no bureaucratic language). ' +
          'Write in Russian; keep grammar terms in English (Present Perfect, Second Conditional…). Address the student as «вы». Be specific: name the exact points, quote the test sentences as examples. ' +
          'Return: summary (3–4 sentences: the level, what it means in practice, the overall impression); strengths (2–4 things the student already does well, from the correct answers and the teacher\'s comments); ' +
          'focus (up to 6 grammar points that need attention — the topics the teacher chose come first, then those from the test — each with why it matters and one example sentence in English with the correct form, from the test when there is one); ' +
          'recommendations (3–5 practical pieces of advice: what to practise and how, which textbook chapters, habits — concrete, no platitudes); plan (3–5 steps for the first month of lessons). ' +
          'Never mention that the report was generated automatically.',
        user: material
      })
      if (ai) generated = { ...ai, withAi: true }
    } catch (error) {
      console.error('Trial report AI step failed:', error.message)
    }
  }

  if (!generated) {
    const info = LEVEL_TEXT[base] ?? LEVEL_TEXT.A1
    const next = LEVELS[Math.min(LEVELS.indexOf(base) + 1, LEVELS.length - 1)]
    generated = {
      withAi: false,
      summary: `По итогам пробного урока ваш уровень — примерно ${level} (${info.name}). На этом уровне вы уже можете ${info.can}. ` +
        (right.length ? `В тесте вы верно перевели ${right.length} из ${estimate.answered} предложений` : 'Тест ещё не размечен') +
        (report.comments ? `. Комментарий преподавателя: ${report.comments}` : '.'),
      strengths: right.slice(0, 4).map((i) => `${i.topic} — «${i.en}»`),
      focus: [...(report.focusTopics ?? []).map((topic) => ({
        topic,
        why: 'Преподаватель выделил эту тему как приоритетную по итогам урока.',
        example: ''
      })), ...focus.map((f) => ({
        topic: f.topic,
        why: `В тесте это предложение вызвало трудность (уровень ${f.item.level}).`,
        example: `${f.item.ru} → ${f.item.en}`
      }))].slice(0, 6),
      recommendations: [
        ...(units.length ? [`Пройти главы учебника: ${units.slice(0, 4).join('; ')}.`] : []),
        ...(mistakeTopics.length ? [`Повторить темы из тетради ошибок: ${mistakeTopics.join(', ')}.`] : []),
        'Каждый день 10–15 минут практики на платформе: раздел Practice подбирает упражнения под ваши ошибки.',
        'Сохранять новые слова в «From my board» прямо с доски и повторять их карточками.',
        `Цель на ближайшие месяцы — уверенный ${next}.`
      ],
      plan: [
        'Урок 1–2: закрепляем то, что уже получается, и разбираем первые темы из списка выше.',
        'Урок 3–4: разговорная практика на пройденных конструкциях, тетрадь ошибок.',
        'После 8 уроков — короткий повторный тест, чтобы увидеть прогресс.'
      ]
    }
  }

  const data = {
    level,
    estimate,
    focusTopics: [...new Set([...(report.focusTopics ?? []), ...focus.map((f) => f.topic)])].slice(0, 6),
    mistakeTopics,
    units,
    counts: { right: right.length, partly: partly.length, wrong: wrong.length, answered: estimate.answered, total: estimate.total },
    ...generated
  }
  return prisma.trialReport.update({ where: { id: reportId }, data: { generated: data } })
}

// A trial call is over: draft the report when the teacher has marked the test
// (or given a level) and remind them to publish it, because nothing reaches
// the student until then. With no marks there is nothing to draft, so the
// reminder says to fill them in.
export async function trialCallEnded(callId) {
  if (!callId) return
  // callId is not @unique (it never was), so findUnique on it throws — and
  // did on every trial end from 2026-10-06 to 2026-12-01. One report per
  // call is created (trialCalls.js); the newest wins if there were ever more.
  const report = await prisma.trialReport.findFirst({
    where: { callId },
    orderBy: { createdAt: 'desc' },
    include: { classroom: { select: { student: { select: { name: true } } } } }
  })
  if (!report || report.publishedAt) return
  // Ending can be reported by more than one path: remind only once.
  try { await prisma.pushSent.create({ data: { key: `trial-ended:${report.id}` } }) } catch { return }
  const marked = Object.keys(report.answers ?? {}).length > 0 || Boolean(report.teacherLevel) || report.focusTopics?.length > 0
  if (marked && !report.generated) await buildTrialReport(report.id)
  const name = report.classroom?.student?.name ?? 'the student'
  await notify([report.teacherId], {
    title: 'Send the trial lesson report',
    body: marked ? `${name}'s report is drafted — check it and press Send.` : `Choose ${name}'s level and press Send: they get the report, plan and prices.`,
    url: `/classroom/${report.classroomId}?trial=1`
  })
}
