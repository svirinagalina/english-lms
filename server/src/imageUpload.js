import express from 'express'
import { randomBytes } from 'crypto'
import { mkdir, writeFile } from 'fs/promises'
import path from 'path'

const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const IMAGE_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' }

// A pasted picture: the file itself as the body, or — from a page opened
// before 2026-12-23 — a data URL in JSON, a third bigger on the wire.
const rawImage = express.raw({ type: 'image/*', limit: MAX_IMAGE_BYTES })
export const imageBody = (req, res, next) => rawImage(req, res, (error) => {
  if (error?.type === 'entity.too.large') return res.status(413).json({ error: 'Image is larger than 5 MB' })
  next(error)
})

function pictureOf(req) {
  if (Buffer.isBuffer(req.body)) return { type: (req.get('content-type') ?? '').split(';')[0].trim().toLowerCase(), bytes: req.body }
  const match = (typeof req.body?.data === 'string' ? req.body.data : '').match(/^data:(image\/(?:png|jpeg|gif|webp));base64,(.+)$/)
  return match ? { type: match[1], bytes: Buffer.from(match[2], 'base64') } : null
}

// Stores the picture under uploads/<folder>/ and answers with its address.
export async function saveImage(req, res, uploadRoot, folder) {
  const picture = pictureOf(req)
  const extension = Object.hasOwn(IMAGE_TYPES, picture?.type ?? '') ? IMAGE_TYPES[picture.type] : null
  if (!extension || !picture.bytes.length) return res.status(400).json({ error: 'Only PNG, JPEG, GIF or WebP images are accepted' })
  if (picture.bytes.length > MAX_IMAGE_BYTES) return res.status(413).json({ error: 'Image is larger than 5 MB' })

  const fileName = `${randomBytes(12).toString('hex')}.${extension}`
  const directory = path.join(uploadRoot, folder.toLowerCase())
  await mkdir(directory, { recursive: true })
  await writeFile(path.join(directory, fileName), picture.bytes)
  res.status(201).json({ src: `/uploads/${folder.toLowerCase()}/${fileName}` })
}
