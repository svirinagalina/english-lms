// Sound a person plays on their own device during a call — a board audio
// card, a textbook track, a Drive file, a word's pronunciation — is for them
// only (Galina, 2026-12-07: «чтобы у каждого студента проигрывалось, но при
// этом другие не слышали»). The browser's echo cancelling removes only the
// call's own sound from the microphone: in Firefox, and in Chrome on many
// computers, a file played by the page comes out of the speakers, into the
// microphone and on to everyone — so some heard a student's recording and
// some did not. While anything like that plays, here or in another tab of
// the platform, the call keeps the microphone closed (Call.jsx).
//
// Watched: every <audio>/<video> that plays a file (a call's own streams use
// srcObject and are left out), whether it is on the page (its 'play' event)
// or a detached `new Audio()` (through play()). Other tabs are told over a
// BroadcastChannel, with a heartbeat, so a closed tab can't hold it forever.

const CHANNEL = 'lms-local-playback'
const HEARTBEAT_MS = 2000
const STALE_MS = 5000
const EVENTS = ['play', 'playing', 'pause', 'ended', 'emptied', 'volumechange', 'error', 'abort']

const tabId = Math.random().toString(36).slice(2)
const playing = new Set()
const watched = new WeakSet()
const listeners = new Set()
const others = new Map() // another tab's id → when it last said it plays
let channel = null
let installed = false
let mine = false
let state = false
let timer = null

const audible = (el) => !el.paused && !el.ended && !el.muted && el.volume > 0 && !el.srcObject && Boolean(el.currentSrc || el.src)

const say = () => { try { channel?.postMessage({ tab: tabId, playing: mine }) } catch { /* channel closed */ } }

function tick() {
  for (const el of playing) if (!audible(el)) playing.delete(el)
  const now = Date.now()
  for (const [id, at] of others) if (now - at > STALE_MS) others.delete(id)
  const nextMine = playing.size > 0
  if (nextMine !== mine) { mine = nextMine; say() }
  const next = mine || others.size > 0
  if (next !== state) {
    state = next
    for (const fn of listeners) { try { fn(state) } catch (err) { console.error(err) } }
  }
  if (state && !timer) timer = setInterval(() => { if (mine) say(); tick() }, HEARTBEAT_MS)
  if (!state && timer) { clearInterval(timer); timer = null }
}

function watch(el) {
  if (!(el instanceof HTMLMediaElement) || el.srcObject) return
  if (!watched.has(el)) {
    watched.add(el)
    const check = () => { if (audible(el)) playing.add(el); tick() }
    for (const name of EVENTS) el.addEventListener(name, check)
  }
  if (audible(el)) playing.add(el)
  tick()
}

export function installLocalPlayback() {
  if (installed || typeof document === 'undefined' || typeof HTMLMediaElement === 'undefined') return
  installed = true
  try {
    channel = new BroadcastChannel(CHANNEL)
    channel.onmessage = ({ data }) => {
      if (!data || data.tab === tabId) return
      if (data.playing) others.set(data.tab, Date.now())
      else others.delete(data.tab)
      tick()
    }
  } catch { channel = null }
  document.addEventListener('play', (event) => watch(event.target), true)
  const play = HTMLMediaElement.prototype.play
  HTMLMediaElement.prototype.play = function playAndWatch(...args) {
    try { watch(this) } catch { /* never stand in the way of the sound */ }
    return play.apply(this, args)
  }
  window.addEventListener('pagehide', () => { if (mine) { mine = false; say() } })
}

// Calls `fn(true)` while something plays out loud on this device, `fn(false)`
// when it stops; right away with the current state. Returns the unsubscribe.
export function onLocalPlayback(fn) {
  listeners.add(fn)
  fn(state)
  return () => { listeners.delete(fn) }
}
