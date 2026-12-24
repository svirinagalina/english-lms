import { guardedFetch } from './resilience.js'
// Email delivery through Resend. Without RESEND_API_KEY the app keeps working:
// invitations still produce a link, it just has to be passed on by hand.
const RESEND_ENDPOINT = 'https://api.resend.com/emails'

export const mailEnabled = () => Boolean(process.env.RESEND_API_KEY)

const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]))

async function send({ to, subject, html, text }) {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) return { sent: false, reason: 'Email is not configured' }
  // Accounts made for a lesson link without an email have a .invalid address.
  if ([].concat(to).every((address) => /\.invalid$/i.test(String(address)))) return { sent: false, reason: 'No email address' }

  const from = process.env.MAIL_FROM ?? 'onboarding@resend.dev'

  try {
    const response = await guardedFetch('mail', RESEND_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ from, to, subject, html, text })
    }, { timeoutMs: 10000 })

    if (!response.ok) {
      const body = await response.json().catch(() => ({}))
      // Never log the key itself, only what the service objected to.
      console.error('Resend rejected the message:', response.status, body?.message ?? body?.name ?? '')
      return { sent: false, reason: body?.message ?? `Mail service returned ${response.status}` }
    }

    return { sent: true }
  } catch (error) {
    console.error('Could not reach the mail service:', error.message)
    return { sent: false, reason: 'Could not reach the mail service' }
  }
}

export function sendInviteEmail({ to, name, inviterName, schoolName, role, link }) {
  const roleLabel = role === 'TEACHER' ? 'a teacher' : 'a student'
  const isStudent = role === 'STUDENT'
  const isTeacher = role === 'TEACHER'
  const studentGuideLink = 'https://lms.advent-academy.online/student-guide.html'
  const teacherGuideLink = 'https://lms.advent-academy.online/teacher-guide.html'

  const html = `
<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:520px;margin:0 auto;padding:32px 24px;color:#1a1a1a">
  <h1 style="font-size:20px;margin:0 0 16px">Hello, ${escapeHtml(name)}</h1>
  <p style="font-size:15px;line-height:1.55;margin:0 0 16px">
    ${escapeHtml(inviterName)} invited you to join <strong>${escapeHtml(schoolName)}</strong> as ${roleLabel}.
  </p>
  <p style="font-size:15px;line-height:1.55;margin:0 0 24px">
    Follow the link below and choose a password — that is all it takes to set up your account.
  </p>
  <p style="margin:0 0 24px">
    <a href="${escapeHtml(link)}"
       style="display:inline-block;background:#6366f1;color:#fff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:600;font-size:15px">
      Set up my account
    </a>
  </p>
  ${isStudent ? `
  <p style="font-size:13px;color:#666;line-height:1.5;margin:0 0 16px">
    <a href="${escapeHtml(studentGuideLink)}" style="color:#6366f1;text-decoration:none">Learn about the platform</a> — a quick guide explaining all the features and tools you'll use in your lessons.
  </p>
  ` : ''}
  ${isTeacher ? `
  <p style="font-size:13px;color:#666;line-height:1.5;margin:0 0 16px">
    <a href="${escapeHtml(teacherGuideLink)}" style="color:#6366f1;text-decoration:none">Learn about the platform</a> — a complete guide with examples and best practices for teaching on Advent Academy.
  </p>
  ` : ''}
  <p style="font-size:13px;color:#666;line-height:1.5;margin:0 0 8px">
    The link works once and expires in 14 days.
  </p>
  <p style="font-size:13px;color:#666;line-height:1.5;margin:0">
    If the button does not work, paste this into your browser:<br>
    <span style="word-break:break-all">${escapeHtml(link)}</span>
  </p>
</div>`.trim()

  const text = [
    `Hello, ${name}`,
    '',
    `${inviterName} invited you to join ${schoolName} as ${roleLabel}.`,
    'Open the link below and choose a password to set up your account:',
    '',
    link,
    '',
    ...(isStudent ? [`Learn about the platform: ${studentGuideLink}`, ''] : []),
    ...(isTeacher ? [`Learn about the platform: ${teacherGuideLink}`, ''] : []),
    'The link works once and expires in 14 days.'
  ].join('\n')

  return send({
    to,
    subject: `${inviterName} invited you to ${schoolName}`,
    html,
    text
  })
}

// A student says they have paid: their teachers get a short note.
// `intro` replaces the «I have paid» sentence for payments the platform saw
// itself (Stripe): the note is then the whole message.
export function sendPaymentReportedEmail({ to, studentName, note, intro }) {
  const html = `
<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:520px;margin:0 auto;padding:32px 24px;color:#1a1a1a">
  <h1 style="font-size:20px;margin:0 0 16px">${intro ? `${escapeHtml(intro)}: ${escapeHtml(studentName)}` : `${escapeHtml(studentName)} reports a payment`}</h1>
  <p style="font-size:15px;line-height:1.55;margin:0 0 16px">
    ${intro ? escapeHtml(note) : `${escapeHtml(studentName)} pressed “I have paid” on the platform${note ? ` and wrote: <em>${escapeHtml(note)}</em>` : ''}.`}
  </p>
  <p style="font-size:15px;line-height:1.55;margin:0 0 16px">
    Check the money has arrived, then set the new package in Payments.
  </p>
</div>`
  const text = intro ? `${note}\n\nCheck the payment, then set the new package in Payments.` : `${studentName} pressed "I have paid" on the platform${note ? `: ${note}` : ''}. Check the payment, then set the new package in Payments.`
  return send({ to, subject: intro ? `${intro}: ${studentName}` : `${studentName} reports a payment`, html, text })
}

// A request from a form on the website: the owner gets the contacts at once.
const LEAD_TITLES = { ielts: 'New request from the IELTS / TOEFL page', toefl: 'New request: the TOEFL course', platform: 'New request: self-study on the platform' }
const LEAD_SUBJECTS = { ielts: 'IELTS / TOEFL request', toefl: 'TOEFL request', platform: 'Platform request' }
export function sendLeadEmail({ to, lead, link }) {
  const title = LEAD_TITLES[lead.source] ?? LEAD_TITLES.ielts
  const rows = [['Name', lead.name], ['Messenger', lead.messenger], ['Email', lead.email], ['Comment', lead.comment]].filter(([, v]) => v)
  const html = `
<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:520px;margin:0 auto;padding:32px 24px;color:#14453f">
  <h1 style="font-size:20px;margin:0 0 16px">${title}</h1>
  ${rows.map(([k, v]) => `<p style="font-size:15px;line-height:1.55;margin:0 0 8px"><strong>${k}:</strong> ${escapeHtml(v)}</p>`).join('')}
  <p style="margin:24px 0 0"><a href="${escapeHtml(link)}" style="display:inline-block;background:#14453f;color:#fff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:600;font-size:15px">Open People</a></p>
</div>`
  const text = `${title}.\n${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\n${link}`
  return send({ to, subject: `${LEAD_SUBJECTS[lead.source] ?? LEAD_SUBJECTS.ielts} — ${lead.name}`, html, text })
}

// A free app user asks for a trial lesson: the owner gets their contacts.
export function sendTrialRequestEmail({ to, name, email, contact, note, link }) {
  const rows = [['Email', email], ['Contact', contact], ['Note', note]].filter(([, v]) => v)
  const html = `
<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:520px;margin:0 auto;padding:32px 24px;color:#14453f">
  <h1 style="font-size:20px;margin:0 0 16px">${escapeHtml(name)} would like a trial lesson</h1>
  ${rows.map(([k, v]) => `<p style="font-size:15px;line-height:1.55;margin:0 0 8px"><strong>${k}:</strong> ${escapeHtml(v)}</p>`).join('')}
  <p style="font-size:15px;line-height:1.55;margin:16px 0 24px">They signed up for free in the app. When they become your student, link them to a teacher in People — everything opens for them.</p>
  <p style="margin:0"><a href="${escapeHtml(link)}" style="display:inline-block;background:#14453f;color:#fff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:600;font-size:15px">Open People</a></p>
</div>`
  const text = `${name} would like a trial lesson.\n${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\nWhen they become your student, link them to a teacher in People: ${link}`
  return send({ to, subject: `Trial lesson request — ${name}`, html, text })
}

export function sendPasswordResetEmail({ to, name, link }) {
  const html = `
<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:520px;margin:0 auto;padding:32px 24px;color:#1a1a1a">
  <h1 style="font-size:20px;margin:0 0 16px">Hello, ${escapeHtml(name)}</h1>
  <p style="font-size:15px;line-height:1.55;margin:0 0 24px">Someone asked to reset the password for your Advent Academy account. If it was you, choose a new password here — the link works for one hour.</p>
  <p style="margin:0 0 24px">
    <a href="${escapeHtml(link)}" style="display:inline-block;background:#14453f;color:#fff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:600;font-size:15px">Set a new password</a>
  </p>
  <p style="font-size:13px;color:#666;line-height:1.5;margin:0">If you did not ask for this, ignore this letter — your password stays as it is.</p>
</div>`
  const text = `Someone asked to reset the password for your Advent Academy account. If it was you, open this link within an hour: ${link}\nIf not, ignore this letter.`
  return send({ to, subject: 'Reset your Advent Academy password', html, text })
}

// The code someone types into the school's Telegram bot to connect it to
// their account (telegram.js, connecting from Telegram itself).
export function sendTelegramCodeEmail({ to, name, code }) {
  const html = `
<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:520px;margin:0 auto;padding:32px 24px;color:#14453f">
  <div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#b5539a;font-weight:700">Advent Academy</div>
  <h1 style="font-size:20px;margin:8px 0 16px">${escapeHtml(name)}, ваш код для Telegram</h1>
  <p style="font-size:32px;letter-spacing:.2em;font-weight:700;margin:0 0 16px">${escapeHtml(code)}</p>
  <p style="font-size:15px;line-height:1.55;margin:0 0 24px">Отправьте этот код боту школы в Telegram, и туда начнут приходить напоминания об уроках. Код действует 15 минут.</p>
  <p style="font-size:13px;color:#666;line-height:1.5;margin:0">Если вы не просили код, просто проигнорируйте это письмо — без кода никто не подключится к вашему аккаунту.</p>
</div>`
  const text = `${name}, ваш код для Telegram: ${code}\nОтправьте его боту школы. Код действует 15 минут. Если вы не просили код, проигнорируйте письмо.`
  return send({ to, subject: `Код для Telegram: ${code} — Advent Academy`, html, text })
}

// The link that confirms a new account's address.
export function sendVerifyEmail({ to, name, link }) {
  const html = `
<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:520px;margin:0 auto;padding:32px 24px;color:#14453f">
  <div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#b5539a;font-weight:700">Advent Academy</div>
  <h1 style="font-size:20px;margin:8px 0 16px">${escapeHtml(name)}, подтвердите почту</h1>
  <p style="font-size:15px;line-height:1.55;margin:0 0 24px">Нажмите кнопку, чтобы закончить регистрацию и войти. Ссылка действует 3 дня.<br><span style="color:#5f7a74">Confirm your email to finish signing up — the link works for 3 days.</span></p>
  <p style="margin:0 0 24px">
    <a href="${escapeHtml(link)}" style="display:inline-block;background:#14453f;color:#fff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:600;font-size:15px">Подтвердить / Confirm</a>
  </p>
  <p style="font-size:13px;color:#666;line-height:1.5;margin:0">Если вы не регистрировались, просто проигнорируйте это письмо.</p>
</div>`
  const text = `${name}, подтвердите почту, чтобы закончить регистрацию (ссылка действует 3 дня): ${link}\nConfirm your email to finish signing up: ${link}`
  return send({ to, subject: 'Подтвердите почту — Advent Academy', html, text })
}

// The trial-lesson report, sent when the teacher publishes it.
export function sendTrialReportEmail({ to, name, level, summary, reportLink, paymentLink }) {
  const html = `
<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:560px;margin:0 auto;padding:32px 24px;color:#14453f">
  <div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#b5539a;font-weight:700">Advent Academy</div>
  <h1 style="font-size:22px;margin:8px 0 16px">${escapeHtml(name)}, ваш отчёт по пробному уроку готов</h1>
  ${level ? `<p style="font-size:15px;line-height:1.55;margin:0 0 12px">Ваш уровень сейчас: <strong>${escapeHtml(level)}</strong>.</p>` : ''}
  ${summary ? `<p style="font-size:15px;line-height:1.55;margin:0 0 20px">${escapeHtml(summary)}</p>` : ''}
  <p style="margin:0 0 12px">
    <a href="${escapeHtml(reportLink)}" style="display:inline-block;background:#14453f;color:#fff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:600;font-size:15px">Открыть отчёт и план</a>
  </p>
  <p style="margin:0 0 24px">
    <a href="${escapeHtml(paymentLink)}" style="display:inline-block;background:#f4b9d9;color:#14453f;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:600;font-size:15px">Перейти к оплате</a>
  </p>
  <p style="font-size:13px;color:#5f7a74;line-height:1.5;margin:0">В отчёте — что уже получается, темы для внимания, рекомендации и план на первый месяц. Скидка 5% на первую покупку действует 3 дня. Оплатить можно картой онлайн или переводом в рублях — реквизиты на странице оплаты.</p>
</div>`
  const text = `${name}, ваш отчёт по пробному уроку готов.${level ? ` Ваш уровень сейчас: ${level}.` : ''}\n${summary}\n\nОткрыть отчёт: ${reportLink}\nПерейти к оплате: ${paymentLink}\n\nСкидка 5% на первую покупку действует 3 дня. Оплатить можно картой онлайн или переводом в рублях — реквизиты на странице оплаты.`
  return send({ to, subject: 'Ваш отчёт по пробному уроку — Advent Academy', html, text })
}

// A lesson booked on the Advent site, for its teacher: when, with whom, and
// the personal link that opens the student's cabinet (no password).
export function sendAdventLessonEmail({ to, teacherName, what, who, when, link, moved, telegram, isTest }) {
  const title = `${isTest ? '[ТЕСТ] ' : ''}${moved ? 'Перенос: ' : ''}${what} — ${who}, ${when}`
  const html = `
<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:520px;margin:0 auto;padding:32px 24px;color:#14453f">
  <h1 style="font-size:20px;margin:0 0 16px">${escapeHtml(title)}</h1>
  <p style="font-size:15px;line-height:1.55;margin:0 0 8px">${escapeHtml(teacherName ?? '')}, ${moved ? 'урок перенесли' : 'к вам записались'}: <strong>${escapeHtml(who)}</strong>, ${escapeHtml(when)}.</p>
  ${telegram ? `<p style="font-size:15px;line-height:1.55;margin:0 0 8px">Telegram ученика: ${escapeHtml(telegram)}</p>` : ''}
  <p style="font-size:15px;line-height:1.55;margin:0 0 8px">Ученик получил свою ссылку в Telegram и войдёт по ней без регистрации. В назначенное время откройте свою ссылку и нажмите <strong>Trial lesson</strong> — ученика впустит в звонок само.</p>
  <p style="margin:24px 0 0"><a href="${escapeHtml(link)}" style="display:inline-block;background:#14453f;color:#fff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:600;font-size:15px">Открыть урок</a></p>
  <p style="font-size:13px;color:#5b7570;margin:16px 0 0">Ссылка личная — не пересылайте её.</p>
</div>`
  const text = `${title}\n${moved ? 'Урок перенесли' : 'К вам записались'}: ${who}, ${when}.${telegram ? `\nTelegram ученика: ${telegram}` : ''}\nВ назначенное время откройте ссылку и нажмите Trial lesson: ${link}`
  return send({ to, subject: title, html, text })
}

// A trial lesson booked on the Advent site, for the student (when they gave
// an email): the time and their personal link — next to the Telegram bot's
// message, so the link arrives even if Telegram doesn't.
export function sendLessonLinkEmail({ to, name, what, teacher, when, link }) {
  const html = `
<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:520px;margin:0 auto;padding:32px 24px;color:#14453f">
  <div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#b5539a;font-weight:700">Advent Academy</div>
  <h1 style="font-size:22px;margin:8px 0 16px">${escapeHtml(name || 'Здравствуйте')}, вы записаны: ${escapeHtml(what.toLowerCase())}</h1>
  <p style="font-size:15px;line-height:1.55;margin:0 0 8px"><strong>${escapeHtml(when)}</strong>${teacher ? `, преподаватель — ${escapeHtml(teacher)}` : ''}.</p>
  <p style="font-size:15px;line-height:1.55;margin:0 0 20px">Регистрироваться не нужно: в назначенное время откройте ссылку, введите имя — и вы в классе. Урок идёт в браузере, с компьютера или телефона, лучше в наушниках.</p>
  <p style="margin:0 0 20px"><a href="${escapeHtml(link)}" style="display:inline-block;background:#14453f;color:#fff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:600;font-size:15px">Войти на урок</a></p>
  <p style="font-size:13px;color:#5f7a74;line-height:1.5;margin:0">Сохраните это письмо — ссылка не изменится.</p>
</div>`
  const text = `Вы записаны: ${what}, ${when}${teacher ? `, преподаватель — ${teacher}` : ''}.\nРегистрироваться не нужно: откройте ссылку в назначенное время, введите имя — и вы в классе.\n${link}`
  return send({ to, subject: `${what} — ${when}`, html, text })
}

// A student from a trial who has paid (Galina, 2026-10-15): a warm welcome,
// their invitation (when they haven't set a password yet) and a short guide to
// the platform with real screenshots. Sent once (afterPayment.js).
export function sendTrialWelcomeEmail({ to, name, teacherName, inviteLink, appUrl, support }) {
  const app = appUrl ?? 'https://lms.advent-academy.online'
  const pic = (file, alt) => `<img src="${app}/ielts/${file}" alt="${alt}" width="472" style="display:block;width:100%;max-width:472px;border-radius:12px;border:1px solid #d9e3e0;margin:12px 0 4px">`
  const item = (emoji, title, body) => `<tr><td style="padding:8px 12px 8px 0;font-size:20px;vertical-align:top">${emoji}</td><td style="padding:8px 0;font-size:15px;line-height:1.5"><strong>${title}</strong> — ${body}</td></tr>`
  const button = (href, label) => `<p style="margin:20px 0"><a href="${escapeHtml(href)}" style="display:inline-block;background:#14453f;color:#fff;text-decoration:none;padding:14px 24px;border-radius:10px;font-weight:700;font-size:16px">${label}</a></p>`
  const html = `
<div style="font-family:Manrope,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:520px;margin:0 auto;padding:32px 24px;color:#14453f;background:#ffffff">
  <div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#b5539a;font-weight:700">Advent Academy</div>
  <h1 style="font-size:24px;line-height:1.25;margin:8px 0 12px">${escapeHtml(name || 'Здравствуйте')}, добро пожаловать! 🎉</h1>
  <p style="font-size:16px;line-height:1.55;margin:0 0 8px">Спасибо, что выбрали нас — мы очень рады, что вы с нами 💚 Здесь всё, чтобы начать.</p>
  ${inviteLink
    ? `<div style="background:#ffd5ed;border-radius:14px;padding:16px 18px;margin:20px 0">
         <strong style="font-size:16px">Шаг 1. Придумайте пароль</strong>
         <p style="font-size:15px;line-height:1.5;margin:6px 0 0">Нажмите кнопку — и вы внутри. Дальше входите по этой почте: <strong>${escapeHtml(to)}</strong>. Доска и всё с пробного урока уже на месте.</p>
         ${button(inviteLink, 'Придумать пароль и войти')}
       </div>`
    : `<p style="font-size:15px;line-height:1.55;margin:16px 0 0">Входите на платформу по почте <strong>${escapeHtml(to)}</strong> и паролю, который вы придумали.</p>${button(app, 'Открыть платформу')}`}
  <h2 style="font-size:18px;margin:24px 0 8px">Что дальше</h2>
  <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse">
    ${item('🗓', 'Расписание', `${teacherName ? `преподаватель ${escapeHtml(teacherName)}` : 'ваш преподаватель'} свяжется с вами и поставит уроки — они появятся в разделе <strong>My Schedule</strong>.`)}
    ${item('🔔', 'Напоминания в Telegram', 'откройте <strong>Profile → Connect Telegram</strong> и нажмите Start в боте школы — он напомнит о каждом уроке за 15 минут.')}
    ${item('🎧', 'Перед уроком', 'зайдите за пару минут: в кабинете появится кнопка входа на урок. Лучше в наушниках и с хорошим интернетом — урок идёт прямо в браузере.')}
  </table>
  <h2 style="font-size:18px;margin:28px 0 4px">Короткий гид по платформе</h2>
  ${pic('platform-board.jpg', 'Доска урока')}
  <p style="font-size:13px;color:#5b7570;margin:0 0 12px">Доска урока: всё, что вы проходите с преподавателем, остаётся здесь.</p>
  <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse">
    ${item('🏠', 'Classroom', 'ваш кабинет: доска со всеми уроками, домашнее задание и вход на урок.')}
    ${item('✍️', 'Practice', 'грамматика из учебника с мгновенной проверкой и подсказками, а в <strong>Mistakes</strong> — ваши ошибки с уроков, чтобы их отработать.')}
    ${item('🔁', 'Vocabulary', 'слова с уроков в карточках: платформа сама подскажет, какие пора повторить.')}
    ${item('📖', 'Dictionary', 'перевод и произношение любого слова — и прямо на доске: наведите на слово.')}
    ${item('💳', 'Payment', 'сколько уроков осталось и продление пакета.')}
    ${item('👤', 'Profile', 'ваши данные, фото и Telegram.')}
  </table>
  ${pic('platform-practice.jpg', 'Упражнения')}
  <p style="font-size:13px;color:#5b7570;margin:0 0 12px">Practice: упражнения проверяются сразу, с подсказкой, где ошибка.</p>
  <p style="font-size:15px;line-height:1.55;margin:20px 0 0">Подробный гид с картинками: <a href="${app}/student-guide.html" style="color:#b5539a">${app.replace(/^https?:\/\//, '')}/student-guide.html</a></p>
  ${support ? `<p style="font-size:15px;line-height:1.55;margin:12px 0 0">Если что-то не получается — напишите нам: <strong>${escapeHtml(support)}</strong>. Поможем 🙂</p>` : ''}
  <p style="font-size:15px;line-height:1.55;margin:24px 0 0">До встречи на уроке!<br>Галина и команда Advent Academy</p>
</div>`
  const text = [
    `${name || 'Здравствуйте'}, добро пожаловать в Advent Academy!`,
    inviteLink ? `Придумайте пароль и войдите: ${inviteLink} (вход — по почте ${to})` : `Входите на ${app} по почте ${to}.`,
    `${teacherName ? `Преподаватель ${teacherName}` : 'Преподаватель'} свяжется с вами и поставит уроки — они появятся в My Schedule.`,
    'Напоминания: Profile → Connect Telegram → Start в боте школы.',
    `Гид по платформе: ${app}/student-guide.html`,
    support ? `Вопросы: ${support}` : ''
  ].filter(Boolean).join('\n')
  return send({ to, subject: 'Добро пожаловать в Advent Academy! 🎉', html, text })
}

// A course bought on the website: how to get in. A new account gets a
// "choose a password" link; someone already here is told it is open.
export function sendCourseOpenedEmail({ to, name, courseTitle, until, passwordLink, courseLink, support, assigned = false }) {
  const button = (href, label) => `<p style="margin:20px 0"><a href="${escapeHtml(href)}" style="display:inline-block;background:#14453f;color:#fff;text-decoration:none;padding:14px 24px;border-radius:10px;font-weight:700;font-size:16px">${label}</a></p>`
  const untilText = new Date(until).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })
  const html = `
<div style="font-family:Manrope,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:520px;margin:0 auto;padding:32px 24px;color:#14453f;background:#ffffff">
  <div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#b5539a;font-weight:700">Advent Academy</div>
  <h1 style="font-size:24px;line-height:1.25;margin:8px 0 12px">${escapeHtml(name || 'Здравствуйте')}, курс открыт! 🎉</h1>
  <p style="font-size:16px;line-height:1.55;margin:0 0 8px">${assigned ? 'Вам открыт курс' : 'Спасибо за покупку курса'} <strong>${escapeHtml(courseTitle)}</strong>. Доступ открыт до <strong>${untilText}</strong>. Вместе с курсом на этот срок открыта вся платформа: грамматика, словарь и разговорный тренажёр.</p>
  ${passwordLink
    ? `<div style="background:#ffd5ed;border-radius:14px;padding:16px 18px;margin:20px 0">
         <strong style="font-size:16px">Придумайте пароль</strong>
         <p style="font-size:15px;line-height:1.5;margin:6px 0 0">Нажмите кнопку и придумайте пароль. Дальше входите по этой почте: <strong>${escapeHtml(to)}</strong>.</p>
         ${button(passwordLink, 'Придумать пароль')}
         <p style="font-size:13px;line-height:1.5;margin:0">Ссылка действует 14 дней. Если не успеете — на странице входа нажмите «Забыли пароль?».</p>
       </div>`
    : `<p style="font-size:15px;line-height:1.55;margin:16px 0 0">Входите по почте <strong>${escapeHtml(to)}</strong> и своему паролю.</p>`}
  ${button(courseLink, 'Открыть курс')}
  ${support ? `<p style="font-size:15px;line-height:1.55;margin:12px 0 0">Если что-то не получается — напишите нам: <strong>${escapeHtml(support)}</strong>.</p>` : ''}
  <p style="font-size:15px;line-height:1.55;margin:24px 0 0">Удачной подготовки!<br>Галина и команда Advent Academy</p>
</div>`
  const text = [
    `${name || 'Здравствуйте'}, курс «${courseTitle}» открыт до ${untilText}. Вместе с ним на этот срок открыта вся платформа: грамматика, словарь и разговорный тренажёр.`,
    passwordLink ? `Придумайте пароль: ${passwordLink} (вход — по почте ${to})` : `Входите по почте ${to}.`,
    `Курс: ${courseLink}`,
    support ? `Вопросы: ${support}` : ''
  ].filter(Boolean).join('\n')
  return send({ to, subject: `Курс «${courseTitle}» открыт`, html, text })
}

// Someone reports a rouble transfer for a course: the owners check and open it.
export function sendCourseTransferEmail({ to, order, courseTitle, link }) {
  const rows = [['Имя', order.name], ['Почта', order.email], ['Связь', order.messenger], ['Комментарий', order.note]].filter(([, v]) => v)
  const html = `
<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:520px;margin:0 auto;padding:32px 24px;color:#1a1a1a">
  <h1 style="font-size:20px;margin:0 0 16px">Перевод за курс «${escapeHtml(courseTitle)}»</h1>
  <p style="font-size:15px;line-height:1.55;margin:0 0 12px">Человек сообщил, что перевёл ${order.rub.toLocaleString('ru-RU')} ₽:</p>
  ${rows.map(([k, v]) => `<p style="font-size:15px;margin:4px 0"><strong>${k}:</strong> ${escapeHtml(v)}</p>`).join('')}
  <p style="font-size:15px;line-height:1.55;margin:16px 0">Проверьте, что деньги пришли, и нажмите «Открыть доступ» на странице курса.</p>
  <p><a href="${escapeHtml(link)}">${escapeHtml(link)}</a></p>
</div>`
  const text = `Перевод за курс «${courseTitle}», ${order.rub} ₽: ${rows.map(([k, v]) => `${k}: ${v}`).join('; ')}. Проверьте и откройте доступ: ${link}`
  return send({ to, subject: `Перевод за курс: ${order.name}`, html, text })
}
