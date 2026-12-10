import { useEffect, useRef, useState } from 'react'
import { phraseOf } from '../utils/dictionary'

// Highlighting a few words in a reading offers the same card a double-click
// on one word opens — translation, sound, «Add to my words» — so a phrase or
// a collocation goes into the vocabulary as one card (Galina, 2026-12-10).
// `hostRef` is the positioned element the chip sits in; `onPick(term, x, y)`
// opens the card there. Text in fields and editors is left alone.
// A highlight made by hand often starts or ends inside a word ("hing boat"):
// the phrase is taken from whole words.
const LETTER = /[A-Za-z'’-]/
function wholeWords(range) {
  const whole = range.cloneRange()
  const { startContainer: start, endContainer: end } = whole
  if (start.nodeType === Node.TEXT_NODE) {
    let at = whole.startOffset
    while (at > 0 && LETTER.test(start.data[at] ?? '') && LETTER.test(start.data[at - 1])) at--
    whole.setStart(start, at)
  }
  if (end.nodeType === Node.TEXT_NODE) {
    let at = whole.endOffset
    while (at > 0 && at < end.data.length && LETTER.test(end.data[at - 1]) && LETTER.test(end.data[at])) at++
    whole.setEnd(end, at)
  }
  return whole
}

export default function PhraseChip({ hostRef, onPick, hidden = false }) {
  const [chip, setChip] = useState(null) // { term, x, y }
  const pressed = useRef(false)
  const timer = useRef(null)

  useEffect(() => {
    const read = () => {
      const host = hostRef.current
      const selection = window.getSelection()
      if (!host || !selection || selection.isCollapsed || !selection.rangeCount) { setChip(null); return }
      const range = selection.getRangeAt(0)
      const inside = range.commonAncestorContainer
      const element = inside.nodeType === Node.ELEMENT_NODE ? inside : inside.parentElement
      if (!host.contains(element) || element.closest('input, textarea, [contenteditable="true"], button, .word-card')) { setChip(null); return }
      const term = phraseOf(wholeWords(range).toString())
      const rect = term ? [...range.getClientRects()].filter((r) => r.width > 1).at(-1) : null
      if (!rect) { setChip(null); return }
      const box = host.getBoundingClientRect()
      setChip({
        term,
        x: Math.max(8, Math.min(rect.right - box.left - 40, box.width - 190)),
        y: rect.bottom - box.top + 6
      })
    }
    const later = (ms) => { clearTimeout(timer.current); timer.current = setTimeout(read, ms) }
    const onDown = (event) => {
      if (event.target.closest?.('.phrase-chip')) return
      pressed.current = true
      clearTimeout(timer.current)
      setChip(null)
    }
    const onUp = () => { pressed.current = false; later(30) }
    // Keyboard (Shift+arrows) and a phone's selection handles change it with no mouse.
    const onChange = () => {
      const selection = window.getSelection()
      if (!selection || selection.isCollapsed) { clearTimeout(timer.current); setChip(null); return }
      if (!pressed.current) later(350)
    }
    document.addEventListener('pointerdown', onDown, true)
    document.addEventListener('pointerup', onUp, true)
    document.addEventListener('selectionchange', onChange)
    return () => {
      clearTimeout(timer.current)
      document.removeEventListener('pointerdown', onDown, true)
      document.removeEventListener('pointerup', onUp, true)
      document.removeEventListener('selectionchange', onChange)
    }
  }, [hostRef])

  if (!chip || hidden) return null
  return (
    <button
      type="button"
      className="phrase-chip"
      style={{ left: chip.x, top: chip.y }}
      onMouseDown={(e) => e.preventDefault()} // the highlight stays
      onClick={() => { onPick(chip.term, chip.x, chip.y + 34); setChip(null) }}
      title={`«${chip.term}» — translation, sound and «Add to my words»`}
    >
      Translate & add the phrase
    </button>
  )
}
