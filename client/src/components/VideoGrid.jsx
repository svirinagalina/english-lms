import { useEffect, useRef, useState } from 'react'
import { denoiseTrack } from '../utils/noiseSuppressor'
import { api } from '../api'
import { isLowPower } from '../utils/device'
import { amplify, savedVolume, saveVolume, wakePlayback, MAX_VOLUME } from '../utils/playbackGain'

// A phone doesn't clean what it hears: the sender's side already did (or
// its own denoiser runs on the phone's microphone), and a second neural
// denoiser on a phone's CPU made both sounds crackle.
const RECEIVER_CAN_CLEAN = !isLowPower()

// A crossed-out microphone, shown on a tile whose owner is muted.
function MutedIcon() {
  return (
    <span className="tile-muted" title="Microphone is off">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 .4 1.5" />
        <path d="M15 9.3V6a3 3 0 0 0-5.5-1.7" />
        <path d="M19 11a7 7 0 0 1-9.8 6.4M5 11a7 7 0 0 0 1.2 3.9" />
        <path d="M12 18v3M8 21h8" />
        <path d="M3 3l18 18" />
      </svg>
    </span>
  )
}

// A loudspeaker: crossed out at 0, an extra wave above 100%.
function SpeakerIcon({ volume }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11 5L6 9H2v6h4l5 4V5z" />
      {volume === 0 ? <path d="M23 9l-6 6M17 9l6 6" /> : <path d="M15.5 8.5a5 5 0 0 1 0 7" />}
      {volume > 1 && <path d="M19 5a10 10 0 0 1 0 14" />}
    </svg>
  )
}

function PeerVideo({ stream, name, userId, muted, denoised, onBlocked, unlockTick, getPeerConnection }) {
  const ref = useRef(null)
  const audioRef = useRef(null)
  // The other side's sound is cleaned here as well, before it is played:
  // whatever their microphone path did, the room noise stops at this end.
  const cleanedRef = useRef(null)
  const [cleanedTrack, setCleanedTrack] = useState(null)

  // This person's volume on this screen (utils/playbackGain.js), 0–300%.
  // At 100% nothing changes; otherwise their sound (the cleaned copy when
  // there is one) goes through a gain and the louder copy plays in
  // `loudRef`, with the other two elements muted.
  const loudRef = useRef(null)
  const chainRef = useRef(null)
  const liveRef = useRef(false)
  const volumeKey = userId ? `u:${userId}` : `n:${name ?? ''}`
  const [volume, setVolume] = useState(() => savedVolume(volumeKey))
  const volumeRef = useRef(volume)
  volumeRef.current = volume
  const [boostFailed, setBoostFailed] = useState(false)
  const [trackTick, setTrackTick] = useState(0)
  // Exactly one element is heard: the louder copy, else the cleaned copy,
  // else the <video> itself.
  const route = () => {
    if (ref.current) ref.current.muted = Boolean(cleanedRef.current || liveRef.current)
    if (audioRef.current) audioRef.current.muted = liveRef.current
  }

  // Attach after mount, not during render: a peer whose stream is already
  // known when its tile first appears would otherwise never get it. A phone
  // may refuse to play sound without a tap: the page then asks for one.
  useEffect(() => {
    const video = ref.current
    if (!video) return
    if (video.srcObject !== stream) video.srcObject = stream
    if (stream) video.play().catch((err) => { if (err?.name === 'NotAllowedError') onBlocked?.() })
    audioRef.current?.play().catch((err) => { if (err?.name === 'NotAllowedError') onBlocked?.() })
    if (loudRef.current?.srcObject) loudRef.current.play().catch((err) => { if (err?.name === 'NotAllowedError') onBlocked?.() })
  }, [stream, unlockTick])

  // Cleaned here only when the sender's own denoiser isn't running (it
  // failed, or an old page that doesn't say): cleaning twice ate syllables.
  const cleanHere = RECEIVER_CAN_CLEAN && denoised !== true
  useEffect(() => {
    if (!stream || !cleanHere) return
    let gone = false
    let watchdog = null
    const teardown = () => {
      clearInterval(watchdog)
      cleanedRef.current?.stop(); cleanedRef.current = null
      setCleanedTrack(null)
      if (audioRef.current) audioRef.current.srcObject = null
      route()
    }
    const attach = async () => {
      const track = stream.getAudioTracks()[0]
      if (!track || cleanedRef.current) return
      try {
        const cleaned = await denoiseTrack(track, { boost: false })
        if (gone || stream.getAudioTracks()[0] !== track) { cleaned.stop(); return }
        cleanedRef.current = cleaned
        const audio = audioRef.current
        const video = ref.current
        if (!audio || !video) { cleaned.stop(); cleanedRef.current = null; return }
        audio.srcObject = new MediaStream([cleaned.track])
        setCleanedTrack(cleaned.track)
        route()
        audio.play().catch((err) => { if (err?.name === 'NotAllowedError') onBlocked?.() })
        api.diag({ kind: 'receive.on', message: cleaned.engine, details: { peer: name ?? '' } })
        // Output gone quiet while the other side is audible: back to the plain sound.
        let silent = 0
        let ticks = 0
        watchdog = setInterval(() => {
          const { raw, clean, state } = cleaned.levels()
          ticks += 1
          // What actually arrives from this peer, and whether only the cleaned copy is audible.
          if (ticks === 15 || ticks % 30 === 0) {
            // The browser's own figure for what arrives on this track (inbound-rtp),
            // independent of the audio engine's meter.
            ;(async () => {
              let inbound = null
              try {
                const pc = getPeerConnection?.()
                if (pc) {
                  const stats = await pc.getStats()
                  stats.forEach((item) => { if (item.type === 'inbound-rtp' && item.kind === 'audio') inbound = { level: item.audioLevel ?? null, energy: item.totalAudioEnergy ?? null, packets: item.packetsReceived ?? null } })
                }
              } catch { /* stats unavailable */ }
              api.diag({ kind: 'receive.health', message: cleaned.engine, details: { peer: name ?? '', incoming: Number(raw.toFixed(4)), cleaned: Number(clean.toFixed(5)), state, videoMuted: Boolean(video.muted), audioPaused: Boolean(audio.paused), audioVolume: audio.volume, inLevel: inbound?.level ?? null, inEnergy: inbound?.energy ?? null, inPackets: inbound?.packets ?? null } })
            })()
          }
          if (state !== 'running') cleaned.resume()
          silent = raw > 0.003 && clean < 1e-6 ? silent + 1 : 0
          if (silent >= 3) {
            api.diag({ kind: 'receive.silent', message: cleaned.engine, details: { raw: Number(raw.toFixed(4)), clean: Number(clean.toFixed(6)), state } })
            teardown()
          }
        }, 1000)
      } catch (err) {
        api.diag({ kind: 'receive.failed', message: String(err?.message ?? err) })
      }
    }
    attach()
    // The audio track often arrives after the video one, on the same stream.
    const onAdd = () => attach()
    stream.addEventListener('addtrack', onAdd)
    return () => {
      gone = true
      stream.removeEventListener('addtrack', onAdd)
      teardown()
    }
  }, [stream, cleanHere])

  // The audio track can arrive after the tile, on the same stream.
  useEffect(() => {
    if (!stream) return undefined
    const bump = () => setTrackTick((n) => n + 1)
    stream.addEventListener('addtrack', bump)
    stream.addEventListener('removetrack', bump)
    return () => { stream.removeEventListener('addtrack', bump); stream.removeEventListener('removetrack', bump) }
  }, [stream])

  // A person known by name first and by account a moment later keeps what
  // was saved for the account.
  const keyRef = useRef(volumeKey)
  useEffect(() => {
    if (keyRef.current === volumeKey) return
    keyRef.current = volumeKey
    const saved = savedVolume(volumeKey)
    if (saved !== 1) setVolume(saved)
  }, [volumeKey])

  // A new connection (a reconnect, another device) gets another try.
  useEffect(() => { setBoostFailed(false) }, [stream])

  const boosting = volume !== 1 && !boostFailed
  useEffect(() => {
    if (!boosting || !stream) return undefined
    const track = cleanedTrack ?? stream.getAudioTracks()[0]
    const loud = loudRef.current
    if (!track || !loud) return undefined
    let chain
    try {
      chain = amplify(track, volumeRef.current)
    } catch (err) {
      api.diag({ kind: 'volume.failed', message: String(err?.message ?? err), details: { peer: name ?? '' } })
      setBoostFailed(true)
      return undefined
    }
    chainRef.current = chain
    // The plain sound keeps playing until the engine really runs: a slider
    // must never leave someone silent.
    const goLive = (on) => {
      if (liveRef.current === on) return
      liveRef.current = on
      if (on) {
        loud.srcObject = new MediaStream([chain.track])
        loud.play().catch((err) => { if (err?.name === 'NotAllowedError') onBlocked?.() })
      } else {
        loud.srcObject = null
      }
      route()
    }
    if (chain.context.state === 'running') goLive(true)
    let paused = 0
    let silent = 0
    const watchdog = setInterval(() => {
      const { in: input, out, state } = chain.levels()
      if (state !== 'running') {
        chain.context.resume().catch(() => {})
        paused += 1
        if (paused >= 2) goLive(false)
        return
      }
      paused = 0
      if (!liveRef.current) { goLive(true); return }
      // Sound going in, nothing coming out: back to the plain sound for good.
      silent = volumeRef.current > 0 && input > 0.003 && out < 1e-6 ? silent + 1 : 0
      if (silent >= 3) {
        api.diag({ kind: 'volume.silent', message: `${Math.round(volumeRef.current * 100)}%`, details: { peer: name ?? '', in: Number(input.toFixed(4)), state } })
        goLive(false)
        setBoostFailed(true)
      }
    }, 1000)
    return () => {
      clearInterval(watchdog)
      goLive(false)
      chain.stop()
      if (chainRef.current === chain) chainRef.current = null
    }
  }, [stream, cleanedTrack, boosting, trackTick])

  // Moving the slider changes the gain at once; the log hears of it once
  // it has settled, with whether the louder copy is really what plays.
  const firstVolume = useRef(true)
  useEffect(() => {
    chainRef.current?.setVolume(volume)
    if (firstVolume.current) {
      firstVolume.current = false
      if (volume === 1) return undefined
    }
    const timer = setTimeout(() => {
      api.diag({ kind: 'volume.set', message: `${Math.round(volume * 100)}%`, details: { peer: name ?? '', live: liveRef.current, cleanedHere: Boolean(cleanedRef.current), engine: chainRef.current?.context.state ?? null } })
    }, 2000)
    return () => clearTimeout(timer)
  }, [volume])

  const changeVolume = (value) => {
    wakePlayback()
    setVolume(value)
    saveVolume(volumeKey, value)
  }
  const [panel, setPanel] = useState(false)
  const panelRef = useRef(null)
  useEffect(() => {
    if (!panel) return undefined
    const close = (event) => { if (!panelRef.current?.contains(event.target)) setPanel(false) }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [panel])
  const pct = Math.round(volume * 100)

  // No picture arriving (their camera is off or broken): a plain tile with
  // their initial instead of an empty or green frame.
  const [hasPicture, setHasPicture] = useState(true)
  useEffect(() => {
    if (!stream) return undefined
    const tracks = new Set()
    const check = () => setHasPicture(stream.getVideoTracks().some((t) => t.readyState === 'live' && !t.muted && t.enabled))
    const watch = () => stream.getVideoTracks().forEach((t) => {
      if (tracks.has(t)) return
      tracks.add(t)
      for (const type of ['mute', 'unmute', 'ended']) t.addEventListener(type, check)
    })
    const onAdd = () => { watch(); check() }
    stream.addEventListener('addtrack', onAdd)
    stream.addEventListener('removetrack', onAdd)
    watch(); check()
    const timer = setInterval(check, 2000)
    return () => {
      clearInterval(timer)
      stream.removeEventListener('addtrack', onAdd)
      stream.removeEventListener('removetrack', onAdd)
      tracks.forEach((t) => { for (const type of ['mute', 'unmute', 'ended']) t.removeEventListener(type, check) })
    }
  }, [stream])

  return (
    <div className="video-tile remote-tile">
      <video ref={ref} autoPlay playsInline style={hasPicture ? undefined : { visibility: 'hidden' }} />
      {!hasPicture && <div className="tile-nopicture"><span>{(name ?? '?').trim().charAt(0).toUpperCase()}</span><small>Camera is off</small></div>}
      <audio ref={audioRef} autoPlay />
      <audio ref={loudRef} autoPlay />
      <span className="tile-label">{name ?? 'Participant'}</span>
      {muted && <MutedIcon />}
      <div className="tile-volume-wrap" ref={panelRef}>
        {!panel && (
        <button
          type="button"
          className={`tile-volume ${volume !== 1 ? 'changed' : ''}`}
          onClick={() => { wakePlayback(); setPanel((open) => !open) }}
          title={`Volume: ${pct}%`}
          aria-label={`Volume for ${name ?? 'this person'}: ${pct}%`}
        >
          <SpeakerIcon volume={volume} />
          {volume !== 1 && <span>{pct}%</span>}
        </button>
        )}
        {panel && (
          <div className="tile-volume-panel">
            <input
              type="range"
              autoFocus
              min="0"
              max={MAX_VOLUME * 100}
              step="10"
              value={pct}
              onChange={(event) => changeVolume(Number(event.target.value) / 100)}
              aria-label={`Volume for ${name ?? 'this person'}`}
            />
            <div className="tile-volume-row">
              <button type="button" onClick={() => changeVolume(1)} title="Back to 100%" aria-label="Back to 100%">{pct}%</button>
              <button type="button" onClick={() => setPanel(false)}>Done</button>
            </div>
            {boostFailed && pct !== 100 && <small>Not available in this browser</small>}
          </div>
        )}
      </div>
    </div>
  )
}

// Someone else's shared screen, large.
function RemoteScreen({ stream, name, unlockTick }) {
  const ref = useRef(null)
  useEffect(() => {
    const video = ref.current
    if (!video) return
    if (video.srcObject !== stream) video.srcObject = stream
    if (stream) video.play().catch(() => {})
  }, [stream, unlockTick])
  return (
    <>
      <video ref={ref} autoPlay playsInline />
      <span className="tile-label">{name} is sharing their screen</span>
    </>
  )
}

export default function VideoGrid({
  peers,
  micOn = true,
  board,
  screenStream,
  localVideoRef,
  screenVideoRef,
  drawingCanvasRef,
  processingCanvasRef,
  backgroundCanvasRef,
  isBlurEnabled,
  socketRef,
  onPlaybackBlocked,
  unlockTick = 0,
  connectionsRef,
  sfuRef,
  onShowBoard
}) {
  // Through the media server a shared screen arrives as a stream of its own
  // (`screen`) and the camera stays in the tile; on a direct call the screen
  // comes in the camera's place.
  const sharingId = Object.keys(peers).find((id) => peers[id].screen) ?? Object.keys(peers).find((id) => peers[id].sharing && peers[id].stream) ?? null
  const sharingPeer = sharingId ? peers[sharingId] : null
  const drawing = useRef(false)
  const lastPoint = useRef(null)
  // On a phone, the camera tiles float over the board and cost real space —
  // let people tuck them away while they're working on the board itself.
  const [videoHidden, setVideoHidden] = useState(false)
  // A shared screen and the board at once: with a board open the screen sits
  // in a small window over it (drag by its bar, resize by the corner);
  // ⤢ makes it the whole stage, – tucks it into a pill. Each person chooses
  // on their own screen; the share and its sound go on either way. A new
  // share starts small again.
  const [screenView, setScreenView] = useState('mini') // 'mini' | 'full' | 'hidden'
  const [miniPos, setMiniPos] = useState(null) // {x, y} in the stage, null = default corner
  const shareKey = screenStream?.id ?? sharingId
  useEffect(() => { setScreenView('mini') }, [shareKey])
  const sharing = Boolean(sharingPeer || screenStream)
  const view = !sharing ? null : !board ? 'full' : screenView
  const boardMode = board && view !== 'full'
  const backToBoard = () => { onShowBoard?.(); setScreenView('mini') }
  const stageRef = useRef(null)
  const startMove = (event) => {
    if (event.target.closest('button')) return
    const box = event.currentTarget.parentElement.getBoundingClientRect()
    const stage = stageRef.current.getBoundingClientRect()
    const dx = event.clientX - box.left
    const dy = event.clientY - box.top
    const move = (e) => setMiniPos({
      x: Math.min(Math.max(0, e.clientX - stage.left - dx), stage.width - box.width),
      y: Math.min(Math.max(0, e.clientY - stage.top - dy), stage.height - box.height)
    })
    const stop = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', stop) }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop)
  }
  const screenAreaProps = {
    className: `screen-area ${view === 'mini' ? 'mini' : ''}`,
    style: view === 'hidden' ? { display: 'none' } : view === 'mini' && miniPos ? { left: miniPos.x, top: miniPos.y, bottom: 'auto' } : undefined
  }
  const miniBar = view === 'mini' && (
    <div className="screen-mini-bar" onPointerDown={startMove}>
      <span>{screenStream ? 'Your screen' : `${sharingPeer?.name ?? 'Shared'} screen`}</span>
      <button type="button" onClick={() => setScreenView('full')} title="Full size">⤢</button>
      <button type="button" onClick={() => setScreenView('hidden')} title="Hide (the share goes on)">–</button>
    </div>
  )

  const pointerPosition = (event) => {
    const rect = drawingCanvasRef.current.getBoundingClientRect()
    return {
      x: (event.clientX - rect.left) * (drawingCanvasRef.current.width / rect.width),
      y: (event.clientY - rect.top) * (drawingCanvasRef.current.height / rect.height)
    }
  }

  const startDrawing = (event) => {
    drawing.current = true
    lastPoint.current = pointerPosition(event)
  }

  const draw = (event) => {
    if (!drawing.current) return

    const point = pointerPosition(event)
    const from = lastPoint.current
    const ctx = drawingCanvasRef.current.getContext('2d')

    ctx.strokeStyle = '#ff3b30'
    ctx.lineWidth = 3
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(from.x, from.y)
    ctx.lineTo(point.x, point.y)
    ctx.stroke()

    socketRef.current?.emit('drawing', {
      x0: from.x,
      y0: from.y,
      x1: point.x,
      y1: point.y,
      color: '#ff3b30'
    })

    lastPoint.current = point
  }

  const stopDrawing = () => {
    drawing.current = false
    lastPoint.current = null
  }

  // The preview <video> only exists once sharing has started, so the stream
  // is attached here, after it renders — set before, it went nowhere and the
  // sharer saw a black box (and could not draw on it).
  useEffect(() => {
    const video = screenVideoRef.current
    if (!video || !screenStream) return
    if (video.srcObject !== screenStream) video.srcObject = screenStream
    video.play().catch(() => {})
  }, [screenStream, screenVideoRef])

  const handleScreenLoaded = () => {
    const video = screenVideoRef.current
    const canvas = drawingCanvasRef.current
    if (video && canvas) {
      canvas.width = video.videoWidth
      canvas.height = video.videoHeight
    }
  }

  return (
    <div ref={stageRef} className={`stage ${boardMode ? 'board-mode' : sharing ? 'with-screen' : ''}`}>
      {/* The board stays mounted under a shared screen, so going back to it
          is instant and nothing on it is lost. */}
      {board && <div className="board-area" style={boardMode ? undefined : { display: 'none' }}>{board}</div>}
      {sharingPeer && !screenStream && (
        <div {...screenAreaProps}>
          {miniBar}
          <RemoteScreen stream={sharingPeer.screen ?? sharingPeer.stream} name={sharingPeer.name} unlockTick={unlockTick} />
        </div>
      )}
      {screenStream && (
        <div {...screenAreaProps}>
          {miniBar}
          <video
            ref={screenVideoRef}
            autoPlay
            playsInline
            muted
            onLoadedMetadata={handleScreenLoaded}
          />
          <canvas
            ref={drawingCanvasRef}
            className="drawing-layer"
            onMouseDown={startDrawing}
            onMouseMove={draw}
            onMouseUp={stopDrawing}
            onMouseLeave={stopDrawing}
          />
        </div>
      )}
      {view === 'full' && (board || onShowBoard) && (
        <button type="button" className="screen-switch" onClick={backToBoard}>← Back to board</button>
      )}
      {view === 'hidden' && (
        <button type="button" className="screen-switch on-board" onClick={() => setScreenView('mini')}>
          🖥 {screenStream ? 'Show my shared screen' : (sharingPeer?.name ? `Show ${sharingPeer.name}'s screen` : 'Show the shared screen')}
        </button>
      )}

      {boardMode && (
        <button
          type="button"
          className="tiles-toggle"
          onClick={() => setVideoHidden((v) => !v)}
          title={videoHidden ? 'Show cameras' : 'Hide cameras'}
        >
          {/* A camera, and a camera tucked away — not a red "forbidden" sign,
              which read as an error on a phone. */}
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 10l5-3v10l-5-3" /><rect x="3" y="6" width="12" height="12" rx="2" />
            {!videoHidden && <path d="M2 2l20 20" />}
          </svg>
        </button>
      )}

      {/* Hidden with CSS, not unmounted: the local video and the blur canvases
          are attached by ref from Call.jsx once, outside React's own render
          cycle, and wouldn't reattach themselves if these nodes went away. */}
      <div className={`tiles ${Object.keys(peers).length ? 'has-peers' : ''} ${boardMode && videoHidden ? 'tiles-tucked' : ''}`}>
        <div className="video-tile local">
          <video ref={localVideoRef} autoPlay muted playsInline />
          <canvas
            ref={backgroundCanvasRef}
            className={isBlurEnabled ? 'blur-layer' : 'blur-layer hidden'}
          />
          <canvas
            ref={processingCanvasRef}
            className={isBlurEnabled ? 'blur-layer' : 'blur-layer hidden'}
          />
          <span className="tile-label">You</span>
          {!micOn && <MutedIcon />}
        </div>

        {Object.entries(peers).map(([peerId, peer]) => (
          <PeerVideo key={peerId} stream={peer.stream} name={peer.name} userId={peer.userId} muted={peer.muted} denoised={peer.denoised} onBlocked={onPlaybackBlocked} unlockTick={unlockTick} getPeerConnection={() => connectionsRef?.current?.[peerId] ?? (sfuRef?.current ? { getStats: async () => (await sfuRef.current.remoteReport(peerId)) ?? new Map() } : undefined)} />
        ))}
      </div>
    </div>
  )
}
