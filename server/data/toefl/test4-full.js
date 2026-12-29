import { q, cw, bs, FULL } from './helpers.js'

const cr = (prompt, options, answer = options[0], explain = '') => ({ prompt, ...q('', options, answer, explain) })

// Simulation Test 4, the tasks that bring it to full exam length
// (merged into test4.js by extendTest).
export const EXTRA_4 = {
  minutes: FULL.minutes,
  writingIntro: FULL.writingIntro,
  reading: {
    intro: FULL.reading.intro,
    routing: [
      cw('Complete the Words', 'Deserts are not always hot. A desert is defined by how little rain it receives, not {{by}} its temperature. Antarctica, for example, {{is}} the largest desert on Earth, even {{though}} it is covered in ice. It {{receives}} very little snow each year, {{and}} the air is extremely dry. {{Because}} of this, scientists group it {{with}} places like the Sahara, where {{rain}} is also rare. In both {{places}}, plants and animals must adapt {{to}} survive.'),
      {
        task: 'daily-life', title: 'Read in Daily Life', timeSec: 150, passageTitle: 'Group chat',
        passage: '<b>Priya:</b> Reminder — our presentation is on Wednesday at 10!\n<b>Tom:</b> I finished the slides on the survey results. Can someone check the charts? The colors look strange on my screen.\n<b>Priya:</b> I\'ll look tonight. Ahmed, are you still doing the introduction?\n<b>Ahmed:</b> Yes, but I\'m sick today. I\'ll send it tomorrow morning. If I can\'t come on Wednesday, can one of you read my part?\n<b>Tom:</b> No problem. Get well soon!',
        questions: [
          q('What does Tom ask the group to do?', ['Check the charts in his slides', 'Finish the survey', 'Choose new colors for the slides', 'Write the introduction'], 'Check the charts in his slides'),
          q('Why might Ahmed miss the presentation?', ['He is ill', 'He has another class', 'He forgot the date', 'He is traveling'], 'He is ill'),
          q('What does Tom agree to do?', ['Present Ahmed\'s part if necessary', 'Write the introduction tonight', 'Change the presentation date', 'Take Ahmed to the doctor'], 'Present Ahmed\'s part if necessary'),
        ],
      },
    ],
    upper: [
      {
        task: 'daily-life', title: 'Read in Daily Life', timeSec: 120, passageTitle: 'Policy update',
        passage: '<b>UPDATE TO THE LAPTOP LOAN POLICY</b>\n\nEffective immediately, laptops borrowed from the IT Help Desk may be kept for up to seven days, rather than the previous three. However, renewals will no longer be permitted, and late returns will result in a two-week suspension of borrowing privileges instead of a fine. The change reflects feedback that short loan periods were impractical for project work, while fines did little to encourage timely returns.',
        questions: [
          q('Why was the policy changed?', ['Students needed laptops for longer, and fines were ineffective', 'Too many laptops were damaged', 'The Help Desk bought more laptops', 'Students asked for lower fines'], 'Students needed laptops for longer, and fines were ineffective'),
          q('What happens now if a student returns a laptop late?', ['The student cannot borrow for two weeks', 'The student pays a fine', 'The loan is renewed automatically', 'The student loses the laptop deposit'], 'The student cannot borrow for two weeks'),
        ],
      },
    ],
    lower: [
      {
        task: 'daily-life', title: 'Read in Daily Life', timeSec: 150, passageTitle: 'Text message',
        passage: '<b>Mom (11:05 a.m.):</b> Hi! Your package arrived today. It\'s a big box from the bookstore. Do you want me to send it to you or keep it until you come home on Friday? Sending it costs $12. Call me after your class!',
        questions: [
          q('What arrived today?', ['A box from the bookstore', 'A letter from school', 'A new phone', 'A train ticket'], 'A box from the bookstore'),
          q('When is the student coming home?', ['On Friday', 'Today', 'Tomorrow morning', 'Next month'], 'On Friday'),
          q('What does Mom want the student to do?', ['Call her after class', 'Pay $12 now', 'Go to the bookstore', 'Send her a package'], 'Call her after class'),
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
          cr('Where is the bathroom?', ['At the end of the hall.', 'It\'s very clean.', 'I took a bath.', 'In five minutes.']),
          cr('Would you like tea or coffee?', ['Tea, please.', 'Yes, I would.', 'It\'s hot.', 'In the kitchen.']),
          cr('How much is this notebook?', ['Three dollars.', 'Two notebooks.', 'It has many pages.', 'Yes, very much.']),
          cr('Are you ready to go?', ['Almost — give me two minutes.', 'I read a book.', 'It\'s ready.', 'Go to the left.']),
        ],
      },
      {
        task: 'conversation', title: 'Listen to a Conversation', timeSec: 50,
        script: 'Woman: Hi, my bike has a flat tire. Can you fix it today?\nMan: Sure. It takes about thirty minutes, and it costs eight dollars.\nWoman: Great. Can I leave it here and come back later?\nMan: Of course. We close at six.\nWoman: Thanks. I\'ll be back at five.',
        questions: [
          q('What is wrong with the woman\'s bike?', ['It has a flat tire', 'The brakes are broken', 'It is too small', 'The chain is missing'], 'It has a flat tire'),
          q('When will the woman come back?', ['At five o\'clock', 'At six o\'clock', 'In thirty minutes', 'Tomorrow'], 'At five o\'clock'),
        ],
      },
      {
        task: 'announcement', title: 'Listen to an Announcement', timeSec: 50,
        script: 'Announcer: Hello, passengers. The train to Riverside is ten minutes late today. It will leave from platform three, not platform one. We are sorry for the delay.',
        questions: [
          q('What is the problem with the train?', ['It is late', 'It is full', 'It is cancelled', 'It is too slow'], 'It is late'),
          q('Where will the train leave from?', ['Platform three', 'Platform one', 'Platform ten', 'The bus station'], 'Platform three'),
        ],
      },
      {
        task: 'academic-talk', title: 'Listen to an Academic Talk', timeSec: 90,
        script: 'Professor: Today let\'s talk about elephants. Elephants are the largest animals that live on land. They eat plants — grass, leaves, and fruit — and they eat for up to sixteen hours a day!\nElephants live in family groups. The leader of the group is usually the oldest female. She remembers where to find food and water, even after many years. Elephants also use their long trunks for many things: to drink, to pick up food, and to say hello to each other.',
        questions: [
          q('What is the talk mainly about?', ['How elephants live', 'Why elephants are in danger', 'How to feed animals in a zoo', 'Where elephants sleep'], 'How elephants live'),
          q('What do elephants eat?', ['Plants', 'Small animals', 'Fish', 'Insects'], 'Plants'),
          q('Who usually leads an elephant family?', ['The oldest female', 'The biggest male', 'The youngest elephant', 'Two brothers'], 'The oldest female'),
          q('Which use of the trunk does the professor NOT mention?', ['Building homes', 'Drinking', 'Picking up food', 'Greeting each other'], 'Building homes'),
        ],
      },
    ],
  },
  buildSentence: [
    bs('Where did you study before you came here?', 'I studied at a small college in Texas.', { chunks: ['studied', 'at', 'a small college', 'in Texas'], prefix: 'I' }),
    bs('What did the teaching assistant explain?', 'He explained how we should format the references.', { chunks: ['explained', 'how', 'we should', 'format', 'the references'], prefix: 'He', distractor: 'do' }),
    bs('Why didn\'t you come to the party?', 'I was too tired after the long trip.', { chunks: ['was', 'too tired', 'after', 'the long trip'], prefix: 'I' }),
    bs('Should I take the bus or walk?', 'The bus is faster, but walking is cheaper.', { chunks: ['bus', 'is faster,', 'but', 'walking', 'is cheaper'], prefix: 'The' }),
  ],
}
