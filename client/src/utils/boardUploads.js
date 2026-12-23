import { io } from 'socket.io-client'

// A picture is on the board the moment it is pasted, while its file is still
// going up. Until then its element has a blob: address that means something
// only on this page, so it is never sent to the server; when the file is up
// the element gets the real address and everyone else gets it.
const pending = new Map() // blob address → { boardId, elements } (elements: set when its board was left meanwhile)
const uploaded = new Map() // blob address → the file's address
const open = new Map() // boardId → what to do on screen when a picture's file is up

export const isLocalSrc = (src) => typeof src === 'string' && src.startsWith('blob:')
export const isPending = (src) => pending.has(src)

// The element as the server may have it; null while its picture is going up.
export function sendable(element) {
  if (!isLocalSrc(element?.src)) return element
  const src = uploaded.get(element.src)
  return src ? { ...element, src } : null
}

// May this element be pasted on this board? Not a picture still going up
// for another board (or copied from another tab while it was).
export const canPaste = (element, boardId) =>
  !isLocalSrc(element.src) || uploaded.has(element.src) || pending.get(element.src)?.boardId === boardId

export const startUpload = (src, boardId) => pending.set(src, { boardId, elements: null })
export const failUpload = (src) => pending.delete(src)

export const enterBoard = (boardId, onUploaded) => open.set(boardId, onUploaded)

// The board is being left: remember its unfinished pictures as they stand.
export function leaveBoard(boardId, elements) {
  open.delete(boardId)
  for (const [src, upload] of pending) if (upload.boardId === boardId) upload.elements ??= elements.filter((e) => e.src === src)
}

// The board is open again: its unfinished pictures, to be put back on it.
export function returnToBoard(boardId) {
  const back = []
  for (const [src, upload] of pending) {
    if (upload.boardId !== boardId || !upload.elements) continue
    back.push(...upload.elements)
    upload.elements = null
    if (uploaded.has(src)) pending.delete(src)
  }
  return back
}

// The file is up: the board on screen sends the picture on; a board left
// meanwhile gets it over a connection of its own.
export function finishUpload(src, fileSrc) {
  uploaded.set(src, fileSrc)
  const upload = pending.get(src)
  if (!upload) return
  if (!upload.elements) { open.get(upload.boardId)?.(src, fileSrc); pending.delete(src); return }
  // Just reopened, still loading: returnToBoard sends it on.
  if (open.has(upload.boardId)) return
  if (!upload.elements.length) { pending.delete(src); return }
  const socket = io({ withCredentials: true, forceNew: true })
  const done = () => { clearTimeout(timer); socket.disconnect() }
  const timer = setTimeout(done, 30000)
  socket.once('connect', () => socket.emit('board:open', upload.boardId, { quiet: true }, (response) => {
    // Back on the board already: returnToBoard took them.
    if (response?.error || !upload.elements) return done()
    for (const element of upload.elements) socket.emit('board:add', sendable(element))
    pending.delete(src)
    // Messages go in order: once the server answers this one, it has them.
    setTimeout(done, 2000)
  }))
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', (event) => {
    if (pending.size) event.preventDefault()
  })
}
