// Phone of a website request: the country code is required. Same rules as in
// Galina's landing (trial-landing/src/phone.js); change both.
import { COUNTRIES } from './countries'

export const POPULAR = ['RU', 'BY', 'KZ', 'UA', 'AM', 'GE', 'ES', 'DE', 'GB', 'US']
export const countryOf = (id) => COUNTRIES.find((c) => c.id === id)

// Что набрали → { country, digits }. Номер с «+» или «00» сам говорит страну;
// приставка для звонков внутри страны (0 в Ирландии, 8 в России) убирается.
export function readPhone(id, raw) {
  const text = raw.trim()
  let digits = text.replace(/\D/g, '')
  let country = countryOf(id)
  const full = text.startsWith('+') ? digits : /^00/.test(digits) ? digits.slice(2) : ''
  if (full) {
    // Один код бывает у нескольких стран: оставляем выбранную, иначе берём главную.
    const fits = (c) => full.startsWith(c.code)
    if (!country || !fits(country)) country = COUNTRIES.filter((c) => c.main && fits(c)).sort((a, b) => b.code.length - a.code.length)[0]
    digits = country ? full.slice(country.code.length) : full
  }
  if (country) {
    const { prefix, code, lengths } = country
    const ok = (d) => lengths.includes(d.length)
    // Код страны набрали ещё и в номере, без плюса: 7 912 …, 353 83 …
    if (!ok(digits) && digits.startsWith(code) && ok(digits.slice(code.length))) digits = digits.slice(code.length)
    if (prefix && digits.startsWith(prefix) && (prefix[0] === '0' || !ok(digits))) digits = digits.slice(prefix.length)
  }
  return { country, digits }
}

export function phoneError(id, raw) {
  const { country, digits } = readPhone(id, raw)
  if (!digits) return 'Укажите номер телефона'
  if (!country && /^\s*(\+|00)/.test(raw)) return 'Проверьте номер: такого кода страны нет'
  // С нуля номер после кода начинается только там, где нет приставки (Италия).
  if (country?.prefix && digits.startsWith('0')) return 'Проверьте номер и код страны: они не подходят друг к другу'
  return country && !country.lengths.includes(digits.length) ? 'Проверьте номер: в нём не хватает цифр или есть лишние' : ''
}

// The contact as the owners read it: "+353 833646384 (Ирландия), Telegram: @nick".
export function phoneContact(id, raw, telegram = '') {
  const { country, digits } = readPhone(id, raw)
  const nick = telegram.trim()
  return `+${country.code} ${digits} (${country.name})${nick ? `, Telegram: ${nick}` : ''}`.slice(0, 120)
}
