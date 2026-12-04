import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { io } from 'socket.io-client'
import { useAuth } from '../AuthContext'
import { api } from '../api'
import Whiteboard from '../components/Whiteboard'
import Writing from '../components/Writing'
import Nav from '../components/Nav'
import Panel from '../components/Panel'
import LiveLesson, { useActiveCall } from '../components/LiveLesson'
import { SiteFooter } from '../components/Brand'
import BoardRow from '../components/BoardRow'
import MistakeNotebook from '../components/MistakeNotebook'
import LessonSummaries from '../components/LessonSummaries'
import { trackSection } from '../utils/activity'
import TrialReports from '../components/TrialReports'
import PendingTrialReports from '../components/PendingTrialReports'
import ActivityHeatmap from '../components/ActivityHeatmap'
import TrainerProgress from '../components/TrainerProgress'
import StudentSettings from '../components/StudentSettings'
import StudentActivitySummary from '../components/StudentActivitySummary'
import StudentTeachers from '../components/StudentTeachers'

// The teacher's Drive audio for the board's Audio button (stable: the board loads it once).
const loadDriveAudio = (fresh = false) => api.driveAll('audio', fresh)

// A student from a trial lesson link has no email or password yet. The
// teacher invites them as before — the invitation goes to the same account,
// so the trial board, words and mistakes stay theirs.
// A lesson held outside the platform (Zoom, in person…), marked afterwards:
// it uses up the package like a call. Defaults to the last full hour, 60 min.
const localInput = (date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
function MarkLesson({ classroomId, onMarked }) {
  const [open, setOpen] = useState(false)
  const [when, setWhen] = useState('')
  const [minutes, setMinutes] = useState(60)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const start = () => {
    const hour = new Date(); hour.setMinutes(0, 0, 0); hour.setHours(hour.getHours() - 1)
    setWhen(localInput(hour)); setMinutes(60); setNote(''); setError(''); setOpen(true)
  }
  const save = async (event) => {
    event.preventDefault()
    setBusy(true); setError('')
    try {
      await api.markSession(classroomId, { startedAt: new Date(when).toISOString(), minutes: Number(minutes), ...(note.trim() ? { note: note.trim() } : {}) })
      setOpen(false)
      await onMarked()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  if (!open) return <button className="ghost" onClick={start} style={{ marginBottom: 10 }}>+ Mark a lesson held</button>
  return (
    <form className="inline-form" onSubmit={save} style={{ marginBottom: 12 }}>
      <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} max={localInput(new Date())} required title="When the lesson started" />
      <input type="number" min="5" max="600" value={minutes} onChange={(e) => setMinutes(e.target.value)} required style={{ width: 90, flex: '0 0 auto' }} title="Minutes" />
      <input placeholder="Note (Zoom, topic…)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
      <button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
      <button type="button" className="ghost" onClick={() => setOpen(false)}>Cancel</button>
      {error && <div className="error" style={{ width: '100%' }}>{error}</div>}
    </form>
  )
}

function InviteTrialStudent({ student }) {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(null)
  const [error, setError] = useState('')
  const send = async (event) => {
    event.preventDefault()
    setBusy(true); setError('')
    try {
      const { invite, delivery } = await api.createInvite({ name: student.name.length >= 2 ? student.name : `${student.name} (ученик)`, email: email.trim(), role: 'STUDENT', userId: student.id })
      setDone({ sent: delivery?.sent, link: invite.link })
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  const until = student.trialAccessUntil ? new Date(student.trialAccessUntil) : null
  return (
    <section className="trial-invite">
      <strong>{student.offline ? 'Ученик без приглашения — только учёт уроков' : 'Ученик с пробного урока — без почты и пароля'}</strong>
      <p className="muted">
        {student.offline
          ? 'Он не входит на платформу: отмечайте проведённые уроки ниже, в Lessons held, а оплату — в Payments. Если захотите, пригласите его на платформу: придёт письмо, он придумает пароль, уроки и оплаты сохранятся.'
          : <>
              {until && until > new Date() ? `Полный доступ по ссылке до ${until.toLocaleDateString()}. ` : until ? 'Три дня пробного доступа прошли. ' : ''}
              Если ученик остаётся, пригласите его на платформу: придёт письмо, он придумает пароль. Доска с пробного и всё остальное останутся у него.
            </>}
      </p>
      {done ? (
        <p>{done.sent ? `Приглашение отправлено на ${email}.` : 'Письмо не ушло — отправьте ученику эту ссылку:'} {!done.sent && <code>{done.link}</code>}</p>
      ) : (
        <form className="inline-form" onSubmit={send}>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Почта ученика" required />
          <button type="submit" disabled={busy}>{busy ? 'Отправляю…' : 'Пригласить'}</button>
        </form>
      )}
      {error && <div className="error">{error}</div>}
    </section>
  )
}


export default function Classroom() {
  const { id } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [classroom, setClassroom] = useState(null)
  // My students, for mistakes and words written on one of my own boards.
  const [myStudents, setMyStudents] = useState([])
  const [error, setError] = useState('')
  const [openBoardId, setOpenBoardId] = useState(searchParams.get('board'))
  // Links within the page (a lesson summary, the homework tile) change ?board=.
  useEffect(() => { const b = searchParams.get('board'); if (b) setOpenBoardId(b) }, [searchParams])
  // ?summary=<id>: the lesson summary whose questions go onto the board.
  const [insertBlock, setInsertBlock] = useState(null)
  useEffect(() => {
    const summaryId = searchParams.get('summary')
    if (!summaryId) { setInsertBlock(null); return }
    api.lessonSummaries(id).then(({ summaries }) => {
      const s = summaries.find((x) => x.id === summaryId)
      if (!s || !s.questions.length) return
      const date = new Date(s.startedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })
      setInsertBlock({ key: s.id, title: `— Speaking · lesson of ${date} —`, lines: s.questions })
    }).catch(() => {})
  }, [id, searchParams])
  const [writingOpen, setWritingOpen] = useState(searchParams.get('writing') === '1')
  useEffect(() => { if (openBoardId) trackSection('board') }, [openBoardId])
  useEffect(() => { if (writingOpen) trackSection('writing') }, [writingOpen])
  // A student's writing opened from a board on my own shelf that's assigned
  // to them — straight from the board, no call needed.
  const [writingFor, setWritingFor] = useState(null) // { id: classroomId, name }
  const [title, setTitle] = useState('')
  const [starting, setStarting] = useState(false)
  const [assistEnabled, setAssistEnabled] = useState(false)

  const [targets, setTargets] = useState([])
  const socketRef = useRef(null)

  const isStaff = user.role !== 'STUDENT'
  // A student waiting on the board (not in the cabinet) still gets "Join call".
  const liveCall = useActiveCall(id, !isStaff)

  // The student's weak spots, for a glance before the lesson.
  const [report, setReport] = useState(null)
  const studentId = classroom?.student?.id ?? null
  useEffect(() => {
    if (!studentId || !isStaff) { setReport(null); return }
    api.statsStudent(studentId).then(setReport).catch(() => setReport(null))
  }, [studentId, isStaff])

  const refresh = async () => {
    const { classroom } = await api.getClassroom(id)
    setClassroom(classroom)
  }

  // The socket only serves the whiteboard here; nothing about it counts as a lesson.
  useEffect(() => {
    refresh().catch((err) => setError(err.message))
    if (isStaff) {
      api.assistStatus().then(({ enabled }) => setAssistEnabled(enabled)).catch(() => {})

      // Which students a board from here can be assigned to.
      api.listClassrooms()
        .then(({ classrooms }) => {
          setTargets(classrooms.map((c) => ({ id: c.id, label: c.student.name })).filter((t) => t.id !== id))
          setMyStudents(classrooms.filter((c) => c.student && !c.former && c.teacher?.id === user.id).map((c) => ({ classroomId: c.id, name: c.student.name })))
        })
        .catch(() => {})
    }

    const socket = io({ withCredentials: true })
    socketRef.current = socket
    socket.on('connect_error', (err) => setError(err.message))
    // On the first connection and after every reconnect.
    socket.on('connect', () => {
      socket.emit('join-classroom', id, {}, (response) => {
        if (response?.error) setError(response.error)
      })
    })

    return () => socket.disconnect()
  }, [id])

  // A call that opens straight on this board; the link in the call is what
  // you send to the student.
  // The board goes with the call, so every student it's assigned to gets
  // "Join call" in their cabinet (not only when started from their page).
  const startingOnBoardRef = useRef(false)
  const startCallOnBoard = async (boardId) => {
    if (startingOnBoardRef.current) return // a second click while the first is on its way
    startingOnBoardRef.current = true
    try {
      const { call } = await api.createCall({
        ...(isPersonal ? {} : { classroomId: id }),
        boardId,
        title: isPersonal ? openBoard.title : `Lesson with ${classroom.student.name}`
      })
      navigate(`/call/${call.token}?board=${boardId}`)
    } catch (err) {
      setError(err.message)
    } finally {
      startingOnBoardRef.current = false
    }
  }

  const startCall = async () => {
    setStarting(true)
    try {
      const { call } = await api.createCall({
        classroomId: id,
        title: `Lesson with ${classroom.student.name}`
      })
      navigate(`/call/${call.token}`)
    } catch (err) {
      setError(err.message)
      setStarting(false)
    }
  }

  const startTrial = async () => {
    setStarting(true)
    try {
      const { call, boardId } = await api.startTrial(id)
      navigate(`/call/${call.token}?board=${boardId}`)
    } catch (err) {
      setError(err.message)
      setStarting(false)
    }
  }

  const addBoard = async (event) => {
    event.preventDefault()
    try {
      const fallback = classroom.isTestRoom ? `Board ${new Date().toLocaleDateString()}` : `${classroom.student.name} — lessons`
      const { board } = await api.createBoard(id, title.trim() || fallback)
      setTitle('')
      await refresh()
      setOpenBoardId(board.id)
    } catch (err) {
      setError(err.message)
    }
  }

  const toggleCounted = async (session) => {
    await api.updateSession(id, session.id, { counted: !session.counted })
    await refresh()
  }

  const removeSession = async (session) => {
    if (!window.confirm('Remove this lesson from the record?')) return
    await api.deleteSession(id, session.id)
    await refresh()
  }

  // A link (homework, a push, a lesson summary, the mistake notebook) can
  // name a board that lives in another of this person's cabinets now — the
  // student changed teacher, or it was assigned elsewhere. Go to the cabinet
  // that has it; failing that, open the student's own board instead of nothing.
  // A student may have several boards: "their board" is the one used last.
  const latestBoard = classroom?.boards?.reduce((best, b) => (!best || new Date(b.updatedAt) > new Date(best.updatedAt) ? b : best), null) ?? null
  const wanted = openBoardId && openBoardId !== 'default' && classroom?.id === id && !classroom.boards.some((b) => b.id === openBoardId) ? openBoardId : null
  useEffect(() => {
    if (!wanted) return
    let cancelled = false
    api.allBoards().then(({ boards }) => {
      if (cancelled) return
      const rows = boards.filter((b) => b.id === wanted)
      const row = rows.find((b) => classroom.student && b.studentId === classroom.student.id) ?? rows.find((b) => b.studentId) ?? rows[0]
      if (row && row.classroomId !== id) {
        navigate(`/classroom/${row.classroomId}?${searchParams.toString()}`, { replace: true })
      } else if (classroom.student && latestBoard) {
        setOpenBoardId(latestBoard.id)
      }
    }).catch(() => {})
    return () => { cancelled = true }
  }, [wanted, id])

  if (error && !classroom) {
    return (
      <div className="centered">
        <div className="card">
          <h2>Cannot open</h2>
          <p className="error">{error}</p>
          <Link className="button" to="/classroom">Back</Link>
        </div>
      </div>
    )
  }

  if (!classroom) return <div className="centered">Loading…</div>

  const isPersonal = classroom.isTestRoom
  // My boards: any number. A student's cabinet: the first board only, the
  // rest come through Assign (the server enforces the same).
  const canMakeBoard = (user.role === 'OWNER' || user.role === 'TEACHER') && !classroom.former &&
    (isPersonal || classroom.boards.length === 0)
  const partner = isPersonal
    ? 'My boards'
    : user.role === 'STUDENT' ? classroom.teacher.name : classroom.student.name
  // 'default' (from a lesson summary's "Put questions on the board" link)
  // used to mean "the board this classroom owns outright", which broke the
  // moment a student's one board became normally a *shared* one (Assign
  // moved to sharing from the teacher's shelf rather than direct ownership)
  // — the link silently did nothing. A student may have several boards now
  // (2026-11-22), so 'default' is the one used last.
  const openBoard = classroom.boards.find((b) => b.id === openBoardId) ?? (openBoardId === 'default' ? latestBoard : undefined)
  // Who this board is actually shared with — shared with exactly one
  // student, no choice to make; several (a pair/group lesson), the choice
  // is just those; none (real material of my own), the whole roster.
  const boardAssignees = openBoard?.sharedWith ?? []
  const singleAssignee = boardAssignees.length === 1 ? boardAssignees[0].id : null

  if (writingFor) {
    return (
      <div className="lesson-page">
        <div className="view-pane">
          <Writing
            socketRef={socketRef}
            classroomId={writingFor.id}
            user={user}
            title="Writing"
            subtitle={writingFor.name}
            onClose={() => setWritingFor(null)}
            backLabel="← Back to board"
            wordPicker={!isStaff}
          />
        </div>
      </div>
    )
  }

  if (writingOpen && !isPersonal) {
    return (
      <div className="lesson-page">
        <div className="view-pane">
          <Writing
            socketRef={socketRef}
            classroomId={id}
            user={user}
            title="Writing"
            subtitle={partner}
            onClose={() => setWritingOpen(false)}
            onHomework={() => navigate(`/classroom/${id}/homework`)}
            wordPicker={!isStaff}
          />
        </div>
      </div>
    )
  }

  if (openBoard) {
    return (
      <div className="lesson-page">
        <div className="view-pane">
          <Whiteboard
            socketRef={socketRef}
            boardId={openBoard.id}
            title={openBoard.title}
            subtitle={partner}
            // On your own shelf, closing a board used to land on this
            // classroom's own list view — just the Boards panel again,
            // duplicating what the main Classroom page already shows, and
            // reads as everything else (students, textbooks…) having
            // vanished. Skip straight to the real dashboard there; a
            // student's classroom still has its own sessions/progress to
            // come back to, so that one stays as is.
            onClose={() => (isPersonal ? navigate('/classroom') : setOpenBoardId(null))}
            onStartCall={isStaff ? () => startCallOnBoard(openBoard.id) : undefined}
            joinCallHref={liveCall ? `/call/${liveCall.token}?board=${openBoard.id}` : null}
            onOpenWriting={!isPersonal
              ? () => setWritingOpen(true)
              : boardAssignees.length
                ? (chosen) => {
                    const student = boardAssignees.find((s) => s.id === chosen) ?? boardAssignees[0]
                    setWritingFor({ id: student.id, name: student.name })
                  }
                : undefined}
            writingStudents={isPersonal && boardAssignees.length > 1 ? boardAssignees.map((s) => ({ classroomId: s.id, name: s.name })) : null}
            canSpotlight={isStaff}
            wordPicker={!isStaff}
            focusElementId={searchParams.get('focus')}
            insertBlock={insertBlock}
            onInserted={() => { setInsertBlock(null); setSearchParams((p) => { p.delete('summary'); p.set('board', openBoard.id); return p }, { replace: true }) }}
            onMistake={isStaff && (!isPersonal || boardAssignees.length || myStudents.length) ? (body, chosen) => api.addMistake(isPersonal ? (chosen ?? singleAssignee) : id, { ...body, boardId: openBoard.id }) : undefined}
            onMistakeRemoved={isStaff && !isPersonal ? (elementId) => api.deleteMistakeByElement(elementId).catch(() => {}) : undefined}
            onUploadImage={async (dataUrl) => {
              try {
                const { src } = await api.uploadImageToBoard(openBoard.id, dataUrl)
                return src
              } catch (err) {
                setError(err.message)
                return null
              }
            }}
            loadDriveAudio={isStaff ? loadDriveAudio : undefined}
            onAddDriveAudio={isStaff ? (fileId) => api.driveAudioToBoard(fileId, openBoard.id) : undefined}
            onAddWords={!isPersonal || boardAssignees.length || myStudents.length ? (words, chosen) => api.addBoardWords(words, isPersonal ? (chosen ?? singleAssignee) : id) : undefined}
            onRecentWords={!isPersonal || boardAssignees.length || myStudents.length ? (chosen) => api.recentBoardWords(isPersonal ? (chosen ?? singleAssignee) : id) : undefined}
            students={isPersonal && boardAssignees.length > 1
              ? boardAssignees.map((s) => ({ classroomId: s.id, name: s.name }))
              : isPersonal && !boardAssignees.length && myStudents.length ? myStudents : null}
            assistEnabled={assistEnabled}
            onAssist={isStaff
              ? async (mode, words) => {
                  const { items } = await api.assist(mode, words)
                  return items
                }
              : undefined}
          />
        </div>
      </div>
    )
  }

  return (
    <div className="page">
      <Nav title={partner} back="/classroom" />
      {isStaff && !isPersonal && classroom.student && (
        <div style={{ margin: '-6px 0 12px' }}>
          <Link className="button-link ghost" style={{ marginTop: 0 }} to={`/people/${classroom.student.id}/activity`}>Analytics: lessons, payments, practice</Link>
          {/* The student's own Progress page, as they see it (Galina, 2026-12-04). */}
          <Link className="button-link ghost" style={{ marginTop: 0, marginLeft: 8 }} to={`/progress/${classroom.student.id}/view`}>Student's progress</Link>
        </div>
      )}

      <div className="row-main subheader">
        <div className="row-actions">
          {isStaff && classroom.progress && (
            <span className="muted">
              {classroom.progress.held}
              {classroom.progress.lessonsPaid != null && ` / ${classroom.progress.lessonsPaid}`} lessons
            </span>
          )}
        </div>
        {isStaff && !isPersonal && (
          <div className="row-actions">
            <button className="ghost" onClick={startTrial} disabled={starting} title="A call with the placement test on the board; not counted as a paid lesson">Trial lesson</button>
            <button onClick={startCall} disabled={starting}>
              {starting ? 'Starting…' : 'Start a call'}
            </button>
          </div>
        )}
      </div>

      {error && <div className="error">{error}</div>}

      {isStaff && !isPersonal && <PendingTrialReports classroomId={id} refreshKey={searchParams.toString()} />}
      {!isStaff && <LiveLesson classroomId={id} />}

      <Panel id={`room:boards:${id}`} title="Boards" count={classroom.boards.length} defaultOpen>
        <p className="muted" style={{ marginBottom: 10 }}>
          {isPersonal
            ? 'Your own boards. Open any time.'
            : user.role === 'STUDENT'
              ? 'Your boards with your teacher: every lesson and its materials stay on them. Open any time, not just during a call.'
              : 'The student\'s boards (a personal one, group ones…): add more with Assign in My boards. Open any time, not just during a call.'}
        </p>

        {canMakeBoard && (
          <form className="inline-form" onSubmit={addBoard}>
            <input
              placeholder={isPersonal ? 'Board title, e.g. Present Perfect — 14 Sep' : `Board title, e.g. ${classroom.student.name} — lessons`}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <button type="submit">New board</button>
          </form>
        )}

        {classroom.boards.length === 0 && (
          <p className="muted">
            {canMakeBoard
              ? 'No board yet — create one above.'
              : user.role === 'STUDENT' ? 'No board yet — your teacher will add one.' : 'No board yet.'}
          </p>
        )}

        <div className="list">
          {classroom.boards.map((board) => (
            <BoardRow
              key={board.id}
              board={board}
              classroomId={id}
              canEdit={isStaff}
              targets={targets}
              onOpen={() => setOpenBoardId(board.id)}
              onChanged={async () => {
                await refresh()
                if (openBoardId === board.id) setOpenBoardId(null)
              }}
            />
          ))}
        </div>
      </Panel>

      {isStaff && !isPersonal && (classroom.student?.viaLink || classroom.student?.offline) && <InviteTrialStudent student={classroom.student} />}
      {isStaff && !isPersonal && classroom.student && <StudentSettings studentId={classroom.student.id} onChanged={refresh} focus={searchParams.get('payment') === '1'} />}
      {['OWNER', 'PARTNER'].includes(user.role) && !isPersonal && classroom.student && (
        <StudentTeachers studentId={classroom.student.id} classroomId={id} teacherId={classroom.teacher.id} onMoved={(next) => navigate(`/classroom/${next}`)} />
      )}

      {!isPersonal && isStaff && classroom.contacts && (() => {
        // What the student filled in on their own profile page.
        const c = classroom.contacts
        const zoneTime = (() => { try { return c.timezone ? new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', timeZone: c.timezone }) : null } catch { return null } })()
        const rows = [
          ['Email', c.email],
          ['Phone', c.phone],
          ['Telegram / WhatsApp', c.messenger],
          ['Birthday', c.birthday && new Date(`${c.birthday}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })],
          ['City', c.city],
          ['Time zone', c.timezone && `${c.timezone.replace(/_/g, ' ')}${zoneTime ? ` · now ${zoneTime} there` : ''}`]
        ].filter(([, v]) => v)
        return (
          <Panel id={`room:contacts:${id}`} title="Contacts">
            <dl className="contacts">
              {rows.map(([k, v]) => <div key={k}><dt className="muted">{k}</dt><dd>{v}</dd></div>)}
            </dl>
            {c.about && <p className="contacts-about">{c.about}</p>}
            {rows.length <= 1 && !c.about && <p className="muted">The student hasn’t filled in their profile yet (Profile, top right).</p>}
          </Panel>
        )
      })()}

      {!isPersonal && isStaff && <TrainerProgress classroomId={id} focus={searchParams.get('trainer') === '1'} />}

      {!isPersonal && (
        <Panel id={`room:writing:${id}`} title="Writing">
          <p className="muted" style={{ marginBottom: 10 }}>
            {user.role === 'STUDENT'
              ? 'Write your essays and texts here; your teacher corrects them with tracked changes you can accept or reject.'
              : 'The student writes here; your corrections show as tracked changes, like suggestions in Google Docs. Also opens inside a call.'}
          </p>
          <div className="row-actions">
            <button onClick={() => setWritingOpen(true)}>Open writing</button>
            <button onClick={() => navigate(`/classroom/${id}/homework`)} title="Homework documents — one per assignment, edited together live">Homework</button>
          </div>
        </Panel>
      )}

      {!isPersonal && (
        <MistakeNotebook
          classroomId={id}
          canEdit={isStaff}
          student={!isStaff}
          boardLink={(m) => `/classroom/${id}?board=${m.boardId}&focus=${m.elementId}`}
        />
      )}

      {!isPersonal && <TrialReports classroomId={id} canEdit={isStaff} focus={searchParams.get('trial') === '1'} />}

      {!isPersonal && <LessonSummaries classroomId={id} canEdit={isStaff} student={!isStaff} />}

      {!isPersonal && (
        <Panel id={`room:activity:${id}`} title="Activity">
          {isStaff ? <StudentActivitySummary studentId={classroom.student.id} /> : <ActivityHeatmap />}
        </Panel>
      )}

      {isStaff && !isPersonal && report && (
        <Panel id={`room:worth:${id}`} title="Worth practising" count={report.weakTopics?.length ?? 0}>
          {report.total === 0 ? (
            <p className="muted">No practice attempts yet.</p>
          ) : (
            <>
              <p className="muted" style={{ marginBottom: 10 }}>
                {report.total} attempts · {report.accuracy}% correct
                {report.weakTopics?.length ? ' · the topics that keep going wrong:' : ' · no recurring mistakes.'}
              </p>
              {report.weakTopics?.length > 0 && (
                <div className="mistake-tags">
                  {report.weakTopics.map((t) => (
                    <span key={t.topic} className="mistake-tag" title={`${t.count} mistakes, ${t.errorRate}% of the exercises on it`}>
                      {t.label} · {t.count}
                    </span>
                  ))}
                </div>
              )}
              {report.suggestions?.length > 0 && (
                <p className="muted" style={{ marginTop: 8 }}>
                  Chapters to revisit: {report.suggestions.flatMap((s) => s.units.map((u) => u.title)).filter((v, i, arr) => arr.indexOf(v) === i).slice(0, 4).join(' · ')}
                </p>
              )}
              <Link className="ghost button-link" to={`/progress/${classroom.student.id}`}>Full report</Link>
              <Link className="ghost button-link" to={`/progress/${classroom.student.id}/view`}>Student's progress</Link>
            </>
          )}
        </Panel>
      )}


      {!isPersonal && !isStaff && classroom.progress && (
        <Panel id={`room:package:${id}`} title="Lesson package" hint={classroom.progress.lessonsPaid == null ? `${classroom.progress.held} held` : `${Math.max(0, classroom.progress.remaining ?? 0)} left`}>
          <p>
            <strong>{classroom.progress.held}</strong>{' '}
            {classroom.progress.lessonsPaid == null
              ? 'lessons held'
              : `of ${classroom.progress.lessonsPaid} paid lessons held`}
            {classroom.progress.remaining != null && (
              <span className={`paid-badge ${classroom.progress.remaining > 0 ? 'active' : ''}`} style={{ marginLeft: 10 }}>
                {classroom.progress.remaining > 0 ? `${classroom.progress.remaining} left` : 'package finished'}
              </span>
            )}
          </p>
        </Panel>
      )}

      {!isPersonal && (
      <Panel id={`room:sessions:${id}`} title="Lessons held" count={classroom.sessions.length}>
        {isStaff && user.role !== 'PARTNER' && classroom.student && <MarkLesson classroomId={id} onMarked={refresh} />}
        {classroom.sessions.length === 0 && <p className="muted">No lessons yet.</p>}
        <div className="list">
          {classroom.sessions.map((session) => (
            <div key={session.id} className="row">
              <div>
                <strong>{new Date(session.startedAt).toLocaleString()}</strong>
                <div className="muted">
                  {session.endedAt ? `${session.minutes} min` : 'in progress'}
                  {session.manual && ' · marked by hand'}
                  {session.note && ` · ${session.note}`}
                  {!session.counted && ' · not counted'}
                </div>
              </div>
              {isStaff && (
                <div className="row-actions">
                  <button className="ghost" onClick={() => toggleCounted(session)}>
                    {session.counted ? 'Do not count' : 'Count'}
                  </button>
                  <button className="ghost" onClick={() => removeSession(session)}>Remove</button>
                </div>
              )}
            </div>
          ))}
        </div>
      </Panel>
      )}
      <SiteFooter />
    </div>
  )
}
