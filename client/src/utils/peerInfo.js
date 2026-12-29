// What the call knows about each person besides their sound and picture:
// name, account, muted, whether their microphone is already cleaned on their
// side, sharing. It comes over socket.io, once — while the tile itself goes
// and comes back with the media server: when anybody's media connection
// reconnects in full, LiveKit says the person left and then joined again
// under the same id. The tile was made anew from the bare name, and until
// they next pressed Mic their already cleaned sound was cleaned a second time
// (which eats syllables), a muted person looked unmuted and the volume set
// for their account was not found (Kirill, 2026-12-25 and 2026-12-29).
// So it is kept here until the server itself says that the person left.
export function createPeerInfo() {
  const known = new Map()
  return {
    set: (id, info) => { known.set(id, info) },
    // Also for someone whose tile is gone at this moment.
    patch: (id, change) => { if (known.has(id)) known.set(id, { ...known.get(id), ...change }) },
    forget: (id) => { known.delete(id) },
    clear: () => { known.clear() },
    // The tile for media that arrived: what it had, else what is known.
    withMedia: (id, tile, name, media) => ({ ...(tile ?? { name, muted: false, ...known.get(id) }), ...media })
  }
}
