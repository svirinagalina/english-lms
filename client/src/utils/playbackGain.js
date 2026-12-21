import { playbackContext } from './noiseSuppressor'

// Turning one person in a call up or down on this screen only (Galina,
// 2026-12-21: «усилить звук с телефона»). A <video>/<audio> element stops at
// full volume, and an iPhone ignores its volume altogether, so the sound
// goes through a gain in the page's audio engine instead and the result is
// played by an <audio> of its own. A limiter after the gain keeps a loud
// laugh under clipping instead of letting it crackle.
export const MAX_VOLUME = 3

const STORE = 'call.volume'

// Remembered per person, so a quiet student is loud again next lesson.
export function savedVolume(key) {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) || '{}')[key]
    return typeof v === 'number' && v >= 0 && v <= MAX_VOLUME ? v : 1
  } catch { return 1 }
}

export function saveVolume(key, value) {
  try {
    const all = JSON.parse(localStorage.getItem(STORE) || '{}')
    if (value === 1) delete all[key]; else all[key] = value
    localStorage.setItem(STORE, JSON.stringify(all))
  } catch { /* private mode: only this call remembers it */ }
}

// Called inside the slider's own event: Safari lets the audio engine start
// only from a gesture.
export function wakePlayback() {
  try { playbackContext() } catch { /* no Web Audio: the slider does nothing */ }
}

const rms = (meter) => {
  const data = new Float32Array(meter.fftSize)
  meter.getFloatTimeDomainData(data)
  let sum = 0
  for (const v of data) sum += v * v
  return Math.sqrt(sum / data.length)
}

// `track`: the sound as it would otherwise be played (the peer's own track,
// or the copy cleaned on this side). Returns the louder track to play.
export function amplify(track, volume) {
  const ctx = playbackContext()
  const source = ctx.createMediaStreamSource(new MediaStream([track]))
  const gain = ctx.createGain()
  gain.gain.value = volume
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -3
  limiter.knee.value = 0
  limiter.ratio.value = 20
  limiter.attack.value = 0.002
  limiter.release.value = 0.15
  const destination = ctx.createMediaStreamDestination()
  const inMeter = ctx.createAnalyser(); inMeter.fftSize = 512
  const outMeter = ctx.createAnalyser(); outMeter.fftSize = 512
  source.connect(inMeter)
  source.connect(gain)
  gain.connect(limiter)
  limiter.connect(outMeter)
  limiter.connect(destination)
  const out = destination.stream.getAudioTracks()[0]
  return {
    track: out,
    context: ctx,
    setVolume(value) { gain.gain.setTargetAtTime(value, ctx.currentTime, 0.03) },
    levels: () => ({ in: rms(inMeter), out: rms(outMeter), state: ctx.state }),
    stop() {
      try { source.disconnect(); gain.disconnect(); limiter.disconnect() } catch { /* already gone */ }
      out.stop()
    }
  }
}
