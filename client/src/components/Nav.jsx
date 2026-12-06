import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../AuthContext'
import { Brand } from './Brand'
import { Avatar } from './Avatar'
import { isNativeApp } from '../utils/native'
import { useFestive, setFestiveMode } from '../utils/festive'

// The menu used to show Maxim's trainer only once it was connected; the
// speaking trainer is the platform's own now (2026-11-11) and always shown.
// Kept for Settings, which still calls it after saving the Advent key.
export function refreshTrainerStatus() {}

const ROLE_LABEL = {
  OWNER: 'administrator',
  TEACHER: 'teacher',
  STUDENT: 'student',
  PARTNER: 'partner'
}

// `back` is where the ← Back link leads on inner pages (a student, a unit, a
// set) when the page was opened directly; otherwise ← Back returns to the
// page the person came from (Galina, 2026-10-27: a cabinet opened from
// Payments sent her to Classroom instead of back to Payments).
export default function Nav({ title, back }) {
  const { user, logout } = useAuth()
  const { pathname, key } = useLocation()
  const navigate = useNavigate()
  const goBack = (event) => {
    // The first page of the visit has the key "default": nothing to return to.
    if (key === 'default' || event.metaKey || event.ctrlKey || event.shiftKey) return
    event.preventDefault()
    navigate(-1)
  }

  // The sections sit folded under one Menu button: the full list used to
  // wrap over two or three rows at the top of every page.
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef(null)
  useEffect(() => { setMenuOpen(false) }, [pathname])
  useEffect(() => {
    if (!menuOpen) return
    const onDown = (e) => { if (!menuRef.current?.contains(e.target)) setMenuOpen(false) }
    const onKey = (e) => { if (e.key === 'Escape') setMenuOpen(false) }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey) }
  }, [menuOpen])

  const admin = user.role === 'OWNER' || user.role === 'PARTNER'
  const links = [{ to: '/classroom', label: 'Classroom' }, { to: '/courses', label: 'Courses' }]

  if (user.role !== 'STUDENT') {
    links.push(
      { to: '/timetable', label: 'Timetable' },
      { to: '/practice', label: 'Practice' },
      { to: '/trainer', label: 'Speaking' },
      { to: '/vocabulary', label: 'Vocabulary' },
      { to: '/progress', label: 'Progress' }
    )
  } else if (user.free) {
    // The free tier: what is open, and the board to try.
    links.push(
      { to: '/try-board', label: 'Try the board' },
      { to: '/practice', label: 'Practice' },
      { to: '/trainer', label: 'Speaking' },
      { to: '/vocabulary', label: 'Vocabulary' },
      { to: '/dictionary', label: 'Dictionary' },
      { to: '/progress', label: 'Progress' },
      { to: '/plans', label: 'Plans' }
    )
  } else {
    links.push(
      { to: '/timetable', label: 'My Schedule' },
      { to: '/practice', label: 'Practice' },
      { to: '/trainer', label: 'Speaking' },
      { to: '/vocabulary', label: 'Vocabulary' },
      { to: '/dictionary', label: 'Dictionary' },
      { to: '/progress', label: 'Progress' },
      // Paying is on the website: the App Store does not allow leading to
      // an outside payment from inside the app.
      ...(isNativeApp() ? [] : [{ to: '/billing', label: 'Payment' }])
    )
  }

  if (user.role === 'TEACHER') links.push({ to: '/trial-reports', label: 'Trial reports' }, { to: '/billing', label: 'Payments' })

  if (admin) {
    links.push({ to: '/people', label: 'People' }, { to: '/billing', label: 'Payments' }, { to: '/finance', label: 'Finance' }, { to: '/content', label: 'Content' })
    if (user.role === 'OWNER') {
      links.push({ to: '/settings', label: 'Settings' })
      // Todos are still owner-only; the calendar lives in Timetable now.
      links.push({ to: '/todo', label: 'Todo' })
    }
  }

  const isActive = (link) => pathname === link.to || pathname.startsWith(link.to + '/') || (link.to === '/classroom' && pathname === '/')
  const current = links.find(isActive)

  return (
    <header className="topbar">
      <div className="nav-identity brand-row">
        {back && <Link className="ghost back-link" to={back} onClick={goBack}>← Back</Link>}
        <Brand compact />
        <div>
          <strong>{title ?? user.schoolName ?? 'School'}</strong>
          <Link className="muted nav-me" to="/profile" title="My profile: name, email, password, picture">
            {' · '}<Avatar user={user} size={22} className="nav-avatar" /> {user.name} ({ROLE_LABEL[user.role]})
          </Link>
        </div>
      </div>

      <div className="nav-tools">
        <FestiveToggle />
        <nav className="nav-menu" ref={menuRef}>
          <button type="button" className={`nav-menu-button ${menuOpen ? 'open' : ''}`} onClick={() => setMenuOpen((v) => !v)} aria-expanded={menuOpen} aria-haspopup="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
            {current?.label ?? (pathname === '/profile' ? 'Profile' : 'Menu')}
          </button>
          {menuOpen && (
            <div className="nav-menu-list">
              {links.map((link) => (
                <Link key={link.to} to={link.to} className={`nav-link ${isActive(link) ? 'active' : ''}`}>{link.label}</Link>
              ))}
              <div className="nav-menu-sep" />
              <Link to="/profile" className={`nav-link ${pathname === '/profile' ? 'active' : ''}`} title="Your name, email, password, picture and contacts">Profile</Link>
              <button type="button" className="nav-link nav-signout" onClick={logout}>Sign out</button>
            </div>
          )}
        </nav>
      </div>
    </header>
  )
}

// The New Year snowflake next to Menu (utils/festive.js): one click turns the
// snow, garland and star off, another brings them back. Shown in the season
// (15 Dec – 15 Jan) or while switched on in My profile.
function FestiveToggle() {
  const { mode, on, season } = useFestive()
  if (!season && mode !== 'on') return null
  const toggle = () => setFestiveMode(on ? 'off' : season ? 'auto' : 'on')
  return (
    <button
      type="button"
      className="festive-toggle"
      onClick={toggle}
      aria-pressed={on}
      title={on ? 'Новогоднее оформление: выключить снег и гирлянду' : 'Новогоднее оформление: включить'}
      aria-label="Новогоднее оформление"
    >
      <svg width="18" height="18" viewBox="-12 -12 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
        {[0, 60, 120].map((angle) => (
          <path key={angle} transform={`rotate(${angle})`} d="M0-10V10M-3.2-7.2L0-4.2L3.2-7.2M-3.2 7.2L0 4.2L3.2 7.2" />
        ))}
      </svg>
    </button>
  )
}
