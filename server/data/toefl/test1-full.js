import { q, cw, bs, FULL } from './helpers.js'

const cr = (prompt, options, answer = options[0], explain = '') => ({ prompt, ...q('', options, answer, explain) })

// Simulation Test 1, the tasks that bring it to full exam length
// (merged into test1.js by extendTest).
export const EXTRA_1 = {
  minutes: FULL.minutes,
  writingIntro: FULL.writingIntro,
  reading: {
    intro: FULL.reading.intro,
    routing: [
      cw('Complete the Words', 'Honeybees communicate the location of food through a movement known as the waggle dance. When a {{worker}} returns to the hive, {{she}} moves in a figure-eight {{pattern}} on the honeycomb. The {{direction}} of the straight part {{of}} the dance shows where {{the}} flowers are in relation {{to}} the sun, and its {{length}} indicates how far away {{they}} are. Other bees follow {{these}} signals to find the food.'),
      {
        task: 'daily-life', title: 'Read in Daily Life', timeSec: 150, passageTitle: 'Text message',
        passage: '<b>Maya (4:12 p.m.):</b> Hey! Are we still on for the study group tonight? The library study rooms are all booked, so Leo suggested meeting at his apartment instead. It\'s on Pine Street, number 18, third floor. Bring your notes from chapters 5 and 6 — he\'ll make dinner if we bring snacks. We start at 7, but come at 6:45 if you want to help set up.',
        questions: [
          q('Why has the meeting place changed?', ['The library rooms are unavailable', 'Leo cannot leave his apartment', 'The study group has become bigger', 'The library closes early tonight'], 'The library rooms are unavailable'),
          q('What does Maya ask the reader to bring?', ['Notes from two chapters', 'Dinner for the group', 'A new textbook', 'Drinks for everyone'], 'Notes from two chapters'),
          q('What is suggested about arriving at 6:45?', ['It is for people who want to help prepare', 'It is required for everyone', 'The group will start early without the others', 'Leo will not be home before then'], 'It is for people who want to help prepare'),
        ],
      },
    ],
    upper: [
      {
        task: 'daily-life', title: 'Read in Daily Life', timeSec: 120, passageTitle: 'Memo',
        passage: '<b>MEMO</b>\n<b>To:</b> Laboratory staff\n<b>Re:</b> Freezer inventory\n\nThe −80 °C freezers in Room B12 are at full capacity. Beginning March 1, any sample box without a label showing the owner\'s name and the date will be relocated to a shared overflow unit, where temperature monitoring is less frequent. Boxes in the overflow unit that remain unclaimed for 60 days will be discarded. Researchers leaving the lab must transfer their samples to a current staff member before departure.',
        questions: [
          q('What is the main purpose of the memo?', ['To announce new rules for storing samples', 'To report a broken freezer', 'To ask staff to order new freezers', 'To introduce a new member of staff'], 'To announce new rules for storing samples'),
          q('What can be inferred about samples moved to the overflow unit?', ['They may be at greater risk of damage', 'They will be thrown away immediately', 'They will be labeled by the lab manager', 'They are kept at a colder temperature'], 'They may be at greater risk of damage'),
        ],
      },
    ],
    lower: [
      {
        task: 'daily-life', title: 'Read in Daily Life', timeSec: 150, passageTitle: 'Poster',
        passage: '<b>FREE YOGA ON THE LAWN</b>\n\nEvery Tuesday and Thursday in June\n7:30–8:15 a.m., in front of the Student Center\n\nAll levels welcome. Bring your own mat or borrow one from us.\nIf it rains, the class moves to Gym 2.',
        questions: [
          q('When are the classes?', ['On two mornings a week', 'Every evening in June', 'Only on weekends', 'Every day at noon'], 'On two mornings a week'),
          q('What can students do if they do not have a mat?', ['Borrow one at the class', 'Buy one at the Student Center', 'Use a towel from Gym 2', 'Sit on the grass'], 'Borrow one at the class'),
          q('What happens if it rains?', ['The class is held indoors', 'The class is cancelled', 'The class starts later', 'The class moves to another day'], 'The class is held indoors'),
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
          cr('Where did you buy that backpack?', ['At the store next to the bank.', 'It\'s blue and black.', 'I back up my files.', 'Yes, I did.']),
          cr('Can I borrow your pen for a minute?', ['Of course, here it is.', 'It\'s a minute past ten.', 'I borrowed a book.', 'The pen is on sale.']),
          cr('How was your weekend?', ['Really nice — I went hiking.', 'It\'s on Saturday.', 'I work on weekdays.', 'Two days.']),
          cr('Is this seat taken?', ['No, go ahead.', 'I took the bus.', 'The seat is blue.', 'It takes an hour.']),
        ],
      },
      {
        task: 'conversation', title: 'Listen to a Conversation', timeSec: 50,
        script: 'Man: Hi, I lost my umbrella yesterday. Did anyone bring one here?\nWoman: We have a few. What does it look like?\nMan: It\'s black, with a wooden handle.\nWoman: Let me see... Is this it?\nMan: Yes, that\'s mine! Thank you so much.\nWoman: You\'re welcome. Please sign this form first.',
        questions: [
          q('Why does the man come to the office?', ['To find his lost umbrella', 'To buy a new umbrella', 'To report bad weather', 'To return an umbrella he found'], 'To find his lost umbrella'),
          q('What does the woman ask the man to do?', ['Sign a form', 'Come back tomorrow', 'Describe his bag', 'Pay a small fee'], 'Sign a form'),
        ],
      },
      {
        task: 'announcement', title: 'Listen to an Announcement', timeSec: 50,
        script: 'Announcer: Hello, students. Tomorrow the cafeteria will open one hour late, at eight thirty instead of seven thirty, because we are cleaning the kitchen. Coffee and muffins will be available in the lobby from seven o\'clock. Thank you.',
        questions: [
          q('Why will the cafeteria open late?', ['The kitchen is being cleaned', 'There are not enough workers', 'It is a holiday', 'The lobby is closed'], 'The kitchen is being cleaned'),
          q('What can students get in the lobby?', ['Coffee and muffins', 'A full breakfast', 'A free lunch', 'Fruit and juice'], 'Coffee and muffins'),
        ],
      },
      {
        task: 'academic-talk', title: 'Listen to an Academic Talk', timeSec: 90,
        script: 'Professor: Today let\'s talk about owls. Owls are birds that hunt mostly at night. They have very large eyes, so they can see well in the dark. Owls can also turn their heads very far — almost all the way around. This helps them look in many directions without moving their bodies.\nOwls have special feathers, too. These feathers are soft at the edges, so owls fly almost without a sound. Because of this, the small animals they hunt, like mice, usually don\'t hear them coming.',
        questions: [
          q('What is the talk mainly about?', ['How owls are able to hunt at night', 'Why mice are afraid of birds', 'How birds build nests', 'Why some birds sleep at night'], 'How owls are able to hunt at night'),
          q('Why do owls have large eyes?', ['To see well in the dark', 'To find water', 'To look bigger', 'To sleep during the day'], 'To see well in the dark'),
          q('What is special about an owl\'s head?', ['It can turn very far', 'It is very small', 'It has no feathers', 'It changes color'], 'It can turn very far'),
          q('Why do mice usually not hear owls coming?', ['Owls fly almost silently', 'Mice cannot hear well', 'Owls hunt during the day', 'Owls fly very high'], 'Owls fly almost silently'),
        ],
      },
    ],
  },
  buildSentence: [
    bs('Are you coming to the lecture tonight?', 'I can\'t, because I have to work until nine.', { chunks: ['can\'t,', 'because', 'I have', 'to work', 'until nine'], prefix: 'I' }),
    bs('What did the professor say about your essay?', 'He said that it needed more examples.', { chunks: ['said', 'that', 'it needed', 'more examples'], prefix: 'He', distractor: 'does' }),
    bs('Where can I find the lab manual?', 'You can download it from the course website.', { chunks: ['can download', 'it', 'from', 'the course website'], prefix: 'You' }),
    bs('Do you know when the bookstore opens?', 'I think it opens at half past eight.', { chunks: ['think', 'it opens', 'at', 'half past eight'], prefix: 'I' }),
  ],
}
