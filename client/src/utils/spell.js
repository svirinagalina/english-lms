import nspell from 'nspell'

// English spell-checking for Writing: Hunspell's en_US dictionary (served
// from /dict, ~550 KB, fetched once on first use) through nspell.
let loading = null
export function loadSpeller() {
  if (!loading) {
    loading = Promise.all(['/dict/en_US.aff', '/dict/en_US.dic'].map((url) => fetch(url).then((r) => {
      if (!r.ok) throw new Error(`dictionary ${r.status}`)
      return r.text()
    })))
      .then(([aff, dic]) => nspell(aff, dic))
      .catch((err) => { loading = null; throw err })
  }
  return loading
}

// Is this a word to judge at all? Names, abbreviations and numbers are left alone.
const checkable = (word) => /^[A-Za-z][a-z']*$/.test(word) && word.length > 1

// The dictionary is American: a British spelling (colour, organise, centre,
// fibres, travelled, defence) is right when its American twin is.
const BRITISH = [
  [/our/g, 'or'], [/is(e|es|ed|ing|ation|ations|er|ers)$/, 'iz$1'], [/ys(e|es|ed|ing)$/, 'yz$1'],
  [/re(s|d)?$/, 'er$1'], [/ogue(s)?$/, 'og$1'], [/ence(s)?$/, 'ense$1'], [/ll(ed|ing|er|ers)$/, 'l$1'],
  [/ae/g, 'e'], [/oe/g, 'e'], [/amme(s)?$/, 'am$1'], [/dgement/, 'dgment'], [/eing$/, 'ing'],
  [/ise$/, 'ice'], [/lment(s)?$/, 'llment$1'], [/il$/, 'ill'], [/lful/, 'llful'], [/ey$/, 'ay'], [/yre(s)?$/, 'ire$1'],
]
function britishOk(speller, word) {
  const lower = word.toLowerCase()
  let all = lower
  for (const [from, to] of BRITISH) {
    const one = lower.replace(from, to)
    if (one !== lower && speller.correct(one)) return true
    all = all.replace(from, to)
  }
  return all !== lower && speller.correct(all)
}

export function isMisspelled(speller, word) {
  if (!speller || !checkable(word)) return false
  const clean = word.replace(/'+$/, '')
  return !speller.correct(clean) && !speller.correct(clean.toLowerCase()) && !speller.correct(clean.toUpperCase()) && !britishOk(speller, clean)
}

// The dictionary's suggestions for a misspelt word, the closest first.
export function suggestFixes(speller, word, limit = 3) {
  if (!isMisspelled(speller, word)) return []
  const lower = word.toLowerCase()
  return speller.suggest(word)
    .filter((s) => !/[\s-]/.test(s))
    .map((s, i) => ({ word: matchCase(word, s), distance: editDistance(lower, s.toLowerCase()), i }))
    .sort((a, b) => a.distance - b.distance || a.i - b.i)
    .slice(0, limit)
}

// A fix the dictionary is sure about — the only kind worth changing without
// asking: one closest suggestion, one letter away (two in a long word:
// tommorow, accomodation), no other suggestion as close.
export function obviousFix(speller, word) {
  if (word.length < 4) return null
  const [best, next] = suggestFixes(speller, word, 2)
  if (!best || best.distance > (word.length >= 7 ? 2 : 1)) return null
  if (next && next.distance === best.distance) return null
  return best.word
}

const matchCase = (word, fix) => (word[0] === word[0].toUpperCase() ? fix[0].toUpperCase() + fix.slice(1) : fix)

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

// The words of a piece the dictionary does not know, each with its
// suggestions — handed to the AI check, so it looks at them first.
export function unknownWords(speller, text, limit = 40) {
  const out = []
  const seen = new Set()
  for (const [word] of String(text).matchAll(/[A-Za-z][A-Za-z']*/g)) {
    if (seen.has(word) || !isMisspelled(speller, word)) continue
    seen.add(word)
    out.push({ word, suggest: suggestFixes(speller, word).map((s) => s.word) })
    if (out.length === limit) break
  }
  return out
}
