import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { io } from 'socket.io-client'
import { useAuth } from '../AuthContext'
import { api } from '../api'
import MicCheck from '../components/MicCheck'
import VideoGrid from '../components/VideoGrid'
import Controls from '../components/Controls'
import Reactions from '../components/Reactions'
import Poll from '../components/Poll'
import Whiteboard from '../components/Whiteboard'
import Writing from '../components/Writing'
import { videoProcessor } from '../utils/videoProcessor'
import { denoiseTrack, primeDenoiser, preloadDenoiser, isDenoiserSupported } from '../utils/noiseSuppressor'
import { isMobile, isHandheld, isLowPower, useNarrow } from '../utils/device'
import { BACKGROUNDS } from '../backgrounds'
import { createEchoMeter } from '../utils/echoMeter'
import { createPeerInfo } from '../utils/peerInfo'
import { onLocalPlayback } from '../utils/localPlayback'

// The teacher's Drive audio for the board's Audio button (stable: the board loads it once).
const loadDriveAudio = (fresh = false) => api.driveAll('audio', fresh)

// Older Safari cannot blur inside a canvas; there the layer is blurred by CSS.
const SAFARI = typeof navigator !== 'undefined' && /Safari/i.test(navigator.userAgent) && !/Chrome|Chromium|CriOS|Edg/i.test(navigator.userAgent)
const CANVAS_FILTER = typeof CanvasRenderingContext2D !== 'undefined' && 'filter' in CanvasRenderingContext2D.prototype && !SAFARI

// Floating chat panel for the call.
function CallChat({ messages, onSend, onClose }) {
  const [draft, setDraft] = useState('')
  const listRef = useRef(null)
  useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight }) }, [messages])
  const submit = (event) => {
    event.preventDefault()
    onSend(draft)
    setDraft('')
  }
  return (
    <div className="call-chat">
      <div className="call-chat-head">
        <strong>Chat</strong>
        <button className="chip-close" onClick={onClose} title="Close chat">×</button>
      </div>
      <div className="call-chat-list" ref={listRef}>
        {messages.length === 0 && <div className="muted">No messages yet.</div>}
        {messages.map((m, i) => (
          <div key={i} className={`call-chat-msg ${m.mine ? 'mine' : ''}`}>
            <div className="call-chat-meta">{m.mine ? 'You' : m.name} · {new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
            <div className="call-chat-text">{m.text}</div>
          </div>
        ))}
      </div>
      <form className="call-chat-form" onSubmit={submit}>
        <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Write a message…" autoFocus />
        <button type="submit" disabled={!draft.trim()}>Send</button>
      </form>
    </div>
  )
}

const hasWebGL = () => {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'))
  } catch {
    return false
  }
}

const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' }
]

// The browser's own processing first (echo, gain, its noise filter), one
// channel: the neural denoiser then works on top of that.
const AUDIO_CONSTRAINTS = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: { ideal: 1 } }
// The blur pipeline: frames per second the mask is computed at, and the
// width the outgoing picture is composed at.
// Phones get a lighter tick: the model is the same, the battery is not.
// A phone draws 15 frames a second but runs the model on every other one
// (videoProcessor.recompose fills in with the last mask).
const BLUR_FPS = 15
const SEGMENT_EVERY = isLowPower() ? 2 : 1
const OUT_WIDTH = 640
// A line in the server log about what this device did: enough to read a
// failure without asking the person for screenshots.
const deviceLine = () => `${navigator.userAgent.slice(0, 160)} · ${screen.width}x${screen.height} · cores ${navigator.hardwareConcurrency ?? '?'}`
const report = (call, kind, message, details, thumb) => api.diag({ kind, message, details, device: deviceLine(), call, thumb })
const RECONNECTING = 'Connection lost — reconnecting…'
const SFU_TROUBLE = 'Cannot reach the call server — trying again… If it lasts, reload this page.'
const WEAK_NET = 'Weak internet connection: the others’ video is lowered to keep the sound clear. Moving closer to the Wi‑Fi router or using a cable helps.'
// A browser where the background blur froze a call in the last two weeks.
// Kept as a time, not for ever: a computer that was busy once (or a tab left
// in the background, before that stopped counting) must get its blur back.
// The old permanent mark ('1') no longer counts.
const SLOW_DEVICE_DAYS = 14
const slowDevice = () => {
  try {
    const at = Number(localStorage.getItem('call.slowDevice'))
    return at > 1e12 && Date.now() - at < SLOW_DEVICE_DAYS * 864e5
  } catch { return false }
}
const markSlowDevice = () => { try { localStorage.setItem('call.slowDevice', String(Date.now())) } catch { /* private window */ } }
// A computer (not a phone) with 2–4 cores starts a call without a background.
const weakComputer = () => !isHandheld() && (navigator.hardwareConcurrency || 8) <= 4
// Why the browser refused the camera and microphone, in words the person
// can act on.
const mediaErrorText = (err) => {
  const name = err?.name
  if (name === 'NotAllowedError' || name === 'SecurityError') return /iPhone|iPad/.test(navigator.userAgent)
    ? 'access is not allowed — tap aA in the address bar → Website Settings → allow Camera and Microphone'
    : 'access is not allowed — click the icon left of the address and allow Camera and Microphone'
  if (name === 'NotReadableError' || name === 'AbortError') return 'another app or tab is using them — close it (or finish a phone call / FaceTime) and try again'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'no microphone was found'
  return err?.message || 'unknown reason'
}

// The call's scratch board is never in /classrooms/boards (only the people
// in the call may open it), so a refetch of that list keeps it.
const withBoard = (list, board) => (list.some((b) => b.id === board.id) ? list : [...list, board])
const keepScratch = (fetched) => (prev) => [...fetched, ...prev.filter((b) => b.scratch && !fetched.some((f) => f.id === b.id))]

export default function Call() {
  const { token } = useParams()
  const [searchParams] = useSearchParams()
  // A call started from a board opens on that board.
  const requestedBoard = searchParams.get('board')
  const { user, loading: authLoading } = useAuth()
  const navigate = useNavigate()
  const [call, setCall] = useState(null)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('idle')
  // A stray trackpad swipe or Backspace can still ask the browser to leave
  // or reload the page (overscroll-behavior on the board stops the common
  // case, but not every path to it) — while live, that always asks first,
  // in the browser's own Leave/Cancel prompt, rather than just dropping
  // whoever it happened to off the call.
  useEffect(() => {
    if (status !== 'live') return
    const onBeforeUnload = (event) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [status])
  const [mediaWarning, setMediaWarning] = useState('')
  const [slowWarning, setSlowWarning] = useState(false)
  // Echo: 'source' — our microphone sends the other person's voice back to
  // them; 'heard' — someone sends ours back to us (see utils/echoMeter.js).
  const [echoWarning, setEchoWarning] = useState(null)
  const echoReportedRef = useRef({})
  const echoRef = useRef(null)
  const [peers, setPeers] = useState({})
  const peersRef = useRef(peers)
  // Upload the browser estimates on the worst link, in bit/s (null = unknown).
  const availOutRef = useRef(null)
  peersRef.current = peers
  const [screenStream, setScreenStream] = useState(null)
  // A note when a shared screen goes out without its sound (see shareScreen).
  const [screenSoundNote, setScreenSoundNote] = useState('')
  // Blur is on from the start; it can be switched off in the call.
  // What stands behind the person: nothing, a blur, or one of the pictures.
  // Blur by default, phones included; off on a computer with 2–4 cores and in
  // a browser where the blur once froze a call (remembered in localStorage).
  // On a 2-core laptop one frame took 0.2–3.9 s and froze the call before the
  // frame-rate check could switch it off (Valeria, Mark, 2026-10 diag; Galina,
  // 2026-11-02). It can still be switched on in the call.
  const [background, setBackground] = useState(() => (slowDevice() || weakComputer() ? 'none' : 'blur'))
  const isBlurEnabled = background !== 'none'
  const setIsBlurEnabled = (on) => setBackground(on ? 'blur' : 'none')
  // The chosen picture, once loaded; frames read it directly.
  const bgImageRef = useRef(null)
  useEffect(() => {
    const scene = BACKGROUNDS.find((b) => b.id === background)
    bgImageRef.current = null
    if (!scene) return
    let cancelled = false
    const image = new Image()
    image.focusX = scene.focusX ?? 0.5
    image.onload = () => { if (!cancelled) bgImageRef.current = image }
    image.onerror = () => { if (!cancelled) report(token, 'blur.picture-failed', scene.src) }
    image.src = scene.src
    return () => { cancelled = true; bgImageRef.current = null }
  }, [background])
  const [blurAmount, setBlurAmount] = useState(20)
  const [copied, setCopied] = useState(false)
  const [micOn, setMicOn] = useState(true)
  const [cameraOn, setCameraOn] = useState(true)
  const micOnRef = useRef(true)
  const cameraOnRef = useRef(true)
  // A recording this person plays on their own device (a board audio card,
  // a textbook track…) must not reach the others through their microphone:
  // while it plays the microphone is closed, as with Mic off, but their own
  // Mic choice is kept and comes back when it stops (utils/localPlayback.js).
  const [playbackHold, setPlaybackHold] = useState(false)
  const playbackHoldRef = useRef(false)
  const micLive = () => micOnRef.current && !playbackHoldRef.current
  const [joined, setJoined] = useState(false)
  const rawMicRef = useRef(null)
  // Automatic re-captures after a silent microphone (see watchDenoiser).
  const micRetriesRef = useRef(0)
  // The microphone picked in More ('' = the system default), a capture in
  // progress, and "the microphone was lost, not muted by the person".
  const micChosenRef = useRef('')
  const micBusyRef = useRef(false)
  const micLostRef = useRef(false)
  const denoiserRef = useRef(null)
  // If the denoiser's output stays silent while the microphone has sound —
  // or the browser sends silence from it — the others hear nothing: fall
  // back to the plain microphone. Checked for the whole call: the engine can
  // also die later, when a headset connects or the tab is interrupted.
  // Sends `track` instead of the current microphone audio on every connection
  // and in the local stream (the tile stays muted, so nothing is heard twice).
  const swapOutgoingAudio = async (track) => {
    track.enabled = micLive()
    if (sfuRef.current) await sfuRef.current.setAudio(track).catch((err) => console.error('Media server: audio not sent', err))
    echoRef.current?.setSelf(track)
    for (const [peerId, pc] of Object.entries(connectionsRef.current)) {
      const sender = pc.getSenders().find((s) => s.track?.kind === 'audio')
      if (sender) { await sender.replaceTrack(track).catch(() => {}); continue }
      // Joined without a microphone: the audio line only received so far.
      // It starts sending now, which needs one more offer.
      const transceiver = pc.getTransceivers().find((t) => t.receiver.track?.kind === 'audio' && !t.stopped)
      if (!transceiver || pc.signalingState === 'closed') continue
      try {
        await transceiver.sender.replaceTrack(track)
        transceiver.direction = 'sendrecv'
        const offer = await pc.createOffer()
        await pc.setLocalDescription(offer)
        socketRef.current?.emit('offer', { to: peerId, offer })
      } catch (err) { console.error('Could not start sending audio:', err) }
    }
    const stream = localStreamRef.current
    if (stream) { stream.getAudioTracks().forEach((t) => { if (t !== track) stream.removeTrack(t) }); if (!stream.getAudioTracks().includes(track)) stream.addTrack(track) }
  }
  const fallbackToRawMic = async (reason) => {
    const cleaned = denoiserRef.current
    const rawTrack = rawMicRef.current
    if (!rawTrack) return
    denoiserRef.current = null
    // The new track goes out first, the old one is stopped after: a track
    // ending while still sent makes the media server mute us (sfu.js).
    await swapOutgoingAudio(rawTrack)
    cleaned?.stop()
    setNoiseState('browser')
    // The browser's own suppression is still on the plain microphone, so
    // nothing changes for the person: no message, only a note in the console.
    console.warn(`Noise removal ${reason}; the plain microphone is sent instead.`)
  }
  const watchDenoiser = (cleaned) => {
    const micRetries = micRetriesRef.current
    let silent = 0
    let lastEnergy = null
    let ticks = 0
    let deadMic = 0
    let cut = 0
    const timer = setInterval(async () => {
      if (denoiserRef.current !== cleaned) { clearInterval(timer); return }
      const { raw, clean, out, state } = cleaned.levels()
      ticks += 1
      // The engine runs but swallows the voice: the microphone clearly hears
      // speech and next to nothing goes out (a teacher nobody could hear,
      // 2026-10-06). Seconds of speech that pass reset it, pauses don't count.
      // Four such seconds and the plain microphone (with the browser's own
      // suppression) is sent instead.
      if (micLive() && raw > 0.02) cut = (out ?? clean) < raw * 0.02 ? cut + 1 : 0
      if (cut >= 4) {
        clearInterval(timer)
        report(token, 'noise.cut', cleaned.engine, { raw: Number(raw.toFixed(4)), clean: Number(clean.toFixed(6)), out: Number((out ?? 0).toFixed(6)) })
        fallbackToRawMic('cut the voice')
        return
      }
      // A microphone that delivers exact digital silence: on a Mac that is
      // almost always Chrome missing the system microphone permission (Zoom
      // has its own, so it still works there), or a dead/virtual input.
      deadMic = micLive() && raw === 0 ? deadMic + 1 : 0
      if (deadMic === 6) {
        const mic = rawMicRef.current
        report(token, 'mic.dead', cleaned.engine, { label: mic?.label?.slice(0, 40) ?? null, muted: mic?.muted ?? null, state: mic?.readyState ?? null, retry: micRetries })
        // iPhones especially: the system can silence a capture (another app,
        // the camera restarting, a call) and a fresh one usually comes back.
        // Two quiet retries before telling the person.
        if (micRetries < 2) {
          micRetriesRef.current = micRetries + 1
          clearInterval(timer)
          reacquireMic()
          return
        }
        setMediaWarning(isHandheld()
          ? 'Your microphone sends no sound — another app is probably using it (a WhatsApp or phone call, a voice message). End that call or close the app: the sound comes back here by itself.'
          : /Mac/.test(navigator.platform)
          ? 'Your microphone sends no sound. Try another one in More → Microphone. On a Mac also System Settings → Privacy & Security → Microphone → your browser is on, then reload this page.'
          : 'Your microphone sends no sound. Try another one in More → Microphone, or check that the right microphone is selected and not muted in system settings, then reload this page.')
      }
      if (ticks === 20 || ticks % 30 === 0) {
        const senders = sfuRef.current
          ? sfuRef.current.remoteIds().map(() => sfuRef.current.audioTrack())
          : Object.values(connectionsRef.current).map((pc) => pc.getSenders().find((sd) => sd.track?.kind === 'audio')?.track)
        // Independent of our meters: the level the browser itself reports for
        // the audio it encodes and sends.
        let sent = null
        try {
          const pc = Object.values(connectionsRef.current)[0]
          const stats = sfuRef.current ? await sfuRef.current.outboundAudioReport() : pc ? await pc.getStats() : null
          if (stats) {
            stats.forEach((item) => {
              if (item.type === 'media-source' && item.kind === 'audio') sent = { level: item.audioLevel ?? null, energy: item.totalAudioEnergy ?? null, id: item.trackIdentifier?.slice(0, 8) ?? null }
            })
          }
        } catch { /* stats unavailable */ }
        report(token, 'noise.health', cleaned.engine, {
          raw: Number(raw.toFixed(4)), clean: Number(clean.toFixed(5)), out: Number((out ?? 0).toFixed(5)), state,
          peers: senders.length,
          sendingCleaned: senders.length ? senders.every((t) => t === cleaned.track) : null,
          senderLabels: senders.map((t) => t?.label?.slice(0, 18) ?? 'none').join(','),
          streamAudio: localStreamRef.current?.getAudioTracks().map((t) => t.label.slice(0, 18)).join(',') ?? '',
          sentLevel: sent?.level ?? null, sentEnergy: sent?.energy ?? null, sentTrack: sent?.id ?? null, cleanedId: cleaned.track.id.slice(0, 8),
          micOn: micOnRef.current, playbackHold: playbackHoldRef.current, micMuted: rawMicRef.current?.muted ?? null,
          ...Object.fromEntries(Object.entries(cleaned.tuning?.() ?? {}).map(([k, v]) => [k, v == null ? null : Number(v.toFixed(1))]))
        })
      }
      if (state !== 'running') { cleaned.resume(); return }
      // Exact zeros mean the worklet is not processing at all; RNNoise on
      // pure noise still leaves a faint, non-zero signal.
      let broken = raw > 0.003 && clean < 1e-6
      // What the browser actually sends: while our cleaned output clearly has
      // sound, the energy of the outgoing track must grow (a Safari quirk
      // can leave a Web Audio track silent on the wire).
      if (!broken && clean > 0.005) {
        const pc = Object.values(connectionsRef.current)[0]
        if (pc || sfuRef.current) {
          try {
            const stats = sfuRef.current ? await sfuRef.current.outboundAudioReport() : await pc.getStats()
            if (!stats) throw new Error('no stats')
            let energy = null
            stats.forEach((item) => { if (item.type === 'media-source' && item.kind === 'audio' && typeof item.totalAudioEnergy === 'number') energy = item.totalAudioEnergy })
            if (energy !== null) {
              if (lastEnergy !== null && energy <= lastEnergy) broken = true
              lastEnergy = energy
            }
          } catch { /* stats unavailable: only the meters decide */ }
        }
      }
      silent = broken ? silent + 1 : 0
      if (silent >= 3) {
        clearInterval(timer)
        report(token, 'noise.silent', cleaned.engine, { raw: Number(raw.toFixed(4)), clean: Number(clean.toFixed(6)), state })
        // The main engine went quiet: try the lighter one before giving up.
        if (cleaned.engine === 'gtcrn' && rawMicRef.current) {
          try {
            const next = await denoiseTrack(rawMicRef.current, { engine: 'rnnoise' })
            await swapOutgoingAudio(next.track)
            cleaned.stop()
            denoiserRef.current = next
            watchDenoiser(next)
            return
          } catch { /* fall through to the plain microphone */ }
        }
        fallbackToRawMic('went silent')
      }
    }, 1000)
  }
  // A microphone that goes away (unplugged, a headset switched off) is taken
  // again from whatever the browser now offers, through the denoiser as before.
  const reacquireMic = async (deviceId = micChosenRef.current) => {
    if (micBusyRef.current) return false
    micBusyRef.current = true
    let raw
    try {
      try {
        raw = await navigator.mediaDevices.getUserMedia({ audio: deviceId ? { ...AUDIO_CONSTRAINTS, deviceId: { exact: deviceId } } : AUDIO_CONSTRAINTS })
      } catch (err) {
        // The chosen microphone is gone (unplugged): any one will do.
        if (!deviceId) throw err
        raw = await navigator.mediaDevices.getUserMedia({ audio: AUDIO_CONSTRAINTS })
      }
    } catch { micBusyRef.current = false; return false }
    micBusyRef.current = false
    // Joined with no microphone at all: the call gets one now.
    if (!localStreamRef.current) localStreamRef.current = new MediaStream()
    if (!micOnRef.current && micLostRef.current) { micOnRef.current = true; setMicOn(true) }
    micLostRef.current = false
    setMediaWarning((w) => (/microphone/i.test(w) ? '' : w))
    const rawTrack = raw.getAudioTracks()[0]
    if (!rawTrack) return false
    const previous = rawMicRef.current
    rawMicRef.current = rawTrack
    rawTrack.addEventListener('ended', () => { if (rawMicRef.current === rawTrack) reacquireMic() })
    denoiserRef.current?.stop()
    denoiserRef.current = null
    rawTrack.enabled = micLive()
    await swapOutgoingAudio(rawTrack)
    if (previous && previous !== rawTrack) previous.stop()
    startDenoiser(rawTrack, () => false)
    return true
  }
  // Key presses anywhere on the page (board, writing, chat) are passed to the
  // gate, which keeps keyboard clicks out of the microphone.
  useEffect(() => {
    const onKey = (event) => { if (!event.repeat) denoiserRef.current?.keystroke?.() }
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('keyup', onKey, true)
    return () => { window.removeEventListener('keydown', onKey, true); window.removeEventListener('keyup', onKey, true) }
  }, [])
  // Back from another app (iPhone: a call, a voice message, another app that
  // took the microphone): the system leaves our capture muted or silent and
  // never gives it back by itself, so it is taken again.
  useEffect(() => {
    if (status !== 'live') return
    let timer = null
    const check = () => {
      if (document.visibilityState !== 'visible') return
      clearTimeout(timer)
      timer = setTimeout(() => {
        const mic = rawMicRef.current
        if (!mic || !micLive()) return
        const levels = denoiserRef.current?.levels()
        const silent = levels && levels.state === 'running' && levels.raw === 0
        if (mic.readyState === 'ended' || mic.muted || silent) {
          report(token, 'mic.revive', mic.readyState === 'ended' ? 'ended' : mic.muted ? 'muted' : 'silent')
          micRetriesRef.current = 0
          reacquireMic()
        }
      }, 1500)
    }
    document.addEventListener('visibilitychange', check)
    window.addEventListener('focus', check)
    window.addEventListener('pageshow', check)
    // And all the time, not only on coming back: no microphone yet (it was
    // busy or refused at join), a capture that ended or stays muted.
    let mutedTicks = 0
    let silentTicks = 0
    const watchdog = setInterval(() => {
      // A phone can't capture from a hidden page; a computer can.
      if ((isHandheld() && document.visibilityState !== 'visible') || micBusyRef.current) return
      const mic = rawMicRef.current
      if (!mic) { if (micLostRef.current) reacquireMic(); return }
      mutedTicks = mic.muted ? mutedTicks + 1 : 0
      // Exact digital silence from a live capture: another app holds the
      // microphone (a WhatsApp or phone call on Android — Marina,
      // 2026-10-10). The page can't take it away; it asks again every ~12 s,
      // so the sound comes back by itself as soon as that call ends.
      const levels = denoiserRef.current?.levels()
      silentTicks = micLive() && levels?.state === 'running' && levels.raw === 0 ? silentTicks + 1 : 0
      if (mic.readyState === 'ended' || mutedTicks >= 2 || silentTicks >= 4) {
        const why = mic.readyState === 'ended' ? 'ended' : mutedTicks >= 2 ? 'muted' : 'silent'
        mutedTicks = 0; silentTicks = 0
        report(token, 'mic.revive', why)
        reacquireMic()
      }
    }, 3000)
    // A headset plugged in or out, or another default microphone chosen in
    // the system settings: follow it (unless one was picked in More).
    let deviceTimer = null
    const onDevices = () => {
      clearTimeout(deviceTimer)
      deviceTimer = setTimeout(async () => {
        if (micChosenRef.current) {
          const list = await navigator.mediaDevices.enumerateDevices().catch(() => [])
          if (list.some((d) => d.deviceId === micChosenRef.current)) return
          micChosenRef.current = ''
          setMicId('')
        }
        const list = await navigator.mediaDevices.enumerateDevices().catch(() => [])
        // Chrome lists the system default as "default", whose groupId moves to
        // the new device; a capture keeps its own device's groupId.
        const fallback = list.find((d) => d.kind === 'audioinput' && d.deviceId === 'default')
        const currentGroup = rawMicRef.current?.getSettings?.().groupId
        const stillThere = list.some((d) => d.kind === 'audioinput' && d.groupId === currentGroup)
        const sameDefault = rawMicRef.current && stillThere && (!fallback || fallback.groupId === currentGroup)
        if (sameDefault) return
        report(token, 'mic.revive', 'devicechange')
        reacquireMic()
      }, 1000)
    }
    navigator.mediaDevices?.addEventListener?.('devicechange', onDevices)
    return () => {
      clearInterval(watchdog)
      clearTimeout(deviceTimer)
      navigator.mediaDevices?.removeEventListener?.('devicechange', onDevices)
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('focus', check)
      window.removeEventListener('pageshow', check)
    }
  }, [status]) // eslint-disable-line react-hooks/exhaustive-deps

  // Microphone picker (More): the browser's list, refreshed when a device is
  // plugged in or out. Labels only appear once mic access was granted.
  const [mics, setMics] = useState([])
  const [micId, setMicId] = useState('')
  useEffect(() => {
    const refresh = () => navigator.mediaDevices?.enumerateDevices().then((list) => {
      setMics(list.filter((d) => d.kind === 'audioinput' && d.deviceId !== 'default' && d.deviceId !== 'communications'))
    }).catch(() => {})
    refresh()
    navigator.mediaDevices?.addEventListener?.('devicechange', refresh)
    return () => navigator.mediaDevices?.removeEventListener?.('devicechange', refresh)
  }, [status])
  const currentMicId = micId || rawMicRef.current?.getSettings?.().deviceId || ''
  const chooseMic = async (id) => {
    if (await reacquireMic(id)) { micChosenRef.current = id; setMicId(id); setMediaWarning(''); report(token, 'mic.switch', mics.find((m) => m.deviceId === id)?.label?.slice(0, 40) ?? id.slice(0, 8)) }
  }

  // Builds the denoiser for `rawTrack` in the background and swaps its output
  // in when ready; on every failure the plain microphone simply stays.
  const [noiseState, setNoiseState] = useState('starting') // starting | on | browser
  // The others are told whether my sound is already cleaned here, so they
  // don't run it through a second denoiser (see PeerVideo): cleaning twice
  // chewed up quiet syllables, and a phone running two was overloaded.
  const denoisedRef = useRef(false)
  denoisedRef.current = noiseState === 'on'
  useEffect(() => {
    socketRef.current?.emit('mic:state', { muted: !micOnRef.current, denoised: noiseState === 'on' })
  }, [noiseState])
  // Safari sometimes hands out a microphone without echo cancellation even
  // though it was asked for (Anastasia, 2026-10-21: the whole lesson sent the
  // teacher's voice back from her MacBook speakers) — seemingly when the
  // microphone is opened a second time. Let go of it and open it again,
  // once; if it still comes without, tell the person to use headphones.
  const aecRetriesRef = useRef(0)
  const echoCancellationOff = (rawTrack) => {
    if (rawTrack.getSettings?.().echoCancellation !== false) return false
    if (aecRetriesRef.current >= 1) {
      report(token, 'mic.no-aec', 'still off after reopening the microphone')
      setEchoWarning((w) => w ?? { kind: 'no-aec' })
      return false
    }
    aecRetriesRef.current += 1
    report(token, 'mic.no-aec', 'reopening the microphone')
    rawTrack.stop()
    setTimeout(() => { reacquireMic() }, 300)
    return true
  }
  const startDenoiser = (rawTrack, isDisposed) => {
    if (echoCancellationOff(rawTrack)) return
    if (!isDenoiserSupported()) { setNoiseState('browser'); return }
    setNoiseState('starting')
    const t0 = performance.now()
    // A weak computer gets the lighter RNNoise: GTCRN plus a picture
    // background left a 2-core laptop freezing for seconds at a time.
    denoiseTrack(rawTrack, isLowPower() || slowDevice() ? { engine: 'rnnoise' } : {}).then(async (cleaned) => {
      if (isDisposed() || rawMicRef.current !== rawTrack) { cleaned.stop(); return }
      denoiserRef.current = cleaned
      await swapOutgoingAudio(cleaned.track)
      watchDenoiser(cleaned)
      setNoiseState('on')
      const settings = rawTrack.getSettings?.() ?? {}
      report(token, 'noise.on', cleaned.engine, { loadMs: Math.round(performance.now() - t0), sampleRate: settings.sampleRate ?? null, browserFilter: settings.noiseSuppression ?? null, echo: settings.echoCancellation ?? null, senders: Object.keys(connectionsRef.current).length })
    }).catch((err) => {
      console.warn('Noise removal unavailable, using the plain microphone:', err)
      setNoiseState('browser')
      report(token, 'noise.failed', String(err?.message ?? err), { loadMs: Math.round(performance.now() - t0) })
    })
  }
  // Phones may refuse to play the others' sound until a tap: an overlay asks for one.
  const [needsTap, setNeedsTap] = useState(false)
  // Phones: the compact controls row (Leave included) in video mode too.
  const narrow = useNarrow()
  const [warningHidden, setWarningHidden] = useState(false)
  // A new warning shows even after an earlier one was dismissed.
  useEffect(() => { setWarningHidden(false) }, [mediaWarning])
  const [unlockTick, setUnlockTick] = useState(0)
  const unlockPlayback = () => {
    // Inside the tap: play every remote element now, and let the tiles retry.
    document.querySelectorAll('.remote-tile video, .remote-tile audio, .screen-area video').forEach((v) => v.play().catch(() => {}))
    setNeedsTap(false)
    setUnlockTick((n) => n + 1)
  }
  // No "tap to hear" overlay any more (on a phone it only got in the way):
  // the first touch, click or key press anywhere in the call does the same.
  useEffect(() => {
    if (!needsTap) return
    const unlock = () => unlockPlayback()
    const opts = { capture: true, once: true }
    document.addEventListener('pointerdown', unlock, opts)
    document.addEventListener('touchend', unlock, opts)
    document.addEventListener('keydown', unlock, opts)
    return () => {
      document.removeEventListener('pointerdown', unlock, opts)
      document.removeEventListener('touchend', unlock, opts)
      document.removeEventListener('keydown', unlock, opts)
    }
  }, [needsTap])
  const [blurStatus, setBlurStatus] = useState('')
  // The student's board, shown inside the call for everyone in it.
  // Boards this person may show in the call (students' boards, own boards).
  const [boards, setBoards] = useState([])
  // Writing document open in the call, by classroom id; it covers the board.
  const [writingId, setWritingId] = useState(null)
  // In-call text chat (not stored; lives as long as the call page).
  const [chatOpen, setChatOpen] = useState(false)
  const [messages, setMessages] = useState([])
  const [unread, setUnread] = useState(0)
  const chatOpenRef = useRef(false)
  chatOpenRef.current = chatOpen
  // The call's poll (see Poll.jsx); `voted` is only ever known about oneself.
  const [poll, setPoll] = useState(null)
  const [pollComposing, setPollComposing] = useState(false)
  const closePollForm = useCallback(() => setPollComposing(false), [])
  const [boardId, setBoardId] = useState(null)
  const isStaff = user && user.role !== 'STUDENT'
  // A subscriber hosting their own call (Calls plan): link and board, not the teacher's tools.
  const isHost = Boolean(call?.isHost)
  // A partner only looks, so they follow a poll without running one.
  const canRunPoll = isStaff && user.role !== 'PARTNER'
  const isStaffRef = useRef(isStaff)
  // Questions on the board need the AI assistant to be configured.
  const [assistEnabled, setAssistEnabled] = useState(false)
  useEffect(() => {
    if (!isStaff) return
    api.assistStatus().then(({ enabled }) => setAssistEnabled(enabled)).catch(() => {})
  }, [isStaff])
  isStaffRef.current = isStaff
  const boardsRef = useRef([])

  const socketRef = useRef(null)
  const localStreamRef = useRef(null)
  const screenStreamRef = useRef(null)
  const connectionsRef = useRef({})
  // Calls through the media server (utils/sfu.js): the joined room, and
  // whether this call uses it at all (set from the server's join answer).
  const sfuRef = useRef(null)
  const sfuModeRef = useRef(false)
  const localVideoRef = useRef(null)
  const screenVideoRef = useRef(null)
  const drawingCanvasRef = useRef(null)
  const processingCanvasRef = useRef(null)
  const backgroundCanvasRef = useRef(null)
  const animationRef = useRef(null)
  // The blurred picture is what the others get: a canvas track replaces
  // the camera on every connection while the blur is on.
  const blurOutRef = useRef(null) // { canvas, track }
  const blurStreamRef = useRef(null)
  const blurStepsRef = useRef(null) // scratch canvases for the step-by-step blur (Safari)
  const frameRef = useRef(null)
  // The camera as it should go out right now: blurred if the blur is on.
  const outgoingCameraTrack = () => blurOutRef.current?.track ?? localStreamRef.current?.getVideoTracks()[0]

  useEffect(() => {
    if (!user) return
    api.getCall(token)
      .then(({ call }) => {
        setCall(call)
        if (call.scratchBoard) setBoards((prev) => withBoard(prev, call.scratchBoard))
        api.allBoards().then(({ boards }) => setBoards(keepScratch(boards))).catch(() => {})
      })
      .catch((err) => setError(err.message))
  }, [token, user])

  // Joining follows a click: browsers only play the other side's sound after
  // a gesture on the page, and it lets people settle the camera first.
  const canJoin = Boolean(user && call && joined)

  // Before joining, the camera and microphone are already taken and shown in
  // the own tile, so the person can check the picture and pick a background.
  // The same stream is used for the call itself.
  const previewRawRef = useRef(null)
  // The request in flight, so a join while the prompt is still open waits
  // for its answer instead of asking a second time.
  const previewPendingRef = useRef(null)
  const joinedRef = useRef(false)
  joinedRef.current = joined
  const [previewState, setPreviewState] = useState('idle') // idle | asking | ready | denied
  const [previewTry, setPreviewTry] = useState(0)
  const [previewError, setPreviewError] = useState('')
  const [cameraProblem, setCameraProblem] = useState('') // sound works, the camera does not
  // The join screen's microphone check (MicCheck): a picked microphone
  // replaces the preview's audio track, and the call goes on with it.
  const [previewMicKey, setPreviewMicKey] = useState(0)
  const micCheckRef = useRef(null)
  const choosePreviewMic = async (id, how) => {
    const raw = previewRawRef.current
    if (!raw || !id) return
    try {
      const next = await navigator.mediaDevices.getUserMedia({ audio: { ...AUDIO_CONSTRAINTS, deviceId: { exact: id } } })
      const track = next.getAudioTracks()[0]
      raw.getAudioTracks().forEach((t) => { raw.removeTrack(t); t.stop() })
      track.enabled = micOnRef.current
      raw.addTrack(track)
      micChosenRef.current = id
      setMicId(id)
      setPreviewMicKey((n) => n + 1)
      report(token, 'mic.switch', `preview ${how}: ${track.label?.slice(0, 40) ?? id.slice(0, 8)}`)
    } catch (err) {
      report(token, 'mic.switch', `preview ${how} failed`, { name: err?.name ?? null })
    }
  }
  useEffect(() => {
    if (!user || !call || joined) return
    let disposed = false
    setPreviewState('asking')
    // The denoiser's files start downloading now, so they are in by the time
    // the person joins — they are small, but the link may be slow.
    preloadDenoiser()
    // Same idea for blur: its WASM runtime is ~2.5MB, the single biggest
    // reason turning blur on sometimes has a visible "Loading the blur
    // model…" pause. Idempotent (videoProcessor.initialize() is a no-op
    // once initialized), so it's cheap even if blur never gets turned on.
    videoProcessor.initialize().catch(() => {})
    previewPendingRef.current = (async () => {
      let raw = null
      setCameraProblem('')
      try {
        raw = await navigator.mediaDevices.getUserMedia({ audio: AUDIO_CONSTRAINTS, video: true })
      } catch (first) {
        try {
          raw = await navigator.mediaDevices.getUserMedia({ audio: AUDIO_CONSTRAINTS })
          // The microphone works, the camera does not: say why instead of
          // showing an empty picture.
          setCameraProblem(mediaErrorText(first).replace('them', 'the camera').replace('no microphone was found', 'no camera was found'))
          report(token, 'media.camera', 'preview', { name: first?.name ?? null, message: String(first?.message ?? '').slice(0, 120) })
        } catch (err) {
          setPreviewError(mediaErrorText(err))
          report(token, 'media.denied', 'preview', { name: err?.name ?? null, message: String(err?.message ?? '').slice(0, 120), first: first?.name ?? null })
        }
      }
      if (disposed && !joinedRef.current) { raw?.getTracks().forEach((t) => t.stop()); return }
      previewRawRef.current = raw
      if (!disposed) {
        setPreviewState(raw ? 'ready' : 'denied')
        if (raw && localVideoRef.current) {
          localVideoRef.current.srcObject = new MediaStream(raw.getVideoTracks())
          localVideoRef.current.play().catch(() => {})
        }
      }
    })().finally(() => { previewPendingRef.current = null })
    return () => {
      disposed = true
      // Leaving the page without joining: let the devices go.
      if (!joinedRef.current) { previewRawRef.current?.getTracks().forEach((t) => t.stop()); previewRawRef.current = null }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, Boolean(call), joined, previewTry])

  // A phone must not dim and lock mid-lesson: hold a screen wake lock while
  // in the call, and take it again when the tab comes back to the front.
  useEffect(() => {
    if (!canJoin || !navigator.wakeLock) return
    let lock = null
    const acquire = async () => {
      try { lock = await navigator.wakeLock.request('screen') } catch { /* not allowed: nothing to do */ }
    }
    const onVisible = () => { if (document.visibilityState === 'visible') acquire() }
    acquire()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      lock?.release().catch(() => {})
    }
  }, [canJoin])

  useEffect(() => {
    if (!canJoin) return
    let disposed = false

    let iceServers = ICE_SERVERS
    const createConnection = (peerId, peerName) => {
      const pc = new RTCPeerConnection({ iceServers })
      const stream = localStreamRef.current
      // While the screen is being shared, a newcomer gets the screen in the
      // camera's place, like everyone else.
      const screen = screenStreamRef.current?.getVideoTracks()[0]
      if (stream) stream.getTracks().forEach((track) => pc.addTrack(track.kind === 'video' ? (screen ?? blurOutRef.current?.track ?? track) : track, stream))
      // Without a camera or microphone of our own we still need to receive
      // theirs: an offer with no media lines would carry nothing back.
      for (const kind of ['audio', 'video']) {
        if (!stream?.getTracks().some((t) => t.kind === kind)) pc.addTransceiver(kind, { direction: 'recvonly' })
      }

      pc.ontrack = (event) => {
        setPeers((prev) => ({ ...prev, [peerId]: { ...(prev[peerId] ?? { name: peerName }), stream: event.streams[0] } }))
      }
      pc.onicecandidate = (event) => {
        if (event.candidate) socketRef.current.emit('ice-candidate', { to: peerId, candidate: event.candidate })
      }
      // A dropped path (Wi-Fi to mobile data, a router hiccup) gets a fresh
      // ICE round instead of a dead call: a "disconnected" that lasts, or a
      // "failed", sends a restart offer. Both sides may try; glare is handled.
      let restartTimer = null
      const restart = async () => {
        if (connectionsRef.current[peerId] !== pc || pc.signalingState === 'closed') return
        try {
          pc.restartIce?.()
          const offer = await pc.createOffer({ iceRestart: true })
          await pc.setLocalDescription(offer)
          socketRef.current?.emit('offer', { to: peerId, offer })
        } catch (err) { console.error('ICE restart failed:', err) }
      }
      pc.oniceconnectionstatechange = () => {
        clearTimeout(restartTimer)
        if (pc.iceConnectionState !== 'new' && pc.iceConnectionState !== 'checking') report(token, 'net.state', pc.iceConnectionState, { peer: peerName })
        if (pc.iceConnectionState === 'failed') restart()
        else if (pc.iceConnectionState === 'disconnected') restartTimer = setTimeout(() => { if (pc.iceConnectionState === 'disconnected') restart() }, 4000)
      }
      pc.onconnectionstatechange = () => { if (pc.connectionState === 'connected') limitVideoRef.current?.() }
      connectionsRef.current[peerId] = pc
      return pc
    }

    const start = async () => {
      // An extension (a WebRTC blocker, some VPN and crypto-wallet add-ons)
      // can remove the browser's call engine: nothing connects, silently.
      if (typeof window.RTCPeerConnection !== 'function') {
        report(token, 'webrtc.missing', navigator.userAgent.slice(0, 120))
        setMediaWarning('Video calls are switched off in this browser — usually by an extension (a WebRTC blocker, a VPN or privacy add-on). Turn it off for this site, or open the lesson in another browser or an incognito window. / Видеозвонки отключены в этом браузере — обычно расширением (блокировщик WebRTC, VPN, защита приватности). Отключите его для этого сайта или откройте урок в другом браузере или в режиме инкогнито.')
      }
      // TURN relay credentials, when the server has a relay configured.
      try { iceServers = (await api.iceServers()).iceServers } catch { /* STUN only */ }
      setStatus('requesting-media')
      try {
        const audioConstraints = AUDIO_CONSTRAINTS
        if (previewPendingRef.current) await previewPendingRef.current
        if (disposed) return
        let raw = previewRawRef.current
        previewRawRef.current = null
        if (raw && !raw.getTracks().some((t) => t.readyState === 'live')) raw = null
        if (!raw) {
          try {
            raw = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints, video: true })
          } catch (err) {
            // A busy or missing camera must not take the microphone down with it.
            raw = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints })
            report(token, 'media.camera', 'join', { name: err?.name ?? null, message: String(err?.message ?? '').slice(0, 120) })
            setMediaWarning(`The camera is not working: ${mediaErrorText(err).replace('them', 'the camera')} — you joined with sound only, the others cannot see you.`)
            setCameraOn(false)
          }
        } else if (!raw.getVideoTracks().length) {
          setMediaWarning('Camera is not available — joining with sound only.')
          setCameraOn(false)
        }
        if (disposed) { raw.getTracks().forEach((t) => t.stop()); return }
        // What was switched off on the preview stays off in the call.
        raw.getVideoTracks().forEach((t) => { t.enabled = cameraOnRef.current })
        raw.getAudioTracks().forEach((t) => { t.enabled = micLive() })
        rawMicRef.current = raw.getAudioTracks()[0] ?? null
        if (rawMicRef.current) {
          const rawTrack = rawMicRef.current
          rawTrack.addEventListener('ended', () => { if (!disposed && rawMicRef.current === rawTrack) reacquireMic() })
        }
        const stream = new MediaStream(raw.getVideoTracks())
        // The own picture (and its blur) starts at once; the audio joins the
        // stream as soon as the denoiser is ready.
        if (localVideoRef.current) { localVideoRef.current.srcObject = stream; localVideoRef.current.play().catch(() => {}) }
        // Outgoing audio: the plain microphone right away (the browser's own
        // filter is on it), replaced by the neural denoiser's output as soon
        // as that is ready — however long its files take on a slow link.
        const audio = rawMicRef.current
        if (audio) startDenoiser(audio, () => disposed)
        if (audio) stream.addTrack(audio)
        localStreamRef.current = stream
      } catch (err) {
        report(token, 'media.denied', 'join', { name: err?.name ?? null, message: String(err?.message ?? '').slice(0, 120) })
        setMediaWarning(`Camera and microphone are off — others will not see or hear you: ${mediaErrorText(err)}. The call keeps trying to connect the microphone.`)
        micLostRef.current = true
        setCameraOn(false)
        setMicOn(false)
        micOnRef.current = false
      }
      if (disposed) return
      setStatus('connecting')

      const socket = io({ withCredentials: true })
      socketRef.current = socket
      const peerInfo = createPeerInfo()

      // Joins the media server room the server named in its join answer and
      // sends what we already send (the cleaned microphone, the camera or
      // its blurred copy, a shared screen). Retries a few times; a room
      // joined for an id we no longer have (a reconnect in between) is left.
      const connectSfu = async (access, forSocket, peerCount, attempt = 1) => {
        const t0 = performance.now()
        try {
          // Loaded only for calls that use it (it is a big library).
          const { joinSfu } = await import('../utils/sfu')
          let self = null
          let wasConnected = false
          let lostReportedAt = 0
          const sfu = await joinSfu({
            url: access.url,
            token: access.token,
            onStream: (identity, name, stream, screen) => setPeers((prev) => (!prev[identity] && !stream && !screen ? prev : { ...prev, [identity]: peerInfo.withMedia(identity, prev[identity], name, { stream, screen }) })),
            onLeft: (identity) => setPeers((prev) => { if (!prev[identity]) return prev; const next = { ...prev }; delete next[identity]; return next }),
            // Once a minute at most: a hidden page can stay so for a whole lesson.
            onQualityLost: ({ rebuild, sent }) => {
              if (!rebuild && Date.now() - lostReportedAt < 60000) return
              lostReportedAt = Date.now()
              report(token, 'sfu.lost', rebuild ? 'rebuild' : 'kept', { sent, hidden: document.hidden, cameraOn: cameraOnRef.current })
            },
            onState: (state, info) => {
              if (state === 'connected') wasConnected = true
              if (state !== 'connected') report(token, 'sfu.state', state, {})
              // The media connection alone was lost (the socket is still up, so
              // nothing else would rejoin): sound and picture stopped until a
              // reload — Lubov twice on 2026-10-08. Joined again in a moment.
              // Only a connection that had worked: one that never connects is
              // the retry below (attempts 1–5), or it looped every 2 s (Arina,
              // 2026-10-14, a network that lets nothing through).
              if (state === 'disconnected' && !info?.leaving && wasConnected) {
                setTimeout(() => {
                  if (disposed || socketRef.current !== forSocket || !forSocket.connected) return
                  if (sfuRef.current && sfuRef.current !== self) return
                  report(token, 'sfu.rejoin', 'lost', {})
                  connectSfu(access, forSocket, peerCount, 1)
                }, 1500)
              }
            }
          })
          self = sfu
          if (disposed || socketRef.current !== forSocket || !forSocket.connected) { sfu.leave(); return }
          sfuRef.current?.leave()
          sfuRef.current = sfu
          const audio = localStreamRef.current?.getAudioTracks()[0]
          if (audio) await sfu.setAudio(audio)
          const video = cameraOnRef.current ? outgoingCameraTrack() : null
          if (video) await sfu.setVideo(video)
          const screen = screenStreamRef.current?.getVideoTracks()[0]
          if (screen) await sfu.setScreen(screen, screenStreamRef.current?.getAudioTracks()[0] ?? null)
          setMediaWarning((w) => (w === SFU_TROUBLE ? '' : w))
          report(token, 'sfu.on', 'connected', { ms: Math.round(performance.now() - t0), peers: peerCount, attempt })
        } catch (err) {
          report(token, 'sfu.failed', String(err?.message ?? err).slice(0, 120), { attempt })
          // This page's code is older than the server's (a deploy since it was
          // opened): its media-server part is gone — load the new version.
          if (/dynamically imported module|Importing a module script failed|Failed to fetch dynamically/i.test(String(err?.message ?? err))) {
            const { reloadForNewVersion } = await import('../utils/reload')
            if (reloadForNewVersion()) return
          }
          if (disposed || socketRef.current !== forSocket) return
          setMediaWarning(SFU_TROUBLE)
          if (attempt < 5) setTimeout(() => connectSfu(access, forSocket, peerCount, attempt + 1), 3000 * attempt)
        }
      }

      // Only a first connection that fails ends here (signed out, call
      // closed). Once in the call, a lost connection — a server restart, a
      // Wi-Fi blip — shows "reconnecting" and socket.io keeps trying; it
      // used to replace the whole lesson with "Cannot join".
      socket.on('connect_error', (err) => {
        if (connectedBefore) setMediaWarning(RECONNECTING)
        else setError(err.message)
      })

      socket.on('offer', async ({ from, offer }) => {
        // Through the media server nobody connects person to person.
        if (sfuModeRef.current) return
        const pc = connectionsRef.current[from] ?? createConnection(from, peers[from]?.name ?? 'Participant')
        // Both sides offered at once: the one with the smaller id keeps its
        // offer and ignores the other's; the other drops its own and answers.
        if (pc.signalingState === 'have-local-offer') {
          if (socket.id < from) return
          await pc.setLocalDescription({ type: 'rollback' })
        }
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(offer))
          const answer = await pc.createAnswer()
          await pc.setLocalDescription(answer)
          socket.emit('answer', { to: from, answer })
        } catch (err) { console.error('Offer rejected:', err) }
      })
      socket.on('answer', async ({ from, answer }) => {
        const pc = connectionsRef.current[from]
        // A late answer to an offer that was rolled back or replaced is ignored.
        if (!pc || pc.signalingState !== 'have-local-offer') return
        try { await pc.setRemoteDescription(new RTCSessionDescription(answer)) } catch (err) { console.error('Answer rejected:', err) }
      })
      socket.on('ice-candidate', async ({ from, candidate }) => {
        const pc = connectionsRef.current[from]
        if (pc && candidate) {
          try { await pc.addIceCandidate(new RTCIceCandidate(candidate)) } catch (err) { console.error('ICE error:', err) }
        }
      })
      // The host made the scratch board of a call with no student: everyone
      // already here goes to it (phones only get the Board button).
      socket.on('call:scratch-board', (board) => {
        if (!board?.id) return
        setBoards((prev) => withBoard(prev, board))
        if (!isMobile()) setBoardId((current) => current ?? board.id)
      })
      socket.on('user-joined', ({ id: peerId, name, userId }) => {
        peerInfo.set(peerId, { name, muted: false, userId })
        setPeers((prev) => ({ ...prev, [peerId]: { name, stream: null, muted: false, userId } }))
        // A student arriving in a call with no board yet brings their board up.
        if (isStaffRef.current && userId) {
          setBoardId((current) => current ?? boardsRef.current.find((b) => b.studentId === userId)?.id ?? null)
        }
        // The newcomer needs to know whether I am muted or sharing my screen.
        socket.emit('mic:state', { muted: !micOnRef.current, denoised: denoisedRef.current })
        if (screenStreamRef.current) socket.emit('screen-share-start')
      })
      socket.on('mic:state', ({ from, muted, denoised }) => {
        peerInfo.patch(from, { muted, denoised })
        setPeers((prev) => (prev[from] ? { ...prev, [from]: { ...prev[from], muted, denoised } } : prev))
      })
      socket.on('user-left', (peerId) => {
        peerInfo.forget(peerId)
        connectionsRef.current[peerId]?.close()
        delete connectionsRef.current[peerId]
        setPeers((prev) => { const next = { ...prev }; delete next[peerId]; return next })
      })
      // This person joined again from another tab or device: that one is
      // the call now; this copy lets go of its camera and microphone.
      socket.on('call:replaced', () => {
        sfuRef.current?.leave(); sfuRef.current = null
        Object.values(connectionsRef.current).forEach((pc) => pc.close())
        connectionsRef.current = {}
        localStreamRef.current?.getTracks().forEach((t) => t.stop())
        rawMicRef.current?.stop()
        denoiserRef.current?.stop()
        blurStreamRef.current?.getTracks().forEach((t) => t.stop())
        socket.disconnect()
        setError('You joined this call again from another tab or device, so it was closed here.')
      })
      socket.on('screen-share-started', ({ from }) => {
        peerInfo.patch(from, { sharing: true })
        setPeers((prev) => (prev[from] ? { ...prev, [from]: { ...prev[from], sharing: true } } : prev))
      })
      socket.on('screen-share-stopped', ({ from }) => {
        peerInfo.patch(from, { sharing: false })
        setPeers((prev) => (prev[from] ? { ...prev, [from]: { ...prev[from], sharing: false } } : prev))
      })
      socket.on('chat:message', (message) => {
        setMessages((prev) => [...prev.slice(-200), { ...message, mine: message.from === socket.id }])
        if (!chatOpenRef.current) setUnread((n) => n + 1)
      })
      socket.on('poll:state', (next) => {
        setPoll((prev) => next && { ...next, voted: prev?.id === next.id && Boolean(prev.voted) })
      })
      socket.on('drawing', ({ x0, y0, x1, y1, color }) => {
        const canvas = drawingCanvasRef.current
        if (!canvas) return
        const ctx = canvas.getContext('2d')
        ctx.strokeStyle = color ?? '#ff3b30'
        ctx.lineWidth = 3
        ctx.lineCap = 'round'
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke()
      })

      // Runs on the first connection and again after every reconnect (a
      // Wi-Fi blip, a laptop waking up, a server restart): the room is
      // joined afresh and every peer connection is made again, since the
      // others now know us under a new id.
      let connectedBefore = false
      socket.on('connect', () => {
        if (connectedBefore) {
          // Our id changed: the media server room is joined again under it.
          sfuRef.current?.leave(); sfuRef.current = null
          Object.values(connectionsRef.current).forEach((pc) => pc.close())
          connectionsRef.current = {}
          peerInfo.clear()
          setPeers({})
          // boards was only ever fetched once, at mount — a board assigned
          // or reshared from another tab/session while this one sat through
          // a reconnect (a deploy, a Wi-Fi blip) stayed invisible here,
          // which is how a single-student board ended up looking like
          // ownerless "material" and offering the whole roster instead of
          // just that student.
          api.allBoards().then(({ boards }) => setBoards(keepScratch(boards))).catch(() => {})
        }
        connectedBefore = true
        setMediaWarning((w) => (w === RECONNECTING ? '' : w))
        socket.emit('join-call', token, async (response) => {
          if (response?.error) { setError(response.error); return }
          // Phones start with the video; the board and writing are under More.
          if (response.boardId && !isMobile()) setBoardId(response.boardId)
          if (response.docId && !isMobile()) setWritingId(response.docId)
          sfuModeRef.current = Boolean(response.sfu)
          setPoll(response.poll ?? null)
          for (const peer of response.peers) {
            const info = { name: peer.name, muted: Boolean(peer.muted), denoised: peer.denoised, sharing: Boolean(peer.sharing), userId: peer.userId }
            peerInfo.set(peer.id, info)
            setPeers((prev) => ({ ...prev, [peer.id]: { ...info, stream: prev[peer.id]?.stream ?? null } }))
            if (response.sfu) continue
            const pc = createConnection(peer.id, peer.name)
            const offer = await pc.createOffer()
            await pc.setLocalDescription(offer)
            socket.emit('offer', { to: peer.id, offer })
          }
          if (response.sfu) connectSfu(response.sfu, socket, response.peers.length)
          socket.emit('mic:state', { muted: !micOnRef.current, denoised: denoisedRef.current })
          setStatus('live')
        })
      })
      socket.on('disconnect', () => setMediaWarning(RECONNECTING))
    }

    start()

    return () => {
      disposed = true
      sfuRef.current?.leave(); sfuRef.current = null
      socketRef.current?.disconnect()
      Object.values(connectionsRef.current).forEach((pc) => pc.close())
      connectionsRef.current = {}
      localStreamRef.current?.getTracks().forEach((track) => track.stop())
      rawMicRef.current?.stop()
      denoiserRef.current?.stop()
      denoiserRef.current = null
      blurOutRef.current?.track.stop()
      blurOutRef.current = null
      if (animationRef.current) cancelAnimationFrame(animationRef.current)
    }
  }, [canJoin, token])

  // Blur off: the plain camera goes out again and the canvas track is dropped.
  useEffect(() => {
    if (isBlurEnabled) return
    const out = blurOutRef.current
    if (!out) return
    blurOutRef.current = null
    blurStreamRef.current = null
    swapOutgoingVideo(localStreamRef.current?.getVideoTracks()[0])
    out.track.stop()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isBlurEnabled])

  useEffect(() => {
    if (!isBlurEnabled) return
    let cancelled = false
    videoProcessor.onFrame = (results) => {
      const canvas = processingCanvasRef.current
      const background = backgroundCanvasRef.current
      const video = localVideoRef.current
      if (!canvas || !background || !video) return
      // Composed at call resolution, not the camera's: blurring a 720p frame
      // every tick is what made laptops crawl, and the call sends 640 wide.
      const srcW = video.videoWidth || 640, srcH = video.videoHeight || 480
      const width = Math.min(srcW, OUT_WIDTH)
      const height = Math.round(srcH * (width / srcW))
      if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height }
      if (background.width !== width || background.height !== height) { background.width = width; background.height = height }
      // The camera frame is copied to a plain canvas first: Safari ignores the
      // compositing mode when a <video> is drawn directly, which put the whole
      // sharp frame over the blur on iPhones. A canvas composites correctly.
      const frame = frameRef.current ?? (frameRef.current = document.createElement('canvas'))
      if (frame.width !== width || frame.height !== height) { frame.width = width; frame.height = height }
      frame.getContext('2d').drawImage(results.image, 0, 0, width, height)

      // The blurred frame goes on its own canvas, the person (cut out by the
      // mask) on top. Blurring happens at the video's own resolution, and the
      // frame is drawn a little past the edges so the blur has no transparent
      // rim that would let the sharp video underneath show through.
      const bg = background.getContext('2d')
      const margin = blurAmount * 2
      const picture = bgImageRef.current
      if (picture) {
        // A picture behind the person, cropped to cover the frame.
        const scale = Math.max(width / picture.naturalWidth, height / picture.naturalHeight)
        const sw = width / scale, sh = height / scale
        const focusX = picture.focusX ?? 0.5
        const sx = Math.min(Math.max(0, picture.naturalWidth * focusX - sw / 2), picture.naturalWidth - sw)
        bg.drawImage(picture, sx, (picture.naturalHeight - sh) / 2, sw, sh, 0, 0, width, height)
      } else if (CANVAS_FILTER) {
        bg.save()
        bg.filter = `blur(${blurAmount}px)`
        bg.drawImage(frame, -margin, -margin, width + 2 * margin, height + 2 * margin)
        bg.restore()
      } else {
        // No canvas filter (Safari, so every iPhone): shrink the frame and
        // grow it back. Done in one jump, the stretch showed as big soft
        // squares — "the blur doesn't really work" on phones; halving and
        // doubling a step at a time smooths it into something that reads as
        // a real blur, still cheap (a handful of small drawImage calls).
        const steps = blurStepsRef.current ?? (blurStepsRef.current = [])
        // Matched by eye against Chrome's blur(12px): the old /2 factor left
        // text in the background readable — the blur barely showed on iPhones.
        const factor = Math.max(8, Math.round(blurAmount * 1.35))
        const target = { w: Math.max(8, Math.round(width / factor)), h: Math.max(8, Math.round(height / factor)) }
        const sizes = []
        for (let w = width, h = height; w / 2 >= target.w; w = Math.round(w / 2), h = Math.round(h / 2)) sizes.push({ w: Math.round(w / 2), h: Math.max(1, Math.round(h / 2)) })
        if (!sizes.length) sizes.push(target)
        let source = frame
        sizes.forEach((size, i) => {
          const c = steps[i] ?? (steps[i] = document.createElement('canvas'))
          if (c.width !== size.w || c.height !== size.h) { c.width = size.w; c.height = size.h }
          const x = c.getContext('2d')
          x.imageSmoothingEnabled = true
          x.imageSmoothingQuality = 'high'
          x.clearRect(0, 0, size.w, size.h)
          x.drawImage(source, 0, 0, size.w, size.h)
          source = c
        })
        // Back up through the same sizes, then onto the full frame.
        for (let i = sizes.length - 2; i >= 0; i--) {
          const c = steps[i]
          const x = c.getContext('2d')
          x.drawImage(source, 0, 0, c.width, c.height)
          source = c
        }
        bg.imageSmoothingEnabled = true
        bg.imageSmoothingQuality = 'high'
        bg.drawImage(source, -margin, -margin, width + 2 * margin, height + 2 * margin)
      }

      const ctx = canvas.getContext('2d')
      ctx.save()
      ctx.clearRect(0, 0, width, height)
      ctx.imageSmoothingEnabled = true
      ctx.drawImage(results.segmentationMask, 0, 0, width, height)
      ctx.globalCompositeOperation = 'source-in'
      ctx.drawImage(frame, 0, 0, width, height)
      ctx.restore()

      // The same picture, composed on one canvas, is what goes out.
      let out = blurOutRef.current
      if (!out) {
        const outCanvas = document.createElement('canvas')
        outCanvas.width = width; outCanvas.height = height
        const outStream = outCanvas.captureStream?.(BLUR_FPS)
        const track = outStream?.getVideoTracks()[0]
        if (track) {
          track.enabled = localStreamRef.current?.getVideoTracks()[0]?.enabled ?? true
          out = blurOutRef.current = { canvas: outCanvas, track }
          blurStreamRef.current = outStream
          swapOutgoingVideo(track)
        }
      }
      if (out) {
        if (out.canvas.width !== width || out.canvas.height !== height) { out.canvas.width = width; out.canvas.height = height }
        const o = out.canvas.getContext('2d')
        o.drawImage(background, 0, 0, width, height)
        o.drawImage(canvas, 0, 0, width, height)
      }
    }
    // A frame that fails stops the blur and says why, instead of leaving the
    // toggle on with nothing happening.
    let frames = 0
    let lastDelegate = null
    const fail = (stage, err) => {
      console.error(`Blur ${stage}:`, err)
      report(token, 'blur.failed', `${stage}: ${err?.message ?? err}`, { background, webgl: hasWebGL() })
      cancelled = true
      setMediaWarning(`Blur could not ${stage}: ${err?.message ?? String(err)}`)
      setIsBlurEnabled(false)
    }
    let watchdog = null
    let lastTick = 0
    // How fast the blur really runs on this device: reported once, after
    // ~15 s, so "choppy on my phone" can be told from "not blurring at all".
    const perf = { started: 0, total: 0, max: 0, reported: false, judged: false, freezes: 0, modelTotal: 0, camAt: 0 }
    // The camera's own frame rate: many laptop cameras drop to 5–8 fps in a
    // dim room, which in the blur's fps alone looks like a slow computer.
    let camFrames = 0
    const countCamera = () => {
      const video = localVideoRef.current
      if (cancelled || !video?.requestVideoFrameCallback) return
      video.requestVideoFrameCallback(() => { camFrames += 1; countCamera() })
    }
    countCamera()
    let tick = 0
    let lastPlayNudge = 0
    let cpuRetried = false
    // A hidden tab gets almost no frames — that says nothing about the
    // computer, so the speed check starts over when the page comes back.
    let wasHidden = document.hidden
    const onVisibility = () => { if (document.hidden) wasHidden = true }
    document.addEventListener('visibilitychange', onVisibility)
    const loop = async () => {
      if (cancelled) return
      if (wasHidden && !document.hidden && !perf.judged) {
        wasHidden = false
        perf.started = 0
        perf.frames = 0
        perf.freezes = 0
      }
      // About 15 frames a second is plenty for a mask; the browser's own
      // 60 Hz tick would run the model four times as often for nothing.
      const now = performance.now()
      if (now - lastTick < 1000 / BLUR_FPS) { animationRef.current = requestAnimationFrame(loop); return }
      lastTick = now
      // No camera at all: nothing to blur, and nothing to complain about.
      if (localStreamRef.current && !localStreamRef.current.getVideoTracks().length) { cancelled = true; setIsBlurEnabled(false); return }
      const video = localVideoRef.current
      const liveCamera = localStreamRef.current?.getVideoTracks().some((t) => t.readyState === 'live')
        || video?.srcObject?.getVideoTracks?.().some((t) => t.readyState === 'live')
      // A camera that is live but shows no picture (a phone that paused the
      // element, a tab that came back): nudge it to play, and if it never
      // does, say so rather than sit with the toggle on and nothing happening.
      if (video && liveCamera && !watchdog) {
        watchdog = setTimeout(() => {
          if (!cancelled && frames === 0) {
            fail('start', new Error(`no frames were processed (camera ${video?.videoWidth ?? 0}×${video?.videoHeight ?? 0}, ready ${video?.readyState ?? '?'}, ${video?.paused ? 'paused' : 'playing'})`))
          }
        }, 12000)
      }
      if (video && liveCamera && (video.readyState < 2 || video.paused) && now - lastPlayNudge > 2000) {
        lastPlayNudge = now
        video.play().catch(() => {})
      }
      if (video && video.readyState >= 2 && video.videoWidth) {
        try {
          const t0 = performance.now()
          tick += 1
          if (SEGMENT_EVERY > 1 && tick % SEGMENT_EVERY && videoProcessor.recompose(video)) {
            // An in-between frame: the camera moves on, the mask stays.
          } else if (await videoProcessor.send(video)) {
            const spent = performance.now() - t0
            frames += 1
            // GPU-ok only changes when the model was built again after its
            // mask went empty (a GPU lost mid-session): say so in the log.
            if (lastDelegate === 'GPU-ok' && videoProcessor.delegate !== 'GPU-ok') {
              report(token, 'blur.rebuilt', background, { to: videoProcessor.delegate ?? null, mode: videoProcessor.mode ?? null })
            }
            lastDelegate = videoProcessor.delegate
            perf.frames = (perf.frames ?? 0) + 1
            if (perf.frames === 1) { perf.started = t0; perf.camAt = camFrames }
            perf.total += spent
            // In the worker, the model's own time (the rest is waiting and painting).
            perf.modelTotal += videoProcessor.modelMs ?? 0
            perf.max = Math.max(perf.max, spent)
            if (spent > 1500) perf.freezes += 1
            // Too slow for this computer: the frames pile up and the whole
            // browser stalls — sound and the connection with it. Judged after
            // ~6 s (or two multi-second freezes): switch the background off
            // and remember it for this browser for a while.
            if (!perf.judged && !document.hidden && !wasHidden && (t0 - perf.started > 6000 || perf.freezes >= 2)) {
              perf.judged = true
              const fpsNow = perf.frames / Math.max(1, (t0 - perf.started) / 1000)
              // Judged by what one frame costs, not by how many came: a
              // window behind another one, or on a second screen, gets few
              // ticks from the browser on a perfectly fast computer — that
              // used to switch the blur off (and keep it off) for teachers.
              const avgMs = perf.total / Math.max(1, perf.frames)
              if (avgMs > 120 || perf.freezes >= 2) {
                report(token, 'blur.auto-off', background, { fps: Number(fpsNow.toFixed(1)), avgMs: Math.round(avgMs), freezes: perf.freezes, maxMs: Math.round(perf.max), cores: navigator.hardwareConcurrency ?? null, mode: videoProcessor.mode ?? null, delegate: videoProcessor.delegate ?? null })
                markSlowDevice()
                cancelled = true
                setBackground('none')
                setMediaWarning('Background turned off: this computer is too slow for it, and it was freezing the call. Sound and video will run smoother now.')
                return
              }
            }
            if (!perf.reported && t0 - perf.started > 15000) {
              perf.reported = true
              const seconds = (t0 - perf.started) / 1000
              report(token, 'blur.perf', background, {
                fps: Number((perf.frames / seconds).toFixed(1)), target: BLUR_FPS, avgMs: Math.round(perf.total / frames), maxMs: Math.round(perf.max),
                // Where the model ran: 'worker' / 'page' (phones) / 'page-fallback'
                // (the worker died mid-call), and on what (GPU-ok, GPU, CPU).
                mode: videoProcessor.mode ?? null, delegate: videoProcessor.delegate ?? null,
                modelMs: videoProcessor.mode === 'worker' ? Math.round(perf.modelTotal / Math.max(1, perf.frames)) : null,
                // What the camera itself gives (null where the browser can't count frames).
                cameraFps: localVideoRef.current?.requestVideoFrameCallback ? Number(((camFrames - perf.camAt) / seconds).toFixed(1)) : null,
                cameraAsked: localStreamRef.current?.getVideoTracks()[0]?.getSettings?.().frameRate ?? null,
                camera: `${video.videoWidth}x${video.videoHeight}`, filter: CANVAS_FILTER, segmentEvery: SEGMENT_EVERY, cores: navigator.hardwareConcurrency ?? null
              })
            }
            if (frames === 1) {
              setMediaWarning((w) => (w.startsWith('Blur') ? '' : w))
              report(token, 'blur.on', background, { camera: `${video.videoWidth}x${video.videoHeight}`, sending: Boolean(blurOutRef.current), delegate: videoProcessor.delegate ?? null, mode: videoProcessor.mode ?? null })
            }
            if (frames === 45) {
              // Three seconds in: is the mask telling person from room? And a
              // thumbnail of what was composed, so the result can be seen in the log.
              let thumb
              try {
                const out = blurOutRef.current?.canvas
                if (out) {
                  const t = document.createElement('canvas'); t.width = 96; t.height = Math.round(96 * out.height / out.width)
                  t.getContext('2d').drawImage(out, 0, 0, t.width, t.height)
                  thumb = t.toDataURL('image/jpeg', 0.5).split(',')[1]
                }
              } catch { /* no thumbnail */ }
              report(token, 'blur.mask', background, { delegate: videoProcessor.delegate ?? null, maskMean: Number((videoProcessor.lastMaskMean ?? -1).toFixed(3)), maskMax: Number((videoProcessor.lastMaskMax ?? -1).toFixed(3)), mode: videoProcessor.mode ?? null, sending: Boolean(blurOutRef.current), picture: Boolean(bgImageRef.current), filter: CANVAS_FILTER }, thumb)
            }
          }
        } catch (err) {
          // The GPU path can die mid-call (Safari loses the WebGL context:
          // "GLctx.activeTexture"). Once, rebuild the model on the CPU and
          // carry on, instead of switching the blur off.
          if (!cpuRetried && videoProcessor.delegate !== 'CPU') {
            cpuRetried = true
            report(token, 'blur.cpu-fallback', String(err?.message ?? err).slice(0, 200), { delegate: videoProcessor.delegate ?? null, mode: videoProcessor.mode ?? null })
            try {
              // In the worker mode the page has no model of its own to rebuild
              // (2026-12-15: createImageBitmap failed after Chrome's GPU
              // crashed, and the blur went off): move to the page path instead.
              if (videoProcessor.mode === 'worker') videoProcessor.workerFailed(String(err?.message ?? err))
              else await videoProcessor.createSegmenter('CPU')
              if (!cancelled) animationRef.current = requestAnimationFrame(loop)
              return
            } catch { /* fall through to giving up */ }
          }
          fail('process a frame', err)
          return
        }
      }
      if (!cancelled) animationRef.current = requestAnimationFrame(loop)
    }
    // The runtime and model are a few megabytes: say so while they load.
    // Until the camera shows a picture there is nothing to blur and nothing
    // to complain about (the join screen, a call without a camera).
    if (!hasWebGL()) {
      fail('start', new Error('WebGL is disabled in this browser; the blur needs it'))
    } else {
      if (!videoProcessor.initialized) setBlurStatus('Loading the blur model…')
      videoProcessor.initialize()
        .then(() => {
          if (cancelled) return
          setBlurStatus('')
          loop()
        })
        .catch((err) => fail('start', err))
    }
    return () => {
      cancelled = true
      if (watchdog) clearTimeout(watchdog)
      document.removeEventListener('visibilitychange', onVisibility)
      setBlurStatus('')
      videoProcessor.onFrame = null
      if (animationRef.current) cancelAnimationFrame(animationRef.current)
    }
  }, [isBlurEnabled, blurAmount, background])

  // Camera off releases the device (a disabled track kept the camera's light
  // on); camera on opens it again and puts it back into the call and the blur.
  const cameraBusyRef = useRef(false)
  const setCamera = async (next) => {
    if (cameraBusyRef.current) return
    const stream = localStreamRef.current
    cameraOnRef.current = next
    setCameraOn(next)
    if (blurOutRef.current) blurOutRef.current.track.enabled = next
    if (!stream) return
    if (!next) {
      stream.getVideoTracks().forEach((t) => { t.stop(); stream.removeTrack(t) })
      sfuRef.current?.muteVideo()
      return
    }
    const live = stream.getVideoTracks().find((t) => t.readyState === 'live')
    if (live) {
      live.enabled = true
      if (sfuRef.current) sfuRef.current.setVideo(outgoingCameraTrack()).catch(() => {})
      return
    }
    cameraBusyRef.current = true
    try {
      const fresh = await navigator.mediaDevices.getUserMedia({ video: true })
      const track = fresh.getVideoTracks()[0]
      if (!cameraOnRef.current) { track.stop(); return }
      stream.addTrack(track)
      if (localVideoRef.current) { localVideoRef.current.srcObject = stream; localVideoRef.current.play().catch(() => {}) }
      if (!blurOutRef.current) await swapOutgoingVideo(track)
      else if (sfuRef.current) await sfuRef.current.setVideo(outgoingCameraTrack()).catch(() => {})
    } catch (err) {
      cameraOnRef.current = false
      setCameraOn(false)
      if (blurOutRef.current) blurOutRef.current.track.enabled = false
      setMediaWarning(`Camera is not available (${err?.name === 'NotAllowedError' ? 'not allowed' : err?.message ?? err}).`)
    } finally {
      cameraBusyRef.current = false
    }
  }

  // Every participant sends their video to every other one directly, so in a
  // group each person uploads it two, three times over — upload speed is
  // what ran out and made pictures and sound break up. In a group the camera
  // goes out at 240p/12 fps/200 kbps (180p/120 kbps from five people); a
  // shared screen keeps full size so text stays readable.
  // Sound comes first: audio is marked high priority so a congested link
  // drops picture before voice. The camera budget per copy shrinks with the
  // group and with the upload the browser measures (availOutRef, from the
  // net.health poll); below ~60 kbps a copy the camera is paused for that
  // peer and only voice goes out, until the link recovers.
  const limitVideo = () => {
    const pcs = Object.values(connectionsRef.current)
    const n = pcs.length
    const sharing = Boolean(screenStreamRef.current)
    const avail = availOutRef.current
    for (const pc of pcs) {
      for (const sender of pc.getSenders()) {
        if (!sender.track) continue
        const params = sender.getParameters()
        if (!params.encodings?.length) continue
        const encoding = params.encodings[0]
        if (sender.track.kind === 'audio') {
          encoding.priority = 'high'
          encoding.networkPriority = 'high'
          sender.setParameters(params).catch(() => {})
          continue
        }
        const height = sender.track.getSettings?.().height || 480
        let budget = null, targetHeight = null, fps = null
        if (sharing) {
          if (n >= 2) budget = 500000
        } else if (n >= 4) { budget = 120000; targetHeight = 180; fps = 12 }
        else if (n >= 2) { budget = 200000; targetHeight = 240; fps = 12 }
        if (avail && !sharing) {
          // Leave room for every copy of the voice (~40 kbps each).
          const fair = Math.floor(((avail - 40000 * n) * 0.8) / n)
          if (budget === null || fair < budget) budget = Math.max(0, fair)
          if (budget < 250000) { targetHeight = Math.min(targetHeight ?? 240, budget < 120000 ? 180 : 240); fps = Math.min(fps ?? 15, 12) }
        }
        encoding.active = budget === null || budget >= 60000
        if (budget !== null) encoding.maxBitrate = Math.max(budget, 60000); else delete encoding.maxBitrate
        if (fps) encoding.maxFramerate = fps; else delete encoding.maxFramerate
        encoding.scaleResolutionDownBy = targetHeight ? Math.max(1, height / targetHeight) : 1
        encoding.priority = 'low'
        encoding.networkPriority = 'low'
        if (!sharing) params.degradationPreference = 'maintain-framerate'
        sender.setParameters(params).catch(() => {})
      }
    }
  }
  const limitVideoRef = useRef(null)
  limitVideoRef.current = limitVideo
  const peerCount = Object.keys(peers).length
  useEffect(() => { limitVideo() }, [peerCount, screenStream]) // eslint-disable-line react-hooks/exhaustive-deps
  // Echo, measured every 30 s per person once the call is live: what we send
  // against what each person sends us (loudness only, utils/echoMeter.js).
  useEffect(() => {
    if (status !== 'live') return
    let meter
    try { meter = createEchoMeter() } catch { return }
    echoRef.current = meter
    meter.setSelf(localStreamRef.current?.getAudioTracks()[0] ?? null)
    const strikes = {}
    const timer = setInterval(() => {
      for (const [id, peer] of Object.entries(peersRef.current)) {
        const r = meter.check(id)
        if (!r || (r.selfPeak < 0.02 && r.peerPeak < 0.02)) continue
        // The diag log takes flat values only (nested ones were refused, so
        // not one check reached it in October), and a person has 60 events
        // per 10 minutes: every 2 minutes per person, or at once when it
        // looks like echo.
        const flat = { peer: peer?.name ?? null, sourceCorr: r.source.corr, sourceLagMs: r.source.lagMs, heardCorr: r.heard.corr, heardLagMs: r.heard.lagMs, selfPeak: r.selfPeak, peerPeak: r.peerPeak }
        const lastAt = echoReportedRef.current[id] ?? 0
        if (Date.now() - lastAt >= 120000 || r.source.corr >= 0.6 || r.heard.corr >= 0.6) {
          echoReportedRef.current[id] = Date.now()
          report(token, 'echo.check', 'measured', flat)
        }
        const s = strikes[id] ?? { source: 0, heard: 0 }
        s.source = r.source.corr >= 0.6 && r.peerPeak >= 0.02 ? s.source + 1 : 0
        s.heard = r.heard.corr >= 0.6 && r.selfPeak >= 0.02 ? s.heard + 1 : 0
        strikes[id] = s
        if (s.source === 2) { report(token, 'echo.detected', 'source', flat); setEchoWarning((w) => w ?? { kind: 'source' }) }
        if (s.heard === 2) { report(token, 'echo.detected', 'heard', flat); setEchoWarning((w) => w ?? { kind: 'heard', name: peer?.name ?? 'Someone' }) }
      }
    }, 30000)
    // Someone else talking (anyone we hear above ~-44 dBFS, held 700 ms for
    // the echo's tail) — the denoiser stops raising our microphone and keeps
    // its gate at -48 meanwhile (utils/noiseSuppressor.js).
    let farUntil = 0
    let far = false
    const farTimer = setInterval(() => {
      const now = Date.now()
      if (meter.peerLevel() > 0.006) farUntil = now + 700
      const next = now < farUntil
      if (next !== far) { far = next; denoiserRef.current?.farEnd?.(far) }
    }, 50)
    return () => { clearInterval(timer); clearInterval(farTimer); denoiserRef.current?.farEnd?.(false); meter.stop(); echoRef.current = null }
  }, [status]) // eslint-disable-line react-hooks/exhaustive-deps
  // Which audio each person sends us, for the meter.
  useEffect(() => {
    const meter = echoRef.current
    if (!meter) return
    for (const [id, peer] of Object.entries(peers)) meter.setPeer(id, peer?.stream?.getAudioTracks()[0] ?? null)
  }, [peers, status])

  // The computer can't keep up (a student's browser at 1 frame a second, the
  // board not loading, the sound lagging — 2026-10-06): a once-a-second
  // timer that keeps firing late means the page is starved. Only while the
  // tab is visible — browsers slow down timers in background tabs on purpose.
  useEffect(() => {
    if (status !== 'live') return
    let last = performance.now()
    let warned = false
    const lags = []
    const reset = () => { last = performance.now(); lags.length = 0 }
    document.addEventListener('visibilitychange', reset)
    const timer = setInterval(() => {
      const now = performance.now()
      const lag = now - last - 1000
      last = now
      if (warned || document.visibilityState !== 'visible') return
      lags.push({ at: now, lag })
      while (lags.length && now - lags[0].at > 30000) lags.shift()
      const slow = lags.filter((l) => l.lag > 400).length
      const worst = Math.max(...lags.map((l) => l.lag))
      if (slow >= 6 || (worst > 3000 && slow >= 2)) {
        warned = true
        setSlowWarning(true)
        report(token, 'perf.slow', 'warned', { slowSeconds: slow, worstLagMs: Math.round(worst), cores: navigator.hardwareConcurrency ?? null, memoryGb: navigator.deviceMemory ?? null })
      }
    }, 1000)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', reset) }
  }, [status]) // eslint-disable-line react-hooks/exhaustive-deps

  // Connection quality per peer, every 30 s: path (direct or relay), round
  // trip, loss and what we actually send — the log could not tell a weak
  // home connection from a bug without it.
  useEffect(() => {
    if (status !== 'live') return
    const prev = {}
    const heard = {} // peer → inbound audio energy/duration at the last report
    const lossy = {} // peer → 10-s windows in a row with heavy loss on a direct path
    let tick = 0
    // A direct path that loses a lot (a teacher's voice reached one student
    // with a third of it missing, 2026-10-06): the connection to that person
    // starts again through the TURN relay, which held up for everyone else.
    const toRelay = async (peerId, pc) => {
      const config = pc.getConfiguration()
      const hasTurn = (config.iceServers ?? []).some((s) => [].concat(s.urls ?? s.url ?? []).some((u) => /^turns?:/.test(u)))
      if (!hasTurn || config.iceTransportPolicy === 'relay' || pc.signalingState !== 'stable') return
      try {
        pc.setConfiguration({ ...config, iceTransportPolicy: 'relay' })
        pc.restartIce?.()
        const offer = await pc.createOffer({ iceRestart: true })
        await pc.setLocalDescription(offer)
        socketRef.current?.emit('offer', { to: peerId, offer })
        report(token, 'net.relay', 'switched', { peer: peersRef.current[peerId]?.name ?? null })
      } catch (err) { console.error('Relay switch failed:', err) }
    }
    const sfuPrev = {}
    // Weak-connection mode: incoming sound loss measured every 10 s across
    // everyone. Lubov (2026-10-08) lost 20–45% of what came in, and the
    // voice broke up; the video is what gives way first now: lowered at
    // 8% loss, paused at 20%, back one step after 30 s under 2%.
    const weakPrev = {}
    let weakLevel = 'high', badTicks = 0, goodTicks = 0
    const checkWeak = async (sfu) => {
      let lost = 0, got = 0
      for (const identity of sfu.remoteIds()) {
        const stats = await sfu.remoteReport(identity).catch(() => null)
        stats?.forEach?.((item) => {
          if (item.type !== 'inbound-rtp' || item.kind !== 'audio') return
          const p = weakPrev[identity]
          if (p) { lost += Math.max(0, (item.packetsLost ?? 0) - p.lost); got += Math.max(0, (item.packetsReceived ?? 0) - p.got) }
          weakPrev[identity] = { lost: item.packetsLost ?? 0, got: item.packetsReceived ?? 0 }
        })
      }
      if (got + lost < 50) return
      const pct = (100 * lost) / (got + lost)
      const target = pct >= 20 ? 'off' : pct >= 8 ? 'low' : null
      const order = ['high', 'low', 'off']
      if (target && order.indexOf(target) > order.indexOf(weakLevel)) { badTicks += 1; goodTicks = 0 } else if (pct < 2) { goodTicks += 1; badTicks = 0 } else { badTicks = 0; goodTicks = 0 }
      let next = weakLevel
      if (badTicks >= 2) { next = target; badTicks = 0 }
      else if (goodTicks >= 3 && weakLevel !== 'high') { next = order[order.indexOf(weakLevel) - 1]; goodTicks = 0 }
      if (next === weakLevel) return
      weakLevel = next
      sfu.setIncoming?.(next)
      report(token, 'net.weak', next, { lossPct: Number(pct.toFixed(1)) })
      setMediaWarning((w) => (next === 'high' ? (w === WEAK_NET ? '' : w) : (w ? w : WEAK_NET)))
    }
    const timer = setInterval(async () => {
      let worst = null
      tick += 1
      // Through the media server: one record per person we receive, every 30 s.
      if (sfuRef.current) {
        await checkWeak(sfuRef.current).catch(() => {})
        if (tick % 3) return
        const sfu = sfuRef.current
        const ids = sfu.remoteIds()
        for (const identity of ids) {
          try {
            const stats = await sfu.remoteReport(identity)
            if (!stats) continue
            const byId = {}
            let pair = null, lost = 0, got = 0, energy = null, duration = null, level = null
            stats.forEach((item) => {
              byId[item.id] = item
              if (item.type === 'candidate-pair' && item.nominated && item.state === 'succeeded') pair = item
              if (item.type === 'inbound-rtp' && item.kind === 'audio') { lost = item.packetsLost ?? 0; got = item.packetsReceived ?? 0; energy = item.totalAudioEnergy ?? null; duration = item.totalSamplesDuration ?? null; level = item.audioLevel ?? null }
            })
            const p = sfuPrev[identity]
            sfuPrev[identity] = { lost, got, energy, duration }
            const dl = p ? lost - p.lost : 0, dg = p ? got - p.got : 0
            report(token, 'net.health', 'sfu', {
              peer: peersRef.current[identity]?.name ?? null, peers: ids.length, mode: 'sfu',
              path: pair ? `${byId[pair.localCandidateId]?.candidateType}/${byId[pair.localCandidateId]?.protocol ?? ''}` : null,
              rttMs: pair?.currentRoundTripTime != null ? Math.round(pair.currentRoundTripTime * 1000) : null,
              inLossPct: dg + dl > 0 ? Number(((100 * dl) / (dg + dl)).toFixed(1)) : null,
              inAudioLevel: level != null ? Number(level.toFixed(3)) : null,
              heardLevel: p && energy != null && p.energy != null && duration > p.duration ? Number(Math.sqrt(Math.max(0, energy - p.energy) / (duration - p.duration)).toFixed(4)) : null
            })
          } catch { /* stats unavailable */ }
        }
        return
      }
      for (const [peerId, pc] of Object.entries(connectionsRef.current)) {
        try {
          const stats = await pc.getStats()
          const byId = {}
          stats.forEach((item) => { byId[item.id] = item })
          let pair = null, outBytes = 0, inLost = 0, inPackets = 0, outVideo = null, inAudio = null, inEnergy = null, inDuration = null
          stats.forEach((item) => {
            if (item.type === 'candidate-pair' && item.nominated && item.state === 'succeeded') pair = item
            if (item.type === 'outbound-rtp') { outBytes += item.bytesSent ?? 0; if (item.kind === 'video') outVideo = item }
            if (item.type === 'inbound-rtp') {
              inLost += item.packetsLost ?? 0; inPackets += item.packetsReceived ?? 0
              if (item.kind === 'audio') { inAudio = item.audioLevel ?? null; inEnergy = item.totalAudioEnergy ?? null; inDuration = item.totalSamplesDuration ?? null }
            }
          })
          const direct = pair && byId[pair.localCandidateId]?.candidateType !== 'relay' && byId[pair.remoteCandidateId]?.candidateType !== 'relay'
          if (pair?.availableOutgoingBitrate) worst = worst === null ? pair.availableOutgoingBitrate * Object.keys(connectionsRef.current).length : Math.min(worst, pair.availableOutgoingBitrate * Object.keys(connectionsRef.current).length)
          const p = prev[peerId]
          const now = Date.now()
          prev[peerId] = { outBytes, inLost, inPackets, now }
          if (p) {
            const lost10 = inLost - p.inLost, got10 = inPackets - p.inPackets
            const heavy = direct && got10 + lost10 > 100 && lost10 / (got10 + lost10) > 0.15
            lossy[peerId] = heavy ? (lossy[peerId] ?? 0) + 1 : 0
            if (lossy[peerId] >= 3) { lossy[peerId] = 0; toRelay(peerId, pc) }
          }
          if (!p || tick % 3) continue
          const lost = inLost - p.inLost, got = inPackets - p.inPackets
          // What we actually heard from this person over the last 30 s: the
          // average level of their decoded audio (0 = nothing reached us).
          const h = heard[peerId]
          heard[peerId] = { inEnergy, inDuration }
          const heardLevel = h && inEnergy != null && h.inEnergy != null && inDuration > h.inDuration
            ? Number(Math.sqrt(Math.max(0, inEnergy - h.inEnergy) / (inDuration - h.inDuration)).toFixed(4))
            : null
          report(token, 'net.health', pc.connectionState, {
            peer: peersRef.current[peerId]?.name ?? null, peers: Object.keys(connectionsRef.current).length,
            path: pair ? `${byId[pair.localCandidateId]?.candidateType}/${byId[pair.remoteCandidateId]?.candidateType}` : null,
            rttMs: pair?.currentRoundTripTime != null ? Math.round(pair.currentRoundTripTime * 1000) : null,
            outKbps: Math.round(((outBytes - p.outBytes) * 8) / (now - p.now)),
            availOutKbps: pair?.availableOutgoingBitrate ? Math.round(pair.availableOutgoingBitrate / 1000) : null,
            inLossPct: got + lost > 0 ? Number(((100 * lost) / (got + lost)).toFixed(1)) : null,
            inAudioLevel: inAudio != null ? Number(inAudio.toFixed(3)) : null,
            heardLevel,
            limited: outVideo?.qualityLimitationReason ?? null, sendHeight: outVideo?.frameHeight ?? null
          })
        } catch { /* stats unavailable */ }
      }
      // Re-tune only on a real change (>25 %), so the picture doesn't pump.
      const old = availOutRef.current
      if (worst !== null && (old === null || Math.abs(worst - old) / old > 0.25)) { availOutRef.current = worst; limitVideoRef.current?.() }
    }, 10000)
    return () => clearInterval(timer)
  }, [status]) // eslint-disable-line react-hooks/exhaustive-deps

  // Opens or closes everything the microphone goes out through: Mic, and a
  // recording playing on this device (see playbackHold).
  const applyMic = () => {
    const live = micLive()
    if (rawMicRef.current) rawMicRef.current.enabled = live
    if (denoiserRef.current) denoiserRef.current.track.enabled = live
    localStreamRef.current?.getAudioTracks().forEach((t) => { t.enabled = live })
  }
  const toggleTrack = (kind) => () => {
    if (kind === 'video') { setCamera(!cameraOnRef.current); return }
    const next = !micOnRef.current
    micOnRef.current = next
    applyMic()
    setMicOn(next)
    socketRef.current?.emit('mic:state', { muted: !next, denoised: denoisedRef.current })
  }
  // The diag log hears of a hold at most once a minute (60 events per 10
  // minutes per person, and a student may press ▶/⏸ many times).
  const holdReportedRef = useRef(0)
  useEffect(() => onLocalPlayback((on) => {
    if (playbackHoldRef.current === on) return
    playbackHoldRef.current = on
    setPlaybackHold(on)
    applyMic()
    if (on && rawMicRef.current && Date.now() - holdReportedRef.current > 60000) {
      holdReportedRef.current = Date.now()
      report(token, 'mic.hold', 'local playback', { micOn: micOnRef.current })
    }
  }), []) // eslint-disable-line react-hooks/exhaustive-deps
  // On the join screen the same switches act on the preview stream.
  const togglePreview = (kind) => {
    const raw = previewRawRef.current
    if (kind === 'audio') {
      const next = !micOnRef.current
      micOnRef.current = next
      raw?.getAudioTracks().forEach((t) => { t.enabled = next })
      setMicOn(next)
    } else {
      const next = !cameraOnRef.current
      cameraOnRef.current = next
      raw?.getVideoTracks().forEach((t) => { t.enabled = next })
      if (blurOutRef.current) blurOutRef.current.track.enabled = next
      setCameraOn(next)
    }
  }

  // Through the media server the screen goes out beside the camera, so the
  // others keep seeing the sharer's face. On a direct call it goes out in
  // place of the camera (no renegotiation needed); the camera comes back
  // when sharing stops.
  const swapOutgoingVideo = async (track) => {
    const isScreen = Boolean(track) && track === screenStreamRef.current?.getVideoTracks()[0]
    if (sfuRef.current && track) {
      await (isScreen ? sfuRef.current.setScreen(track, screenStreamRef.current?.getAudioTracks()[0] ?? null) : sfuRef.current.setVideo(track)).catch((err) => console.error('Media server: video not sent', err))
    }
    // A camera change while the screen is shown waits for the share to end.
    if (!isScreen && screenStreamRef.current) { limitVideoRef.current?.(); return }
    for (const pc of Object.values(connectionsRef.current)) {
      const sender = pc.getSenders().find((s) => s.track?.kind === 'video')
      if (sender && track) await sender.replaceTrack(track).catch(() => {})
    }
    limitVideoRef.current?.()
  }
  const stopSharing = async () => {
    const stream = screenStreamRef.current
    screenStreamRef.current = null
    await sfuRef.current?.setScreen(null).catch(() => {})
    stream?.getTracks().forEach((t) => t.stop())
    setScreenSoundNote('')
    setScreenStream(null)
    await swapOutgoingVideo(outgoingCameraTrack())
    socketRef.current?.emit('screen-share-stop')
  }
  const shareScreen = async () => {
    if (screenStreamRef.current) { await stopSharing(); return }
    try {
      // A Retina screen at full size is ~5K pixels a frame: heavy to send and
      // no sharper for the viewer. Full HD at 15 fps, tuned for crisp text.
      // With sound: Chrome/Edge offer "Also share tab audio" for a tab (and
      // system sound for the whole screen on Windows), so a video or a
      // listening exercise played there reaches the others. Kept raw — echo
      // cancelling and noise suppression would eat the music. Only the media
      // server carries it (sfu.js); a direct call shares the picture only.
      // Chrome's picker opens on its Tabs list (Galina, 2026-12-01: a sound in
      // another tab went unheard — a whole screen or window on a Mac has none),
      // leaves out the lesson's own tab and lets the teacher switch to another
      // tab without stopping.
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface: 'browser', width: { max: 1920 }, height: { max: 1080 }, frameRate: { max: 15 } },
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        systemAudio: 'include',
        selfBrowserSurface: 'exclude',
        surfaceSwitching: 'include'
      })
      const screenTrack = stream.getVideoTracks()[0]
      const screenSound = stream.getAudioTracks()[0]
      setScreenSoundNote(!screenSound
        ? 'Your screen is shared without sound. To let the others hear a video or a recording, share a browser tab and keep “Also share tab audio” on.'
        : sfuRef.current ? '' : 'The others see your screen but do not hear its sound in this call.')
      report(token, 'screen.share', screenSound ? 'with sound' : 'no sound', { surface: screenTrack?.getSettings?.().displaySurface ?? null, sfu: Boolean(sfuRef.current) })
      if (screenTrack && 'contentHint' in screenTrack) screenTrack.contentHint = 'detail'
      screenStreamRef.current = stream
      setScreenStream(stream)
      if (screenVideoRef.current) screenVideoRef.current.srcObject = stream
      await swapOutgoingVideo(stream.getVideoTracks()[0])
      socketRef.current?.emit('screen-share-start')
      stream.getVideoTracks()[0].onended = () => { if (screenStreamRef.current) stopSharing() }
    } catch (err) {
      console.error('Screen share cancelled:', err)
    }
  }

  boardsRef.current = boards
  // The same board can now appear once per classroom it belongs to (its
  // owner's shelf, plus any student it's shared into) — prefer the row for
  // this call's own classroom, then any row that names the board's actual
  // student, so lessonClassroomId/boardStudents below don't depend on array
  // order. That matters even outside a call tied to that classroom: opening
  // a specific student's board from the picker during an untied call should
  // still send mistakes/vocabulary to that student, not nowhere.
  // Every row this exact board has because it's shared with a student —
  // its owner's own shelf entry has none — i.e. who it's actually assigned
  // to, not the teacher's whole roster.
  const boardAssignees = boards.filter((b) => b.id === boardId && b.studentId)
  const currentBoard = boardAssignees.find((b) => b.classroomId === call?.classroomId)
    ?? (boardAssignees.length === 1 ? boardAssignees[0] : null)
    ?? boards.find((b) => b.id === boardId)
    ?? null
  // Mistakes and vocabulary go to the student of the lesson: the board's own
  // student when it has exactly one, or — on a teacher's own board used as
  // material for several students at once — the one this call was started for.
  const lessonClassroomId = boardAssignees.length === 1
    ? boardAssignees[0].classroomId
    : (boardAssignees.find((b) => b.classroomId === call?.classroomId)?.classroomId ?? call?.classroomId ?? null)
  // Shared with exactly one student: no choice to make. Shared with several
  // (a pair/group lesson): choose among just those. Shared with none (pure
  // material): still offer the teacher's whole roster, same as always.
  const boardStudents = !isStaff || boardAssignees.length === 1
    ? null
    : (boardAssignees.length > 1
        ? boardAssignees.map((b) => ({ classroomId: b.classroomId, name: b.student }))
        : [...new Map(boards.filter((b) => b.studentId && b.teacherId === user.id).map((b) => [b.classroomId, { classroomId: b.classroomId, name: b.student }])).values()]
      ).sort((a, b) => (a.classroomId === call?.classroomId ? -1 : b.classroomId === call?.classroomId ? 1 : a.name.localeCompare(b.name)))

  // A call started from a student's page opens that student's board as soon
  // as the teacher is in; a student joining later starts on it too (the
  // join answer carries it), and from then on each side is on its own.
  const autoOpened = useRef(false)
  useEffect(() => {
    if (status !== 'live' || autoOpened.current || !call) return
    // On a phone the call starts with the video; the board is under More.
    if (isMobile() && !requestedBoard) { autoOpened.current = true; return }
    if (requestedBoard || call.classroomId || call.boardId) {
      const wanted = requestedBoard && isStaff
        ? boards.find((b) => b.id === requestedBoard)
        // The board the call was started on, else the classroom's own.
        : (call.boardId && boards.find((b) => b.id === call.boardId)) ||
          (call.classroomId ? boards.find((b) => b.classroomId === call.classroomId) : null)
      if (!wanted) return
      autoOpened.current = true
      setBoardId((current) => current ?? wanted.id)
      return
    }
    // A call with no student and no specific board requested: one scratch
    // board for everyone in it, so there is always something to write on —
    // it goes away with the call instead of piling up in My boards. A host
    // who arrives first makes it; the server hands later ones the same board.
    if (call.scratchBoard) {
      autoOpened.current = true
      setBoardId((current) => current ?? call.scratchBoard.id)
      return
    }
    if (isStaff || isHost) {
      autoOpened.current = true
      api.createScratchBoard(token)
        .then(({ board }) => { setBoards((prev) => withBoard(prev, board)); setBoardId((current) => current ?? board.id) })
        .catch(() => { autoOpened.current = false })
    }
  }, [status, isStaff, isHost, call, boards, requestedBoard, token])

  // Classrooms whose writing can be opened here: the students the open
  // board is assigned to, else the call's own, else the one behind the open
  // board, else those of the students present.
  const writingChoices = (() => {
    const seen = new Map()
    // A teacher is offered only her own students' writing, never a
    // colleague's, even in the colleague's call (Galina, 2026-10-20).
    const mine = (classroomId) => !isStaff || boards.some((b) => b.classroomId === classroomId && b.teacherId === user.id)
    const add = (classroomId, label) => { if (classroomId && !seen.has(classroomId) && mine(classroomId)) seen.set(classroomId, label) }
    // A board assigned to Natalia and Alex offers exactly their two
    // writings — not the whole roster, and not just the one student the
    // call happened to be started from.
    if (isStaff && boardAssignees.length) {
      const ordered = [...boardAssignees].sort((a, b) => (a.classroomId === call?.classroomId ? -1 : b.classroomId === call?.classroomId ? 1 : (a.student ?? '').localeCompare(b.student ?? '')))
      for (const b of ordered) add(b.classroomId, b.student ?? 'Student')
      return [...seen].map(([id, label]) => ({ id, label }))
    }
    // A student only ever gets their own writing; the call may belong to
    // another student's classroom in a group lesson.
    if (call?.classroomId && (isStaff || boards.some((b) => b.classroomId === call.classroomId))) {
      add(call.classroomId, boards.find((b) => b.classroomId === call.classroomId)?.student ?? 'Student')
      return [...seen].map(([id, label]) => ({ id, label }))
    }
    if (currentBoard?.studentId) add(currentBoard.classroomId, currentBoard.student)
    for (const peer of Object.values(peers)) {
      const board = boards.find((b) => b.studentId && b.studentId === peer.userId)
      if (board) add(board.classroomId, board.student)
    }
    if (!isStaff) for (const b of boards) if (b.studentId === user.id) add(b.classroomId, 'My writing')
    // Nothing contextual (no student here yet): offer my students' writing.
    if (!seen.size && isStaff) for (const b of boards) if (b.studentId) add(b.classroomId, b.student)
    return [...seen].map(([id, label]) => ({ id, label }))
  })()
  const openWriting = (id) => setWritingId(id)
  const closeWriting = () => {
    setWritingId(null)
    socketRef.current?.emit('doc:close')
  }

  const sendChat = (text) => {
    if (text.trim()) socketRef.current?.emit('chat:message', { text })
  }
  const toggleChat = () => {
    setChatOpen((open) => !open)
    setUnread(0)
  }

  // Board mode: the call controls sit exactly between the board chip and
  // the zoom group, not in the middle of the whole width.
  const controlsRef = useRef(null)
  const boardRef = useRef(null)
  useEffect(() => {
    if (!boardId || writingId) return
    const align = () => {
      const controls = controlsRef.current
      if (window.innerWidth <= 720) { if (controls) { controls.style.left = ''; controls.style.transform = '' } return }
      const chip = document.querySelector('.board-chip')
      const zoom = document.querySelector('.board-corner-right')
      if (!controls) return
      if (!chip || !zoom) { controls.style.left = ''; controls.style.transform = ''; return }
      const a = chip.getBoundingClientRect().right
      const b = zoom.getBoundingClientRect().left
      const host = controls.offsetParent?.getBoundingClientRect() ?? { left: 0 }
      const width = controls.getBoundingClientRect().width
      const left = Math.max(a + 8, Math.min((a + b) / 2 - width / 2, b - width - 8))
      controls.style.left = `${left - host.left}px`
      controls.style.transform = 'none'
    }
    align()
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(align) : null
    for (const el of [controlsRef.current, document.querySelector('.board-chip'), document.querySelector('.board-corner-right')]) if (el) observer?.observe(el)
    window.addEventListener('resize', align)
    const timer = setInterval(align, 500)
    return () => { observer?.disconnect(); window.removeEventListener('resize', align); clearInterval(timer); if (controlsRef.current) { controlsRef.current.style.left = ''; controlsRef.current.style.transform = '' } }
  }, [boardId, writingId])

  // …and Cam / Mic right under the camera tiles, where they're easy to find
  // (Galina, 2026-10-28). Only on a computer; a phone keeps one row.
  const camMicRef = useRef(null)
  const camMicApart = Boolean(boardId && !writingId && !narrow)
  useEffect(() => {
    if (!camMicApart) return
    const place = () => {
      const box = camMicRef.current
      if (!box) return
      const host = box.offsetParent?.getBoundingClientRect() ?? { top: 0, left: 0 }
      const tiles = document.querySelector('.stage.board-mode .tiles:not(.tiles-tucked)')
      const area = tiles?.getBoundingClientRect()
      const last = tiles?.lastElementChild?.getBoundingClientRect()
      // Under the last tile, but never below the tiles' own area.
      const top = area && last ? Math.min(last.bottom, area.bottom - box.offsetHeight) + 8 : (area?.top ?? host.top + 60)
      // Left-aligned with the tiles (Galina, 2026-10-29).
      box.style.left = `${area ? area.left - host.left : 12}px`
      box.style.top = `${Math.max(top - host.top, 12)}px`
    }
    place()
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(place) : null
    const tiles = document.querySelector('.stage.board-mode .tiles')
    if (tiles) observer?.observe(tiles)
    window.addEventListener('resize', place)
    const timer = setInterval(place, 500)
    return () => { observer?.disconnect(); window.removeEventListener('resize', place); clearInterval(timer) }
  }, [camMicApart])

  // Remembered so "Board" goes back to it after Writing, without a picker.
  const lastBoardRef = useRef(null)
  useEffect(() => { if (boardId) lastBoardRef.current = boardId }, [boardId])
  const preferredBoardId = lastBoardRef.current ?? (call?.boardId && boards.some((b) => b.id === call.boardId) ? call.boardId : null) ?? (call?.classroomId ? boards.find((b) => b.classroomId === call.classroomId)?.id : null)
  const openBoard = (id) => { setBoardId(id); if (writingId) { setWritingId(null); socketRef.current?.emit('doc:close') } }
  const closeBoard = () => {
    setBoardId(null)
    socketRef.current?.emit('board:close')
  }

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      window.prompt('Copy this link:', window.location.href)
    }
  }

  if (error) {
    return (
      <div className="centered">
        <div className="card">
          <h2>Cannot join</h2>
          <p className="error">{error}</p>
          <Link className="button" to="/classroom">Back</Link>
        </div>
      </div>
    )
  }

  if (authLoading) return <div className="centered">Loading…</div>
  // Calls are for people on the platform: sign in first, then come back here.
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(`/call/${token}`)}`} replace />
  if (!call) return <div className="centered">Loading…</div>

  if (!joined) {
    const phone = isHandheld()
    return (
      <div className="auth-page">
        <div className="card join-card">
          <h1>{call.title ?? 'Video call'}</h1>
          <p className="muted">{call.host} · {call.schoolName}</p>
          <div className={`video-tile local preview ${previewState}`}>
            <video ref={localVideoRef} autoPlay muted playsInline />
            <canvas ref={backgroundCanvasRef} className={isBlurEnabled ? 'blur-layer' : 'blur-layer hidden'} />
            <canvas ref={processingCanvasRef} className={isBlurEnabled ? 'blur-layer' : 'blur-layer hidden'} />
            {previewState === 'ready' && !cameraOn && <span className="preview-off">Camera is off</span>}
            {previewState === 'ready' && (
              <div className="preview-switches">
                <button type="button" className={`round ${cameraOn ? 'on' : 'off'}`} onClick={() => togglePreview('video')} title={cameraOn ? 'Turn camera off' : 'Turn camera on'}>Cam</button>
                <button type="button" className={`round ${micOn ? 'on' : 'off'}`} onClick={() => togglePreview('audio')} title={micOn ? 'Mute microphone' : 'Unmute microphone'}>Mic</button>
              </div>
            )}
            {previewState === 'ready' && cameraProblem && (
              <span className="preview-note">
                The camera is not working: {cameraProblem}. The others will not see you.{' '}
                <button type="button" className="link-button" onClick={() => setPreviewTry((n) => n + 1)}>Try again</button>
              </span>
            )}
            {previewState === 'asking' && <span className="preview-note">Allow the camera and microphone in the browser prompt…</span>}
            {previewState === 'denied' && (
              <span className="preview-note">
                Camera and microphone are off — the others will not see or hear you{previewError ? `: ${previewError}` : ''}.{' '}
                <button type="button" className="link-button" onClick={() => setPreviewTry((n) => n + 1)}>Try again</button>
              </span>
            )}
            {blurStatus && <span className="preview-note">{blurStatus}</span>}
          </div>
          {previewState === 'ready' && (
            <MicCheck
              stream={previewRawRef.current}
              streamKey={previewMicKey}
              currentId={micId || previewRawRef.current?.getAudioTracks()[0]?.getSettings?.().deviceId || ''}
              onChoose={choosePreviewMic}
              onResult={(r) => { micCheckRef.current = r }}
            />
          )}
          <>
              <div className="more-label">Background</div>
              <div className="bg-picker">
                <button type="button" className={`bg-thumb plain ${background === 'none' ? 'active' : ''}`} onClick={() => setBackground('none')}>None</button>
                <button type="button" className={`bg-thumb plain ${background === 'blur' ? 'active' : ''}`} onClick={() => setBackground('blur')}>Blur</button>
                {BACKGROUNDS.map((scene) => (
                  <button key={scene.id} type="button" className={`bg-thumb ${background === scene.id ? 'active' : ''}`} style={{ backgroundImage: `url(${scene.src})` }} onClick={() => setBackground(scene.id)} title={scene.label}>
                    <span>{scene.label}</span>
                  </button>
                ))}
              </div>
          </>
          <button onClick={() => {
            primeDenoiser()
            const r = micCheckRef.current
            if (r) report(token, 'mic.check', r.verdict, { bestDb: r.bestDb, mic: previewRawRef.current?.getAudioTracks()[0]?.label?.slice(0, 40) ?? null })
            setJoined(true)
          }} autoFocus>Join call</button>
          <Link className="ghost button" to="/classroom">Back</Link>
          <Link className="muted check-link" to="/audio-check">Check my microphone and noise removal</Link>
        </div>
      </div>
    )
  }

  // Leaving returns to the student this call belongs to.
  const leaveTo = call.classroomId ? `/classroom/${call.classroomId}${call.kind === 'TRIAL' && isStaff ? '?trial=1' : ''}` : '/classroom'

  return (
    <div className={`lesson-page ${boardId || writingId ? 'board-mode' : ''} ${writingId ? 'writing-mode' : ''}`}>
      <header className="topbar">
        <div className="nav-identity row-actions">
          <Link className="ghost back-link" to={leaveTo}>← Back</Link>
          <div>
            <strong>{call.title ?? 'Video call'}</strong>
            <span className="muted"> · {call.host}</span>
          </div>
        </div>
        <div className="row-actions">
          <button className="ghost" onClick={copyLink}>{copied ? 'Link copied' : 'Copy invite link'}</button>
          <Link className="ghost" to={leaveTo}>Leave</Link>
        </div>
      </header>

      {status === 'requesting-media' && (
        <div className="banner">Waiting for camera and microphone access — please allow it in the browser prompt.</div>
      )}
      {status !== 'requesting-media' && mediaWarning && !warningHidden && (
        <div className="banner warning">
          {mediaWarning}
          <button className="banner-close" onClick={() => setWarningHidden(true)} title="Hide">×</button>
        </div>
      )}
      {screenSoundNote && (
        <div className="banner warning">
          {screenSoundNote}
          <button className="banner-close" onClick={() => setScreenSoundNote('')} title="Hide">×</button>
        </div>
      )}
      {echoWarning && (
        <div className="banner warning">
          {echoWarning.kind === 'no-aec'
            ? 'Your browser has switched off echo cancelling for the microphone, so the others may hear themselves. Please put on headphones (or use Chrome). / Браузер отключил подавление эха — собеседники могут слышать себя. Пожалуйста, наденьте наушники (или откройте урок в Chrome).'
            : echoWarning.kind === 'source'
            ? 'Echo: your microphone picks up the others from your speakers and sends their voices back — they hear themselves. Please put on headphones, or turn your speakers down.'
            : `Echo: ${echoWarning.name}'s microphone sends your voice back to you. Ask them to put on headphones or turn their speakers down.`}
          <button className="banner-close" onClick={() => setEchoWarning(null)} title="Hide">×</button>
        </div>
      )}
      {slowWarning && (
        <div className="banner warning">
          Your computer can't keep up with the call — the sound may lag and the board may not load. Close other tabs and windows (including other windows of this platform, in any browser) and heavy programs, then reload this page.
          <button className="banner-close" onClick={() => setSlowWarning(false)} title="Hide">×</button>
        </div>
      )}
      {blurStatus && <div className="banner">{blurStatus}</div>}
      {playbackHold && micOn && status === 'live' && (
        <div className="banner" role="status">
          While the audio plays, your microphone is off for the others. / Пока играет аудио, ваш микрофон выключен для остальных.
        </div>
      )}

      <div className="view-pane">
        <Reactions socketRef={socketRef} ready={status === 'live'} />
        <VideoGrid
          peers={peers}
          micOn={micOn}
          board={(writingId || boardId) ? (
            <>
              {writingId && (
            <Writing
              socketRef={socketRef}
              classroomId={writingId}
              user={user}
              title="Writing"
              subtitle={writingChoices.find((c) => c.id === writingId)?.label ?? boards.find((b) => b.classroomId === writingId)?.student}
              onClose={closeWriting}
              wordPicker={!isStaff}
              backLabel={boardId ? '← Back to board' : '← Back'}
              embedded
            />
              )}
              {/* The board stays mounted under Writing, so switching back is instant. */}
              {boardId && (
            <div style={{ display: writingId ? 'none' : 'contents' }}>
            <Whiteboard
              ref={boardRef}
              socketRef={socketRef}
              boardId={boardId}
              title={currentBoard?.title ?? 'Board'}
              subtitle={currentBoard?.student ?? currentBoard?.owner ?? undefined}
              onClose={closeBoard}
              backLabel="← Back"
              // Writing is in the call controls; the chip stays lean.
              canSpotlight={isStaff}
              wordPicker={!isStaff}
              focusElementId={searchParams.get('focus')}
              onMistake={isStaff && (lessonClassroomId || boardStudents?.length) ? (body, chosen) => api.addMistake(chosen ?? lessonClassroomId, { ...body, boardId }) : undefined}
              onMistakeRemoved={isStaff ? (elementId) => api.deleteMistakeByElement(elementId).catch(() => {}) : undefined}
              onAddWords={lessonClassroomId || boardStudents?.length || currentBoard?.classroomId ? (words, chosen) => api.addBoardWords(words, chosen ?? lessonClassroomId ?? currentBoard.classroomId) : undefined}
              onRecentWords={lessonClassroomId || boardStudents?.length || currentBoard?.classroomId ? (chosen) => api.recentBoardWords(chosen ?? lessonClassroomId ?? currentBoard.classroomId) : undefined}
              students={boardStudents?.length ? boardStudents : null}
              assistEnabled={assistEnabled}
              onAssist={isStaff
                ? async (mode, words) => {
                    const { items } = await api.assist(mode, words)
                    return items
                  }
                : undefined}
              loadDriveAudio={isStaff ? loadDriveAudio : undefined}
              onAddDriveAudio={isStaff ? (fileId) => api.driveAudioToBoard(fileId, boardId) : undefined}
              onUploadImage={boardId
                ? async (blob) => {
                    try {
                      const { src } = await api.uploadImageToBoard(boardId, blob)
                      return src
                    } catch (err) {
                      // A banner, not the error page: the lesson goes on.
                      setMediaWarning(`The picture was not added: ${err.message}`)
                      return null
                    }
                  }
                : undefined}
            />
            </div>
              )}
            </>
          ) : null}
          screenStream={screenStream}
          // «Back to board» over a shared screen: closes Writing, and opens the
          // usual board when none is open yet.
          onShowBoard={boardId && !writingId ? undefined : (boardId ? () => closeWriting() : preferredBoardId ? () => openBoard(preferredBoardId) : undefined)}
          onPlaybackBlocked={() => setNeedsTap(true)}
          unlockTick={unlockTick}
          connectionsRef={connectionsRef}
          sfuRef={sfuRef}
          localVideoRef={localVideoRef}
          screenVideoRef={screenVideoRef}
          drawingCanvasRef={drawingCanvasRef}
          processingCanvasRef={processingCanvasRef}
          backgroundCanvasRef={backgroundCanvasRef}
          isBlurEnabled={isBlurEnabled}
          socketRef={socketRef}
        />
      </div>

      <Poll
        socketRef={socketRef}
        poll={poll}
        onVoted={(id) => setPoll((p) => (p?.id === id ? { ...p, voted: true } : p))}
        isStaff={isStaff}
        canRun={canRunPoll}
        composing={pollComposing}
        onCloseComposer={closePollForm}
      />

      {chatOpen && (
        <CallChat messages={messages} onSend={sendChat} onClose={toggleChat} />
      )}

      <Controls
        ref={controlsRef}
        camMicRef={camMicApart ? camMicRef : null}
        compact={Boolean(boardId || writingId) || narrow}
        onReact={(emoji) => socketRef.current?.emit('reaction', { emoji })}
        onPoll={canRunPoll ? () => setPollComposing((v) => !v) : undefined}
        pollActive={pollComposing || Boolean(poll?.open)}
        pollRunning={Boolean(poll?.open)}
        onSticker={boardId && !writingId ? (sticker) => boardRef.current?.addSticker(sticker) : undefined}
        onToggleCamera={toggleTrack('video')}
        onToggleMicrophone={toggleTrack('audio')}
        cameraOn={cameraOn}
        micOn={micOn}
        onLeave={boardId || writingId || narrow ? () => navigate(leaveTo) : undefined}
        onCopyLink={isStaff || isHost ? copyLink : undefined}
        copied={copied}
        chatOpen={chatOpen}
        unread={unread}
        onToggleChat={toggleChat}
        writingChoices={writingChoices}
        writingId={writingId}
        onOpenWriting={openWriting}
        onCloseWriting={closeWriting}
        onShareScreen={shareScreen}
        hasScreenStream={Boolean(screenStream)}
        boards={boards}
        boardId={boardId}
        preferredBoardId={preferredBoardId}
        onOpenBoard={openBoard}
        onCloseBoard={closeBoard}
        isBlurEnabled={isBlurEnabled}
        blurInRow={!isStaff}
        onBlurToggle={() => setBackground((b) => (b === 'none' ? 'blur' : 'none'))}
        background={background}
        onBackgroundChange={setBackground}
        noiseState={noiseState}
        mics={mics}
        micId={currentMicId}
        onMicChange={chooseMic}
        blurAmount={blurAmount}
        onBlurChange={setBlurAmount}
      />
    </div>
  )
}
