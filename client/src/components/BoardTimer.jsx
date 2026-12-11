// A countdown on the board (Galina, 2026-12-11). The teacher starts it from
// the rail; everyone with the board open sees the same time in a pill at the
// bottom, and hears a short chime on their own device when it runs out. The
// server keeps it (boardTimers.js) and sends how much time is left; each
// screen counts down from that on its own clock.
import { useEffect, useRef, useState } from 'react'
import BoardIcon from './BoardIcons'

const PRESETS = [1, 2, 3, 5, 10, 15]
const MAX_MINUTES = 99
// Nobody closed «Time's up»: it goes away by itself (the server forgets it too).
const HIDE_AFTER_END_MS = 10 * 60 * 1000

// The server's state → one with a deadline on this computer's clock.
export const timerFromServer = (state) => state && ({
  duration: state.duration,
  running: Boolean(state.running),
  remaining: state.remaining,
  endsAt: state.running ? Date.now() + state.remaining : null
})

const leftOf = (timer, now) => (timer.running ? Math.max(0, timer.endsAt - now) : Math.max(0, timer.remaining))

export function formatTime(ms) {
  const total = Math.ceil(ms / 1000)
  const minutes = Math.floor(total / 60)
  return `${minutes}:${String(total % 60).padStart(2, '0')}`
}

// Two soft notes, made on the spot: no file to load, nothing to unlock.
// A browser that hasn't been touched yet may refuse sound — then it's silent.
function chime() {
  try {
    const Context = window.AudioContext || window.webkitAudioContext
    if (!Context) return
    const context = new Context()
    ;[880, 1175].forEach((frequency, index) => {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      const start = context.currentTime + index * 0.28
      oscillator.type = 'sine'
      oscillator.frequency.value = frequency
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(0.22, start + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.9)
      oscillator.connect(gain).connect(context.destination)
      oscillator.start(start)
      oscillator.stop(start + 1)
    })
    setTimeout(() => context.close().catch(() => {}), 2000)
  } catch { /* no sound on this device */ }
}

// The pill everyone sees. Teachers get pause / +1 min / again / close on it.
export function TimerPill({ timer, canRun, onCommand, phone = false }) {
  const [now, setNow] = useState(() => Date.now())
  const zeroSinceRef = useRef(null)
  const rangForRef = useRef(null)

  useEffect(() => {
    if (!timer) return
    setNow(Date.now())
    const tick = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(tick)
  }, [timer])

  const left = timer ? leftOf(timer, now) : 0
  const done = Boolean(timer) && left <= 0

  // The chime only for a countdown seen running here — not for a board
  // opened on a timer that had already finished.
  useEffect(() => {
    if (!timer) return
    if (!done) { zeroSinceRef.current = null; return }
    zeroSinceRef.current ??= Date.now()
    if (timer.running && rangForRef.current !== timer.endsAt) {
      rangForRef.current = timer.endsAt
      chime()
    }
  }, [done, timer])

  if (!timer) return null
  if (done && zeroSinceRef.current && now - zeroSinceRef.current > HIDE_AFTER_END_MS) return null

  const paused = !timer.running && !done
  const soon = timer.running && left > 0 && left <= 10000
  const state = done ? 'done' : paused ? 'paused' : soon ? 'soon' : ''

  return (
    <div className={`board-timer ${state} ${phone ? 'phone' : ''}`} role="timer" aria-live={done ? 'assertive' : 'off'} onPointerDown={(e) => e.stopPropagation()}>
      <span className="board-timer-icon" aria-hidden="true"><BoardIcon name="timer" /></span>
      <span className="board-timer-time">{done ? "Time's up" : formatTime(left)}</span>
      {paused && <span className="board-timer-note">paused</span>}
      {canRun && (
        <span className="board-timer-actions">
          {!done && (timer.running
            ? <button type="button" onClick={() => onCommand('pause')} title="Pause for everyone" aria-label="Pause">❚❚</button>
            : <button type="button" onClick={() => onCommand('resume')} title="Go on" aria-label="Go on">▶</button>)}
          <button type="button" onClick={() => onCommand('add', 60)} title="One minute more" aria-label="One minute more">+1 min</button>
          <button type="button" onClick={() => onCommand('restart')} title={`Start again from ${formatTime(timer.duration)}`} aria-label="Start again">↺</button>
          <button type="button" onClick={() => onCommand('clear')} title="Take the timer away for everyone" aria-label="Close the timer">×</button>
        </span>
      )}
    </div>
  )
}

// The rail popover: a preset in one click, or minutes and seconds typed in.
export function TimerPicker({ onStart, onClose, error }) {
  const [minutes, setMinutes] = useState('')
  const [seconds, setSeconds] = useState('')
  const total = (Number(minutes) || 0) * 60 + (Number(seconds) || 0)
  const fits = total >= 1 && total <= MAX_MINUTES * 60 + 59

  return (
    <div className="board-popover rail-timer" onPointerDown={(e) => e.stopPropagation()}>
      <div className="popover-head">
        <BoardIcon name="timer" />
        <strong>Timer</strong>
        <button type="button" className="word-card-close" onClick={onClose} title="Close">×</button>
      </div>
      <div className="timer-presets">
        {PRESETS.map((value) => (
          <button key={value} type="button" className="timer-preset" onClick={() => onStart(value * 60)}>
            {value} min
          </button>
        ))}
      </div>
      <form className="timer-custom" onSubmit={(e) => { e.preventDefault(); if (fits) onStart(total) }}>
        <input
          type="number" inputMode="numeric" min="0" max={MAX_MINUTES} placeholder="min" aria-label="Minutes"
          value={minutes} onChange={(e) => setMinutes(e.target.value.slice(0, 2))}
        />
        <span>:</span>
        <input
          type="number" inputMode="numeric" min="0" max="59" placeholder="sec" aria-label="Seconds"
          value={seconds} onChange={(e) => setSeconds(e.target.value.slice(0, 2))}
        />
        <button type="submit" className="timer-start" disabled={!fits}>Start</button>
      </form>
      {error ? <div className="error">{error}</div> : <div className="muted small-hint">Everyone on this board sees it</div>}
    </div>
  )
}
