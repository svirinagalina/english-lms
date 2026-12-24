import { createContext, useContext } from 'react'

// Course.jsx gives students a function that saves a checked exercise
// (itemId, right, of how many) for their activity page; null for staff.
export const CourseRecordContext = createContext(null)
export const useCourseRecord = () => useContext(CourseRecordContext)
