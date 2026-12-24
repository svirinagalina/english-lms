async function request(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined
  })

  const data = await response.json().catch(() => ({}))
  // The sign-in expired while the page was open: go to the login page and
  // come back here afterwards, instead of failing every request.
  if (response.status === 401 && !path.startsWith('/auth/') && !window.location.pathname.startsWith('/login')) {
    window.location.assign(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`)
    return new Promise(() => {})
  }
  // Something the free tier doesn't include: the page shows the trial-lesson
  // offer (TrialOffer, mounted once in App) on top of whatever it does.
  // A trial-link account past its three days: the sign-up page first.
  if (response.status === 403 && data.needsSignup && !window.location.pathname.startsWith('/finish-signup') && !window.location.pathname.startsWith('/lesson/')) {
    window.location.assign('/finish-signup')
    return new Promise(() => {})
  }
  if (response.status === 403 && data.trialOver && !/^\/(trial-over|billing|report\/|lesson\/)/.test(window.location.pathname)) {
    window.location.assign('/trial-over')
    return new Promise(() => {})
  }
  if (response.status === 403 && data.locked) window.dispatchEvent(new CustomEvent('trial-offer', { detail: { feature: data.feature ?? null } }))
  if (!response.ok) {
    const error = new Error(data.error ?? 'Request failed')
    error.status = response.status
    error.locked = Boolean(data.locked)
    error.data = data
    throw error
  }
  return data
}

// A picture's file, sent as it is (in base64 inside JSON it was a third
// bigger). The relay sometimes stalls or cuts an upload: up to three tries.
async function sendImage(path, blob) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(`/api${path}`, {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': blob.type }, body: blob, signal: AbortSignal.timeout(60000)
      })
      const data = await response.json().catch(() => ({}))
      if (response.ok) return data
      throw Object.assign(new Error(data.error ?? 'Upload failed'), { status: response.status })
    } catch (error) {
      if ((error.status && error.status < 500) || attempt === 3) {
        throw error.status ? error : new Error('no connection, please try again')
      }
      await new Promise((resolve) => setTimeout(resolve, attempt * 1500))
    }
  }
}

export const api = {
  register: (body) => request('/auth/register', { method: 'POST', body }),
  login: (body) => request('/auth/login', { method: 'POST', body }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  forgotPassword: (email) => request('/auth/forgot', { method: 'POST', body: { email } }),
  resetInfo: (token) => request(`/auth/reset/${token}`),
  resetPassword: (token, password) => request(`/auth/reset/${token}`, { method: 'POST', body: { password } }),
  me: () => request('/auth/me'),
  telegramLoginLink: () => request('/auth/telegram'),
  telegramLogin: (token) => request(`/auth/telegram-login/${token}`, { method: 'POST' }),
  version: () => request('/version'),
  registrationStatus: () => request('/auth/registration-status'),
  signupStatus: (from) => request(`/auth/signup-status${from ? `?from=${from}` : ''}`),
  signup: (body) => request('/auth/signup', { method: 'POST', body }),
  verifyEmail: (token) => request(`/auth/verify/${encodeURIComponent(token)}`, { method: 'POST' }),
  resendVerification: (email) => request('/auth/verify-resend', { method: 'POST', body: { email } }),
  requestTrial: (body) => request('/profile/trial-request', { method: 'POST', body }),
  listPlans: () => request('/plans'),
  subscribe: (plan, period) => request('/plans/subscribe', { method: 'POST', body: { plan, period } }),
  verifySubscription: (sessionId) => request(`/plans/verify?session_id=${encodeURIComponent(sessionId)}`),
  subscriptionPortal: () => request('/plans/portal', { method: 'POST' }),
  applyPromo: (code) => request('/plans/promo', { method: 'POST', body: { code } }),
  subscriptionSetupStatus: () => request('/plans/setup'),
  setupSubscriptions: () => request('/plans/setup', { method: 'POST' }),
  setManualPlan: (userId, body) => request(`/plans/manual/${userId}`, { method: 'PUT', body }),
  sleepStories: () => request('/sleep-stories'),
  generateSleepStory: (topic) => request('/sleep-stories/generate', { method: 'POST', body: { topic } }),
  deleteSleepStory: (id) => request(`/sleep-stories/${id}`, { method: 'DELETE' }),
  deleteMyAccount: (password) => request('/profile', { method: 'DELETE', body: { password } }),
  registerPushDevice: (token) => request('/push/devices', { method: 'POST', body: { token, platform: 'ios' } }),
  unregisterPushDevice: (token) => request('/push/devices', { method: 'DELETE', body: { token } }),
  pushSettings: () => request('/push/settings'),
  savePushSettings: (body) => request('/push/settings', { method: 'PUT', body }),
  clearPushSettings: () => request('/push/settings', { method: 'DELETE' }),
  testPush: () => request('/push/test', { method: 'POST' }),

  listPeople: () => request('/users'),
  listTeachers: () => request('/users/teachers'),
  teacherLessons: (id) => request(`/users/${id}/lessons`),
  deleteUser: (id) => request(`/users/${id}`, { method: 'DELETE' }),
  setUserRole: (id, role) => request(`/users/${id}/role`, { method: 'PATCH', body: { role } }),
  updateUser: (id, body) => request(`/users/${id}`, { method: 'PATCH', body }),
  linkStudent: (teacherId, studentId) =>
    request('/users/links', { method: 'POST', body: { teacherId, studentId } }),
  unlinkStudent: (teacherId, studentId) =>
    request(`/users/links/${teacherId}/${studentId}`, { method: 'DELETE' }),
  changeTeacher: (studentId, from, to) =>
    request(`/users/${studentId}/change-teacher`, { method: 'POST', body: { from, to } }),

  listInvites: () => request('/invites'),
  createInvite: (body) => request('/invites', { method: 'POST', body }),
  makeFullStudent: (studentId) => request(`/users/${studentId}/full-student`, { method: 'POST' }),
  createOfflineStudent: (body) => request('/users/offline-students', { method: 'POST', body }),
  deleteInvite: (id) => request(`/invites/${id}`, { method: 'DELETE' }),
  resendInvite: (id) => request(`/invites/${id}/resend`, { method: 'POST' }),
  mailStatus: () => request('/invites/mail-status'),
  getInvite: (token) => request(`/invites/token/${token}`),
  acceptInvite: (token, password, login) =>
    request(`/invites/token/${token}/accept`, { method: 'POST', body: { password, ...(login ? { login } : {}) } }),

  myBilling: () => request('/billing/me'),
  billingStudents: () => request('/billing/students'),
  billingStudent: (id) => request(`/billing/students/${id}`),
  lessonLink: (token, waiting = false) => request(`/lesson-link/${encodeURIComponent(token)}${waiting ? '?waiting=1' : ''}`),
  registerLessonLink: (token, body) => request(`/lesson-link/${encodeURIComponent(token)}/register`, { method: 'POST', body }),
  finishSignup: (body) => request('/auth/finish-signup', { method: 'POST', body }),
  telegramInfo: () => request('/telegram/info'),
  telegramMe: () => request('/telegram/me'),
  disconnectTelegram: () => request('/telegram/me', { method: 'DELETE' }),
  telegramSettings: () => request('/telegram/settings'),
  saveTelegramToken: (token) => request('/telegram/token', { method: 'PUT', body: { token } }),
  switchTelegram: (on) => request('/telegram/switch', { method: 'PUT', body: { on } }),
  saveTelegramBooking: (url) => request('/telegram/booking-url', { method: 'PUT', body: { url } }),
  testTelegram: () => request('/telegram/test', { method: 'POST' }),
  telegramTeachers: () => request('/telegram/teachers'),
  broadcastToTeachers: (text) => request('/telegram/broadcast', { method: 'POST', body: { text } }),
  bookingTeachers: () => request('/booking/teachers'),
  moveTrialLesson: (id, startsAt) => request(`/booking/lessons/${id}/move`, { method: 'POST', body: { startsAt } }),
  reassignTrialLesson: (id, teacherId) => request(`/booking/lessons/${id}/teacher`, { method: 'POST', body: { teacherId } }),
  removeTrialBooking: (id) => request(`/booking/lessons/${id}`, { method: 'DELETE' }),
  mergeTrialBooking: (id, studentId) => request(`/booking/lessons/${id}/student`, { method: 'POST', body: { studentId } }),
  trialContacts: () => request('/trial-contacts'),
  adventSync: () => request('/advent-sync'),
  runAdventSync: () => request('/advent-sync/run', { method: 'POST' }),
  retryAdventSync: () => request('/advent-sync/retry', { method: 'POST' }),
  enterLessonLink: (token, name) => request(`/lesson-link/${encodeURIComponent(token)}/enter`, { method: 'POST', body: { name } }),
  eurRate: () => request('/billing/rates'),
  checkout: (plan) => request('/billing/checkout', { method: 'POST', body: { plan } }),
  packageCheckout: () => request('/billing/me/package-checkout', { method: 'POST' }),
  verifyCheckout: (sessionId) => request(`/billing/checkout/verify?session_id=${encodeURIComponent(sessionId)}`),
  saveStripeKey: (key) => request('/settings/stripe', { method: 'PUT', body: { key } }),
  reportPayment: (note, email, lessons) => request('/billing/me/paid', { method: 'POST', body: { note, ...(email ? { email } : {}), ...(lessons ? { lessons } : {}) } }),
  paymentSeen: (id) => request(`/billing/students/${id}/seen`, { method: 'POST' }),
  studentPayments: (id) => request(`/billing/students/${id}/payments`),
  studentTelegramLink: (id) => request(`/billing/students/${id}/telegram-link`),
  recentPayments: (days) => request(`/billing/recent?days=${days}`),
  finance: () => request('/finance'),
  addFinanceIncome: (body) => request('/finance/incomes', { method: 'POST', body }),
  updateFinanceIncome: (id, body) => request(`/finance/incomes/${id}`, { method: 'PATCH', body }),
  deleteFinanceIncome: (id) => request(`/finance/incomes/${id}`, { method: 'DELETE' }),
  addFinanceExpense: (body) => request('/finance/expenses', { method: 'POST', body }),
  deleteFinanceExpense: (id) => request(`/finance/expenses/${id}`, { method: 'DELETE' }),
  saveFinanceSettings: (body) => request('/finance/settings', { method: 'PUT', body }),
  deleteStudentPayment: (id, recordId) => request(`/billing/students/${id}/payments/${recordId}`, { method: 'DELETE' }),
  updateStudentBilling: (id, body) => request(`/billing/students/${id}`, { method: 'PATCH', body }),
  schoolPaymentDetails: () => request('/billing/school'),
  updateSchoolPaymentDetails: (body) => request('/billing/school', { method: 'PATCH', body }),

  listUnits: () => request('/units'),
  getUnit: (id) => request(`/units/${id}`),
  submitAttempt: (exerciseId, answer) =>
    request(`/units/exercises/${exerciseId}/attempt`, { method: 'POST', body: { answer } }),
  unitProgress: (id) => request(`/units/${id}/progress`),

  listVocabSets: () => request('/vocab'),
  dueWords: () => request('/vocab/review/due'),
  createVocabSet: (body) => request('/vocab', { method: 'POST', body }),
  myVocabSet: () => request('/vocab/my', { method: 'POST' }),
  getVocabSet: (id) => request(`/vocab/${id}`),
  deleteVocabSet: (id) => request(`/vocab/${id}`, { method: 'DELETE' }),
  renameVocabSet: (id, title) => request(`/vocab/${id}`, { method: 'PATCH', body: { title } }),
  addCard: (setId, body) => request(`/vocab/${setId}/cards`, { method: 'POST', body }),
  addCardsBulk: (setId, text) =>
    request(`/vocab/${setId}/cards/bulk`, { method: 'POST', body: { text } }),
  deleteCard: (setId, cardId) =>
    request(`/vocab/${setId}/cards/${cardId}`, { method: 'DELETE' }),
  studyVocab: (setId, all) => request(`/vocab/${setId}/study${all ? '?all=1' : ''}`),
  reviewCard: (cardId, correct, mastered = false) =>
    request(`/vocab/cards/${cardId}/review`, { method: 'POST', body: { correct, ...(mastered ? { mastered: true } : {}) } }),
  checkCard: (cardId, answer) =>
    request(`/vocab/cards/${cardId}/check`, { method: 'POST', body: { answer } }),

  statsStudents: () => request('/stats/students'),
  statsStudent: (id) => request(`/stats/students/${id}`),
  statsMe: () => request('/stats/me'),
  progress: (id = 'me') => request(`/stats/progress/${id}`),

  assistStatus: () => request('/assist/status'),
  // `material` (a rule or a word list read off the board) goes as one text, the other modes as a list of words.
  assist: (mode, input) => request('/assist', { method: 'POST', body: mode === 'material' ? { mode, text: input } : { mode, words: input } }),

  getCall: (token) => request(`/calls/token/${token}`),
  iceServers: () => request('/calls/ice'),
  addMyWord: (word) => request('/vocab/my/words', { method: 'POST', body: { word } }),
  recentBoardWords: (classroomId, days = 7) => request(`/vocab/board-words?days=${days}${classroomId ? `&classroomId=${encodeURIComponent(classroomId)}` : ''}`),
  addBoardWords: (words, classroomId) => request('/vocab/board-words', { method: 'POST', body: { words, classroomId } }),
  activeCall: () => request('/calls/active'),
  textbooks: () => request('/textbooks'),
  // A file goes up in pieces: see uploadInChunks in utils/upload.js.
  startTextbookUpload: (body) => request('/textbooks/uploads', { method: 'POST', body }),
  textbookUploadStatus: (id) => request(`/textbooks/uploads/${id}`),
  sendTextbookChunk: async (id, offset, piece, signal) => {
    const response = await fetch(`/api/textbooks/uploads/${id}?offset=${offset}`, { method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/octet-stream' }, body: piece, signal })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw Object.assign(new Error(data.error ?? 'Upload failed'), { status: response.status })
    return data
  },
  finishTextbookUpload: (id) => request(`/textbooks/uploads/${id}/finish`, { method: 'POST' }),
  cancelTextbookUpload: (id) => request(`/textbooks/uploads/${id}`, { method: 'DELETE' }),
  renameTextbook: (id, title) => request(`/textbooks/${id}`, { method: 'PATCH', body: { title } }),
  deleteTextbook: (id) => request(`/textbooks/${id}`, { method: 'DELETE' }),
  textbookFileUrl: (id) => `/api/textbooks/${id}/file`,
  drive: (folder) => request(`/drive${folder ? `?folder=${encodeURIComponent(folder)}` : ''}`),
  driveAll: (kind = 'pdf', fresh = false) => request(`/drive/all?kind=${kind}${fresh ? '&fresh=1' : ''}`),
  driveFileUrl: (id) => `/api/drive/files/${encodeURIComponent(id)}`,
  getProfile: () => request('/profile'),
  updateProfile: (body) => request('/profile', { method: 'PATCH', body }),
  uploadAvatar: (data) => request('/profile/avatar', { method: 'POST', body: { data } }),
  removeAvatar: () => request('/profile/avatar', { method: 'DELETE' }),
  diag: (event) => request('/diag', { method: 'POST', body: event }).catch(() => {}),
  dictionary: (word) => request(`/dictionary?word=${encodeURIComponent(word)}`),
  translate: (q) => request(`/dictionary/translate?q=${encodeURIComponent(q)}`),
  adventStatus: () => request('/advent/status'),
  trainerLink: () => request('/advent/trainer-link'),
  speakingStatus: () => request('/speaking/status'),
  speakingTurn: (body) => request('/speaking/turn', { method: 'POST', body }),
  adventProgress: (classroomId) => request(`/advent/progress${classroomId ? `?classroomId=${encodeURIComponent(classroomId)}` : ''}`),
  adventSettings: () => request('/settings/advent'),
  saveAdventKey: (key) => request('/settings/advent', { method: 'PUT', body: { key } }),
  homeworkDocs: (classroomId) => request(`/classrooms/${classroomId}/homework-docs`),
  homeworkDoc: (classroomId, docId) => request(`/classrooms/${classroomId}/homework-docs/${docId}`),
  createHomeworkDoc: (classroomId, title) => request(`/classrooms/${classroomId}/homework-docs`, { method: 'POST', body: { title } }),
  renameHomeworkDoc: (classroomId, docId, title) => request(`/classrooms/${classroomId}/homework-docs/${docId}`, { method: 'PATCH', body: { title } }),
  deleteHomeworkDoc: (classroomId, docId) => request(`/classrooms/${classroomId}/homework-docs/${docId}`, { method: 'DELETE' }),
  uploadWritingImage: (classroomId, blob) => sendImage(`/classrooms/${classroomId}/writing/images`, blob),
  createCall: (body) => request('/calls', { method: 'POST', body }),
  createScratchBoard: (token) => request(`/calls/${token}/scratch-board`, { method: 'POST' }),
  listCalls: () => request('/calls'),
  endCall: (id) => request(`/calls/${id}/end`, { method: 'POST' }),

  listClassrooms: () => request('/classrooms'),
  studentHome: () => request('/classrooms/home'),
  listMistakes: (classroomId) => request(`/mistakes/classroom/${classroomId}`),
  addMistake: (classroomId, body) => request(`/mistakes/classroom/${classroomId}`, { method: 'POST', body }),
  mistakeStudents: (id) => request(`/mistakes/${id}/students`),
  updateMistake: (id, body) => request(`/mistakes/${id}`, { method: 'PATCH', body }),
  deleteMistake: (id) => request(`/mistakes/${id}`, { method: 'DELETE' }),
  deleteMistakeByElement: (elementId) => request(`/mistakes/element/${elementId}`, { method: 'DELETE' }),
  mistakePractice: () => request('/mistakes/practice'),
  submitMistakeAttempt: (id, answer) => request(`/mistakes/practice/${id}/attempt`, { method: 'POST', body: { answer } }),
  mistakeSimilar: (id) => request(`/mistakes/practice/${id}/similar`),
  submitSimilarAttempt: (id, index, answer) => request(`/mistakes/practice/${id}/similar/${index}/attempt`, { method: 'POST', body: { answer } }),
  activityMe: () => request('/stats/activity/me'),
  aiSettings: () => request('/settings/ai'),
  callSettings: () => request('/settings/calls'),
  supportSettings: () => request('/settings/support'),
  saveSupportSettings: (contact) => request('/settings/support', { method: 'PUT', body: { contact } }),
  saveCallSettings: (body) => request('/settings/calls', { method: 'PUT', body }),
  offerLinks: () => request('/settings/offer'),
  saveOfferLinks: (body) => request('/settings/offer', { method: 'PUT', body }),
  saveAiSettings: (body) => request('/settings/ai', { method: 'PUT', body }),
  clearAiSettings: () => request('/settings/ai', { method: 'DELETE' }),
  testAiSettings: () => request('/settings/ai/test', { method: 'POST' }),
  startTrial: (classroomId) => request('/trials', { method: 'POST', body: { classroomId } }),
  sendLead: (body) => request('/leads', { method: 'POST', body }),
  courseShop: (id) => request(`/course-shop/${id}`),
  courseCheckout: (id) => request(`/course-shop/${id}/checkout`, { method: 'POST', body: { back: window.location.pathname } }),
  courseCheckoutVerify: (sessionId) => request(`/course-shop/checkout/verify?session_id=${encodeURIComponent(sessionId)}`),
  courseTransfer: (id, body) => request(`/course-shop/${id}/transfer`, { method: 'POST', body }),
  courseSales: (id) => request(`/courses/${id}/sales`),
  saveCourseSale: (id, body) => request(`/courses/${id}/sales`, { method: 'PATCH', body }),
  grantCourse: (id, body) => request(`/courses/${id}/sales/grant`, { method: 'POST', body }),
  dismissCourseOrder: (id, orderId) => request(`/courses/${id}/sales/orders/${orderId}/dismiss`, { method: 'POST' }),
  assignCourses: (userId, courseIds) => request(`/users/${userId}/courses`, { method: 'POST', body: { courseIds } }),
  setAllCourses: (userId, all) => request(`/users/${userId}/all-courses`, { method: 'PUT', body: { all } }),
  revokeCourse: (id, userId) => request(`/courses/${id}/sales/access/${userId}`, { method: 'DELETE' }),
  listLeads: () => request('/leads'),
  trackSection: (section) => request('/activity', { method: 'POST', body: { section } }),
  activityPeople: () => request('/activity/people'),
  activityCourses: () => request('/activity/courses'),
  trialFunnel: () => request('/activity/trial-funnel'),
  activityPerson: (id) => request(`/activity/people/${id}`),
  allTrialReports: () => request('/activity/reports'),
  handleLead: (id, handled) => request(`/leads/${id}`, { method: 'PATCH', body: { handled } }),
  trialTestItems: () => request('/trials/test-items'),
  pendingTrials: (classroomId) => request(`/trials/pending?classroomId=${encodeURIComponent(classroomId)}`),
  trialReports: (classroomId) => request(`/trials/classroom/${classroomId}`),
  trialReport: (id) => request(`/trials/${id}`),
  updateTrial: (id, body) => request(`/trials/${id}`, { method: 'PATCH', body }),
  generateTrial: (id) => request(`/trials/${id}/generate`, { method: 'POST' }),
  publishTrial: (id, unpublish = false) => request(`/trials/${id}/publish`, { method: 'POST', body: { unpublish } }),
  deleteTrial: (id) => request(`/trials/${id}`, { method: 'DELETE' }),
  lessonSummaries: (classroomId) => request(`/lessons/classroom/${classroomId}/summaries`),
  rebuildSummary: (sessionId) => request(`/lessons/${sessionId}/summary`, { method: 'POST' }),
  activityStudent: (id) => request(`/stats/activity/${id}`),
  myBoards: () => request('/classrooms/mine'),
  getClassroom: (id) => request(`/classrooms/${id}`),
  allBoards: () => request('/classrooms/boards'),
  createBoard: (id, title) => request(`/classrooms/${id}/boards`, { method: 'POST', body: { title } }),
  renameBoard: (id, boardId, title) =>
    request(`/classrooms/${id}/boards/${boardId}`, { method: 'PATCH', body: { title } }),
  // Anyone who may draw on the board, students too.
  uploadImageToBoard: (boardId, blob) => sendImage(`/boards/${boardId}/images`, blob),
  driveAudioToBoard: (fileId, boardId) =>
    request(`/drive/files/${encodeURIComponent(fileId)}/board`, { method: 'POST', body: { boardId } }),
  uploadBoardImage: (id, boardId, data) =>
    request(`/classrooms/${id}/boards/${boardId}/images`, { method: 'POST', body: { data } }),
  assignBoard: (id, boardId, targetClassroomId, attach) =>
    request(`/classrooms/${id}/boards/${boardId}/assign`, { method: 'POST', body: { targetClassroomId, attach } }),
  deleteBoard: (id, boardId) =>
    request(`/classrooms/${id}/boards/${boardId}`, { method: 'DELETE' }),
  markSession: (id, body) => request(`/classrooms/${id}/sessions`, { method: 'POST', body }),
  updateSession: (id, sessionId, body) =>
    request(`/classrooms/${id}/sessions/${sessionId}`, { method: 'PATCH', body }),
  deleteSession: (id, sessionId) =>
    request(`/classrooms/${id}/sessions/${sessionId}`, { method: 'DELETE' }),
  updatePackage: (id, body) => request(`/classrooms/${id}/package`, { method: 'PATCH', body }),

  // Content pipeline (owner and partner)
  listContent: (stage) => request(`/content/items${stage ? `?stage=${stage}` : ''}`),
  createContent: (body) => request('/content/items', { method: 'POST', body }),
  updateContent: (id, body) => request(`/content/items/${id}`, { method: 'PATCH', body }),
  deleteContent: (id) => request(`/content/items/${id}`, { method: 'DELETE' }),
  deleteContentFile: (id, fileId) => request(`/content/items/${id}/files/${fileId}`, { method: 'DELETE' }),
  uploadContentFile: async (id, file) => {
    const response = await fetch(`/api/content/items/${id}/files`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': file.type || 'application/octet-stream',
        'X-File-Name': encodeURIComponent(file.name)
      },
      body: file
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(data.error ?? 'Upload failed')
    return data
  },
  listApiTokens: () => request('/content/tokens'),
  createApiToken: (name) => request('/content/tokens', { method: 'POST', body: { name } }),
  deleteApiToken: (id) => request(`/content/tokens/${id}`, { method: 'DELETE' }),

  // Personal (todos and calendar)
  listTodos: () => request('/personal/todos'),
  createTodo: (body) => request('/personal/todos', { method: 'POST', body }),
  updateTodo: (id, body) => request(`/personal/todos/${id}`, { method: 'PATCH', body }),
  deleteTodo: (id) => request(`/personal/todos/${id}`, { method: 'DELETE' }),

  listCalendarEvents: (start, end) => request(`/personal/calendar${start || end ? `?${new URLSearchParams({ ...(start && { start }), ...(end && { end }) }).toString()}` : ''}`),
  createCalendarEvent: (body) => request('/personal/calendar', { method: 'POST', body }),
  updateCalendarEvent: (id, body) => request(`/personal/calendar/${id}`, { method: 'PATCH', body }),
  cancelAdventLesson: (id, reason) => request(`/personal/advent-lessons/${id}/cancel`, { method: 'POST', body: { reason } }),
  deleteCalendarEvent: (id, deleteAll) => request(`/personal/calendar/${id}${deleteAll ? '?deleteAll=true' : ''}`, { method: 'DELETE' }),

  // Courses: self-paced skillsets (IELTS, etc), browsable on their own and
  // openable during a call.
  listSkillsets: () => request('/courses'),
  getCourse: (courseId) => request(`/courses/${courseId}/full`),
  courseActivity: (body) => request('/courses/activity', { method: 'POST', body }),
  checkCourseWriting: (blockId, answer) => request(`/courses/blocks/${blockId}/check`, { method: 'POST', body: { answer } }),
  // TOEFL course: results, AI-scored writing/speaking, the teacher's review.
  toeflResult: (body) => request('/toefl/results', { method: 'POST', body }),
  toeflWrite: (body) => request('/toefl/write', { method: 'POST', body }),
  // Writing's AI feedback panel (staff only).
  writingFeedback: (key) => request(`/writing-feedback?key=${encodeURIComponent(key)}`),
  checkWritingPiece: (key, text, unknown) => request('/writing-feedback', { method: 'POST', body: { key, text, unknown } }),
  clearWritingMarks: (key) => request(`/writing-feedback?key=${encodeURIComponent(key)}`, { method: 'DELETE' }),
  toeflSpeak: async ({ blockId, path, task, item, blob, transcript }) => {
    const q = new URLSearchParams({ blockId, task, item: String(item) })
    if (path) q.set('path', path)
    const response = await fetch(`/api/toefl/speak?${q}`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': (blob?.type || 'audio/webm').split(';')[0], 'X-Transcript': encodeURIComponent(transcript ?? '') },
      body: blob ?? new Blob([]),
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(data.error ?? 'Upload failed')
    return data
  },
  toeflOverview: (userId) => request(`/toefl/overview${userId ? `?userId=${encodeURIComponent(userId)}` : ''}`),
  toeflReview: (id, body) => request(`/toefl/works/${id}`, { method: 'PATCH', body }),

  // Audio tracks attached to a textbook (e.g. listening-test recordings).
  textbookAudio: (id) => request(`/textbooks/${id}/audio`),
  deleteTextbookAudio: (id, audioId) => request(`/textbooks/${id}/audio/${audioId}`, { method: 'DELETE' }),
  textbookAudioFileUrl: (id, audioId) => `/api/textbooks/${id}/audio/${audioId}/file`
}
