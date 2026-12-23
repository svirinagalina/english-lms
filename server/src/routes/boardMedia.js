import { Router } from 'express'
import path from 'path'
import { fileURLToPath } from 'url'
import { requireAuth } from '../auth.js'
import { mayUseBoard } from '../boardAccess.js'
import { imageBody, saveImage } from '../imageUpload.js'

// Pictures put on a board by anyone who may draw on it — the teacher and,
// since 2026-11-19, the students too (Galina: "students should be able to
// add their drawings and pictures").
export const boardMediaRouter = Router()
boardMediaRouter.use(requireAuth)

const UPLOAD_ROOT = process.env.UPLOAD_DIR
  ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../uploads')

boardMediaRouter.post('/:boardId/images', imageBody, async (req, res) => {
  const board = await mayUseBoard(req.user, req.params.boardId)
  if (!board) return res.status(404).json({ error: 'Board not found' })

  await saveImage(req, res, UPLOAD_ROOT, board.id)
})
