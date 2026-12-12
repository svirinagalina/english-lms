import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import Panel from './Panel'
import { fileSize } from '../utils/format'
import { driveMatches, driveWhere } from './driveSearch'

// The Google Drive folder «English LMS»: whatever PDFs and audio the teacher
// puts there (from the phone, the computer, any subfolder) open and play here.
// The board's «Textbook» picker offers the same PDFs.
export default function DriveFiles() {
  const [available, setAvailable] = useState(null)
  // Asked once, so the panel is not shown to a school without the Drive.
  useEffect(() => { api.drive().then((r) => setAvailable(r.available)).catch(() => setAvailable(false)) }, [])
  if (!available) return null
  return (
    <Panel id="home:drive" title="Google Drive" hint="PDFs and audio from the folder «English LMS»">
      <DriveBrowser />
    </Panel>
  )
}

// Where the panel was (folder, search, the PDF opened), kept for this tab: a
// PDF opens in the reader in the same tab, and Back returns to that row.
const PLACE = 'lms-drive-place'
function lastPlace() {
  try { return JSON.parse(sessionStorage.getItem(PLACE) || '{}') } catch { return {} }
}
function keepPlace(place) {
  try { sessionStorage.setItem(PLACE, JSON.stringify(place)) } catch { /* not kept */ }
}

function DriveBrowser() {
  const [start] = useState(lastPlace)
  const [folder, setFolder] = useState(start.folder ?? '')
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [q, setQ] = useState(start.q ?? '')
  const shownFolder = useRef(folder)
  const backTo = useRef(start.opened ?? null)
  const [playing, setPlaying] = useState(null)
  // The whole tree, fetched as soon as the panel opens so that a search is
  // ready by the time something is typed.
  const [all, setAll] = useState(null)
  const listRef = useRef(null)

  const load = (id) => {
    setError('')
    setData(null)
    api.drive(id).then(setData).catch((err) => {
      // The folder kept from last time is gone from the Drive: start at the top.
      if (id && id === start.folder) { start.folder = ''; setFolder('') } else setError(err.message)
    })
  }
  const loadAll = (fresh = false) => {
    setAll(null)
    api.driveAll('any', fresh).then((r) => setAll(r.items ?? [])).catch((err) => setError(err.message))
  }
  useEffect(() => { loadAll() }, [])
  useEffect(() => {
    load(folder)
    setPlaying(null)
    // Another folder clears the search; the search typed before opening a
    // PDF survives the way back.
    if (shownFolder.current !== folder) setQ('')
    shownFolder.current = folder
  }, [folder])
  useEffect(() => { keepPlace({ folder, q }) }, [folder, q])
  const searching = q.trim().length > 0
  const listed = searching ? all : data
  // Back from the reader: the page scrolls to the PDF's row once the list is
  // there again.
  useEffect(() => {
    if (listed == null || !backTo.current) return
    const id = backTo.current
    backTo.current = null
    requestAnimationFrame(() => {
      const row = [...(listRef.current?.querySelectorAll('[data-drive-id]') ?? [])].find((el) => el.dataset.driveId === id)
      row?.scrollIntoView({ block: 'center' })
    })
  }, [listed])

  // One recording at a time.
  const playOnlyThis = (event) => {
    for (const player of listRef.current?.querySelectorAll('audio') ?? []) if (player !== event.target) player.pause()
  }

  if (data?.needsAccess) {
    return <p className="muted">The platform can see only its own copies in Drive so far. Galina needs to sign in to Google once more to let it read the files you add to the folder.</p>
  }

  const items = searching ? (all ?? []).filter((i) => driveMatches(i, q)) : (data?.items ?? [])

  return (
    <div className="drive-files" ref={listRef}>
      <p className="muted" style={{ marginBottom: 10 }}>
        Put PDFs and audio into the folder <strong>English LMS</strong> in Google Drive (subfolders are fine) and they appear here. In a lesson, open a PDF on the board with «Textbook», or share this tab with its sound to play a recording.
      </p>
      <div className="drive-bar">
        <nav className="drive-path" aria-label="Folder">
          <button type="button" className="link-button" onClick={() => setFolder('')} disabled={!folder}>English LMS</button>
          {(data?.path ?? []).map((p, i, all) => (
            <span key={p.id}>
              {' / '}
              <button type="button" className="link-button" onClick={() => setFolder(p.id)} disabled={i === all.length - 1}>{p.name}</button>
            </span>
          ))}
        </nav>
        <input type="search" placeholder="Search all folders" value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="button" className="ghost" onClick={() => { load(folder); loadAll(true) }} title="Show what was added in Drive just now">Refresh</button>
      </div>
      {error && <div className="error">{error}</div>}
      {((!searching && !data) || (searching && !all)) && !error && <p className="muted">{searching ? 'Searching all folders…' : 'Loading…'}</p>}
      {searching && all && <p className="muted">{items.length ? `Found ${items.length} in all folders` : 'Nothing matches in any folder.'}</p>}
      {!searching && data && items.length === 0 && <p className="muted">This folder has no PDFs or audio yet.</p>}
      <div className="list">
        {items.map((item) => (
          <div key={item.id} data-drive-id={item.id}>
            <div className="row">
              <div>
                <span className="drive-icon" aria-hidden="true">{item.kind === 'folder' ? '📁' : item.kind === 'pdf' ? '📄' : '🎧'}</span>
                {item.kind === 'folder'
                  ? <button type="button" className="link-button" onClick={() => setFolder(item.id)}><strong>{item.name}</strong></button>
                  : <strong>{item.name}</strong>}
                {searching && <div className="muted">{driveWhere(item)}</div>}
                {item.kind !== 'folder' && <div className="muted">{item.size ? `${fileSize(item.size)} · ` : ''}{item.modifiedTime ? `changed ${new Date(item.modifiedTime).toLocaleDateString()}` : ''}</div>}
              </div>
              <div className="row-actions">
                {item.kind === 'folder' && <button type="button" className="ghost" onClick={() => setFolder(item.id)}>Open</button>}
                {item.kind === 'pdf' && <Link className="ghost button" to={`/read/drive/${encodeURIComponent(item.id)}`} state={{ name: item.name }} onClick={() => keepPlace({ folder, q, opened: item.id })}>Open PDF</Link>}
                {item.kind === 'audio' && <button type="button" className="ghost" aria-expanded={playing === item.id} onClick={() => setPlaying(playing === item.id ? null : item.id)}>{playing === item.id ? 'Hide player' : 'Play'}</button>}
              </div>
            </div>
            {playing === item.id && <audio className="drive-audio" controls autoPlay preload="metadata" src={api.driveFileUrl(item.id)} onPlay={playOnlyThis} />}
          </div>
        ))}
      </div>
    </div>
  )
}
