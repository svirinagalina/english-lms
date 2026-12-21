// White (or any light) lettering on a coloured card, banner or button is
// what Tesseract misses on board images: its page analysis takes a bright
// card with a word on it for one big blob and reads nothing there (white
// words on orange/pink/blue cards came back 0 of 6). This turns an image
// into one where only thin light strokes are dark, on white, so a second
// OCR pass can read them.
//
// How: the darkest channel of each pixel (white stays 255, a saturated
// card drops low, so white text keeps its contrast on any hue), minus its
// morphological opening (a min filter then a max filter of `size`) — the
// white top-hat, which keeps bright details narrower than `size` (letter
// strokes) and drops bright areas wider than that (the page, a card).

// Running min (erode) or max (dilate) over a centred window of k along one
// line of a Uint8Array: van Herk / Gil-Werman, three comparisons per pixel
// whatever k is. P, g, hh are scratch buffers of at least n + k.
function runningExtreme(src, dst, start, step, n, k, max, P, g, hh) {
  const r = k >> 1
  const L = n + 2 * r
  const pad = max ? 0 : 255
  for (let j = 0; j < L; j++) {
    const i = j - r
    P[j] = i < 0 || i >= n ? pad : src[start + i * step]
  }
  // g: extreme from the start of each block of k up to j; hh: from j to the block's end.
  for (let j = 0; j < L; j++) {
    const v = P[j]
    g[j] = j % k === 0 ? v : (max ? (g[j - 1] > v ? g[j - 1] : v) : (g[j - 1] < v ? g[j - 1] : v))
  }
  for (let j = L - 1; j >= 0; j--) {
    const v = P[j]
    hh[j] = j % k === k - 1 || j === L - 1 ? v : (max ? (hh[j + 1] > v ? hh[j + 1] : v) : (hh[j + 1] < v ? hh[j + 1] : v))
  }
  // The window of pixel i is P[i .. i + k - 1]: the tail of one block plus the head of the next.
  for (let i = 0; i < n; i++) {
    const a = hh[i]
    const b = g[i + k - 1]
    dst[start + i * step] = max ? (a > b ? a : b) : (a < b ? a : b)
  }
}

function filter2D(src, w, h, k, max) {
  const tmp = new Uint8Array(src.length)
  const out = new Uint8Array(src.length)
  const len = Math.max(w, h) + k
  const P = new Uint8Array(len)
  const g = new Uint8Array(len)
  const hh = new Uint8Array(len)
  for (let y = 0; y < h; y++) runningExtreme(src, tmp, y * w, 1, w, k, max, P, g, hh)
  for (let x = 0; x < w; x++) runningExtreme(tmp, out, x, w, h, k, max, P, g, hh)
  return out
}

// Window size for the opening: wider than a letter's stroke, narrower than
// the gaps between cards. Scales with the image, odd, 15–41 px.
export function lightTextSize(width, height) {
  const k = Math.round(Math.max(width, height) / 40)
  return Math.min(41, Math.max(15, k | 1))
}

// rgba: Uint8ClampedArray (ImageData.data). Returns a new RGBA buffer, same
// size, grey: light strokes dark, everything else white.
export function lightTextImage(rgba, width, height, size = lightTextSize(width, height)) {
  const n = width * height
  const lo = new Uint8Array(n)
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const r = rgba[p], g = rgba[p + 1], b = rgba[p + 2]
    lo[i] = r < g ? (r < b ? r : b) : (g < b ? g : b)
  }
  const opened = filter2D(filter2D(lo, width, height, size, false), width, height, size, true)
  const out = new Uint8ClampedArray(n * 4)
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const v = 255 - Math.min(255, (lo[i] - opened[i]) * 2)
    out[p] = out[p + 1] = out[p + 2] = v
    out[p + 3] = 255
  }
  return out
}
