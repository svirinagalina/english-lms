// Where the site's address leads someone who is not signed in. New visitors go
// to Galina's landing (2026-12-22); a device that has had an account signed in,
// and the site installed as an app, go to sign-in, so a student who signed out
// or whose session ended is not sent to the advertising page.
const KEY = 'lms-signed-in-before'
const TRIAL_SITE = 'https://trial.advent-academy.online/'

export function rememberSignedIn() {
  try { localStorage.setItem(KEY, '1') } catch { /* storage is off */ }
}

export function guestGoesToSignIn() {
  if (window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone) return true
  try { return localStorage.getItem(KEY) === '1' } catch { return false }
}

// replace(): Back must not return here and bounce forward again. The query
// keeps utm labels for the landing's request form.
export const goToTrialSite = () => window.location.replace(TRIAL_SITE + window.location.search)
