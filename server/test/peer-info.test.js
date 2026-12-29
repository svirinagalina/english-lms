// What the call remembers about a person while their tile goes and comes back
// with the media server (client/src/utils/peerInfo.js; no database needed).
import test from 'node:test'
import assert from 'node:assert/strict'
import { createPeerInfo } from '../../client/src/utils/peerInfo.js'

test('a media reconnect keeps the account, the clean microphone and the mute', () => {
  const info = createPeerInfo()
  info.set('s1', { name: 'Kirill', muted: false, userId: 'u1' })
  info.patch('s1', { muted: false, denoised: true })
  // LiveKit says "left" (the tile is gone), they mute meanwhile, then "joined".
  info.patch('s1', { muted: true, denoised: true })
  assert.deepEqual(info.withMedia('s1', undefined, 'Kirill', { stream: 'new', screen: null }),
    { name: 'Kirill', muted: true, userId: 'u1', denoised: true, stream: 'new', screen: null })
})

test('a tile that is there keeps its own state and only gets the new media', () => {
  const info = createPeerInfo()
  info.set('s1', { name: 'Kirill', muted: false })
  assert.deepEqual(info.withMedia('s1', { name: 'Kirill', muted: true, stream: 'old' }, 'x', { stream: 'new', screen: null }),
    { name: 'Kirill', muted: true, stream: 'new', screen: null })
})

test('someone who left, or was never announced, is known only by the media name', () => {
  const info = createPeerInfo()
  info.set('s1', { name: 'Kirill', muted: true, denoised: true })
  info.forget('s1')
  info.patch('s1', { denoised: true })
  assert.deepEqual(info.withMedia('s1', undefined, 'Participant', { stream: 'a', screen: null }),
    { name: 'Participant', muted: false, stream: 'a', screen: null })
  info.set('s2', { name: 'Anna', denoised: true })
  info.clear()
  assert.equal(info.withMedia('s2', undefined, 'Anna', {}).denoised, undefined)
})
