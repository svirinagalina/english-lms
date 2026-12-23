// The words of a picture (ocr.js boxes, in the picture's own pixels, in the
// order they were read) whose middle lies inside `area`, as lines of text:
// a new line starts where the next word is not on the same line to the right.
export function linesOfWords(words, area) {
  const lines = []
  let last = null
  for (const word of words) {
    const cx = (word.x0 + word.x1) / 2
    const cy = (word.y0 + word.y1) / 2
    if (cx < area.x0 || cx > area.x1 || cy < area.y0 || cy > area.y1) continue
    const sameLine = last && cy > last.y0 && cy < last.y1 && word.x0 >= last.x0
    if (sameLine) lines[lines.length - 1].push(word.text)
    else lines.push([word.text])
    last = word
  }
  return lines.map((line) => line.join(' ')).join('\n')
}
