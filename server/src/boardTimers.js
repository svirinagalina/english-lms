// A countdown on a board (Galina, 2026-12-11: «таймер на доске»). The teacher
// sets it; everyone who has the board open — in a call or from the classroom
// page — sees the same time. It lives in memory, like polls: it belongs to
// the lesson going on now, and a restart only drops it.
//
// What goes out is how much time is left, never a clock time: each screen
// counts down from its own clock, so a computer whose clock is off by a
// minute still shows the right time.

export const MAX_TIMER_SECONDS = 99 * 60 + 59
// A finished timer stays («Time's up») for people who open the board just
// after; later it is gone.
const KEEP_AFTER_END_MS = 10 * 60 * 1000

// Board id → { duration, endsAt } while running, { duration, remaining } while paused (ms).
const timers = new Map()

// A partner only looks (see PARTNER_BLOCKED_EVENTS in signaling.js).
const runsTimer = (user) => user?.role === 'OWNER' || user?.role === 'TEACHER'

const clampMs = (ms) => Math.min(MAX_TIMER_SECONDS * 1000, Math.max(0, ms))

// The timer as everyone should see it now, or null.
export function timerFor(boardId, now = Date.now()) {
  const timer = timers.get(boardId)
  if (!timer) return null
  if (timer.endsAt && now - timer.endsAt > KEEP_AFTER_END_MS) {
    timers.delete(boardId)
    return null
  }
  const remaining = timer.endsAt ? Math.max(0, timer.endsAt - now) : timer.remaining
  return { duration: timer.duration, remaining, running: Boolean(timer.endsAt) && remaining > 0 }
}

// `send(boardId, state)` passes the new state to everyone with the board open.
export function attachBoardTimer(socket, send) {
  const user = socket.data.user
  socket.on('board:timer', (command, ack) => {
    const answer = (body) => { if (typeof ack === 'function') ack(body) }
    const { boardId } = socket.data
    if (!runsTimer(user)) return answer({ error: 'Only the teacher can set the timer' })
    if (!boardId) return answer({ error: 'Open the board first' })

    const now = Date.now()
    const timer = timers.get(boardId)
    const seconds = Math.round(Number(command?.seconds))
    switch (command?.action) {
      case 'start': {
        if (!Number.isFinite(seconds) || seconds < 1 || seconds > MAX_TIMER_SECONDS) return answer({ error: 'Choose from 1 second to 99 minutes' })
        timers.set(boardId, { duration: seconds * 1000, endsAt: now + seconds * 1000 })
        break
      }
      case 'pause':
        if (timer?.endsAt > now) {
          timers.set(boardId, { duration: timer.duration, remaining: timer.endsAt - now })
        }
        break
      case 'resume':
        if (timer && !timer.endsAt && timer.remaining > 0) {
          timers.set(boardId, { duration: timer.duration, endsAt: now + timer.remaining })
        }
        break
      // A minute more (or less). After «Time's up» it runs again.
      case 'add': {
        if (!timer) return answer({ error: 'No timer on this board' })
        if (!Number.isFinite(seconds) || !seconds) return answer({ error: 'Nothing to add' })
        if (timer.endsAt) {
          const left = clampMs(Math.max(0, timer.endsAt - now) + seconds * 1000)
          timers.set(boardId, { duration: Math.max(timer.duration, left), endsAt: now + left })
        } else {
          const left = clampMs(timer.remaining + seconds * 1000)
          timers.set(boardId, { duration: Math.max(timer.duration, left), remaining: left })
        }
        break
      }
      case 'restart':
        if (!timer) return answer({ error: 'No timer on this board' })
        timers.set(boardId, { duration: timer.duration, endsAt: now + timer.duration })
        break
      case 'clear':
        timers.delete(boardId)
        break
      default:
        return answer({ error: 'Unknown timer command' })
    }
    send(boardId, timerFor(boardId, now))
    answer({ ok: true })
  })
}
