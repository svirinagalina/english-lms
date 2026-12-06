import { useSyncExternalStore } from 'react'
import { api } from '../api'

// The New Year look (2026-12-06): light snow on ordinary pages, a garland
// along the top bar, a star on the logo, warmer glows (styles/festive.css).
// "auto" shows it from 15 December to 15 January; "on" always; "off" never.
// Snow can be turned off alone. The choice is kept with the account (User.
// festive / festiveSnow), so it follows the person to every device; this
// browser keeps a copy so the first paint is already right.
const MODE_KEY = 'lms-festive'
const SNOW_KEY = 'lms-snow'
const EVENT = 'lms-festive-change'

export function inSeason(date = new Date()) {
  const month = date.getMonth()
  const day = date.getDate()
  return (month === 11 && day >= 15) || (month === 0 && day <= 15)
}

function read(key) {
  try { return localStorage.getItem(key) } catch { return null }
}

function compute() {
  const saved = read(MODE_KEY)
  const mode = saved === 'on' || saved === 'off' ? saved : 'auto'
  const on = mode === 'on' || (mode === 'auto' && inSeason())
  return { mode, on, snow: on && read(SNOW_KEY) !== 'off', season: inSeason() }
}

let state = compute()

// The class on <html> drives every festive style; main.jsx calls this before
// the first render, so the page never paints without it.
export function applyFestive() {
  state = compute()
  document.documentElement.classList.toggle('festive', state.on)
  return state
}

function update() {
  applyFestive()
  window.dispatchEvent(new Event(EVENT))
}

// A change made in My profile or with the snowflake button: here at once,
// then saved to the account.
export function setFestiveMode(mode) {
  try { localStorage.setItem(MODE_KEY, mode) } catch {}
  update()
  api.updateProfile({ festive: mode }).catch(() => {})
}

export function setSnow(on) {
  try { localStorage.setItem(SNOW_KEY, on ? 'on' : 'off') } catch {}
  update()
  api.updateProfile({ festiveSnow: on }).catch(() => {})
}

// After sign-in (App.jsx): the account's choice wins over this browser's.
// Nothing chosen on the account yet → this browser's choice stays.
export function adoptAccountChoice(user) {
  if (!user) return
  try {
    if (user.festive) localStorage.setItem(MODE_KEY, user.festive)
    if (typeof user.festiveSnow === 'boolean') localStorage.setItem(SNOW_KEY, user.festiveSnow ? 'on' : 'off')
  } catch {}
  update()
}

function subscribe(callback) {
  // Another tab of the site changed it: follow along.
  const onStorage = (event) => {
    if (event.key === MODE_KEY || event.key === SNOW_KEY) { applyFestive(); callback() }
  }
  window.addEventListener(EVENT, callback)
  window.addEventListener('storage', onStorage)
  return () => { window.removeEventListener(EVENT, callback); window.removeEventListener('storage', onStorage) }
}

export function useFestive() {
  return useSyncExternalStore(subscribe, () => state)
}
