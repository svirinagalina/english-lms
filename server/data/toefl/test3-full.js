import { q, cw, bs, FULL } from './helpers.js'

const cr = (prompt, options, answer = options[0], explain = '') => ({ prompt, ...q('', options, answer, explain) })

// Simulation Test 3, the tasks that bring it to full exam length
// (merged into test3.js by extendTest).
export const EXTRA_3 = {
  minutes: FULL.minutes,
  writingIntro: FULL.writingIntro,
  reading: {
    intro: FULL.reading.intro,
    routing: [
      cw('Complete the Words', 'The printing press, developed in Europe in the fifteenth century, changed the way information spread. Before {{its}} invention, books were copied {{by}} hand, which made them {{rare}} and expensive. With the {{new}} machines, printers could produce {{hundreds}} of copies in the {{time}} it once took to {{make}} one. As books became {{cheaper}}, more people learned to {{read}}, and new ideas travelled {{faster}} than ever before.'),
      {
        task: 'daily-life', title: 'Read in Daily Life', timeSec: 150, passageTitle: 'Website notice',
        passage: '<b>CAREER FAIR — WHAT TO EXPECT</b>\n\nThe Fall Career Fair takes place on October 9 from 10 a.m. to 3 p.m. in the Sports Arena. More than 80 employers will attend, including companies in engineering, finance, and healthcare.\n\nRegister in advance through the Career Portal to receive a map and a list of employers. Students who register before October 1 can also book a free 15-minute résumé review with a career advisor. Business attire is recommended.',
        questions: [
          q('What is the notice mainly about?', ['An event where students can meet employers', 'A new course on writing résumés', 'Changes to the Sports Arena schedule', 'Jobs at the Career Center'], 'An event where students can meet employers'),
          q('What do students get by registering before October 1?', ['A chance to have their résumé checked', 'A guaranteed job interview', 'Free business clothes', 'Early entry to the fair'], 'A chance to have their résumé checked'),
          q('What does the notice suggest students wear?', ['Formal clothes', 'Sports clothes', 'A university T-shirt', 'Anything they like'], 'Formal clothes'),
        ],
      },
    ],
    upper: [
      {
        task: 'daily-life', title: 'Read in Daily Life', timeSec: 120, passageTitle: 'Email',
        passage: '<b>From:</b> Dr. Elena Ruiz\n<b>Subject:</b> Co-authorship of the survey paper\n\nHi Sam,\n\nThe journal has asked for a substantial revision of our survey paper — mainly a new section on studies published since 2023. Given how much of the original analysis you did, I\'d like to offer you second authorship, provided you can take the lead on that section. The resubmission is due in six weeks, which I realize overlaps with your qualifying exams, so please be honest if the timing doesn\'t work.\n\nElena',
        questions: [
          q('Why is Dr. Ruiz writing to Sam?', ['To offer him a larger role in a paper', 'To tell him a paper was rejected', 'To ask him to review a journal article', 'To reschedule his qualifying exams'], 'To offer him a larger role in a paper'),
          q('What does Dr. Ruiz imply about the timing?', ['Sam may be too busy to accept', 'The deadline can easily be extended', 'The exams have been postponed', 'The section is nearly finished'], 'Sam may be too busy to accept'),
        ],
      },
    ],
    lower: [
      {
        task: 'daily-life', title: 'Read in Daily Life', timeSec: 150, passageTitle: 'Receipt',
        passage: '<b>CAMPUS BOOKSTORE</b>\n\nNotebook (x3) — $6.00\nBlue pens (pack of 10) — $4.50\nCalculator — $18.00\n\n<b>Total: $28.50</b>\nPaid by card\n\nReturns accepted within 14 days with this receipt.',
        questions: [
          q('What did the customer buy the most of?', ['Pens', 'Notebooks', 'Calculators', 'Books'], 'Pens'),
          q('How did the customer pay?', ['By card', 'In cash', 'With a gift card', 'By phone'], 'By card'),
          q('What is needed to return an item?', ['The receipt', 'A student ID', 'The original bag', 'A phone number'], 'The receipt'),
        ],
      },
    ],
  },
  listening: {
    intro: FULL.listening.intro,
    lower: [
      {
        task: 'choose-response', title: 'Choose a Response',
        items: [
          cr('Do you have a pencil I can use?', ['Yes, here you go.', 'I use a computer.', 'It\'s a yellow pencil.', 'No, I can\'t go.']),
          cr('When is your birthday?', ['It\'s in March.', 'I\'m twenty years old.', 'It was a great party.', 'On my birthday.']),
          cr('Is it going to rain today?', ['I think so — take an umbrella.', 'It rained a lot.', 'Today is Tuesday.', 'I like the sun.']),
          cr('Where do you live?', ['In a dorm near the gym.', 'I live well.', 'For two years.', 'It\'s my house.']),
        ],
      },
      {
        task: 'conversation', title: 'Listen to a Conversation', timeSec: 50,
        script: 'Man: Hi, I want to buy a ticket for the basketball game on Saturday.\nWoman: Student tickets are five dollars. Do you have your student card?\nMan: Yes, here it is. Can I buy one for my brother too? He isn\'t a student.\nWoman: Sure, but his ticket is ten dollars.\nMan: That\'s fine. Two tickets, please.',
        questions: [
          q('What does the man want to buy?', ['Tickets for a basketball game', 'A new student card', 'A basketball', 'Train tickets'], 'Tickets for a basketball game'),
          q('Why is the brother\'s ticket more expensive?', ['He is not a student', 'He is older', 'He wants a better seat', 'He bought it late'], 'He is not a student'),
        ],
      },
      {
        task: 'announcement', title: 'Listen to an Announcement', timeSec: 50,
        script: 'Announcer: Good morning, students. The elevator in the Science Building is not working today. Please use the stairs. If you need help getting to the upper floors, call the front desk, and someone will help you. We hope to fix the elevator by tomorrow.',
        questions: [
          q('What is the problem?', ['An elevator is broken', 'The stairs are closed', 'The front desk is closed', 'The Science Building is closed'], 'An elevator is broken'),
          q('What should students do if they need help?', ['Call the front desk', 'Wait until tomorrow', 'Go to another building', 'Email their teacher'], 'Call the front desk'),
        ],
      },
      {
        task: 'academic-talk', title: 'Listen to an Academic Talk', timeSec: 90,
        script: 'Professor: Today let\'s talk about chocolate. Chocolate comes from the seeds of the cacao tree. These trees grow in hot, wet places near the equator, like West Africa and South America.\nThe seeds are inside a big fruit called a pod. Farmers open the pods, take out the seeds, and leave them in the sun for a few days. Then the seeds are dried and sent to factories. In the factory, the seeds are roasted and made into chocolate. Most of the world\'s cacao is grown on small family farms.',
        questions: [
          q('What is the talk mainly about?', ['How chocolate is made', 'Why chocolate is unhealthy', 'How to grow fruit at home', 'Life in South America'], 'How chocolate is made'),
          q('Where do cacao trees grow?', ['In hot, wet places', 'In cold, dry places', 'In the mountains', 'Only in factories'], 'In hot, wet places'),
          q('What do farmers do after they open the pods?', ['Leave the seeds in the sun', 'Sell the pods', 'Plant the seeds', 'Eat the fruit'], 'Leave the seeds in the sun'),
          q('Who grows most of the world\'s cacao?', ['Small family farms', 'Large factories', 'Scientists', 'Chocolate shops'], 'Small family farms'),
        ],
      },
    ],
  },
  buildSentence: [
    bs('Did you get the job at the café?', 'They told me I could start next Monday.', { chunks: ['told me', 'I could', 'start', 'next Monday'], prefix: 'They' }),
    bs('What did your classmate want to know?', 'He wanted to know if I had finished the assignment.', { chunks: ['wanted to know', 'if', 'I had', 'finished', 'the assignment'], prefix: 'He', distractor: 'did' }),
    bs('Why are you leaving so early?', 'I need to catch the last bus home.', { chunks: ['need', 'to catch', 'the last bus', 'home'], prefix: 'I' }),
    bs('Was the concert worth the price?', 'It was expensive, but the music was amazing.', { chunks: ['was expensive,', 'but', 'the music', 'was amazing'], prefix: 'It' }),
  ],
}
