import { z } from 'zod'
import { structured } from './llm.js'
import { RUBRIC as TOEFL_RUBRIC, lengthCap, rawToBand } from './toeflScoring.js'

// The AI's instant feedback on a Writing document, for the teacher only
// (Galina, 2026-11-28: «окно с фидбеком от ИИ … что неправильно, что можно
// улучшить … IELTS writing task 1 / 2 или TOEFL, в тоафл только академик
// дискашн»). The rubric wording is our own summary of the public band
// descriptors; the TOEFL one is the course's own (toeflScoring.js).

export const WRITING_TASKS = ['ielts1', 'ielts2', 'toefl']

// Below this there is nothing to judge; above it the document is more than
// one answer (each essay can go in a tab of its own).
export const MIN_WORDS = 20
export const MAX_CHARS = 12000

const IMAGE_CHAR = '￼'
export const countWords = (text) => (String(text ?? '').match(/[A-Za-zА-Яа-яЁё0-9’'-]+/g) ?? []).length

// What is judged: the learner's own text — what stands plus what the teacher
// struck, without the teacher's suggested insertions — so the teacher's
// corrections never change the score and never cost a new request. A
// document with hardly any text of the learner's (the teacher pasted an essay
// in, which arrives as her suggestion) is judged as it reads instead.
export function answerText(runs) {
  const pick = (kinds) => (runs ?? []).filter((r) => kinds.includes(r.kind)).map((r) => r.text).join('').replaceAll(IMAGE_CHAR, '').trim()
  const own = pick(['base', 'del'])
  return countWords(own) >= MIN_WORDS ? own : pick(['base', 'ins'])
}

const IELTS_CRITERIA = {
  ielts1: [['Task Achievement', 'TA'], ['Coherence and Cohesion', 'CC'], ['Lexical Resource', 'LR'], ['Grammatical Range and Accuracy', 'GRA']],
  ielts2: [['Task Response', 'TR'], ['Coherence and Cohesion', 'CC'], ['Lexical Resource', 'LR'], ['Grammatical Range and Accuracy', 'GRA']],
}

const IELTS_BANDS =
  'Each criterion gets a whole band from 0 to 9: 9 = fully meets it, only rare slips; 8 = very good, occasional errors; 7 = good control ' +
  'with some errors that never confuse; 6 = adequate, a mix of simple and complex forms, errors rarely impede meaning; 5 = limited, ' +
  'frequent errors, repetitive; 4 = minimal, errors often obscure meaning; 3 and below = hardly any control or barely related to the task.'

const RUBRIC = {
  ielts1:
    'Exam: IELTS Writing Task 1 (about 20 minutes, at least 150 words). Academic: a report on a graph, chart, table, map or process — a clear ' +
    'overview of the main trends or stages is essential, key features are selected and compared with figures, no personal opinion. General ' +
    'Training: a letter that covers all three bullet points of the task with the right purpose and tone. Decide which one it is from the text. ' +
    'You cannot see the picture: never invent data; judge whether figures are reported and compared sensibly, and if their accuracy needs ' +
    'checking against the picture, say so in `summary`. Fewer than 150 words limits Task Achievement. ' + IELTS_BANDS +
    ' `criteria`: exactly four, in this order: Task Achievement, Coherence and Cohesion, Lexical Resource, Grammatical Range and Accuracy, each ' +
    'with a one-sentence `comment` in Russian. `score`: their average.',
  ielts2:
    'Exam: IELTS Writing Task 2 (about 40 minutes, at least 250 words): an essay that answers every part of the question, keeps a clear position ' +
    'throughout, extends and supports its main ideas, and reaches a conclusion. Fewer than 250 words limits Task Response; memorised or ' +
    'off-topic text scores low. ' + IELTS_BANDS +
    ' `criteria`: exactly four, in this order: Task Response, Coherence and Cohesion, Lexical Resource, Grammatical Range and Accuracy, each ' +
    'with a one-sentence `comment` in Russian. `score`: their average.',
  toefl:
    `Exam: TOEFL iBT Writing — ${TOEFL_RUBRIC.discussion} \`score\` is from 0 to 5 in steps of 0.5. The TOEFL score is holistic: ` +
    '`criteria` must be an empty list.',
}

const SYSTEM =
  'You are an experienced examiner giving a teacher instant feedback on a practice answer of a Russian-speaking learner of English. ' +
  'Only the teacher reads this. The document may start with the task statement (for TOEFL: the professor\'s question and the classmates\' ' +
  'posts) or contain the teacher\'s notes: find the learner\'s own answer and judge only it; with no task statement, infer the topic from ' +
  'the answer. ' +
  '`mistakes`: the real errors — grammar, word choice, collocation, articles, prepositions, spelling, punctuation that changes meaning — up ' +
  'to 15 (the most important first if there are more), in the order they occur. `quote` is copied character for character from the ' +
  'learner\'s text: the wrong words plus a few around them, so it can be found (never more than one sentence). `fix` is the same ' +
  'fragment corrected. `why`: why, in Russian, in a few words (up to 8). ' +
  'A fix must change something; a matter of taste is not a mistake. ' +
  '`improve`: 3–5 concrete points in Russian about what would raise the score most (task coverage, structure and paragraphing, ' +
  'development and examples, linking, range of vocabulary and grammar); `example` is a short better English version or model sentence ' +
  'for that point, or an empty string. ' +
  '`summary`: 1–2 sentences in Russian with the verdict and the main thing to work on. ' +
  'Be fair and calibrated, as a real examiner: do not inflate.'

const FeedbackSchema = z.object({
  score: z.number(),
  criteria: z.array(z.object({ name: z.string(), score: z.number(), comment: z.string() })),
  summary: z.string(),
  mistakes: z.array(z.object({ quote: z.string(), fix: z.string(), why: z.string() })),
  improve: z.array(z.object({ point: z.string(), example: z.string() })),
})

const squash = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n))

// A mistake is kept only when its quote really is in the text (so the panel
// can find it there) and its fix changes something.
function realMistakes(list, text) {
  const haystack = squash(text).toLowerCase()
  const seen = new Set()
  const out = []
  for (const m of list ?? []) {
    const quote = squash(m.quote)
    const fix = squash(m.fix)
    if (!quote || !fix || quote.toLowerCase() === fix.toLowerCase()) continue
    if (!haystack.includes(quote.toLowerCase()) || seen.has(quote.toLowerCase())) continue
    seen.add(quote.toLowerCase())
    out.push({ quote, fix, why: squash(m.why) })
    if (out.length === 15) break
  }
  return out
}

// The model's answer turned into the exam's own scale: IELTS whole bands per
// criterion and an overall band rounded to the nearest half (6.25 → 6.5,
// 6.75 → 7, as IELTS rounds); TOEFL 0–5 in halves (capped for a very short
// answer, as in the course) and the 1–6 band.
export function shapeFeedback(task, out, text) {
  const words = countWords(text)
  const common = {
    task,
    words,
    summary: squash(out.summary),
    mistakes: realMistakes(out.mistakes, text),
    improve: (out.improve ?? []).map((i) => ({ point: squash(i.point), example: squash(i.example) })).filter((i) => i.point).slice(0, 6),
  }
  if (task === 'toefl') {
    const score = clamp(Math.round((Number(out.score) || 0) * 2) / 2, 0, lengthCap('discussion', text))
    return { ...common, score, band: rawToBand(score), criteria: [] }
  }
  const names = IELTS_CRITERIA[task]
  const given = Array.isArray(out.criteria) && out.criteria.length === names.length
  const criteria = given
    ? names.map(([name, short], i) => ({ name, short, score: clamp(Math.round(Number(out.criteria[i].score) || 0), 0, 9), comment: squash(out.criteria[i].comment) }))
    : []
  const mean = criteria.length ? criteria.reduce((n, c) => n + c.score, 0) / criteria.length : Number(out.score) || 0
  return { ...common, score: clamp(Math.round(mean * 2) / 2, 0, 9), criteria }
}

// The answer is long, so one try may take up to a minute; the page (and
// Cloudflare, at 100 s) must not be kept waiting much longer than that.
const TRY_MS = 60_000

export async function analyseWriting({ task, text }) {
  const rubric = RUBRIC[task]
  if (!rubric) throw new Error(`No rubric for ${task}`)
  const ask = () => structured({
    name: 'writing_feedback',
    schema: FeedbackSchema,
    maxTokens: 8000,
    temperature: 0, // the same text should get the same score
    timeout: TRY_MS,
    system: `${SYSTEM}\n\n${rubric}`,
    user: `The document has about ${countWords(text)} words.\n\n${text}`,
  })
  // A reply that does not match the schema comes back as null now and then:
  // one more try, when the first was quick enough to leave time for it.
  const started = Date.now()
  let out = await ask()
  if (!out && Date.now() - started < 25_000) out = await ask()
  if (!out || typeof out.score !== 'number') return null
  return shapeFeedback(task, out, text)
}
