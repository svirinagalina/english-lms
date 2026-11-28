import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../db.js'
import { boardFor } from '../boardPrivacy.js'
import { limitedToSite, siteStudentIds, maySeeStudent } from '../partnerScope.js'
import { requireAuth, requireRole, isAdmin } from '../auth.js'
import { forgetBoard } from '../boardStore.js'
import { settleDocuments, dropDocument, deleteTabsOf, HOMEWORK_PREFIX } from '../docStore.js'
import { randomBytes } from 'crypto'
import { mkdir, writeFile } from 'fs/promises'
import path from 'path'
import { fileURLToPath } from 'url'

const UPLOAD_ROOT = process.env.UPLOAD_DIR
  ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../uploads')
const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const IMAGE_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' }

export const classroomsRouter = Router()

classroomsRouter.use(requireAuth)

// A classroom exists for every teacher-student link; it is created on first use
// rather than at link time, so older links work too.
export async function ensureClassroom(teacherId, studentId, schoolId) {
  return prisma.classroom.upsert({
    where: { teacherId_studentId: { teacherId, studentId } },
    create: { teacherId, studentId, schoolId },
    update: {}
  })
}

// A teacher's own space: a classroom with no student, holding the boards they
// keep for themselves. Never listed as a classroom; reached via /mine.
export async function ensurePersonalSpace(teacherId, schoolId) {
  const existing = await prisma.classroom.findFirst({ where: { teacherId, studentId: null } })
  return existing ?? prisma.classroom.create({ data: { teacherId, studentId: null, schoolId } })
}

// A student moving from one teacher to another takes their board and their
// Writing along, so the new teacher's cabinet opens on the same board the
// student has always had. Nothing is deleted: lessons, summaries and mistakes
// stay in the old cabinet as history. Only done when the new cabinet has no
// board (or Writing) of its own yet — an Assign the new teacher already made wins.
export async function carryStudentOver(fromRoom, toRoom) {
  await settleDocuments(fromRoom.id, toRoom.id)
  const result = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${toRoom.id}))`
    const attached = (room) => tx.board.findMany({
      where: { scratch: false, OR: [{ classroomId: room.id }, { sharedWith: { some: { id: room.id } } }] },
      select: { id: true, title: true, classroomId: true, classroom: { select: { studentId: true } }, sharedWith: { select: { id: true } } }
    })
    const moved = []
    if (!(await attached(toRoom)).length) {
      const shelf = await ensurePersonalSpace(toRoom.teacherId, toRoom.schoolId)
      for (const board of await attached(fromRoom)) {
        if (board.classroomId === fromRoom.id) {
          // The student's own board: it simply changes cabinet.
          await tx.board.update({ where: { id: board.id }, data: { classroomId: toRoom.id } })
        } else if (board.classroom?.studentId === null && board.sharedWith.length === 1) {
          // On the old teacher's shelf, shared with this student alone: it is
          // the student's board, so it moves to the new teacher's shelf.
          await tx.board.update({ where: { id: board.id }, data: { classroomId: shelf.id, sharedWith: { set: [{ id: toRoom.id }] } } })
        } else {
          // A pair/group board stays where it lives; this student follows it.
          await tx.board.update({ where: { id: board.id }, data: { sharedWith: { disconnect: { id: fromRoom.id }, connect: { id: toRoom.id } } } })
        }
        moved.push(board.title)
      }
    }
    const [oldDoc, newDoc] = await Promise.all([
      tx.document.findUnique({ where: { classroomId: fromRoom.id } }),
      tx.document.findUnique({ where: { classroomId: toRoom.id } })
    ])
    const empty = (doc) => !doc || !Array.isArray(doc.runs) || doc.runs.every((r) => !r?.text)
    let writing = false
    if (oldDoc && !empty(oldDoc) && empty(newDoc)) {
      if (newDoc) await tx.document.delete({ where: { id: newDoc.id } })
      await tx.document.update({ where: { id: oldDoc.id }, data: { classroomId: toRoom.id } })
      // Its other tabs too (saved by their own id, so nothing cached is lost).
      await tx.docTab.deleteMany({ where: { key: toRoom.id } })
      await tx.docTab.updateMany({ where: { key: fromRoom.id }, data: { key: toRoom.id } })
      await tx.docTabName.deleteMany({ where: { OR: [{ key: toRoom.id }, { key: { startsWith: toRoom.id + '#' } }] } })
      await tx.$executeRaw`UPDATE "DocTabName" SET "key" = ${toRoom.id} || substr("key", ${fromRoom.id.length + 1}) WHERE "key" = ${fromRoom.id} OR "key" LIKE ${fromRoom.id + '#%'}`
      writing = true
    }
    // Homework documents go along too (their live copies are keyed by their
    // own id, so nothing cached needs settling).
    await tx.homeworkDoc.updateMany({ where: { classroomId: fromRoom.id }, data: { classroomId: toRoom.id } })
    return { boards: moved, writing }
  })
  await settleDocuments(fromRoom.id, toRoom.id)
  return result
}

// Held lessons count every classroom of the student (two teachers, a moved
// student), like Payments does — this classroom's own calls alone made the
// two pages show different numbers.
const countedForStudent = (student) => prisma.session.count({
  where: { classroom: { studentId: student.id }, counted: true, ...(student.packageStartedAt ? { startedAt: { gte: student.packageStartedAt } } : {}) }
})

async function packageProgress(student) {
  if (!student) return null
  const since = student.packageStartedAt
  const held = await countedForStudent(student) + (student.heldAdjust ?? 0)

  return {
    lessonsPaid: student.lessonsPaid ?? null,
    packageStartedAt: since,
    held,
    remaining: student.lessonsPaid == null ? null : student.lessonsPaid - held
  }
}

export async function accessibleClassroom(user, classroomId) {
  const classroom = await prisma.classroom.findFirst({
    where: { id: classroomId, schoolId: user.schoolId },
    include: {
      teacher: { select: { id: true, name: true } },
      student: {
        select: { id: true, name: true, lessonsPaid: true, packageStartedAt: true, heldAdjust: true, viaLink: true, offline: true, trialAccessUntil: true }
      }
    }
  })
  if (!classroom) return null

  // A test room belongs to its teacher alone; the owner may look in too.
  const allowed =
    classroom.teacherId === user.id ||
    (classroom.studentId !== null && classroom.studentId === user.id) ||
    // The partner: only the cabinets of students who came from his site.
    (isAdmin(user) && (!limitedToSite(user) || (classroom.studentId !== null && await maySeeStudent(user, classroom.studentId))))

  return allowed ? classroom : null
}

// The partner sees his own spaces and the site's students' cabinets only.
const partnerRooms = async (user) => ({ schoolId: user.schoolId, OR: [{ teacherId: user.id }, { studentId: { in: await siteStudentIds() } }] })

classroomsRouter.get('/', async (req, res) => {
  const where =
    limitedToSite(req.user)
      ? await partnerRooms(req.user)
      : isAdmin(req.user)
      ? { schoolId: req.user.schoolId }
      : req.user.role === 'TEACHER'
        ? { teacherId: req.user.id }
        : { studentId: req.user.id }

  // Make sure every existing link has a classroom before listing.
  const links = await prisma.teacherStudent.findMany({
    where:
      req.user.role === 'TEACHER'
        ? { teacherId: req.user.id }
        : req.user.role === 'STUDENT'
          ? { studentId: req.user.id }
          : {},
    include: { teacher: { select: { schoolId: true } } }
  })

  for (const link of links) {
    await ensureClassroom(link.teacherId, link.studentId, link.teacher.schoolId)
  }

  const classrooms = await prisma.classroom.findMany({
    where,
    include: {
      teacher: { select: { id: true, name: true } },
      student: { select: { id: true, name: true, lessonsPaid: true, packageStartedAt: true, heldAdjust: true, trialAccessUntil: true } },
      sessions: { select: { id: true, startedAt: true, counted: true }, orderBy: { startedAt: 'asc' } },
      _count: { select: { boards: true, sharedBoards: true } }
    },
    orderBy: { createdAt: 'asc' }
  })

  // A classroom whose teacher–student link was removed (the student moved to
  // another teacher) is history: hidden unless lessons were held in it or a
  // board is still there (a student whose teacher was removed keeps it).
  const linked = new Set(links.map((l) => `${l.teacherId}:${l.studentId}`))
  const current = (classroom) => classroom.student === null || linked.has(`${classroom.teacherId}:${classroom.student.id}`)

  const view = async (classroom) => ({
    id: classroom.id,
    teacher: classroom.teacher,
    former: !current(classroom),
    student: classroom.student ? { id: classroom.student.id, name: classroom.student.name } : null,
    isTestRoom: classroom.student === null,
    // A trial student past the three days without paid lessons (folded away in the list).
    trialOver: Boolean(classroom.student?.trialAccessUntil && classroom.student.trialAccessUntil < new Date() && !(classroom.student.lessonsPaid > 0)),
    boards: classroom._count.boards + classroom._count.sharedBoards,
    lastSession: classroom.sessions.at(-1)?.startedAt ?? null,
    progress: await packageProgress(classroom.student)
  })

  res.json({ classrooms: await Promise.all(classrooms.filter((c) => c.student !== null && (current(c) || c.sessions.length > 0 || c._count.boards + c._count.sharedBoards > 0)).map(view)) })
})

// The student's home: the latest homework on their board, so it is one
// click away and they know it exists.
classroomsRouter.get('/home', async (req, res) => {
  if (req.user.role !== 'STUDENT') return res.json({ homework: null })
  // Their own boards and the ones assigned to them (after Assign, a
  // student's board usually lives on the teacher's shelf, shared in).
  const boards = await prisma.board.findMany({
    where: { OR: [{ classroom: { studentId: req.user.id } }, { sharedWith: { some: { studentId: req.user.id } } }] },
    select: { id: true, title: true, classroomId: true, elements: true, updatedAt: true, classroom: { select: { teacherId: true } }, sharedWith: { where: { studentId: req.user.id }, select: { id: true, teacherId: true } } }
  })
  // After a change of teacher the old cabinet's board is history: the
  // current teacher's homework comes first.
  const teachers = new Set((await prisma.teacherStudent.findMany({ where: { studentId: req.user.id }, select: { teacherId: true } })).map((l) => l.teacherId))
  const isText = (e) => (e.type === 'text' || e.type === 'note') && typeof e.text === 'string'
  const clean = (text) => text.replace(/\{\{#[0-9a-f]{6}:([^}]*)\}\}/gi, '$1').replace(/\*\*|__|~~/g, '').trim()
  let homework = null
  for (const board of boards) {
    // Another student's "Homework" note on a group board is not theirs.
    const elements = await boardFor(req.user, Array.isArray(board.elements) ? board.elements : [])
    const texts = elements.filter(isText).map((e) => ({ ...e, plain: clean(e.text) }))
    // The "— Homework —" heading, or any text/note that starts with "Homework".
    const headings = texts.filter((e) => /^[—\-\s]*homework\b/i.test(e.plain)).sort((a, b) => b.y - a.y)
    const heading = headings[0]
    if (!heading) continue
    // What sits under the heading, until the next lesson heading: the task itself.
    const nextLesson = texts.filter((e) => e.y > heading.y && /^—\s*Lesson/i.test(e.plain)).sort((a, b) => a.y - b.y)[0]
    const own = heading.plain.replace(/^[—\-\s]*homework[\s:—\-]*/i, '').replace(/\s*—\s*$/, '').trim()
    const lines = [own, ...texts
      .filter((e) => e.id !== heading.id && e.y > heading.y && (!nextLesson || e.y < nextLesson.y))
      .sort((a, b) => a.y - b.y || a.x - b.x)
      .map((e) => e.plain)]
      .filter(Boolean)
    // Opened from the student's own cabinet (where a shared board is listed too).
    const room = board.sharedWith.find((c) => teachers.has(c.teacherId)) ?? board.sharedWith[0] ?? { id: board.classroomId, teacherId: board.classroom.teacherId }
    const current = teachers.has(room.teacherId)
    const candidate = { boardId: board.id, boardTitle: board.title, classroomId: room.id, elementId: heading.id, updatedAt: board.updatedAt, current, lines: lines.slice(0, 6), more: Math.max(0, lines.length - 6) }
    if (!homework || (candidate.current && !homework.current) || (candidate.current === homework.current && candidate.updatedAt > homework.updatedAt)) homework = candidate
  }
  res.json({ homework })
})

classroomsRouter.get('/mine', requireRole('OWNER', 'TEACHER'), async (req, res) => {
  const space = await ensurePersonalSpace(req.user.id, req.user.schoolId)
  const boards = await prisma.board.findMany({
    where: { classroomId: space.id, scratch: false },
    select: { id: true, title: true, createdAt: true, updatedAt: true, sharedWith: { select: { id: true, student: { select: { name: true } } } } },
    orderBy: { updatedAt: 'desc' }
  })
  res.json({
    classroom: {
      id: space.id,
      boards: boards.map((board) => ({
        ...board,
        sharedWith: board.sharedWith.map((c) => ({ id: c.id, name: c.student?.name })).filter((c) => c.name)
      }))
    }
  })
})

// Every board this person can open in a call: their students' boards
// (all of them for an admin) and their own. Used by the call's board picker.
classroomsRouter.get('/boards', async (req, res) => {
  const where = limitedToSite(req.user)
    ? await partnerRooms(req.user)
    : isAdmin(req.user)
    ? { schoolId: req.user.schoolId }
    : req.user.role === 'TEACHER'
      ? { teacherId: req.user.id }
      : { studentId: req.user.id }
  const classrooms = await prisma.classroom.findMany({
    where,
    include: {
      student: { select: { id: true, name: true } },
      teacher: { select: { id: true, name: true } },
      boards: { where: { scratch: false }, select: { id: true, title: true, updatedAt: true }, orderBy: { updatedAt: 'desc' } },
      sharedBoards: { where: { scratch: false }, select: { id: true, title: true, updatedAt: true }, orderBy: { updatedAt: 'desc' } }
    }
  })
  // A board legitimately belongs to more than one classroom context at once
  // (its owning teacher's own shelf, and any student classroom it's shared
  // into via Assign) — emit one row per (board, classroom) pair, not one per
  // board, so a call's board-picker can find it by *that call's* classroomId.
  // Deduping globally by board id used to make the shared-in row disappear
  // whenever the owner's shelf classroom happened to be iterated first,
  // which meant a student's call could never find their own assigned board.
  const boards = classrooms.flatMap((classroom) =>
    // Most recently used first, so "the student's board" without a choice
    // means the one they worked on last.
    [...classroom.boards, ...classroom.sharedBoards].sort((a, b) => b.updatedAt - a.updatedAt).map((board) => ({
      id: board.id,
      title: board.title,
      classroomId: classroom.id,
      studentId: classroom.student?.id ?? null,
      student: classroom.student?.name ?? null,
      teacherId: classroom.teacher?.id ?? null,
      owner: classroom.student ? null : classroom.teacher.name
    }))
  )
  res.json({ boards })
})

classroomsRouter.get('/:id', async (req, res) => {
  const classroom = await accessibleClassroom(req.user, req.params.id)
  if (!classroom) return res.status(404).json({ error: 'Classroom not found' })

  // Boards are created manually by the teacher in "My boards" and then assigned
  // to students via Assign. This allows a board to be shared with multiple
  // students (group lessons, pairs) without creating duplicates.

  const [sessions, boards] = await Promise.all([
    prisma.session.findMany({
      where: { classroomId: classroom.id },
      orderBy: { startedAt: 'desc' }
    }),
    prisma.board.findMany({
      where: { scratch: false, OR: [{ classroomId: classroom.id }, { sharedWith: { some: { id: classroom.id } } }] },
      select: {
        id: true, title: true, createdAt: true, updatedAt: true, classroomId: true,
        sharedWith: { select: { id: true, student: { select: { name: true } } } },
        classroom: { select: { student: { select: { name: true } } } }
      },
      orderBy: { createdAt: 'asc' }
    })
  ])

  res.json({
    classroom: {
      id: classroom.id,
      teacher: classroom.teacher,
      student: classroom.student ? { id: classroom.student.id, name: classroom.student.name, ...(req.user.role !== 'STUDENT' ? { viaLink: classroom.student.viaLink, offline: classroom.student.offline, trialAccessUntil: classroom.student.trialAccessUntil } : {}) } : null,
      // The student's own contact details, for the teacher.
      contacts: req.user.role !== 'STUDENT' && classroom.student
        ? await prisma.user.findUnique({ where: { id: classroom.student.id }, select: { email: true, phone: true, messenger: true, birthday: true, city: true, timezone: true, about: true } })
        : null,
      isTestRoom: classroom.student === null,
      progress: await packageProgress(classroom.student),
      sessions: sessions.map((session) => ({
        id: session.id,
        startedAt: session.startedAt,
        endedAt: session.endedAt,
        counted: session.counted,
        manual: session.manual,
        note: session.note,
        minutes: session.endedAt
          ? Math.max(1, Math.round((session.endedAt - session.startedAt) / 60000))
          : null
      })),
      boards: boards.map((board) => ({
        id: board.id,
        title: board.title,
        createdAt: board.createdAt,
        updatedAt: board.updatedAt,
        classroomId: board.classroomId,
        // Shared in from the teacher's own shelf, or from another student's
        // space, or shared out to others. Who else a board is shared with is
        // the teacher's business only.
        shared: board.classroomId !== classroom.id,
        ownerName: board.classroomId !== classroom.id ? (board.classroom.student?.name ?? null) : null,
        sharedWith: req.user.role === 'STUDENT' ? [] : board.sharedWith.map((c) => ({ id: c.id, name: c.student?.name })).filter((c) => c.name)
      }))
    }
  })
})

// --- Boards -------------------------------------------------------------------

const boardSchema = z.object({ title: z.string().min(1).max(200) })

classroomsRouter.post('/:id/boards', requireRole('OWNER', 'TEACHER'), async (req, res) => {
  const classroom = await accessibleClassroom(req.user, req.params.id)
  if (!classroom) return res.status(404).json({ error: 'Classroom not found' })
  const parsed = boardSchema.safeParse(req.body)
  const fallback = classroom.student ? `${classroom.student.name} — lessons` : `Board ${new Date().toLocaleDateString()}`
  const title = parsed.success ? parsed.data.title : fallback
  const select = { id: true, title: true, createdAt: true, updatedAt: true }

  if (!classroom.student) {
    const board = await prisma.board.create({ data: { classroomId: classroom.id, title }, select })
    return res.status(201).json({ board })
  }

  // A student's first board can be made right in their cabinet (Galina,
  // 2026-11-28: a newly added student had no board and no way to get one
  // from their page). Further boards still come from My boards via Assign.
  // The lock is the one carryStudentOver takes, so a double click or a
  // teacher change at the same moment cannot leave two first boards.
  const linked = await prisma.teacherStudent.findFirst({ where: { teacherId: classroom.teacherId, studentId: classroom.student.id }, select: { id: true } })
  if (!linked) return res.status(400).json({ error: 'This student has moved to another teacher' })
  const board = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${classroom.id}))`
    const existing = await tx.board.count({
      where: { scratch: false, OR: [{ classroomId: classroom.id }, { sharedWith: { some: { id: classroom.id } } }] }
    })
    if (existing) return null
    return tx.board.create({ data: { classroomId: classroom.id, title }, select })
  })
  if (!board) return res.status(400).json({ error: 'This student already has a board. Add more with Assign in My boards' })

  res.status(201).json({ board })
})

classroomsRouter.patch('/:id/boards/:boardId', requireRole('OWNER', 'TEACHER'), async (req, res) => {
  const classroom = await accessibleClassroom(req.user, req.params.id)
  if (!classroom) return res.status(404).json({ error: 'Classroom not found' })

  const parsed = boardSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'Invalid title' })

  const updated = await prisma.board.updateMany({
    where: { id: req.params.boardId, classroomId: classroom.id },
    data: { title: parsed.data.title }
  })
  if (!updated.count) return res.status(404).json({ error: 'Board not found' })

  res.json({ ok: true })
})

const assignSchema = z.object({
  targetClassroomId: z.string(),
  attach: z.boolean()
})

// Checking a student's name attaches this board to them; unchecking detaches
// it (their own board goes back to the teacher's shelf, never deleted). A
// student may have several boards (Galina, 2026-11-22: Alina is on both
// "wednesday" and "bookclub") — attaching one no longer takes the others away.
// `displaced` stays in the answer, always empty, for older clients.
classroomsRouter.post('/:id/boards/:boardId/assign', requireRole('OWNER', 'TEACHER'), async (req, res) => {
  const parsed = assignSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'Invalid data' })

  const source = await accessibleClassroom(req.user, req.params.id)
  if (!source) return res.status(404).json({ error: 'Classroom not found' })

  const target = await accessibleClassroom(req.user, parsed.data.targetClassroomId)
  if (!target || !target.student) return res.status(404).json({ error: 'Student not found' })

  const board = await prisma.board.findFirst({
    where: { id: req.params.boardId, OR: [{ classroomId: source.id }, { sharedWith: { some: { id: source.id } } }] }
  })
  if (!board) return res.status(404).json({ error: 'Board not found' })

  // A board that leaves a student goes back to that student's own teacher's
  // shelf — not the acting admin's — so it stays visible to whoever actually
  // owns it when an administrator is the one making the change.
  const home = await ensurePersonalSpace(target.teacherId, target.schoolId)

  // Same advisory lock GET /:id takes before its own count-then-create, so
  // an assign landing here can never interleave with that check and leave
  // the student with both the assigned board and an auto-created "— lessons"
  // one (seen in production: the count momentarily read zero mid-assign).
  const displaced = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${target.id}))`

    if (!parsed.data.attach) {
      if (board.classroomId === target.id) {
        // It was this student's own board: back to the teacher's shelf, not deleted.
        await tx.board.update({ where: { id: board.id }, data: { classroomId: home.id } })
        forgetBoard(board.id)
      } else {
        await tx.board.update({ where: { id: board.id }, data: { sharedWith: { disconnect: { id: target.id } } } })
      }
      return []
    }

    if (board.classroomId !== target.id) {
      await tx.board.update({ where: { id: board.id }, data: { sharedWith: { connect: { id: target.id } } } })
    }
    return []
  })

  res.json({ ok: true, displaced })
})

classroomsRouter.delete('/:id/boards/:boardId', requireRole('OWNER', 'TEACHER'), async (req, res) => {
  const classroom = await accessibleClassroom(req.user, req.params.id)
  if (!classroom) return res.status(404).json({ error: 'Classroom not found' })

  const owned = await prisma.board.deleteMany({ where: { id: req.params.boardId, classroomId: classroom.id } })
  if (!owned.count) {
    // Not ours: just detach it from this space.
    await prisma.board.update({ where: { id: req.params.boardId }, data: { sharedWith: { disconnect: { id: classroom.id } } } }).catch(() => {})
  }
  res.json({ ok: true })
})

// Accepts a data URL, stores the file, returns a path the board element can
// reference. Data URLs are the simplest way to get a pasted screenshot here
// without a multipart dependency.
classroomsRouter.post('/:id/boards/:boardId/images', requireRole('OWNER', 'TEACHER'), async (req, res) => {
  const classroom = await accessibleClassroom(req.user, req.params.id)
  if (!classroom) return res.status(404).json({ error: 'Classroom not found' })

  const board = await prisma.board.findFirst({
    where: { id: req.params.boardId, OR: [{ classroomId: classroom.id }, { sharedWith: { some: { id: classroom.id } } }] },
    select: { id: true }
  })
  if (!board) return res.status(404).json({ error: 'Board not found' })

  const dataUrl = typeof req.body?.data === 'string' ? req.body.data : ''
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|gif|webp));base64,(.+)$/)
  if (!match) return res.status(400).json({ error: 'Only PNG, JPEG, GIF or WebP images are accepted' })

  const bytes = Buffer.from(match[2], 'base64')
  if (bytes.length > MAX_IMAGE_BYTES) return res.status(413).json({ error: 'Image is larger than 5 MB' })

  const extension = IMAGE_TYPES[match[1]]
  const fileName = `${randomBytes(12).toString('hex')}.${extension}`
  const directory = path.join(UPLOAD_ROOT, board.id.toLowerCase())

  await mkdir(directory, { recursive: true })
  await writeFile(path.join(directory, fileName), bytes)

  res.status(201).json({ src: `/uploads/${board.id.toLowerCase()}/${fileName}` })
})

// Screenshots pasted into the writing document; the student may add them too.
classroomsRouter.post('/:id/writing/images', async (req, res) => {
  const classroom = await accessibleClassroom(req.user, req.params.id)
  if (!classroom) return res.status(404).json({ error: 'Classroom not found' })

  const dataUrl = typeof req.body?.data === 'string' ? req.body.data : ''
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|gif|webp));base64,(.+)$/)
  if (!match) return res.status(400).json({ error: 'Only PNG, JPEG, GIF or WebP images are accepted' })

  const bytes = Buffer.from(match[2], 'base64')
  if (bytes.length > MAX_IMAGE_BYTES) return res.status(413).json({ error: 'Image is larger than 5 MB' })

  const fileName = `${randomBytes(12).toString('hex')}.${IMAGE_TYPES[match[1]]}`
  const directory = path.join(UPLOAD_ROOT, classroom.id.toLowerCase())
  await mkdir(directory, { recursive: true })
  await writeFile(path.join(directory, fileName), bytes)

  res.status(201).json({ src: `/uploads/${classroom.id.toLowerCase()}/${fileName}` })
})

// --- Homework documents --------------------------------------------------------
// Each one opens like Writing on its own page; teacher and student both edit
// it live (the text itself goes over the socket, see docStore.js).

const homeworkTitle = z.object({ title: z.string().trim().min(1).max(120) })
const homeworkSummary = { id: true, title: true, createdAt: true, updatedAt: true }

classroomsRouter.get('/:id/homework-docs', async (req, res) => {
  const classroom = await accessibleClassroom(req.user, req.params.id)
  if (!classroom) return res.status(404).json({ error: 'Classroom not found' })
  const docs = await prisma.homeworkDoc.findMany({ where: { classroomId: classroom.id }, orderBy: { createdAt: 'desc' }, select: homeworkSummary })
  res.json({ docs })
})

classroomsRouter.get('/:id/homework-docs/:docId', async (req, res) => {
  const classroom = await accessibleClassroom(req.user, req.params.id)
  if (!classroom) return res.status(404).json({ error: 'Classroom not found' })
  const doc = await prisma.homeworkDoc.findFirst({ where: { id: req.params.docId, classroomId: classroom.id }, select: homeworkSummary })
  if (!doc) return res.status(404).json({ error: 'Homework not found' })
  res.json({ doc })
})

// Staff set homework; the student opens and writes in it.
classroomsRouter.post('/:id/homework-docs', requireRole('OWNER', 'PARTNER', 'TEACHER'), async (req, res) => {
  const classroom = await accessibleClassroom(req.user, req.params.id)
  if (!classroom) return res.status(404).json({ error: 'Classroom not found' })
  const parsed = homeworkTitle.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'Give the homework a title' })
  const doc = await prisma.homeworkDoc.create({ data: { classroomId: classroom.id, title: parsed.data.title }, select: homeworkSummary })
  res.status(201).json({ doc })
})

classroomsRouter.patch('/:id/homework-docs/:docId', requireRole('OWNER', 'PARTNER', 'TEACHER'), async (req, res) => {
  const classroom = await accessibleClassroom(req.user, req.params.id)
  if (!classroom) return res.status(404).json({ error: 'Classroom not found' })
  const parsed = homeworkTitle.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'Give the homework a title' })
  const { count } = await prisma.homeworkDoc.updateMany({ where: { id: req.params.docId, classroomId: classroom.id }, data: { title: parsed.data.title } })
  if (!count) return res.status(404).json({ error: 'Homework not found' })
  res.json({ ok: true })
})

classroomsRouter.delete('/:id/homework-docs/:docId', requireRole('OWNER', 'PARTNER', 'TEACHER'), async (req, res) => {
  const classroom = await accessibleClassroom(req.user, req.params.id)
  if (!classroom) return res.status(404).json({ error: 'Classroom not found' })
  const { count } = await prisma.homeworkDoc.deleteMany({ where: { id: req.params.docId, classroomId: classroom.id } })
  if (!count) return res.status(404).json({ error: 'Homework not found' })
  dropDocument(HOMEWORK_PREFIX + req.params.docId)
  await deleteTabsOf(HOMEWORK_PREFIX + req.params.docId)
  res.json({ ok: true })
})

// --- Sessions -----------------------------------------------------------------

const sessionPatchSchema = z.object({
  counted: z.boolean().optional(),
  note: z.string().max(500).nullable().optional()
})

// A lesson held outside the platform (Zoom, in person…), marked by the
// teacher afterwards: it uses up the package like a call would.
const manualSessionSchema = z.object({
  startedAt: z.string().datetime(),
  minutes: z.number().int().min(5).max(600),
  note: z.string().max(500).optional()
})

classroomsRouter.post('/:id/sessions', requireRole('OWNER', 'TEACHER'), async (req, res) => {
  const classroom = await accessibleClassroom(req.user, req.params.id)
  if (!classroom) return res.status(404).json({ error: 'Classroom not found' })
  if (!classroom.studentId) return res.status(400).json({ error: 'A test room has no student' })
  const parsed = manualSessionSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'Invalid data' })
  const startedAt = new Date(parsed.data.startedAt)
  if (startedAt > new Date(Date.now() + 12 * 60 * 60 * 1000)) return res.status(400).json({ error: 'A lesson can be marked only once it has been held' })
  const session = await prisma.session.create({
    data: {
      classroomId: classroom.id, manual: true, counted: true, startedAt,
      endedAt: new Date(startedAt.getTime() + parsed.data.minutes * 60000),
      note: parsed.data.note?.trim() || null
    },
    select: { id: true }
  })
  res.status(201).json({ session })
})

classroomsRouter.patch('/:id/sessions/:sessionId', requireRole('OWNER', 'TEACHER'), async (req, res) => {
  const classroom = await accessibleClassroom(req.user, req.params.id)
  if (!classroom) return res.status(404).json({ error: 'Classroom not found' })

  const parsed = sessionPatchSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'Invalid data' })

  const updated = await prisma.session.updateMany({
    where: { id: req.params.sessionId, classroomId: classroom.id },
    data: parsed.data
  })
  if (!updated.count) return res.status(404).json({ error: 'Session not found' })

  res.json({ ok: true })
})

classroomsRouter.delete('/:id/sessions/:sessionId', requireRole('OWNER', 'TEACHER'), async (req, res) => {
  const classroom = await accessibleClassroom(req.user, req.params.id)
  if (!classroom) return res.status(404).json({ error: 'Classroom not found' })

  await prisma.session.deleteMany({
    where: { id: req.params.sessionId, classroomId: classroom.id }
  })
  res.json({ ok: true })
})

// --- Package ------------------------------------------------------------------

const packageSchema = z.object({
  lessonsPaid: z.number().int().min(0).max(500).nullable(),
  resetCounter: z.boolean().optional()
})

classroomsRouter.patch('/:id/package', requireRole('OWNER', 'TEACHER'), async (req, res) => {
  const classroom = await accessibleClassroom(req.user, req.params.id)
  if (!classroom) return res.status(404).json({ error: 'Classroom not found' })

  if (!classroom.studentId) return res.status(400).json({ error: 'A test room has no student' })

  const parsed = packageSchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'Invalid data' })

  await prisma.user.update({
    where: { id: classroom.studentId },
    data: {
      lessonsPaid: parsed.data.lessonsPaid,
      ...(parsed.data.resetCounter ? { packageStartedAt: new Date(), heldAdjust: 0 } : {})
    }
  })

  res.json({ ok: true })
})
