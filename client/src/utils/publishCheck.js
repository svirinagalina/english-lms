// Is our sound really not reaching the media server? (sfu.js)
//
// LiveKit's client rebuilds the whole connection when the server has called
// our quality "lost" for 10 seconds, and the server says so as soon as any one
// track stands still. The camera does on its own whenever the call page is
// behind another tab or window: the blurred picture is drawn on a canvas, and
// a hidden page draws nothing. So the sound of a healthy call was cut again
// and again (85 times in 22–29 December 2026; after each one the microphone
// was back in half a second and the camera only after 20–700).
//
// Two looks at the microphone's own numbers decide instead: packets went out
// between them, yet the server confirmed none (its receiver reports stopped).
export function readAudioSending(stats) {
  let sent = null
  let confirmedAt = null
  stats?.forEach?.((item) => {
    if ((item.kind ?? item.mediaType) !== 'audio') return
    if (item.type === 'outbound-rtp') sent = (sent ?? 0) + (item.packetsSent ?? 0)
    if (item.type === 'remote-inbound-rtp') confirmedAt = Math.max(confirmedAt ?? 0, item.timestamp ?? 0)
  })
  return { sent, confirmedAt }
}

// 150 packets in 10 seconds is about three seconds of speech; silence sends 25–70.
// Unknown is "no": a needless reconnect costs everyone several seconds of
// sound, and a connection that really broke is noticed by the browser itself.
export function soundIsNotArriving(before, after) {
  if (before?.sent == null || after?.sent == null || after.confirmedAt == null) return false
  return after.sent - before.sent >= 150 && after.confirmedAt <= (before.confirmedAt ?? 0)
}
