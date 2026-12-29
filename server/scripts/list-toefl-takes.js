#!/usr/bin/env node

/**
 * Writes the Listening recordings that still have to be made, for
 * scripts/gemini_takes.py: node scripts/list-toefl-takes.js <takes.json>
 * Then: GEMINI_API_KEY=… python scripts/gemini_takes.py submit|collect <takes.json> <work_dir> <uploads/toefl-tts>
 */

import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { LESSONS } from '../data/toefl/index.js'
import { missingTakes } from '../data/toefl/audio.js'

const UPLOAD_ROOT = process.env.UPLOAD_DIR ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../uploads')
const [, , out] = process.argv
if (!out) { console.error('Usage: node scripts/list-toefl-takes.js <takes.json>'); process.exit(1) }

const takes = new Map()
for (const lesson of LESSONS) {
  for (const b of lesson.blocks) if (b.type.startsWith('toefl')) for (const t of missingTakes(b.payload, UPLOAD_ROOT)) takes.set(t.file, t)
}
fs.writeFileSync(out, JSON.stringify([...takes.values()]))
const chars = [...takes.values()].reduce((n, t) => n + t.turns.reduce((m, x) => m + x.text.length, 0), 0)
console.log(`${takes.size} recordings, ${chars} characters`)
