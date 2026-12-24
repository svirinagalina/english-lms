import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '../api'
import BoardIcon from './BoardIcons'
import { fileSize } from '../utils/format'
import { driveMatches, driveWhere } from './driveSearch'

// The audio card's size on the board at 100%: the canvas draws its frame and
// title (so it moves, resizes and prints like anything else), this player
// sits over it, scaled with the board.
export const AUDIO_W = 360
export const AUDIO_H = 112

const clock = (s) => {
  if (!Number.isFinite(s) || s < 0) return '00:00'
  const m = Math.floor(s / 60)
  return `${String(m).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`
}

// A made-up but steady waveform: the same file always gets the same bars.
function barsFor(seed, count = 48) {
  let h = 2166136261
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  const out = []
  for (let i = 0; i < count; i++) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) ^ i
    const r = ((h >>> 0) % 1000) / 1000
    const env = 0.55 + 0.45 * Math.sin((i / count) * Math.PI)
    out.push(Math.max(0.15, Math.min(1, (0.25 + r * 0.75) * env)))
  }
  return out
}

// The diagnostics log gets one line per card and outcome: whose browser played
// the teacher's ▶ and whose refused, on what device (Galina, 2026-12-01: in a
// lesson held outside the platform's call one student heard a card, the other
// did not, and nothing said why).
const told = new Set()
function audioDiag(kind, element, details = {}) {
  const key = `${kind}:${element.id}`
  if (told.has(key) || told.size > 60) return
  told.add(key)
  api.diag({
    kind,
    message: String(element.name ?? 'audio').slice(0, 120),
    details: { path: location.pathname.slice(0, 120), ...details },
    device: `${navigator.userAgent} · ${window.innerWidth}x${window.innerHeight}`.slice(0, 300)
  })
}
const pageState = () => ({ activated: navigator.userActivation?.hasBeenActive ?? null, visible: document.visibilityState })

// How loud the cards play on this device: one level for all of them, kept in
// this browser. It never travels: the teacher's slider does not change the
// students' sound, nor theirs hers.
const VOLUME_KEY = 'lms-board-audio-volume'
const volumeListeners = new Set()
let volume = (() => {
  try {
    const saved = localStorage.getItem(VOLUME_KEY)
    const v = Number(saved)
    return saved !== null && v >= 0 && v <= 1 ? v : 1
  } catch { return 1 }
})()
let lastLoud = volume || 1 // what the speaker button brings back after a mute
function changeVolume(v) {
  volume = v
  if (v > 0) lastLoud = v
  try { localStorage.setItem(VOLUME_KEY, String(v)) } catch { /* private window */ }
  for (const fn of volumeListeners) fn(v)
}
function useCardVolume() {
  const [v, setV] = useState(volume)
  useEffect(() => {
    setV(volume)
    volumeListeners.add(setV)
    return () => { volumeListeners.delete(setV) }
  }, [])
  return v
}
// An iPhone or iPad ignores a page's volume (only its side buttons change it),
// so there is no slider there. The canvas leaves the room for it in the title.
export const VOLUME_WORKS = (() => {
  if (typeof Audio === 'undefined') return false
  const probe = new Audio()
  probe.volume = 0.5
  return probe.volume === 0.5
})()
export const VOLUME_W = VOLUME_WORKS ? 112 : 0

// Everyone plays the recording on their own device, so it sounds clean, not
// through the call. A teacher's (lead) play, pause and jumps go to the students
// with the board open (Galina, 2026-12-24); a student's own presses stay on
// their device: neither the teacher nor another student hears them.
export function AudioPlayer({ element, socketRef = null, lead = false }) {
  const audioRef = useRef(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [failed, setFailed] = useState(false)
  const level = useCardVolume()
  // The teacher started it but this browser refused to play without a press.
  const [blocked, setBlocked] = useState(null)
  const blockedAtRef = useRef(null) // { t, at }: where the teacher's play started and when
  // What plays here was started by the teacher, not by this student.
  const ledRef = useRef(false)
  const bars = useMemo(() => barsFor(element.src ?? element.id), [element.src, element.id])

  useEffect(() => { if (audioRef.current) audioRef.current.volume = level }, [level])

  const tell = (action) => {
    const audio = audioRef.current
    if (lead && audio) socketRef?.current?.emit('board:audio', { id: element.id, action, t: audio.currentTime || 0 })
  }
  const tellRef = useRef(tell)
  tellRef.current = tell

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    const onTime = () => setTime(audio.currentTime)
    const onMeta = () => setDuration(audio.duration)
    const onPlay = () => setPlaying(true)
    const onPause = () => setPlaying(false)
    const onEnded = () => { setPlaying(false); tellRef.current('end') }
    const onError = () => { setFailed(true); setPlaying(false) }
    const events = [['timeupdate', onTime], ['loadedmetadata', onMeta], ['durationchange', onMeta], ['play', onPlay], ['pause', onPause], ['ended', onEnded], ['error', onError]]
    for (const [n, f] of events) audio.addEventListener(n, f)
    return () => {
      audio.pause()
      for (const [n, f] of events) audio.removeEventListener(n, f)
    }
  }, [element.src])

  // The teacher closes the board in the middle of a recording: it stops for the
  // students too. A layout effect, so it goes out before the board's own closing.
  useLayoutEffect(() => {
    const audio = audioRef.current
    return () => { if (audio && !audio.paused) tellRef.current('pause') }
  }, [])

  // A browser starts a sound only after the person has touched the page, and
  // an iPhone or iPad only on a player that a touch itself has handled. load()
  // inside the student's first touch is enough for that and, unlike a muted
  // play, can never be heard: a touch on the board makes no sound (Galina,
  // 2026-12-02).
  useEffect(() => {
    const audio = audioRef.current
    if (lead || !audio) return
    const events = ['pointerup', 'touchend', 'click', 'keydown']
    const stop = () => { for (const name of events) document.removeEventListener(name, unlock, true) }
    const unlock = (event) => {
      // This card's own buttons and «Tap to listen» start it for real.
      if (event.target instanceof Element && (audio.parentElement?.contains(event.target) || event.target.closest('.audio-listen'))) return
      // One that plays or has played needs nothing.
      if (audio.paused && !audio.played.length && !audio.error) {
        const at = audio.currentTime
        audio.load()
        if (at) audio.currentTime = at
      }
      // Safari counts touchend/click as a press, not every pointerup.
      if (event.type !== 'pointerup') stop()
    }
    for (const name of events) document.addEventListener(name, unlock, true)
    return stop
  }, [lead, element.src])

  const unblock = () => { setBlocked(null); blockedAtRef.current = null }

  // The teacher's presses, heard by a student.
  useEffect(() => {
    const socket = socketRef?.current
    if (lead || !socket) return
    const onAudio = (msg) => {
      const audio = audioRef.current
      if (!audio) return
      if (msg?.id !== element.id) {
        // Another card starts for everyone: this student's own one makes way.
        if (msg?.action === 'play' && !ledRef.current) audio.pause()
        return
      }
      if (msg.action === 'play') {
        ledRef.current = true
        if (Math.abs((audio.currentTime || 0) - msg.t) > 0.4) audio.currentTime = msg.t
        setTime(msg.t)
        audio.play().then(() => {
          unblock()
          audioDiag('audio.heard', element, pageState())
        }).catch((err) => {
          if (err?.name === 'AbortError') return // paused again before it began
          setPlaying(false)
          audioDiag('audio.blocked', element, { error: err?.name ?? null, ...pageState() })
          if (err?.name !== 'NotAllowedError') return
          blockedAtRef.current = { t: msg.t, at: performance.now() }
          setBlocked(msg.name || 'The teacher')
        })
        return
      }
      if (msg.action === 'pause' || msg.action === 'end') unblock()
      else if (msg.action === 'seek' && blockedAtRef.current) blockedAtRef.current = { t: msg.t, at: performance.now() }
      // What the student has started alone is theirs to stop and move.
      if (!ledRef.current) return
      if (msg.action === 'pause') audio.pause()
      else if (msg.action === 'seek') { audio.currentTime = msg.t; setTime(msg.t) }
    }
    socket.on('board:audio', onAudio)
    return () => socket.off('board:audio', onAudio)
  }, [socketRef, element.id, lead])

  const toggle = () => {
    const audio = audioRef.current
    if (!audio) return
    unblock()
    ledRef.current = false
    if (audio.paused) audio.play().then(() => tell('play')).catch(() => setPlaying(false))
    else { audio.pause(); tell('pause') }
  }
  // The big «Tap to listen» button: joins the teacher where the recording is now.
  const listen = () => {
    const audio = audioRef.current
    const from = blockedAtRef.current
    unblock()
    if (!audio) return
    if (from) audio.currentTime = Math.max(0, Math.min(audio.duration || Number.POSITIVE_INFINITY, from.t + (performance.now() - from.at) / 1000))
    audio.play().then(() => audioDiag('audio.listen', element, pageState())).catch(() => setPlaying(false))
  }
  const skip = (by) => {
    const audio = audioRef.current
    if (!audio) return
    audio.currentTime = Math.max(0, Math.min(audio.duration || 0, audio.currentTime + by))
    setTime(audio.currentTime)
    tell('seek')
  }
  const seekAt = (event) => {
    const audio = audioRef.current
    if (!audio || !audio.duration) return
    const rect = event.currentTarget.getBoundingClientRect()
    const share = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width))
    audio.currentTime = share * audio.duration
    setTime(audio.currentTime)
  }
  const progress = duration ? time / duration : 0
  // Controls take the press themselves: the board must not start a drag.
  const own = { onPointerDown: (e) => e.stopPropagation(), onDoubleClick: (e) => e.stopPropagation(), onWheel: (e) => e.stopPropagation() }

  return (
    <>
    {VOLUME_WORKS && (
      <div className="audio-volume" title="Volume: only on your device" {...own}>
        <button type="button" aria-label={level ? 'Mute the audio' : 'Unmute the audio'} onClick={() => changeVolume(level ? 0 : lastLoud)}>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 5 6 9H3v6h3l5 4z" />{level ? <path d={level > 0.5 ? 'M15 9a4 4 0 0 1 0 6M18 6a8.5 8.5 0 0 1 0 12' : 'M15 9a4 4 0 0 1 0 6'} /> : <path d="m16 9.5 5 5m0-5-5 5" />}</svg>
        </button>
        <input type="range" min="0" max="100" step="5" value={Math.round(level * 100)} aria-label="Volume" onChange={(e) => changeVolume(Number(e.target.value) / 100)} />
      </div>
    )}
    <div className="audio-controls">
      <audio ref={audioRef} src={element.src} preload="metadata" />
      <button type="button" className="audio-skip" title="Back 5 seconds" aria-label="Back 5 seconds" onClick={() => skip(-5)} {...own}>
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /><text x="12" y="15.5" fontSize="8" fontWeight="700" textAnchor="middle" fill="currentColor" stroke="none">5</text></svg>
      </button>
      <button type="button" className="audio-play" title={playing ? 'Pause' : 'Play'} aria-label={playing ? 'Pause' : 'Play'} onClick={toggle} disabled={failed} {...own}>
        {playing
          ? <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
          : <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" /></svg>}
      </button>
      <button type="button" className="audio-skip" title="Forward 5 seconds" aria-label="Forward 5 seconds" onClick={() => skip(5)} {...own}>
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7L21 8" /><path d="M21 3v5h-5" /><text x="12" y="15.5" fontSize="8" fontWeight="700" textAnchor="middle" fill="currentColor" stroke="none">5</text></svg>
      </button>
      <div
        className="audio-wave"
        role="slider"
        aria-label="Position"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration) || 0}
        aria-valuenow={Math.round(time)}
        onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture?.(e.pointerId); seekAt(e) }}
        onPointerMove={(e) => { if (e.buttons) seekAt(e) }}
        onPointerUp={() => tell('seek')}
        onWheel={own.onWheel}
      >
        {bars.map((v, i) => (
          <span key={i} className={i / bars.length < progress ? 'played' : ''} style={{ height: `${Math.round(v * 100)}%` }} />
        ))}
      </div>
      <span className="audio-time">{failed ? 'Not available' : `${clock(time)} / ${clock(duration)}`}</span>
      {/* Over the whole page, not on the card: the card may be off the screen. */}
      {blocked && createPortal(
        <button type="button" className="audio-listen" onClick={listen}>
          <span className="audio-listen-play" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" /></svg>
          </span>
          <span className="audio-listen-text">
            <strong>Tap to listen</strong>
            <span>{blocked} started «{element.name || 'Audio'}»</span>
          </span>
        </button>,
        document.body
      )}
    </div>
    </>
  )
}

// The teacher's Drive audio, searched exactly like the cabinet's «Google
// Drive» panel: the file names as Drive shows them, every typed word in the
// name or its folders, then where it sits, its size and date. A click puts
// the file on the board.
export function DriveAudioPicker({ load, onPick, onClose }) {
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(null)
  const [fresh, setFresh] = useState(0)
  useEffect(() => {
    let live = true
    setItems(null)
    load(fresh > 0).then((r) => {
      if (!live) return
      if (r?.needsAccess) setError('The platform has no access to the Google Drive folder yet.')
      setItems(r?.items ?? [])
    }).catch((e) => live && setError(e.message))
    return () => { live = false }
  }, [load, fresh])
  const searching = query.trim().length > 0
  const shown = (items ?? []).filter((i) => driveMatches(i, query))
  return (
    <div className="board-popover rail-audio" onPointerDown={(e) => e.stopPropagation()}>
      <div className="popover-head">
        <BoardIcon name="audio" />
        <strong>Audio from Google Drive</strong>
        <button type="button" className="word-card-close" onClick={onClose} title="Close">×</button>
      </div>
      <div className="audio-pick-bar">
        <input type="search" autoFocus className="popover-search" placeholder="Search all folders" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button type="button" className="audio-pick-refresh" onClick={() => setFresh((n) => n + 1)} disabled={items === null} title="Show what was added in Drive just now">Refresh</button>
      </div>
      {searching && items && <div className="muted small-hint">{shown.length ? `Found ${shown.length} in all folders` : 'Nothing matches in any folder.'}</div>}
      <div className="popover-list">
        {items === null && !error && <div className="muted small-hint">{searching ? 'Searching all folders…' : 'Loading…'}</div>}
        {error && <div className="error">{error}</div>}
        {items && !items.length && !error && <div className="muted small-hint">No audio in Google Drive yet</div>}
        {shown.map((item) => (
          <button
            key={item.id}
            type="button"
            className="popover-item"
            title={`${driveWhere(item)} / ${item.name}`}
            disabled={Boolean(busy)}
            onClick={async () => {
              setBusy(item.id)
              setError('')
              try { await onPick(item); onClose() } catch (e) { setError(e.message) } finally { setBusy(null) }
            }}
          >
            <span className="popover-item-icon" aria-hidden="true">🎧</span>
            <span className="popover-item-text">
              <span className="audio-pick-label">{item.name}</span>
              <span className="muted">{driveWhere(item)}</span>
              {(item.size || item.modifiedTime) && <span className="muted">{item.size ? `${fileSize(item.size)} · ` : ''}{item.modifiedTime ? `changed ${new Date(item.modifiedTime).toLocaleDateString()}` : ''}</span>}
            </span>
            {busy === item.id && <span className="muted">Adding…</span>}
          </button>
        ))}
      </div>
    </div>
  )
}
