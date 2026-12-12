import { useLocation } from 'react-router-dom'
import { useFestive } from '../utils/festive'

// Light snow over ordinary pages in the New Year season (styles/festive.css).
// Pure CSS: each flake falls with a transform the browser moves on its own,
// no script runs per frame. Never in a call, on a board, in Writing or a
// test: those pages are left completely still (Galina, 2026-12-06). The
// stylesheet hides it there too, as a second guard, and on phones shows
// every other flake. Nor in the PDF reader (/read/…): reading stays still too.
const QUIET = /^\/(call|lesson|try-board|trainer|ielts|read)(\/|$)|^\/classroom\/[^/]+\/homework/

// The same scatter on every visit: a small fixed pseudo-random sequence.
let seed = 7
const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646 }
const FLAKES = Array.from({ length: 24 }, (_, i) => {
  const fall = 14 + rand() * 12
  return {
    key: i,
    star: i % 5 === 2,
    style: {
      '--x': `${(i * 4.17 + rand() * 4).toFixed(2)}%`,
      '--size': `${(i % 5 === 2 ? 9 + rand() * 5 : 3 + rand() * 4).toFixed(1)}px`,
      '--fall': `${fall.toFixed(1)}s`,
      '--delay': `${(-rand() * fall).toFixed(1)}s`,
      '--sway': `${(12 + rand() * 26).toFixed(0)}px`,
      '--sway-time': `${(3 + rand() * 3).toFixed(1)}s`,
      '--alpha': (0.45 + rand() * 0.45).toFixed(2)
    }
  }
})

export default function Snowfall() {
  const { snow } = useFestive()
  const { pathname, search } = useLocation()
  if (!snow || QUIET.test(pathname) || new URLSearchParams(search).has('board')) return null
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return null
  return (
    <div className="snowfall" aria-hidden="true">
      {FLAKES.map((flake) => (
        <i key={flake.key} style={flake.style}><b className={flake.star ? 'star' : undefined} /></i>
      ))}
    </div>
  )
}
