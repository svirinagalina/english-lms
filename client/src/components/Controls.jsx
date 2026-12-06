import { forwardRef, useEffect, useRef, useState } from 'react'
import { REACTIONS } from './Reactions'
import { isHandheld, isPhone } from '../utils/device'
import { BACKGROUNDS } from '../backgrounds'

// Phones have no screen sharing, and keep the browser's own noise/blur handling.
const canShareScreen = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getDisplayMedia) && !isHandheld()
const phone = isHandheld()

// Stickers for the board: two praise pills, drawn on the canvas.
export const STICKERS = [
  { kind: 'well-done', text: 'Well done!', from: '#ffd5ed', to: '#f4b9d9', tilt: -4 },
  { kind: 'great-job', text: 'Great job', from: '#c7f5d9', to: '#86efac', tilt: 3 }
]

const Controls = forwardRef(function Controls({
  onToggleCamera,
  onToggleMicrophone,
  cameraOn,
  micOn,
  onShareScreen,
  hasScreenStream,
  isBlurEnabled,
  onBlurToggle,
  // Students get Blur in the row next to Mic (the teacher has it under More).
  blurInRow = false,
  // 'none' | 'blur' | a picture id from BACKGROUNDS.
  background = 'none',
  onBackgroundChange,
  // 'starting' | 'on' | 'browser': whether the neural noise removal is on the microphone.
  noiseState,
  mics,
  micId,
  onMicChange,
  blurAmount,
  onBlurChange,
  // A board can arrive once per classroom it belongs to (its owner's shelf,
  // plus any student classroom it's shared into) — collapse to one per id,
  // since this row only ever cares about which distinct boards can be opened.
  boards: rawBoards = [],
  boardId,
  // The board to go back to with one click (the last one opened, or the student's).
  preferredBoardId,
  onOpenBoard,
  onCloseBoard,
  onLeave,
  chatOpen,
  unread = 0,
  onToggleChat,
  onCopyLink,
  copied,
  writingChoices = [],
  writingId,
  onOpenWriting,
  onCloseWriting,
  // Board mode: only Cam, Mic, More and Leave stay in the row; the rest is under More.
  compact = false,
  // Board on a computer: Cam and Mic get a box of their own (under the
  // camera tiles, placed by Call.jsx) instead of sitting in this row.
  camMicRef = null,
  onReact,
  onSticker,
  // Staff only: opens the poll form. A running poll is ended from its own card.
  onPoll,
  pollActive = false,
  pollRunning = false
}, ref) {
  const boards = [...new Map(rawBoards.map((b) => [b.id, b])).values()]
  const phoneVideo = phone && !boardId && !writingId

  // The rarely used controls live behind "More": blur and the invite link.
  const [moreOpen, setMoreOpen] = useState(false)
  const moreRef = useRef(null)
  useEffect(() => {
    if (!moreOpen) return
    const close = (e) => { if (!moreRef.current?.contains(e.target)) setMoreOpen(false) }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [moreOpen])
  const moreActive = (isBlurEnabled && !blurInRow) || (compact && (hasScreenStream || (unread > 0 && !chatOpen)))

  // Writing: in the row in both layouts (next to Cam and Mic when compact).
  // Not on a phone — no room in the row, and no way to type an essay there
  // (Galina, 2026-10-30). Tablets keep it: an iPad student had no way to
  // open her writing in a call (Galina, 2026-12-06).
  const writing = !isPhone() && (
    <>
      {writingChoices.length > 0 && (
        writingId ? (
          <button className="round on" onClick={onCloseWriting} title="Close writing">Writing</button>
        ) : writingChoices.length === 1 ? (
          <button className="round" onClick={() => onOpenWriting(writingChoices[0].id)} title="Open the student's writing">Writing</button>
        ) : (
          <select
            className="pill"
            value=""
            onChange={(e) => { if (e.target.value) onOpenWriting(e.target.value) }}
            title="Open a student's writing"
          >
            <option value="">Writing…</option>
            {writingChoices.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        )
      )}

    </>
  )

  const screen = canShareScreen && (
    <button
      className={`round ${hasScreenStream ? 'on' : ''}`}
      onClick={onShareScreen}
      title={hasScreenStream ? 'Stop sharing your screen' : 'Share your screen'}
    >
      {hasScreenStream ? 'Stop screen' : 'Screen'}
    </button>
  )

  // Screen, board, chat — in the row, or under More when compact. With Cam /
  // Mic under the camera, Screen goes there too (Galina, 2026-10-29).
  const tools = (
    <>
      {!camMicRef && screen}

      {boards.length > 0 && (
        boardId && writingId ? (
          <button className="round" onClick={() => onOpenBoard(boardId)} title="Back to the board">Board</button>
        ) : boardId ? (
          <button className="round on" onClick={onCloseBoard} title="Close the board (only for you)">Board</button>
        ) : boards.length === 1 || (preferredBoardId && boards.some((b) => b.id === preferredBoardId)) ? (
          <button className="round" onClick={() => onOpenBoard(boards.length === 1 ? boards[0].id : preferredBoardId)} title="Open the board">Board</button>
        ) : (
          <select
            className="pill"
            value=""
            onChange={(e) => { if (e.target.value) onOpenBoard(e.target.value) }}
            title="Open a board"
          >
            <option value="">Board…</option>
            {/* Alphabetical: typing a name with the list open jumps to it. */}
            {[...boards].map((board) => ({ board, label: board.student ? `${board.student} — ${board.title}` : board.title }))
              .sort((a, b) => a.label.localeCompare(b.label))
              .map(({ board, label }) => <option key={board.id} value={board.id}>{label}</option>)}
          </select>
        )
      )}

      {!compact && writing}

      {onToggleChat && (
        <button className={`round ${chatOpen ? 'on' : ''}`} onClick={onToggleChat} title="Text chat">
          Chat{unread > 0 && !chatOpen ? ` (${unread})` : ''}
        </button>
      )}
    </>
  )

  const camMic = (
    <>
      <button
        className={`round ${cameraOn ? 'on' : 'off'}`}
        onClick={onToggleCamera}
        title={cameraOn ? 'Turn camera off' : 'Turn camera on'}
      >
        Cam
      </button>

      <button
        className={`round ${micOn ? 'on' : 'off'}`}
        onClick={onToggleMicrophone}
        title={micOn ? 'Mute microphone' : 'Unmute microphone'}
      >
        Mic
      </button>
    </>
  )

  return (
    <>
    {camMicRef && <div className="controls cam-mic" ref={camMicRef}>{camMic}{screen}</div>}
    <div className={`controls ${phoneVideo ? 'phone-video' : ''}`} ref={ref}>
      {/* Phone, video view: Cam and Mic on a line of their own, centred under the picture. */}
      {!camMicRef && (phoneVideo ? <div className="cam-mic-line">{camMic}</div> : camMic)}

      {blurInRow && !phone && (
        <button
          className={`round ${isBlurEnabled ? 'on' : ''}`}
          onClick={onBlurToggle}
          title={isBlurEnabled ? 'Turn background blur off' : 'Blur your background'}
        >
          Blur
        </button>
      )}

      {/* On a phone's video view the board is one tap away, not under More. */}
      {compact && phone && !boardId && !writingId && boards.length > 0 && (
        <button
          className="round"
          onClick={() => onOpenBoard(preferredBoardId && boards.some((b) => b.id === preferredBoardId) ? preferredBoardId : boards[0].id)}
          title="Open the board"
        >
          Board
        </button>
      )}
      {compact && (
        writingId ? (
          // On Writing the button reads "Board": one click back to the board.
          <button
            className="round"
            onClick={() => onOpenBoard(boardId ?? preferredBoardId ?? boards[0]?.id)}
            disabled={!boardId && !preferredBoardId && !boards.length}
            title="Back to the board"
          >
            Board
          </button>
        ) : writing
      )}
      {!compact && tools}
      {onPoll && (
        <button
          className={`round ${pollActive ? 'on' : ''}`}
          onClick={onPoll}
          disabled={pollRunning}
          title={pollRunning ? 'A poll is running: end it on its card' : 'Ask the students an anonymous question'}
        >
          Poll
        </button>
      )}
      <div className="more-wrap" ref={moreRef}>
        <button className={`round ${moreOpen ? 'on' : ''}`} onClick={() => setMoreOpen((v) => !v)} title={compact ? 'Screen, board, chat, blur, invite link' : 'Blur, invite link'}>
          More{compact && unread > 0 && !chatOpen ? ` (${unread})` : moreActive && !moreOpen ? ' •' : ''}
        </button>
        {moreOpen && (
          <div className="more-menu">
            {compact && <div className="more-tools" onClick={(e) => { if (e.target.tagName === 'BUTTON') setMoreOpen(false) }}>{tools}</div>}
            {onReact && (
              <>
                <div className="more-label">React</div>
                <div className="more-emoji">
                  {REACTIONS.map((emoji) => (
                    <button key={emoji} type="button" onClick={() => onReact(emoji)} title="Send to everyone in the call">{emoji}</button>
                  ))}
                </div>
              </>
            )}
            {onSticker && (
              <>
                <div className="more-label">Stickers for the board</div>
                <div className="more-stickers">
                  {STICKERS.map((sticker) => (
                    <button
                      key={sticker.kind}
                      type="button"
                      className="sticker-preview"
                      style={{ background: `linear-gradient(135deg, ${sticker.from}, ${sticker.to})`, transform: `rotate(${sticker.tilt}deg)` }}
                      onClick={() => { onSticker(sticker); setMoreOpen(false) }}
                      title="Put on the board"
                    >
                      <span className="sparkle">✦</span>{sticker.text}<span className="sparkle small">✦</span>
                    </button>
                  ))}
                </div>
              </>
            )}
            {onBackgroundChange && (
              <>
                <div className="more-label">Background</div>
                <div className="bg-picker">
                  <button type="button" className={`bg-thumb plain ${background === 'none' ? 'active' : ''}`} onClick={() => onBackgroundChange('none')} title="Your room as it is">None</button>
                  <button type="button" className={`bg-thumb plain ${background === 'blur' ? 'active' : ''}`} onClick={() => onBackgroundChange('blur')} title="Blur your room">Blur</button>
                  {BACKGROUNDS.map((scene) => (
                    <button
                      key={scene.id}
                      type="button"
                      className={`bg-thumb ${background === scene.id ? 'active' : ''}`}
                      style={{ backgroundImage: `url(${scene.src})` }}
                      onClick={() => onBackgroundChange(scene.id)}
                      title={scene.label}
                    >
                      <span>{scene.label}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
            {(
            <div className="blur-control">
              {background === 'blur' && <div className="more-label">Blur strength</div>}
              {background === 'blur' && (
                <input
                  type="range"
                  min="4"
                  max="40"
                  value={blurAmount}
                  onChange={(e) => onBlurChange(Number(e.target.value))}
                  title="How strong the blur is"
                />
              )}
            </div>
            )}
            {mics?.length > 0 && onMicChange && (
              <div className="blur-control">
                <div className="more-label">Microphone</div>
                <select className="mic-select" value={micId} onChange={(e) => onMicChange(e.target.value)}>
                  {!mics.some((m) => m.deviceId === micId) && <option value="">Default</option>}
                  {mics.map((m, i) => <option key={m.deviceId} value={m.deviceId}>{m.label || `Microphone ${i + 1}`}</option>)}
                </select>
              </div>
            )}
            {noiseState && (
              <div className="more-status" title="Background noise (keyboard, fan, street) is removed from your microphone before it is sent">
                {noiseState === 'on' ? 'Noise removal: on' : noiseState === 'starting' ? 'Noise removal: starting…' : 'Noise removal: browser only'}
              </div>
            )}
            {onCopyLink && (
              <button className="pill" onClick={onCopyLink} title="Copy the link to send to the student">
                {copied ? 'Link copied' : 'Copy invite link'}
              </button>
            )}
          </div>
        )}
      </div>

      {onLeave && (
        <button className="pill leave" onClick={onLeave} title="Leave the call">Leave</button>
      )}
    </div>
    </>
  )
})

export default Controls
