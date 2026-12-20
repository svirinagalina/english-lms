import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api'
import { useAuth } from '../AuthContext'
import { openTrialOffer, openPlanOffer } from './TrialOffer'

// The first screen of a free account (signed up in the app, no teacher yet):
// what is open, what a lesson looks like, and the way to a trial lesson.
export default function FreeHome() {
  const { user } = useAuth()
  const [units, setUnits] = useState(null)
  const [sets, setSets] = useState(null)
  const [starting, setStarting] = useState(false)
  const navigate = useNavigate()
  const access = user.access ?? {}
  const trial = access.planSource === 'trial'
  // With a course the whole platform is open until the course ends.
  const course = !access.plan && access.courseUntil
  // A Calls plan: one's own call, the link to send to the guests.
  const startCall = async () => {
    if (!access.calls) { openPlanOffer('calls'); return }
    if (starting) return
    setStarting(true)
    try {
      const { call } = await api.createCall({ title: `${user.name}'s call` })
      navigate(`/call/${call.token}`)
    } catch { setStarting(false) }
  }

  useEffect(() => {
    api.listUnits().then(({ units }) => setUnits(units)).catch(() => setUnits([]))
    api.listVocabSets().then(({ sets }) => setSets(sets)).catch(() => setSets([]))
  }, [])

  const open = units?.filter((u) => !u.locked) ?? []
  const nextUnit = open.find((u) => u.solved < u.total) ?? open[0]
  const due = sets?.reduce((n, s) => n + s.due, 0) ?? 0
  const requested = user.trialRequestedAt

  return (
    <>
      <div className="free-plan">
        <p>
          {trial ? (
            <><strong>Пробная неделя: открыта вся платформа</strong>{' '}
            <span className="muted">до {new Date(access.planUntil).toLocaleDateString('ru-RU')}</span></>
          ) : course ? (
            <><strong>Вместе с курсом открыта вся платформа</strong>{' '}
            <span className="muted">до {new Date(access.courseUntil).toLocaleDateString('ru-RU')}</span></>
          ) : access.plan ? (
            <><strong>{{ practice: 'Practice', calls: 'Calls', all: 'Everything' }[access.plan]} plan</strong>{' '}
            <span className="muted">до {new Date(access.planUntil).toLocaleDateString('ru-RU')}</span></>
          ) : (
            <><strong>Free plan.</strong>{' '}
            <span className="muted">
              {units ? `${open.length} из ${units.length} тем грамматики` : 'Часть грамматики'}, 20 проверок ИИ в день, словарь, свои слова и пробный доступ к разговорному тренажёру.
            </span></>
          )}
        </p>
        <div className="free-plan-actions">
          <Link className="button" to="/plans">{access.plan && !trial ? 'My plan' : 'See plans'}</Link>
          <button type="button" className="ghost" onClick={openTrialOffer}>{requested ? 'Trial lesson requested ✓' : 'Book a trial lesson'}</button>
        </div>
      </div>

      <section>
        <div className="tiles-grid">
          <button type="button" className="tile accent tile-button" onClick={startCall}>
            <span className="tile-kicker">Video calls {access.calls ? '' : '🔒'}</span>
            <strong>{starting ? 'Starting…' : 'Start a call'}</strong>
            <span className="muted">{access.calls ? 'Свой звонок с доской и Writing — отправьте ссылку, гости заходят бесплатно.' : 'Подключите тариф Calls, чтобы пользоваться функцией видеосвязи.'}</span>
          </button>

          {access.courseUntil && !trial && (
            <Link className="tile" to="/courses">
              <span className="tile-kicker">Courses</span>
              <strong>Your course</strong>
              <span className="muted">Уроки, упражнения и проверка: продолжайте с того места, где остановились.</span>
            </Link>
          )}

          {trial && (
            <Link className="tile" to="/courses">
              <span className="tile-kicker">Courses</span>
              <strong>Take a course</strong>
              <span className="muted">Курс General English B1–B2, аудирование и подготовка к экзаменам: на пробной неделе открыты все уроки.</span>
            </Link>
          )}

          <Link className="tile" to="/try-board">
            <span className="tile-kicker">Lessons</span>
            <strong>Try the lesson board</strong>
            <span className="muted">Удобная интерактивная онлайн-доска со встроенным переводом и озвучкой слов.</span>
          </Link>

          {/* A div, not a link: the text carries its own link to the author page. */}
          <div className="tile tile-button" role="link" tabIndex={0}
            onClick={() => navigate(nextUnit ? `/practice/${nextUnit.id}` : '/practice')}
            onKeyDown={(e) => { if (e.key === 'Enter') navigate(nextUnit ? `/practice/${nextUnit.id}` : '/practice') }}>
            <span className="tile-kicker">Practice</span>
            <strong>Train your grammar</strong>
            <span className="muted">
              Наш ИИ-ментор, обученный на авторской методике преподавания{' '}
              <Link to="/author" onClick={(e) => e.stopPropagation()}>Галины Свириной</Link>, проверит ваши упражнения и предоставит аналитику прогресса. Занимайтесь в любое время и в любом месте.
            </span>
          </div>

          <Link className="tile" to="/dictionary">
            <span className="tile-kicker">Dictionary</span>
            <strong>Look up a word</strong>
            <span className="muted">Русский ⇄ английский, с произношением. Сохраняйте слова, чтобы выучить их.</span>
          </Link>

          <Link className="tile" to={due > 0 ? '/vocabulary?review=1' : '/vocabulary'}>
            <span className="tile-kicker">Vocabulary</span>
            <strong>Learn and revise new words</strong>
            <span className="muted">Добавляйте новые слова из урока или создавайте свои наборы карточек для повторения. Платформа подскажет оптимальные интервалы для повторения по методу spaced repetition.{due > 0 ? ` Сейчас на повторение: ${due}.` : ''}</span>
          </Link>

          <Link className="tile" to="/trainer">
            <span className="tile-kicker">Speaking</span>
            <strong>Practice speaking</strong>
            <span className="muted">Разговаривайте по-английски с ИИ-собеседником голосом и сразу видьте, как сказать лучше.</span>
          </Link>

        </div>
      </section>
    </>
  )
}
