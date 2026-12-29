import { html, set, extendTest } from './helpers.js'
import { OVERVIEW, THEORY } from './theory.js'
import { COMPLETE_WORDS, DAILY_LIFE, ACADEMIC_PASSAGES } from './reading.js'
import { CHOOSE_RESPONSE, CONVERSATIONS, ANNOUNCEMENTS, ACADEMIC_TALKS } from './listening.js'
import { BUILD_SENTENCE, EMAILS, DISCUSSIONS } from './writing.js'
import { LISTEN_REPEAT, INTERVIEWS } from './speaking.js'
import { TEST_1 } from './test1.js'
import { EXTRA_1 } from './test1-full.js'
import { TEST_2 } from './test2.js'
import { EXTRA_2 } from './test2-full.js'
import { TEST_3 } from './test3.js'
import { EXTRA_3 } from './test3-full.js'
import { TEST_4 } from './test4.js'
import { EXTRA_4 } from './test4-full.js'
import { LISTENING_1, LISTENING_2, LISTENING_3, LISTENING_4 } from './test-listening.js'
import { COMPLETE_WORDS_2, DAILY_LIFE_2, ACADEMIC_PASSAGES_2 } from './reading2.js'
import { CHOOSE_RESPONSE_2, CONVERSATIONS_2, ANNOUNCEMENTS_2, ACADEMIC_TALKS_2 } from './listening2.js'
import { BUILD_SENTENCE_2, EMAILS_2, DISCUSSIONS_2 } from './writing2.js'
import { LISTEN_REPEAT_2, INTERVIEWS_2 } from './speaking2.js'
import { COMPLETE_WORDS_3, DAILY_LIFE_3, ACADEMIC_PASSAGES_3 } from './reading3.js'
import { COMPLETE_WORDS_4 } from './reading4.js'
import { COMPLETE_WORDS_5 } from './reading5.js'
import { CHOOSE_RESPONSE_3, CONVERSATIONS_3, ANNOUNCEMENTS_3, ACADEMIC_TALKS_3 } from './listening3.js'
import { BUILD_SENTENCE_3, EMAILS_3, DISCUSSIONS_3 } from './writing3.js'
import { LISTEN_REPEAT_3, INTERVIEWS_3 } from './speaking3.js'

// The TOEFL iBT 2026 course: an overview, one lesson per task type (theory +
// twelve practice sets, Complete the Words thirty-six) and four full simulation tests.
// Loaded by scripts/add-toefl-course.js.

export const COURSE = {
  skillset: 'TOEFL',
  title: 'TOEFL iBT 2026',
  description: 'Подготовка к TOEFL iBT в новом формате 2026 года: все 12 типов заданий, тренировки с таймером и объяснениями, ИИ-проверка письма и речи, адаптивные пробные тесты со шкалой 1–6.',
}

const typeLesson = (title, task, sets) => ({
  title,
  type: 'practice',
  blocks: [html('Теория и стратегии', THEORY[task]), ...sets.map(set)],
})

export const LESSONS = [
  { title: 'TOEFL iBT 2026: формат, баллы и как учиться', type: 'theory', blocks: [html('Обзор экзамена', OVERVIEW)] },
  typeLesson('Reading: Complete the Words', 'complete-words', [...COMPLETE_WORDS, ...COMPLETE_WORDS_2, ...COMPLETE_WORDS_3, ...COMPLETE_WORDS_4, ...COMPLETE_WORDS_5]),
  typeLesson('Reading: Read in Daily Life', 'daily-life', [...DAILY_LIFE, ...DAILY_LIFE_2, ...DAILY_LIFE_3]),
  typeLesson('Reading: Read an Academic Passage', 'academic-passage', [...ACADEMIC_PASSAGES, ...ACADEMIC_PASSAGES_2, ...ACADEMIC_PASSAGES_3]),
  typeLesson('Listening: Listen and Choose a Response', 'choose-response', [...CHOOSE_RESPONSE, ...CHOOSE_RESPONSE_2, ...CHOOSE_RESPONSE_3]),
  typeLesson('Listening: Listen to a Conversation', 'conversation', [...CONVERSATIONS, ...CONVERSATIONS_2, ...CONVERSATIONS_3]),
  typeLesson('Listening: Listen to an Announcement', 'announcement', [...ANNOUNCEMENTS, ...ANNOUNCEMENTS_2, ...ANNOUNCEMENTS_3]),
  typeLesson('Listening: Listen to an Academic Talk', 'academic-talk', [...ACADEMIC_TALKS, ...ACADEMIC_TALKS_2, ...ACADEMIC_TALKS_3]),
  typeLesson('Writing: Build a Sentence', 'build-sentence', [...BUILD_SENTENCE, ...BUILD_SENTENCE_2, ...BUILD_SENTENCE_3]),
  typeLesson('Writing: Write an Email', 'email', [...EMAILS, ...EMAILS_2, ...EMAILS_3]),
  typeLesson('Writing: Academic Discussion', 'discussion', [...DISCUSSIONS, ...DISCUSSIONS_2, ...DISCUSSIONS_3]),
  typeLesson('Speaking: Listen and Repeat', 'listen-repeat', [...LISTEN_REPEAT, ...LISTEN_REPEAT_2, ...LISTEN_REPEAT_3]),
  typeLesson('Speaking: Take an Interview', 'interview', [...INTERVIEWS, ...INTERVIEWS_2, ...INTERVIEWS_3]),
  { title: 'Simulation Test 1', type: 'practice', blocks: [{ type: 'toefl-test', payload: extendTest(TEST_1, EXTRA_1, LISTENING_1) }] },
  { title: 'Simulation Test 2', type: 'practice', blocks: [{ type: 'toefl-test', payload: extendTest(TEST_2, EXTRA_2, LISTENING_2) }] },
  { title: 'Simulation Test 3', type: 'practice', blocks: [{ type: 'toefl-test', payload: extendTest(TEST_3, EXTRA_3, LISTENING_3) }] },
  { title: 'Simulation Test 4', type: 'practice', blocks: [{ type: 'toefl-test', payload: extendTest(TEST_4, EXTRA_4, LISTENING_4) }] },
]
