import { createContext, useContext } from 'react'

// The course page tells its exercises whether to show the answers right
// away: on for teachers (with a button to hide them, e.g. while the screen is
// shared with a student), never for students — they get them on Check.
export const AnswerKeyContext = createContext(false)
export const useAnswerKey = () => useContext(AnswerKeyContext)

// The same «Hide answers» switch for parts of the page that want their own
// button (TOEFL blocks put it in their header, next to Test/Study Mode, so a
// teacher deep in a long lesson doesn't have to scroll back up). null for
// students. { hidden, toggle }
export const AnswerKeySwitchContext = createContext(null)
export const useAnswerKeySwitch = () => useContext(AnswerKeySwitchContext)
