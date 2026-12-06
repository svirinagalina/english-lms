import { Link } from 'react-router-dom'

// Advent Academy wordmark: the double-chevron mark and the name, drawn as
// SVG so it stays crisp at any size on the green ground.
export function Logo({ height = 28 }) {
  return (
    <svg className="logo-mark" width={height * 0.62} height={height} viewBox="0 0 62 100" fill="none" aria-hidden="true">
      <path className="chev chev-top" pathLength="1" d="M7 50 L31 6 L55 50" stroke="#fcfbf6" strokeWidth="9" strokeLinejoin="miter" strokeLinecap="butt" />
      <path className="chev chev-low" pathLength="1" d="M7 96 L31 52 L55 96" stroke="#fcfbf6" strokeWidth="9" strokeLinejoin="miter" strokeLinecap="butt" />
      {/* New Year: a star on the top chevron, shown only under :root.festive (styles/festive.css). */}
      <g className="festive-star">
        <defs>
          <radialGradient id="festive-star-glow">
            <stop offset="0" stopColor="rgb(255, 201, 74)" stopOpacity="0.55" />
            <stop offset="1" stopColor="rgb(255, 201, 74)" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="31" cy="-18" r="24" fill="url(#festive-star-glow)" />
        <path d="M31 -33 L34.82 -23.26 L45.27 -22.64 L37.18 -15.99 L39.82 -5.87 L31 -11.5 L22.18 -5.87 L24.82 -15.99 L16.73 -22.64 L27.18 -23.26 Z" />
      </g>
    </svg>
  )
}

// The logo leads home inside the platform: Classroom when signed in, the
// landing page otherwise (both are "/").
export function Brand({ compact = false }) {
  return (
    <Link className="brand" to="/" title="Advent Academy — Classroom">
      <Logo height={compact ? 34 : 44} />
      <span className="brand-name">
        Advent<br />Academy
        <small>by Galina Svirina</small>
      </span>
    </Link>
  )
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <span>Advent Academy · by Galina Svirina</span>
      <a href="https://advent-academy.ru" target="_blank" rel="noreferrer" className="muted">advent-academy.ru</a>
    </footer>
  )
}
