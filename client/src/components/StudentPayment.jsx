import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { useAuth } from '../AuthContext'
import { PackageBadge } from './PackageBadge'
import { parseDetails, formatCard, detailsAsText } from '../utils/paymentDetails'
import { OFFER, formatRub, discountDeadline } from '../offer'

// How long "Thank you, payment reported" stands in place of the button.
const REPORT_SHOWN_MS = 3 * 24 * 60 * 60 * 1000

const formatPrice = (amount, currency) =>
  new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(amount / 100)

// The student's Payment page. A student who came through a trial lesson
// sees the offer's plans at the offer's prices; everyone else sees what
// their teacher set for them. `lessonsOnly` (the iOS app, where the App
// Store allows no way to an outside payment) shows just the lessons left.
export default function StudentPayment({ lessonsOnly = false }) {
  const { user } = useAuth()
  const [billing, setBilling] = useState(null)
  // A trial-link student has no email yet: they leave one when reporting a
  // payment, and the platform sends the invitation there once it is confirmed.
  const [payEmail, setPayEmail] = useState('')
  const [reportError, setReportError] = useState('')
  const [copied, setCopied] = useState(false)
  const [lessons, setLessons] = useState('')
  const [reporting, setReporting] = useState(false)
  const [reported, setReported] = useState(null)
  const [reportAgain, setReportAgain] = useState(false)
  const [eur, setEur] = useState(null) // { rate, date }
  const [paying, setPaying] = useState('')
  const [payError, setPayError] = useState('')
  const [searchParams, setSearchParams] = useSearchParams()
  const [paidResult, setPaidResult] = useState(null)

  // Back from Stripe: confirm the payment and thank the student.
  useEffect(() => {
    const sessionId = searchParams.get('session_id')
    if (searchParams.get('paid') === '1' && sessionId) {
      api.verifyCheckout(sessionId).then((r) => {
        setPaidResult(r)
        if (r.paid) setReported(new Date().toISOString())
        // The lessons are in already: show the new package.
        if (r.credited) api.myBilling().then(({ billing }) => setBilling(billing)).catch(() => {})
        // A trial-link student who has just paid chooses an email and a password next.
        if (r.paid && user?.viaLink) setTimeout(() => window.location.assign('/finish-signup'), 2500)
      }).catch((err) => setPaidResult({ paid: false, error: err.message }))
      setSearchParams({}, { replace: true })
    } else if (searchParams.get('paid') === '0') {
      setSearchParams({}, { replace: true })
    }
  }, [])

  // Stripe Checkout with the amount already filled in; if online payment is
  // not set up yet, the plain link with the amount to enter.
  const pay = async (plan, link, price, euros) => {
    setPaying(plan.id); setPayError('')
    try {
      const { url } = await api.checkout(plan.id)
      window.location.assign(url)
    } catch (err) {
      if (/not set up/i.test(err.message)) {
        report(`Переход к оплате: тариф ${plan.name}, ${formatRub(price)}${euros != null ? ` ≈ ${formatEur(euros)}` : ''}`).catch(() => {})
        window.open(link, '_blank', 'noopener')
      } else {
        setPayError(err.message)
      }
      setPaying('')
    }
  }

  // The next package at the teacher's price, through Stripe Checkout: the
  // platform sees the payment and adds the lessons itself.
  const payPackage = async () => {
    setPaying('package'); setPayError('')
    try {
      const { url } = await api.packageCheckout()
      window.location.assign(url)
    } catch (err) {
      setPayError(err.message)
      setPaying('')
    }
  }

  useEffect(() => {
    api.myBilling().then(({ billing }) => {
      setBilling(billing)
      setReported(billing.paymentReportedAt)
      if (billing.trial) api.eurRate().then(({ eur }) => setEur(eur)).catch(() => setEur(null))
    }).catch(() => setBilling(null))
  }, [])
  const inEur = (rub) => (eur ? Math.ceil((rub / eur.rate) * 100) / 100 : null)
  const formatEur = (n) => `${n.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`

  if (!billing) return null

  const { priceAmount, priceCurrency, paymentLink, paymentDetails, trial, packageSize, packageCheckout } = billing
  // Online payment for the package, when the teacher set a price (not after a trial: the offer's plans are for that).
  const online = !trial ? packageCheckout : null
  const onlineLabel = online && `Pay ${online.lessons} ${online.lessons === 1 ? 'lesson' : 'lessons'} online — ${formatPrice(online.chargeCents, online.chargeCurrency)}`
  const pkg = billing.package
  const nothingConfigured = !trial && priceAmount == null && !paymentLink && !paymentDetails && pkg?.lessonsPaid == null
  if (nothingConfigured) return null

  if (lessonsOnly) {
    return (
      <section>
        <h2>Your lessons</h2>
        <div className="row"><div><PackageBadge pkg={pkg} /></div></div>
        {trial && <p className="muted" style={{ marginTop: 12 }}>Level {trial.level ?? '—'} · <Link to={`/report/${trial.reportId}`}>trial lesson report</Link></p>}
      </section>
    )
  }

  const details = parseDetails(paymentDetails)
  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { window.prompt('Copy:', text) }
  }

  const needsEmail = Boolean(user?.viaLink)
  // The button asks how many lessons were paid; the automatic report from
  // a payment link (`extra`) goes without.
  const report = async (extra = '') => {
    setReportError('')
    const count = Number(lessons)
    if (!extra && !(Number.isInteger(count) && count > 0)) { setReportError(needsEmail ? 'Укажите, сколько уроков вы оплатили' : 'Enter how many lessons you paid for'); return }
    if (needsEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payEmail.trim())) { setReportError('Укажите почту — на неё придёт приглашение на платформу'); return }
    setReporting(true)
    try {
      const { reportedAt } = await api.reportPayment(extra, needsEmail ? payEmail.trim() : undefined, extra ? undefined : count)
      setReported(reportedAt)
      setReportAgain(false)
      setLessons('')
    } catch (err) {
      setReportError(err.message)
    } finally {
      setReporting(false)
    }
  }

  const deadline = trial ? discountDeadline(trial.publishedAt) : null
  // Paid once already: the same block is for renewing, at the full price.
  const renewal = Boolean(trial?.purchased)
  // The thank-you replaces the button only for a few days: a report nobody
  // confirmed must not hide the button for good, and a student who pays
  // again can always report it.
  const showThanks = Boolean(reported) && !reportAgain && Date.now() - new Date(reported).getTime() < REPORT_SHOWN_MS

  return (
    <section>
      <h2>Payment</h2>

      {/* First thing on the page: after paying, one press tells the school. */}
      <div className="paid-report notice">
        {showThanks ? (
          <p className="muted">
            {needsEmail
              ? `Спасибо! Вы сообщили об оплате ${new Date(reported).toLocaleString()}. Как только она придёт, на почту придёт приглашение на платформу.`
              : `Thank you! Payment reported on ${new Date(reported).toLocaleString()}. Your lessons will be added once it arrives.`}
            {' '}
            <button className="link-button" onClick={() => setReportAgain(true)}>
              {needsEmail ? 'Сообщить о другой оплате' : 'Report another payment'}
            </button>
          </p>
        ) : (
          <>
            {needsEmail && (
              <p className="muted" style={{ marginBottom: 8 }}>
                После оплаты нажмите «I have paid». Как только оплата придёт, на вашу почту придёт приглашение на платформу — придумаете пароль и будете входить сами.
              </p>
            )}
            {needsEmail && (
              <input type="email" placeholder="Ваша почта" value={payEmail} onChange={(e) => setPayEmail(e.target.value)} maxLength={200} style={{ width: '100%', marginBottom: 8 }} />
            )}
            {reportError && <div className="error">{reportError}</div>}
            <div className="row-actions">
              <input
                type="number"
                inputMode="numeric"
                min="1"
                max="500"
                placeholder={needsEmail ? 'Сколько уроков оплатили' : 'Number of lessons paid'}
                value={lessons}
                onChange={(e) => setLessons(e.target.value)}
                style={{ flex: 1, minWidth: 200 }}
              />
              <button onClick={() => report()} disabled={reporting}>{reporting ? 'Sending…' : 'I have paid'}</button>
            </div>
          </>
        )}
      </div>

      {trial && (
        <div className="trial-offer">
          <div className="row-main">
            <div>
              <strong>{renewal ? 'Продлить пакет' : 'Ваш план после пробного урока'}</strong>
              <div className="muted">
                {renewal && billing.package?.remaining != null ? `Осталось уроков: ${Math.max(0, billing.package.remaining)} · ` : ''}
                Уровень {trial.level ?? '—'} · <Link to={`/report/${trial.reportId}`}>отчёт и план</Link>
              </div>
            </div>
            {!renewal && (deadline.active
              ? <span className="paid-badge active">Скидка {OFFER.discountPercent}% до {deadline.label}</span>
              : <span className="paid-badge neutral">Скидка первых {OFFER.discountDays} дней закончилась</span>)}
          </div>
          <div className="offer-plans">
            {OFFER.plans.map((plan) => {
              const link = trial.links?.[plan.id] || OFFER.stripeLink
              const discounted = !renewal && deadline.active
              const price = discounted ? plan.discounted : plan.price
              const euros = inEur(price)
              return (
                <div key={plan.id} className={`offer-plan ${plan.recommended ? 'mine' : ''}`}>
                  {plan.recommended && <div className="offer-badge">Рекомендуем</div>}
                  <div className="offer-plan-name">{plan.name}</div>
                  <div className="muted">{plan.line}</div>
                  <div className="offer-price">
                    {discounted && <s>{formatRub(plan.price)}/мес</s>} <strong>{discounted ? '≈' : ''}{formatRub(price)}</strong> /мес
                  </div>
                  {euros != null && (
                    <div className="offer-eur">
                      К оплате сегодня: <strong>{formatEur(euros)}</strong>
                      <span className="muted"> · по курсу ЦБ РФ {eur.rate.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} ₽/€ на {eur.date}</span>
                    </div>
                  )}
                  <ul>{plan.includes.map((i) => <li key={i}>{i}</li>)}</ul>
                  <button className="offer-pay" disabled={paying === plan.id} onClick={() => pay(plan, link, price, euros)}>
                    {paying === plan.id ? 'Открываем оплату…' : `${renewal ? 'Продлить' : 'Оплатить'} ${plan.name}${euros != null ? ` — ${formatEur(euros)}` : ''}`}
                  </button>
                </div>
              )
            })}
          </div>
          {details.card && (
            <div className="pay-details rub-transfer">
              <strong>Оплата в рублях — переводом на карту</strong>
              <div className="pay-row">
                <div>
                  <span className="pay-card">{formatCard(details.card)}</span>
                  {details.cardNote && <span className="muted"> · {details.cardNote}</span>}
                </div>
                <button className="ghost" onClick={() => copy(details.card)}>{copied ? 'Скопировано' : 'Скопировать'}</button>
              </div>
              <p className="muted small-hint">
                Сумма — цена выбранного тарифа в рублях{deadline.active ? ' (со скидкой, пока она действует)' : ''}: {OFFER.plans.map((p) => `${p.name} — ${formatRub(deadline.active ? p.discounted : p.price)}`).join(', ')}. После перевода нажмите «I have paid» ниже — преподаватель подтвердит оплату и добавит уроки.
              </p>
              {details.note && <p className="muted small-hint">{details.note}</p>}
            </div>
          )}
          {payError && <div className="error">{payError}</div>}
          {paidResult && (
            paidResult.paid
              ? <div className="notice">Оплата получена — спасибо! Уроки уже добавлены в ваш пакет.{user?.viaLink ? ' Сейчас откроется страница, где вы придумаете почту и пароль.' : ''}</div>
              : <div className="error">{paidResult.error ? `Не удалось проверить оплату: ${paidResult.error}` : 'Оплата не завершена. Попробуйте ещё раз.'}</div>
          )}
          <p className="muted small-hint">{OFFER.expertNote}</p>
        </div>
      )}

      {!trial && (
        <div className="row">
          <div>
            {priceAmount != null && (
              <strong>{formatPrice(priceAmount, priceCurrency)} per lesson</strong>
            )}
            {packageSize > 0 && (
              <div>Package: <strong>{packageSize} lessons</strong>{priceAmount != null ? ` — ${formatPrice(priceAmount * packageSize, priceCurrency)}` : ''}</div>
            )}
            <div><PackageBadge pkg={pkg} /></div>
            {pkg?.lessonsPaid != null && pkg.remaining <= 0 && priceAmount != null && (
              <div className="muted">Your package is used up — pay for the next lessons below.</div>
            )}
          </div>

          {online ? (
            <button onClick={payPackage} disabled={paying === 'package'}>{paying === 'package' ? 'Opening the payment…' : onlineLabel}</button>
          ) : paymentLink && (
            <a className="button" href={paymentLink} target="_blank" rel="noopener noreferrer">
              Pay now
            </a>
          )}
        </div>
      )}
      {!trial && online?.rate && (
        <p className="muted small-hint">{formatPrice(online.amountCents, online.currency)} at the Bank of Russia rate {online.rate.rate} ₽/€ for {online.rate.date}. The lessons are added as soon as the payment goes through.</p>
      )}
      {!trial && payError && <div className="error">{payError}</div>}
      {!trial && paidResult && (
        paidResult.paid
          ? <div className="notice">Payment received — thank you! {paidResult.credited ? 'The lessons are in your package.' : 'Your lessons will be added shortly.'}</div>
          : <div className="error">{paidResult.error ? `Could not check the payment: ${paidResult.error}` : 'The payment was not completed. Please try again.'}</div>
      )}

      {trial && pkg && (
        <div className="row" style={{ marginTop: 12 }}>
          <div><PackageBadge pkg={pkg} /></div>
        </div>
      )}

      {/* After a trial the card is shown in the offer above, in Russian. */}
      {paymentDetails && !(trial && details.card) && (
        <div className="notice payment-details">
          <div className="pay-details">
            <strong>How to pay</strong>
            {details.card && (
              <div className="pay-row">
                <div>
                  <span className="pay-label">Card, in rubles</span>
                  <span className="pay-card">{formatCard(details.card)}</span>
                  {details.cardNote && <span className="muted"> · {details.cardNote}</span>}
                </div>
                <button className="ghost" onClick={() => copy(details.card)}>{copied ? 'Copied' : 'Copy'}</button>
              </div>
            )}
            {details.link && (
              <div className="pay-row">
                <div>
                  <span className="pay-label">Online, in euro</span>
                  <span className="muted">Card or Apple/Google Pay, secure page</span>
                </div>
                {online
                  ? <button onClick={payPackage} disabled={paying === 'package'}>{paying === 'package' ? 'Opening…' : 'Pay online'}</button>
                  : <a className="button" href={details.link} target="_blank" rel="noreferrer">Pay online</a>}
              </div>
            )}
            {details.note && <p className="muted pay-note">{details.note}</p>}
            {(details.card || details.link) && (
              <button className="ghost compact" onClick={() => copy(detailsAsText(details))}>Copy all details</button>
            )}
          </div>
        </div>
      )}

    </section>
  )
}
