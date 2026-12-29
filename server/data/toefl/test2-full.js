import { q, cw, bs, FULL } from './helpers.js'

const cr = (prompt, options, answer = options[0], explain = '') => ({ prompt, ...q('', options, answer, explain) })

// Simulation Test 2, the tasks that bring it to full exam length
// (merged into test2.js by extendTest).
export const EXTRA_2 = {
  minutes: FULL.minutes,
  writingIntro: FULL.writingIntro,
  reading: {
    intro: FULL.reading.intro,
    routing: [
      cw('Complete the Words', 'Glaciers are large masses of ice that move slowly across the land. They {{form}} in places where more snow {{falls}} in winter than melts {{in}} summer. Over many years, {{the}} snow is pressed into thick {{layers}} of ice. As a glacier {{moves}}, it carries rocks and soil {{with}} it, cutting deep valleys {{into}} the landscape. Many lakes {{and}} valleys we see today {{were}} shaped by glaciers long ago.'),
      {
        task: 'daily-life', title: 'Read in Daily Life', timeSec: 150, passageTitle: 'Email',
        passage: '<b>From:</b> Housing Office\n<b>Subject:</b> Room change requests\n\nDear residents,\n\nRoom change requests for the spring semester can be submitted online from November 15 to November 30. Requests are handled in the order they are received, and we cannot guarantee that every request will be approved.\n\nIf your request is approved, you will have three days to move. Please note that a $40 cleaning fee will be charged to students who leave their old room in poor condition.\n\nThe Housing Office',
        questions: [
          q('What is the main purpose of the email?', ['To explain how to ask for a different room', 'To announce higher housing prices', 'To remind students to clean their rooms', 'To introduce new residence halls'], 'To explain how to ask for a different room'),
          q('What is true about the requests?', ['Earlier requests are considered first', 'All of them will be approved', 'They must be made in person', 'They can be sent at any time'], 'Earlier requests are considered first'),
          q('When might a student have to pay $40?', ['If the old room is left dirty', 'If the request is submitted late', 'If the student moves in three days', 'If the request is not approved'], 'If the old room is left dirty'),
        ],
      },
    ],
    upper: [
      {
        task: 'daily-life', title: 'Read in Daily Life', timeSec: 120, passageTitle: 'Online review',
        passage: '<b>★★★☆☆ "Great equipment, frustrating booking"</b>\n\nThe new recording studio in the Media Building is genuinely impressive — soundproofed rooms, professional microphones, and staff who clearly know what they\'re doing. My complaint is the reservation system. Slots open exactly two weeks in advance at midnight, and the popular evening times disappear within minutes. Unless you\'re willing to stay up, you\'re left with mid-morning sessions that clash with most lecture schedules.',
        questions: [
          q('What is the reviewer\'s main criticism?', ['Convenient time slots are hard to reserve', 'The equipment is outdated', 'The staff are not helpful', 'The rooms are too noisy'], 'Convenient time slots are hard to reserve'),
          q('What does the reviewer imply about mid-morning sessions?', ['They are inconvenient for many students', 'They are the most popular times', 'They are cheaper than evening sessions', 'They must be booked a month ahead'], 'They are inconvenient for many students'),
        ],
      },
    ],
    lower: [
      {
        task: 'daily-life', title: 'Read in Daily Life', timeSec: 150, passageTitle: 'Notice',
        passage: '<b>LOST AND FOUND</b>\n\nDid you lose something in the library?\nAsk at the front desk on the first floor.\n\nWe keep lost items for 30 days.\nPhones and wallets are kept in a locked box — please bring your student ID to collect them.',
        questions: [
          q('Where should students ask about lost items?', ['At the front desk', 'At the student center', 'On the second floor', 'At the security office'], 'At the front desk'),
          q('How long are lost items kept?', ['For one month', 'For one week', 'For one year', 'For one day'], 'For one month'),
          q('What must students bring to collect a lost phone?', ['Their student ID', 'A photo of the phone', 'A receipt', 'A library book'], 'Their student ID'),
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
          cr('What time is the movie tonight?', ['It starts at eight.', 'It\'s a funny movie.', 'I watched it at home.', 'Tonight is cold.']),
          cr('Do you want some water?', ['Yes, please. I\'m very thirsty.', 'The water is blue.', 'I want to swim.', 'It\'s near the river.']),
          cr('Who is your new roommate?', ['A student from Brazil.', 'The room is new.', 'At the dormitory.', 'I need a new key.'], 'A student from Brazil.'),
          cr('Can you help me carry these books?', ['Sure, give me some.', 'Books are expensive.', 'I carry a bag.', 'They\'re in the library.']),
        ],
      },
      {
        task: 'conversation', title: 'Listen to a Conversation', timeSec: 50,
        script: 'Woman: Hi, I\'d like to open a library account.\nMan: Sure. Are you a student here?\nWoman: Yes, I started this week.\nMan: Great. I just need your student card. You can borrow up to ten books at a time.\nWoman: How long can I keep them?\nMan: Three weeks. You can also renew them online.',
        questions: [
          q('What does the woman want to do?', ['Open a library account', 'Buy some books', 'Find a job in the library', 'Return a book'], 'Open a library account'),
          q('How long can students keep books?', ['Three weeks', 'One week', 'Ten days', 'One month'], 'Three weeks'),
        ],
      },
      {
        task: 'announcement', title: 'Listen to an Announcement', timeSec: 50,
        script: 'Announcer: Good afternoon. The music club is having a free concert this Friday at six p.m. in the main hall. Students from the club will play guitar, piano, and violin. Everyone is welcome, and you can bring your friends and family.',
        questions: [
          q('What is the announcement about?', ['A free concert', 'Music lessons', 'A new club room', 'Selling instruments'], 'A free concert'),
          q('Who can come to the event?', ['Anyone', 'Only club members', 'Only music teachers', 'Only first-year students'], 'Anyone'),
        ],
      },
      {
        task: 'academic-talk', title: 'Listen to an Academic Talk', timeSec: 90,
        script: 'Professor: Today we are going to talk about volcanoes under the sea. Most volcanoes on Earth are not on land. They are deep under the ocean. When these volcanoes erupt, hot lava meets cold sea water and quickly becomes hard rock.\nSometimes, after many eruptions, the rock grows so tall that it comes out of the water. This is how some islands are made. The Hawaiian Islands, for example, were made by volcanoes. New islands are still forming there today.',
        questions: [
          q('What is the talk mainly about?', ['Volcanoes under the ocean', 'How to swim in the sea', 'Why sea water is cold', 'The history of Hawaii'], 'Volcanoes under the ocean'),
          q('Where are most volcanoes on Earth?', ['Under the ocean', 'On high mountains', 'In deserts', 'Near big cities'], 'Under the ocean'),
          q('What happens when lava meets sea water?', ['It becomes hard rock', 'It turns into sand', 'It makes the water warm forever', 'It disappears'], 'It becomes hard rock'),
          q('Why does the professor mention the Hawaiian Islands?', ['They were made by volcanoes', 'They have no volcanoes', 'They are very old', 'They are under the sea'], 'They were made by volcanoes'),
        ],
      },
    ],
  },
  buildSentence: [
    bs('Can you recommend a good place to eat near campus?', 'There is a small Italian restaurant on Main Street.', { chunks: ['is', 'a small', 'Italian restaurant', 'on', 'Main Street'], prefix: 'There' }),
    bs('What did your manager ask you to do?', 'She asked me to update the schedule for next week.', { chunks: ['asked me', 'to update', 'the schedule', 'for', 'next week'], prefix: 'She', distractor: 'updating' }),
    bs('Why did you change your topic?', 'I could not find enough sources on the first one.', { chunks: ['could not', 'find', 'enough sources', 'on', 'the first one'], prefix: 'I' }),
    bs('Is the museum open on Mondays?', 'It is closed on Mondays, but it opens late on Fridays.', { chunks: ['is closed', 'on Mondays,', 'but', 'it opens', 'late', 'on Fridays'], prefix: 'It' }),
  ],
}
