import { api } from '../api'

// Hover dictionary shared by the board and the writing editor: looks a
// word (or a phrase) up once, remembers the answer, ignores anything else.
const cache = new Map()
const WORD = /^[A-Za-z][A-Za-z'’-]{1,}$/

export const isEnglishWord = (word) => WORD.test(word)

// A word or a phrase as the server keeps it ("give up", "take into account"):
// Latin letters, apostrophes, hyphens, single spaces, up to 10 words.
export const MAX_TERM_WORDS = 10
export function cleanTerm(raw) {
  const term = String(raw ?? '').toLowerCase().replace(/\s+/g, ' ').replace(/[^a-z'’ -]/g, '').replace(/ +/g, ' ').replace(/^[^a-z]+|[^a-z]+$/g, '')
  return term && term.length <= 80 && term.split(' ').length <= MAX_TERM_WORDS ? term : null
}

// Highlighted text that makes a phrase card: 2–10 English words, nothing in
// Russian and no line breaks (a single word has its double-click — except
// where double-click has no card, as in the board's text editor: `single`).
export function phraseOf(text, { single = false } = {}) {
  const raw = String(text ?? '').trim()
  if (!raw || /[а-яё]/i.test(raw) || /\n/.test(raw)) return null
  const term = cleanTerm(raw)
  return term && (single || term.includes(' ')) ? term : null
}

// The words a highlight in a plain field touches, whole ("hing bo" in
// "fishing boat" → "fishing boat"): the board's phone box is a <textarea>.
export function wholeWordsIn(value, start, end) {
  const letter = /[A-Za-z'’-]/
  let a = start
  let b = end
  while (a > 0 && letter.test(value[a] ?? '') && letter.test(value[a - 1])) a--
  while (b > 0 && b < value.length && letter.test(value[b - 1]) && letter.test(value[b])) b++
  return value.slice(a, b)
}

export async function lookupWord(raw) {
  const word = cleanTerm(raw)
  if (!word || (!word.includes(' ') && !isEnglishWord(word))) return null
  if (cache.has(word)) return cache.get(word)
  const promise = api.dictionary(word).catch(() => null)
  cache.set(word, promise)
  const result = await promise
  cache.set(word, result)
  return result
}

// The word around `index` in `text` (letters and apostrophes only).
export function wordAt(text, index) {
  const isLetter = (ch) => /[A-Za-z'’-]/.test(ch)
  if (!text || index < 0 || index >= text.length || !isLetter(text[index])) return null
  let start = index
  let end = index
  while (start > 0 && isLetter(text[start - 1])) start--
  while (end < text.length - 1 && isLetter(text[end + 1])) end++
  return { word: text.slice(start, end + 1), start, end: end + 1 }
}
