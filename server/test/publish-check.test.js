// When a call may rebuild its media connection because "the server receives
// nothing from us" (client/src/utils/publishCheck.js; no database needed).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { readAudioSending, soundIsNotArriving } from '../../client/src/utils/publishCheck.js'

const stats = (sent, confirmedAt) => new Map([
  ['v', { type: 'outbound-rtp', kind: 'video', packetsSent: 9999 }],
  ['a', { type: 'outbound-rtp', kind: 'audio', packetsSent: sent }],
  ...(confirmedAt == null ? [] : [['r', { type: 'remote-inbound-rtp', kind: 'audio', timestamp: confirmedAt }]])
])
const verdict = (a, b) => soundIsNotArriving(readAudioSending(a), readAudioSending(b))

test('a camera standing still is no reason while the server confirms the sound', () => {
  assert.equal(verdict(stats(1000, 5000), stats(1500, 14000)), false)
})
test('silence is no reason: hardly anything was sent', () => {
  assert.equal(verdict(stats(1000, 5000), stats(1070, 5000)), false)
})
test('sound goes out and the server confirms none of it: rebuild', () => {
  assert.equal(verdict(stats(1000, 5000), stats(1500, 5000)), true)
})
test('no numbers, no rebuild', () => {
  assert.equal(verdict(undefined, undefined), false)
  assert.equal(verdict(stats(1000), stats(1500)), false)
})

// sfu.js replaces this method of the library: an update that renames it would
// silently bring the needless reconnects back.
const engine = new URL('../../client/node_modules/livekit-client/src/room/RTCEngine.ts', import.meta.url)
test('the library still has the method sfu.js replaces', { skip: !existsSync(engine) }, () => {
  const source = readFileSync(engine, 'utf8')
  assert.match(source, /scheduleLostQualityReconnect\(\)\s*\{/)
  assert.match(source, /this\.scheduleLostQualityReconnect\(\)/)
  assert.match(source, /^\s*reconnect\(/m)
})
