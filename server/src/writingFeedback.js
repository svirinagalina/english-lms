import { z } from 'zod'
import { structured } from './llm.js'

// The AI's check of Writing, for the teacher only: the piece of the learner's
// text she selects with the mouse, marked in place — grammar, vocabulary
// (including words that do not exist and unnatural word choice), spelling,
// and phrases that could be more academic.
// History: 2026-12-02 every text of the tab, marks only («надо ии проверку по
// всем текстам на более академическую формулировку + орфографию неправильное
// употребление словаря и грамматики, остальное вообще все убери оттуда»);
// 2026-12-05 only what she selects, checked carefully: in «overnormal
// strenght for average individual» the AI had left «overnormal», a word
// that does not exist, and missed unnatural word choice.

// What the stored checks were made by. Rows made by another version (the
// whole-document 'marks-2', the old exam checks) are not shown; bump it
// whenever the prompt changes, so a piece already checked is checked anew.
export const CHECK_VERSION = 'piece-1'

// A piece is at least one word; above this the request would be too long.
export const MIN_WORDS = 1
export const MAX_CHARS = 12000
// Checks kept per document (each one a piece of it).
export const MAX_CHECKS = 30

const IMAGE_CHAR = '￼'
export const countWords = (text) => (String(text ?? '').match(/[A-Za-zА-Яа-яЁё0-9’'-]+/g) ?? []).length
export const squash = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()

// The learner's own text — what stands plus what the teacher struck, without
// the teacher's suggested insertions — so her corrections never make a piece
// look new. A document with hardly any text of the learner's (the teacher
// pasted an essay in, which arrives as her suggestion) is read as it stands.
export function answerText(runs) {
  const pick = (kinds) => (runs ?? []).filter((r) => kinds.includes(r.kind)).map((r) => r.text).join('').replaceAll(IMAGE_CHAR, '').trim()
  const own = pick(['base', 'del'])
  return countWords(own) >= 20 ? own : pick(['base', 'ins'])
}

const SYSTEM =
  'You are an experienced editor of academic English. A Russian-speaking learner wrote the FRAGMENT below; their teacher selected it ' +
  'for you to check. The teacher sees each item you return underlined in the fragment, with your fix on hover. Be thorough: the ' +
  'teacher relies on you to catch everything a careful native-speaking examiner would catch. ' +
  'First write `corrected`: the whole fragment as a careful native editor would correct it — every grammar, spelling and vocabulary ' +
  'error fixed, every word that does not exist in English and every unnatural word choice or collocation replaced with what a native ' +
  'writer would actually say; everything that is already correct and natural stays as it is, and so does the meaning. ' +
  'Then list in `mistakes` EVERY change you made in `corrected`, in the order they occur. Go through the fragment word by word and ask ' +
  'of every word and every combination of words: does this word exist in English? is it spelled right? would a native writer use this ' +
  'word here, with these neighbours? Look especially for: ' +
  '(1) words that do not exist, often made from Russian ("overnormal" from «сверхнормальный», "unpossible", "overcrowdness") — kind ' +
  '"vocabulary", the fix is the real word a native would choose ("overnormal strength" → "exceptional strength"), the why says that ' +
  'there is no such word; ' +
  '(2) wrong or unnatural word choice even when the grammar is fine: Russian calques, false friends (actual, sympathetic, accurate, ' +
  'fabric, magazine, intelligent), wrong collocations ("a wide array of efforts" → "a great deal of effort", "sharp changes in life" → ' +
  '"drastic changes", "do a mistake" → "make a mistake", "strong rain" → "heavy rain", "on my opinion" → "in my opinion"), a word of ' +
  'the wrong meaning or register — kind "vocabulary"; ' +
  '(3) articles, prepositions, countable and uncountable nouns (informations, advices, efforts), agreement, tenses, verb forms, word ' +
  'order, word forms — kind "grammar"; ' +
  '(4) misspelt words, words wrongly written apart or together ("every day life" → "everyday life", "can not" → "cannot") and spaces ' +
  'around a hyphen ("fast - growing" → "fast-growing") — kind "spelling" (British and American spellings are both correct). ' +
  'Do not list punctuation other than hyphens inside words, or matters of taste; every fix must change something. ' +
  '`academic` (after the mistakes): phrases that are correct but not academic enough — conversational, personal, vague or too simple — ' +
  'rewritten in the formal register an examiner rewards: phrasal verbs and everyday words → precise formal ones (get → obtain, find out ' +
  '→ discover, a lot of → a considerable number of, big → substantial), contractions → full forms, personal phrasing → impersonal and ' +
  'hedged ("I think" → "it could be argued that"), simple linking → academic linking ("Also," → "Furthermore,", "But" → "However,"), ' +
  'nominalisation where it reads naturally. Keep the meaning; never repeat a fragment that is already in `mistakes` (its fix there ' +
  'should already be academic). ' +
  'Every item points at an exact spot inside the FRAGMENT (never in the surrounding text, which is only there so you understand the ' +
  'fragment): `quote` is the SHORTEST piece that has to change, copied character for character from the fragment (same spelling, case ' +
  'and punctuation; for a missing word, quote the word or words around the gap); `context` is that quote with two to four words around ' +
  'it, also copied exactly; `fix` replaces `quote` only, so that putting `fix` in place of `quote` gives the corrected sentence; `why`: ' +
  'in Russian, a few words (up to 10) naming the problem.'

const Spot = { quote: z.string(), context: z.string(), fix: z.string(), why: z.string() }
const MarksSchema = z.object({
  corrected: z.string(),
  mistakes: z.array(z.object({ ...Spot, kind: z.string() })),
  academic: z.array(z.object(Spot)),
})

export const MISTAKE_KINDS = ['grammar', 'vocabulary', 'spelling']
const MAX_MISTAKES = 60
const MAX_ACADEMIC = 40

// A mistake of a kind she did not ask for (punctuation) is dropped; a
// collocation or word choice is vocabulary.
function kindOf(value) {
  const kind = squash(value).toLowerCase()
  if (MISTAKE_KINDS.includes(kind)) return kind
  if (/colloca|idiom|word|lexi|vocab/.test(kind)) return 'vocabulary'
  if (kind === 'punctuation') return null
  return 'grammar'
}

// A spot is kept only when its quote really is in the piece (so it can be
// underlined there) and its fix changes something; its context only when it
// is in the piece too and holds the quote. A spot already taken (the same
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

// ── The safety net: what the AI changed in `corrected` but forgot to list ──

const TOKEN = /[A-Za-z0-9’']+(?:-[A-Za-z0-9’']+)*|[^\sA-Za-z0-9’']/g
const tokensOf = (text) => [...text.matchAll(TOKEN)].map((m) => ({ t: m[0], start: m.index, end: m.index + m[0].length }))
const isWord = (t) => /[A-Za-z]/.test(t)
const FUNCTION_WORDS = new Set(('a an the of in on at to for with by from into onto about as than that which who whom whose this these those ' +
  'is are was were be been being am has have had do does did will would shall should can could may might must not no it its there ' +
  'their they he she we you i me him her us them his our your').split(' '))
const INFLECTIONS = new Set(['s', 'es', 'd', 'ed', 'ing', 'er', 'est', 'ly'])

// Damerau–Levenshtein (a swap of two neighbours counts as one edit).
function editDistance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
    }
  }
  return d[a.length][b.length]
}

// Which kind a change the AI did not explain most likely is.
function guessKind(from, to) {
  const a = from.filter(isWord).map((t) => t.toLowerCase())
  const b = to.filter(isWord).map((t) => t.toLowerCase())
  if (a.length === 1 && b.length === 1) {
    // efforts → effort, give → gives: another form of the same word.
    const [x, y] = a[0].length < b[0].length ? [a[0], b[0]] : [b[0], a[0]]
    if (x.length > 2 && y.startsWith(x) && INFLECTIONS.has(y.slice(x.length))) return 'grammar'
    if (x.length > 2 && editDistance(a[0], b[0]) <= 2) return 'spelling'
  }
  if (a.join('').replaceAll('-', '') === b.join('').replaceAll('-', '')) return 'spelling' // every day → everyday, fast - growing → fast-growing
  const changed = [...a.filter((w) => !b.includes(w)), ...b.filter((w) => !a.includes(w))]
  if (changed.length && changed.every((w) => FUNCTION_WORDS.has(w))) return 'grammar'
  return 'vocabulary'
}

// Where a spot sits in the piece (its context first), or null.
function rangeOf(piece, spot) {
  const lower = piece.toLowerCase()
  const quote = spot.quote.toLowerCase()
  const context = (spot.context ?? '').toLowerCase()
  if (context) {
    const c = lower.indexOf(context)
    const q = c >= 0 ? lower.indexOf(quote, c) : -1
    if (q >= 0 && q + quote.length <= c + context.length) return [q, q + quote.length]
  }
  const q = lower.indexOf(quote)
  return q >= 0 ? [q, q + quote.length] : null
}

// The changes between the piece and the AI's own corrected version that no
// listed mistake or rewrite covers — each one a mistake of its own, so a
// fix the AI made but did not list is still underlined.
export function missedChanges(piece, corrected, spots) {
  const fixed = squash(corrected)
  if (!fixed || fixed === piece || piece.length > 5000) return []
  const a = tokensOf(piece)
  const b = tokensOf(fixed)
  // Longest common subsequence of the tokens.
  const n = a.length
  const m = b.length
  const lcs = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1))
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) lcs[i][j] = a[i].t === b[j].t ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1])
  // A corrected version that is mostly a rewrite tells nothing word by word.
  if (lcs[0][0] < 0.4 * Math.max(n, m)) return []
  const hunks = []
  let i = 0
  let j = 0
  while (i < n || j < m) {
    if (i < n && j < m && a[i].t === b[j].t) { i++; j++; continue }
    const hunk = { i, j }
    while ((i < n || j < m) && !(i < n && j < m && a[i].t === b[j].t)) {
      if (j < m && (i === n || lcs[i][j + 1] >= lcs[i + 1][j])) j++
      else i++
    }
    hunks.push({ ...hunk, i2: i, j2: j })
  }
  const listed = spots.map((s) => ({ range: rangeOf(piece, s), fix: s.fix })).filter((s) => s.range)
  const covered = listed.map((s) => s.range)
  const out = []
  const emit = (i1, i2, j1, j2) => {
    if (i1 === i2 && j1 === j2) return
    // A word only added or only removed: show it with its neighbour.
    if (i1 === i2 || j1 === j2) {
      if (i2 < n && j2 < m && a[i2].t === b[j2].t) { i2++; j2++ } else if (i1 > 0 && j1 > 0 && a[i1 - 1].t === b[j1 - 1].t) { i1--; j1-- } else return
    }
    if (i2 - i1 > 6 || j2 - j1 > 6) return
    const from = a.slice(i1, i2)
    const to = b.slice(j1, j2)
    // Punctuation only (a comma added after "In my opinion"): not marked.
    const words = (tokens) => tokens.filter((t) => isWord(t.t)).map((t) => t.t).join(' ')
    if (words(from) === words(to)) return
    const start = from[0].start
    const end = from.at(-1).end
    if (covered.some(([s, e]) => start < e && end > s)) return
    const quote = piece.slice(start, end)
    const fix = to.length ? fixed.slice(to[0].start, to.at(-1).end) : ''
    if (!fix || quote === fix) return
    const before = piece.slice(0, start).split(' ').slice(-3).join(' ')
    const after = piece.slice(end).split(' ').slice(0, 3).join(' ')
    out.push({ quote, context: squash(`${before}${quote}${after}`), fix, why: '', kind: guessKind(from.map((t) => t.t), to.map((t) => t.t)) })
    covered.push([start, end])
  }
  const lower = (tokens) => tokens.map((t) => t.t.toLowerCase())
  for (const { i: i1, j: j1, i2, j2 } of hunks) {
    // A spot the AI did list inside this change is taken out of it, and the
    // rest of the change is still looked at: "overnormal strenght for" with
    // only "strenght" listed leaves "overnormal" and "for".
    const lo = i1 < i2 ? a[i1].start : -1
    const hi = i1 < i2 ? a[i2 - 1].end : -1
    const inside = listed.filter(({ range: [s, e] }) => s < hi && e > lo).sort((x, y) => x.range[0] - y.range[0])
    if (!inside.length) { emit(i1, i2, j1, j2); continue }
    let ci = i1
    let cj = j1
    let whole = true
    for (const { range: [s, e], fix } of inside) {
      let p = ci
      while (p < i2 && a[p].end <= s) p++
      let q = p
      while (q < i2 && a[q].start < e) q++
      const fixTokens = lower(tokensOf(fix))
      let k = -1
      if (a[p]?.start >= s && (q === i2 || a[q].start >= e)) {
        for (let at = cj; at + fixTokens.length <= j2 && k < 0; at++) {
          if (lower(b.slice(at, at + fixTokens.length)).join('\n') === fixTokens.join('\n')) k = at
        }
      }
      if (k < 0) { whole = false; break } // the listed spot reaches outside this change, or its fix is not where it should be
      emit(ci, p, cj, k)
      ci = q
      cj = k + fixTokens.length
    }
    if (whole) emit(ci, i2, cj, j2)
  }
  return out
}

const wordIndex = (text, word) => {
  const re = new RegExp(`(?<![A-Za-z'’])${word.replace(/[^A-Za-z'’-]/g, '')}(?![A-Za-z'’])`)
  return text.search(re)
}

// The marks of one piece: the AI's own spots, what it changed but did not
// list, and — when the AI ignored it — a word the spell-checker does not
// know and has exactly one suggestion for.
export function shapeMarks(out, piece, unknown = []) {
  const text = squash(piece)
  const taken = new Set()
  const mistakes = realSpots(out?.mistakes, text, MAX_MISTAKES, taken, true)
  const academic = realSpots(out?.academic, text, MAX_ACADEMIC, taken, false)
  for (const m of missedChanges(text, out?.corrected, [...mistakes, ...academic])) {
    if (mistakes.length >= MAX_MISTAKES) break
    mistakes.push(m)
  }
  for (const { word, suggest } of unknown) {
    if (mistakes.length >= MAX_MISTAKES || suggest?.length !== 1 || /^[A-Z]/.test(word)) continue
    const at = wordIndex(text, word)
    if (at < 0 || [...mistakes, ...academic].some((s) => { const r = rangeOf(text, s); return r && at < r[1] && at + word.length > r[0] })) continue
    mistakes.push({ quote: word, context: '', fix: suggest[0], why: 'Нет такого слова — опечатка', kind: 'spelling' })
  }
  // In the order of the text, as the teacher reads it.
  const order = (s) => rangeOf(text, s)?.[0] ?? Infinity
  mistakes.sort((x, y) => order(x) - order(y))
  return { mistakes, academic }
}

// Words the teacher's browser could not find in its dictionary, for the AI to
// look at first; only those really in the piece, with at most 3 suggestions.
export function unknownIn(piece, unknown) {
  const out = []
  for (const u of unknown ?? []) {
    const word = String(u?.word ?? '')
    if (!/^[A-Za-z][A-Za-z'’-]{0,39}$/.test(word) || wordIndex(piece, word) < 0 || out.some((o) => o.word === word)) continue
    const suggest = (Array.isArray(u.suggest) ? u.suggest : []).map(String).filter((s) => /^[A-Za-z][A-Za-z'’ -]{0,39}$/.test(s)).slice(0, 3)
    out.push({ word, suggest })
    if (out.length === 40) break
  }
  return out
}

// A few sentences on each side of the piece, so a piece cut from a longer
// text is understood the way the learner meant it.
export function surroundings(text, piece) {
  const whole = squash(text)
  const at = whole.indexOf(piece)
  if (at < 0) return { before: '', after: '' }
  // Cut at a space, never in the middle of a word.
  let before = whole.slice(Math.max(0, at - 400), at)
  if (at > 400) before = before.replace(/^\S*\s/, '')
  let after = whole.slice(at + piece.length, at + piece.length + 400)
  if (at + piece.length + 400 < whole.length) after = after.replace(/\s\S*$/, '')
  return { before: before.trim(), after: after.trim() }
}

// The answer for a long piece may take most of a minute and a half; the page
// (and a proxy cutting at 100 s) must not be kept waiting longer than that.
const TRY_MS = 90_000

export async function checkPiece(piece, { before = '', after = '', unknown = [] } = {}) {
  const text = squash(piece)
  const hints = unknown.length
    ? '\n\nThe spell-checker does not know these words of the fragment: ' +
      unknown.map((u) => (u.suggest.length ? `${u.word} (it suggests: ${u.suggest.join(', ')})` : u.word)).join('; ') +
      '. Each of them is either misspelt or not an English word: put every one in `mistakes`, unless it is a name or a correct term.'
    : ''
  const user =
    (before ? `Text before the fragment (only for understanding, do not mark):\n${before}\n\n` : '') +
    `FRAGMENT (${countWords(text)} words) — check this:\n${text}` +
    (after ? `\n\nText after the fragment (only for understanding, do not mark):\n${after}` : '') +
    hints
  const ask = () => structured({
    name: 'writing_marks',
    schema: MarksSchema,
    maxTokens: 16000, // the corrected piece, its marks, and a reasoning model's thinking
    effort: 'medium', // a reasoning model thinks it over; the others ignore this
    temperature: 0, // the same piece should get the same marks
    timeout: TRY_MS,
    system: SYSTEM,
    user,
  })
  // A reply that does not match the schema comes back as null now and then:
  // one more try, when the first was quick enough to leave time for it.
  const started = Date.now()
  let out = await ask()
  if (!out && Date.now() - started < 25_000) out = await ask()
  if (!out || !Array.isArray(out.mistakes)) return null
  return shapeMarks(out, text, unknown)
}
