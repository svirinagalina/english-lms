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
  'Only the teacher reads this. The document may hold task statements (for TOEFL: the professor\'s question and the classmates\' ' +
  'posts), the teacher\'s notes and MORE THAN ONE text the learner wrote — for example an IELTS Task 1 report on a chart and a Task 2 ' +
  'essay one after the other. `score`, `criteria`, `improve` and `summary` judge the learner\'s answer for the exam below (when several ' +
  'texts fit it, the longest; when none clearly does, the learner\'s main text); with no task statement, infer the topic from the answer. ' +
  '`mistakes` and `academic` are different: they cover EVERY text the learner wrote in the document, each answer from its first sentence ' +
  'to its last, whatever exam it is for — never the task statements or the teacher\'s notes. ' +
  'The teacher sees `mistakes` and `academic` underlined in the text itself, with the fix on hover, so each one must point at an exact ' +
  'spot: `quote` is the SHORTEST fragment that has to change, copied character for character from the learner\'s text (same spelling, ' +
  'case and punctuation; for a missing word, quote the word or words around the gap); `context` is that quote with two to four words ' +
  'around it, also copied exactly, so the spot can be found when the quote occurs more than once; `fix` is what replaces `quote` — ' +
  'only that fragment, so that putting `fix` in place of `quote` gives the corrected sentence; `why`: in Russian, a few words (up to 8). ' +
  '`mistakes`: go through every text of the learner sentence by sentence and list EVERY problem with grammar and vocabulary, in the ' +
  'order they occur in the document (up to 60). `level` "error" — it is wrong: grammar (tense, agreement, articles, prepositions, plurals, word order, verb forms), ' +
  'vocabulary (wrong word or word form), collocation (wrong collocations and idioms: "do a mistake" → "make a mistake", "in the same ' +
  'time" → "at the same time", "strong rain" → "heavy rain", "on my opinion" → "in my opinion"), spelling, punctuation. `level` ' +
  '"better" — not wrong, but a weak choice that an examiner notices: imprecise, repetitive or too simple words, unnatural collocations ' +
  'and idioms, with a precise, natural alternative. `kind`: one of grammar, vocabulary, collocation, spelling, punctuation. A matter of ' +
  'taste is not a mistake; a fix must change something. ' +
  '`academic`: the same text rewritten towards the most formal academic register an examiner rewards — every phrase that is correct ' +
  'but conversational, personal or vague, in every text of the learner (up to 30, in order): phrasal verbs and everyday words → precise formal ones (get → obtain, ' +
  'find out → discover, a lot of → a considerable number of, kids → children, big → substantial, show → demonstrate), contractions → ' +
  'full forms, emotional or chatty phrasing → impersonal and hedged ("I think" → "it could be argued that", "everybody knows" → "it is ' +
  'widely acknowledged"), simple linking → academic linking ("Also," → "Furthermore,", "But" → "However,", "So" → "Consequently,"), ' +
  'nominalisation where it reads naturally. Keep the meaning; never suggest a change for a fragment that is already in `mistakes` (its ' +
  'fix there should already be academic). ' +
  '`improve`: 3–5 points in Russian about content and structure only — task coverage, position, development of ideas and examples, ' +
  'paragraphing, coherence and linking across the text (not word-level corrections: those are underlined); `example` is a short ' +
  'better English version or model sentence for that point, or an empty string. ' +
  '`summary`: 1–2 sentences in Russian with the verdict and the main thing to work on. ' +
  'Be fair and calibrated, as a real examiner: do not inflate.'

const Spot = { quote: z.string(), context: z.string(), fix: z.string(), why: z.string() }
const FeedbackSchema = z.object({
  score: z.number(),
  criteria: z.array(z.object({ name: z.string(), score: z.number(), comment: z.string() })),
  summary: z.string(),
  mistakes: z.array(z.object({ ...Spot, kind: z.string(), level: z.string() })),
  academic: z.array(z.object(Spot)),
  improve: z.array(z.object({ point: z.string(), example: z.string() })),
})

export const MISTAKE_KINDS = ['grammar', 'vocabulary', 'collocation', 'spelling', 'punctuation']
// Room for two answers in one document (Galina, 2026-12-02: a Task 1 report
// under a Task 2 essay got no marks at all — «надо проверки ии во всех
// текстах документа»).
const MAX_MISTAKES = 60
const MAX_ACADEMIC = 30

const squash = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n))

// A spot is kept only when its quote really is in the text (so it can be
// underlined there) and its fix changes something; its context only when it
// is in the text too and holds the quote. A spot already taken (the same
// quote in the same context) is dropped.
function realSpots(list, text, limit, taken = new Set()) {
  const haystack = squash(text).toLowerCase()
  const out = []
  for (const m of list ?? []) {
    const quote = squash(m.quote)
    const fix = squash(m.fix)
    if (!quote || quote === fix || !haystack.includes(quote.toLowerCase())) continue
    let context = squash(m.context)
    if (!context.toLowerCase().includes(quote.toLowerCase()) || !haystack.includes(context.toLowerCase())) context = ''
    const id = `${quote}\n${context}`.toLowerCase()
    if (taken.has(id)) continue
    taken.add(id)
    out.push({ quote, context, fix, why: squash(m.why), ...extra(m) })
    if (out.length === limit) break
  }
  return out
}
const extra = (m) => (m.kind === undefined && m.level === undefined
  ? {}
  : { kind: MISTAKE_KINDS.includes(squash(m.kind).toLowerCase()) ? squash(m.kind).toLowerCase() : 'grammar', level: squash(m.level).toLowerCase() === 'better' ? 'better' : 'error' })

// The model's answer turned into the exam's own scale: IELTS whole bands per
// criterion and an overall band rounded to the nearest half (6.25 → 6.5,
// 6.75 → 7, as IELTS rounds); TOEFL 0–5 in halves (capped for a very short
// answer, as in the course) and the 1–6 band.
function spots(out, text) {
  const taken = new Set()
  const mistakes = realSpots(out.mistakes, text, MAX_MISTAKES, taken)
  const academic = realSpots((out.academic ?? []).map(({ kind, level, ...a }) => a), text, MAX_ACADEMIC, taken)
  return { mistakes, academic }
}

export function shapeFeedback(task, out, text) {
  const words = countWords(text)
  const common = {
    task,
    words,
    summary: squash(out.summary),
    ...spots(out, text),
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

// The answer is long (every mark in the text has its own fix), so one try may
// take most of a minute and a half; the page (and a proxy cutting at 100 s)
// must not be kept waiting longer than that.
const TRY_MS = 90_000

export async function analyseWriting({ task, text }) {
  const rubric = RUBRIC[task]
  if (!rubric) throw new Error(`No rubric for ${task}`)
  const ask = () => structured({
    name: 'writing_feedback',
    schema: FeedbackSchema,
    maxTokens: 12000, // two answers in one document can carry twice the marks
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
