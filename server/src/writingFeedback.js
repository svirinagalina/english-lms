import { z } from 'zod'
import { structured } from './llm.js'

// The AI's check of a Writing document, for the teacher only: every text the
// learner wrote in it, marked in place — grammar, vocabulary, spelling, and
// phrases that could be more academic. Nothing else: no exam, no score, no
// advice on content (Galina, 2026-12-02: «надо ии проверку по всем текстам на
// более академическую формулировку + орфографию неправильное употребление
// словаря и грамматики, остальное вообще все убери оттуда» — before that the
// panel scored one answer per tab for an exam she picked, and a Task 1
// report under a Task 2 essay got no marks at all).

// What the stored check was made by. A row made by another version (the old
// exam checks stored 'ielts1' / 'ielts2' / 'toefl' here) is not shown and is
// redone, even for the same text.
export const CHECK_VERSION = 'marks-2'

// Below this there is nothing to check; above it the request would be too long.
export const MIN_WORDS = 20
export const MAX_CHARS = 12000

const IMAGE_CHAR = '￼'
export const countWords = (text) => (String(text ?? '').match(/[A-Za-zА-Яа-яЁё0-9’'-]+/g) ?? []).length

// What is checked: the learner's own text — what stands plus what the teacher
// struck, without the teacher's suggested insertions — so the teacher's
// corrections never cost a new request. A document with hardly any text of
// the learner's (the teacher pasted an essay in, which arrives as her
// suggestion) is checked as it reads instead.
export function answerText(runs) {
  const pick = (kinds) => (runs ?? []).filter((r) => kinds.includes(r.kind)).map((r) => r.text).join('').replaceAll(IMAGE_CHAR, '').trim()
  const own = pick(['base', 'del'])
  return countWords(own) >= MIN_WORDS ? own : pick(['base', 'ins'])
}

const SYSTEM =
  'You check the English writing of a Russian-speaking learner for their teacher. The teacher sees each item you return underlined in ' +
  'the text itself, with the fix on hover, and nothing else. ' +
  'The document may hold task statements, the teacher\'s notes and SEVERAL texts the learner wrote — for example an IELTS Task 1 report ' +
  'on a chart and a Task 2 essay, a letter, answers to exercises. Check EVERY text the learner wrote, each one from its first sentence to ' +
  'its last, with the same care for the last text as for the first; leave out only task statements and the teacher\'s notes. ' +
  'Each item points at an exact spot: `quote` is the SHORTEST fragment that has to change, copied character for character from the ' +
  'document (same spelling, case and punctuation; for a missing word, quote the word or words around the gap); `context` is that quote ' +
  'with two to four words around it, also copied exactly, so the spot can be found when the quote occurs more than once; `fix` is what ' +
  'replaces `quote` — only that fragment, so that putting `fix` in place of `quote` gives the corrected sentence; `why`: in Russian, a ' +
  'few words (up to 8). ' +
  '`mistakes`: go through every text sentence by sentence and list EVERY real mistake, in the order they occur in the document (up to ' +
  '60). `kind` is one of: "grammar" — tense, agreement, articles, prepositions, plurals, word order, verb forms, passive, relative ' +
  'clauses; "vocabulary" — a wrong word, a wrong word form, a wrong collocation or idiom ("do a mistake" → "make a mistake", "in the ' +
  'same time" → "at the same time", "strong rain" → "heavy rain", "on my opinion" → "in my opinion", "a happening" → "an incident"); ' +
  '"spelling" — a misspelt word (British and American spellings are both correct). Only what is wrong: not punctuation, not a matter ' +
  'of taste; a fix must change something. ' +
  '`academic`: every phrase that is correct but not academic enough — conversational, personal, vague or too simple — rewritten in the ' +
  'formal academic register an examiner rewards, in every text, in order (up to 40): phrasal verbs and everyday words → precise formal ' +
  'ones (get → obtain, find out → discover, grow up → mature, a lot of → a considerable number of, kids → children, big → substantial, ' +
  'show → demonstrate), contractions → full forms, personal or emotional phrasing → impersonal and hedged ("I think" → "it could be ' +
  'argued that", "everybody knows" → "it is widely acknowledged", "people use a machete" → "a machete is used"), simple linking → ' +
  'academic linking ("Also," → "Furthermore,", "But" → "However,", "So" → "Consequently,"), nominalisation where it reads naturally. ' +
  'Keep the meaning; never return a fragment that is already in `mistakes` (its fix there should already be academic).'

const Spot = { quote: z.string(), context: z.string(), fix: z.string(), why: z.string() }
const MarksSchema = z.object({
  mistakes: z.array(z.object({ ...Spot, kind: z.string() })),
  academic: z.array(z.object(Spot)),
})

export const MISTAKE_KINDS = ['grammar', 'vocabulary', 'spelling']
const MAX_MISTAKES = 60
const MAX_ACADEMIC = 40

const squash = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()

// A mistake of a kind she did not ask for (punctuation) is dropped; a
// collocation or word choice is vocabulary.
function kindOf(value) {
  const kind = squash(value).toLowerCase()
  if (MISTAKE_KINDS.includes(kind)) return kind
  if (kind === 'collocation' || kind === 'idiom' || kind === 'word choice') return 'vocabulary'
  if (kind === 'punctuation') return null
  return 'grammar'
}

// A spot is kept only when its quote really is in the text (so it can be
// underlined there) and its fix changes something; its context only when it
// is in the text too and holds the quote. A spot already taken (the same
// quote in the same context) is dropped.
function realSpots(list, text, limit, taken, withKind) {
  const haystack = squash(text).toLowerCase()
  const out = []
  for (const m of list ?? []) {
    const kind = withKind ? kindOf(m.kind) : null
    if (withKind && !kind) continue
    const quote = squash(m.quote)
    const fix = squash(m.fix)
    if (!quote || quote === fix || !haystack.includes(quote.toLowerCase())) continue
    let context = squash(m.context)
    if (!context.toLowerCase().includes(quote.toLowerCase()) || !haystack.includes(context.toLowerCase())) context = ''
    const id = `${quote}\n${context}`.toLowerCase()
    if (taken.has(id)) continue
    taken.add(id)
    out.push({ quote, context, fix, why: squash(m.why), ...(withKind ? { kind } : {}) })
    if (out.length === limit) break
  }
  return out
}

export function shapeMarks(out, text) {
  const taken = new Set()
  const mistakes = realSpots(out?.mistakes, text, MAX_MISTAKES, taken, true)
  const academic = realSpots(out?.academic, text, MAX_ACADEMIC, taken, false)
  return { version: CHECK_VERSION, words: countWords(text), mistakes, academic }
}

// The answer is long (every mark has its own fix), so one try may take most
// of a minute and a half; the page (and a proxy cutting at 100 s) must not be
// kept waiting longer than that.
const TRY_MS = 90_000

export async function checkWriting(text) {
  const ask = () => structured({
    name: 'writing_marks',
    schema: MarksSchema,
    maxTokens: 12000, // several texts in one document can carry many marks
    temperature: 0, // the same text should get the same marks
    timeout: TRY_MS,
    system: SYSTEM,
    user: `The document has about ${countWords(text)} words.\n\n${text}`,
  })
  // A reply that does not match the schema comes back as null now and then:
  // one more try, when the first was quick enough to leave time for it.
  const started = Date.now()
  let out = await ask()
  if (!out && Date.now() - started < 25_000) out = await ask()
  if (!out || !Array.isArray(out.mistakes)) return null
  return shapeMarks(out, text)
}
