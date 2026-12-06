import { q } from './helpers.js'

// Listening, practice sets 7–12.

const cr = (prompt, options, answer, explain) => ({ prompt, ...q('', options, answer, explain) })

export const CHOOSE_RESPONSE_3 = [
  {
    task: 'choose-response', title: 'Choose a Response · Practice 7', timeSec: 240,
    items: [
      cr('What time does the library close tonight?', ['At midnight during exam week.', 'It\'s a very quiet library.', 'I closed the window.', 'Tonight I\'m busy.'], 'At midnight during exam week.', '«What time…?» → время.'),
      cr('I think I left my umbrella in the lecture hall.', ['Let\'s go back and check before the next class.', 'It\'s raining in the hall.', 'I left early too.', 'Umbrellas are cheap.'], 'Let\'s go back and check before the next class.', 'Проблема → предложение, как её решить.'),
      cr('Would you rather study here or at the café?', ['Here — the café gets too noisy.', 'I would study.', 'The café sells sandwiches.', 'Yes, I\'d rather.'], 'Here — the café gets too noisy.', 'Выбор из двух → один вариант + причина. «Yes» на вопрос с or не отвечают.'),
      cr('Has the shuttle already left?', ['You just missed it, but another comes in ten minutes.', 'It left me a message.', 'The shuttle is blue.', 'I already have one.'], 'You just missed it, but another comes in ten minutes.', 'Yes/No-вопрос → косвенное «да» + полезная деталь.'),
      cr('Thanks for lending me your notes.', ['No problem — I hope they help.', 'I lent them a car.', 'My notes are long.', 'Thank you too.'], 'No problem — I hope they help.', 'Благодарность → «не за что».'),
      cr('Why don\'t we split the work into four parts?', ['That sounds fair — I\'ll take the first part.', 'Because it\'s split.', 'We worked very hard.', 'I don\'t have four.'], 'That sounds fair — I\'ll take the first part.', '«Why don\'t we…?» — это предложение, а не вопрос о причине.'),
      cr('How long does it take to walk to the stadium?', ['About fifteen minutes from here.', 'It\'s a long stadium.', 'I walk every day.', 'It took a photo.'], 'About fifteen minutes from here.', '«How long…?» → продолжительность.'),
      cr('The professor said the exam might be postponed.', ['I hope so — I need more time to review.', 'The exam was posted.', 'She said it loudly.', 'I might be.'], 'I hope so — I need more time to review.', 'Новость → реакция. «posted» — созвучная ловушка.'),
    ],
  },
  {
    task: 'choose-response', title: 'Choose a Response · Practice 8', timeSec: 240,
    items: [
      cr('Is this seat taken?', ['No, go ahead and sit down.', 'I took a seat yesterday.', 'The seats are red.', 'Yes, I\'m sitting.'], 'No, go ahead and sit down.', '«Занято?» → «нет, садитесь».'),
      cr('Who\'s giving the keynote speech this year?', ['A famous astronaut, I heard.', 'The speech was too long.', 'I gave it to him.', 'Every year.'], 'A famous astronaut, I heard.', '«Who…?» → человек.'),
      cr('I can\'t get the projector to turn on.', ['Try the switch on the back.', 'I turned left.', 'The projector is new.', 'I can\'t either.'], 'Try the switch on the back.', 'Проблема → совет.'),
      cr('Didn\'t you say you were moving off campus?', ['I was, but I decided to stay one more year.', 'I said hello.', 'Campus is big.', 'Moving is expensive.'], 'I was, but I decided to stay one more year.', 'Отрицательный вопрос-уточнение → объяснение, почему планы изменились.'),
      cr('Do you know where I can buy stamps?', ['The post office in the student center sells them.', 'I bought a stamp.', 'Stamps are small.', 'I know her.'], 'The post office in the student center sells them.', 'Косвенный вопрос «где?» → место.'),
      cr('Should I bring anything to the party?', ['Maybe some snacks, if you like.', 'The party was fun.', 'I should.', 'Bring me there.'], 'Maybe some snacks, if you like.', 'Вопрос-предложение → вежливый ответ.'),
      cr('My laptop keeps freezing.', ['Have you tried restarting it?', 'It\'s freezing outside.', 'I keep it in my bag.', 'Laptops are useful.'], 'Have you tried restarting it?', 'Жалоба → совет. «freezing» (холодно) — ловушка.'),
      cr('Which section of the course are you in?', ['The Tuesday-Thursday one.', 'I\'m in the library.', 'It\'s a big section.', 'Of course.'], 'The Tuesday-Thursday one.', '«Which…?» → конкретная группа.'),
    ],
  },
  {
    task: 'choose-response', title: 'Choose a Response · Practice 9', timeSec: 240,
    items: [
      cr('How did your job interview go?', ['Better than I expected, actually.', 'I went by bus.', 'The job is in the city.', 'It goes on Monday.'], 'Better than I expected, actually.', '«How did… go?» → оценка.'),
      cr('Could you save me a seat in the front row?', ['Sure, I\'ll put my bag on it.', 'I saved some money.', 'The front row is empty.', 'I could row a boat.'], 'Sure, I\'ll put my bag on it.', 'Просьба → согласие и как это сделать.'),
      cr('I didn\'t understand the last part of the lecture.', ['Neither did I — let\'s ask during office hours.', 'The lecture was last.', 'I understood you.', 'It was in part two.'], 'Neither did I — let\'s ask during office hours.', 'Признание → согласие + план.'),
      cr('When is the deadline for the scholarship?', ['It was extended to March first.', 'It was a big scholarship.', 'I applied for it.', 'The line is very long.'], 'It was extended to March first.', '«When…?» → дата.'),
      cr('Aren\'t you going to the concert tonight?', ['I wish I could, but I have to work.', 'The concert is loud.', 'I went last night.', 'Tonight is cold.'], 'I wish I could, but I have to work.', 'Отрицательный вопрос → «нет» + причина.'),
      cr('Where did you get that backpack?', ['At the outdoor shop downtown.', 'I got it last week.', 'It\'s very heavy.', 'I\'ll get it for you.'], 'At the outdoor shop downtown.', '«Where…?» → место. «last week» отвечает на when.'),
      cr('Let me help you carry those books.', ['Thanks, they\'re heavier than they look.', 'I carried them alone.', 'The books are interesting.', 'Let me read them.'], 'Thanks, they\'re heavier than they look.', 'Предложение помощи → благодарность.'),
      cr('Is the chemistry exam open-book?', ['Only for the formulas sheet.', 'The book is open.', 'I like chemistry.', 'It opened at nine.'], 'Only for the formulas sheet.', 'Yes/No-вопрос → ответ с ограничением.'),
    ],
  },
  {
    task: 'choose-response', title: 'Choose a Response · Practice 10', timeSec: 240,
    items: [
      cr('Why is the cafeteria so crowded today?', ['There\'s a free lunch for new students.', 'I eat there every day.', 'It\'s on the first floor.', 'The food is crowded.'], 'There\'s a free lunch for new students.', '«Why…?» → причина.'),
      cr('Can I borrow your calculator for the quiz?', ['Sorry, I need it myself — ask Tom.', 'I borrowed a book.', 'The quiz was easy.', 'It calculates fast.'], 'Sorry, I need it myself — ask Tom.', 'Просьба → вежливый отказ + альтернатива.'),
      cr('I just got the internship at the museum!', ['That\'s wonderful — when do you start?', 'The museum is old.', 'I got it too late.', 'Internships are hard.'], 'That\'s wonderful — when do you start?', 'Хорошая новость → поздравление + вопрос.'),
      cr('Do you want to walk or take the bus?', ['Let\'s walk — it\'s such a nice day.', 'Yes, I want.', 'The bus is number five.', 'I walked yesterday.'], 'Let\'s walk — it\'s such a nice day.', 'Выбор из двух → один вариант + причина.'),
      cr('How often does the reading group meet?', ['Every other Thursday.', 'For two hours.', 'In room 204.', 'With ten people.'], 'Every other Thursday.', '«How often…?» → частота.'),
      cr('I\'m thinking of changing my major.', ['Have you talked to your advisor about it?', 'I changed my shirt.', 'Major cities are big.', 'Think about it later.'], 'Have you talked to your advisor about it?', 'Сомнение → полезный встречный вопрос.'),
      cr('Was the museum crowded on Sunday?', ['Not at all — we had the place to ourselves.', 'It\'s on Sunday.', 'The museum is famous.', 'Crowds are big.'], 'Not at all — we had the place to ourselves.', 'Yes/No → «нет» + деталь.'),
      cr('Whose turn is it to clean the kitchen?', ['I think it\'s Maria\'s this week.', 'The kitchen is clean.', 'Turn left.', 'It\'s my kitchen.'], 'I think it\'s Maria\'s this week.', '«Whose…?» → чья очередь.'),
    ],
  },
  {
    task: 'choose-response', title: 'Choose a Response · Practice 11', timeSec: 240,
    items: [
      cr('What did you do over the weekend?', ['I went camping with my roommates.', 'I\'ll do it next weekend.', 'The weekend was short.', 'I did it well.'], 'I went camping with my roommates.', '«What did you do…?» → действие в прошлом.'),
      cr('Would you mind closing the door?', ['Not at all.', 'Yes, it\'s closed.', 'I mind the door.', 'The door is wooden.'], 'Not at all.', '«Would you mind…?» → «Not at all» = «конечно, сделаю».'),
      cr('The registration website isn\'t working.', ['You can register in person at the office.', 'The website is new.', 'I\'m working too.', 'I registered my bike.'], 'You can register in person at the office.', 'Проблема → другой способ.'),
      cr('Are you taking the bus home for the holidays?', ['No, my parents are picking me up.', 'The holidays are long.', 'I took the bus once.', 'Home is far.'], 'No, my parents are picking me up.', 'Yes/No → «нет» + как на самом деле.'),
      cr('Why didn\'t Kevin come to the meeting?', ['He had a dentist appointment.', 'He came at noon.', 'The meeting was long.', 'Because I didn\'t.'], 'He had a dentist appointment.', '«Why…?» → причина.'),
      cr('How much is a ticket to the play?', ['Five dollars with a student ID.', 'The play is two hours.', 'I bought much.', 'It\'s a good play.'], 'Five dollars with a student ID.', '«How much…?» → цена.'),
      cr('I\'m so nervous about my presentation.', ['You\'ll be fine — you\'ve practiced a lot.', 'The presentation is nervous.', 'I presented it.', 'So am I nervous.'], 'You\'ll be fine — you\'ve practiced a lot.', 'Волнение → поддержка.'),
      cr('Have you finished the reading for tomorrow?', ['Almost — just one chapter left.', 'I read tomorrow.', 'The reading room is open.', 'I finished school.'], 'Almost — just one chapter left.', 'Yes/No → почти + деталь.'),
    ],
  },
  {
    task: 'choose-response', title: 'Choose a Response · Practice 12', timeSec: 240,
    items: [
      cr('Where can I find the lost and found?', ['It\'s at the security office near the gate.', 'I found my keys.', 'I lost it yesterday.', 'It\'s a big office.'], 'It\'s at the security office near the gate.', '«Where…?» → место.'),
      cr('Do you think it\'ll snow tomorrow?', ['The forecast says it might.', 'It snowed last year.', 'I think so, tomorrow.', 'Snow is white.'], 'The forecast says it might.', 'Вопрос-предположение → ответ со ссылкой на прогноз.'),
      cr('I\'m going to the bookstore — need anything?', ['Could you get me a notebook?', 'The bookstore is closed on Mondays.', 'I need to go.', 'Anything is fine.'], 'Could you get me a notebook?', 'Предложение помощи → просьба.'),
      cr('Who\'s in charge of the volunteer program?', ['Ms. Lopez, in the community office.', 'I volunteered last year.', 'The program is in charge.', 'It charges a fee.'], 'Ms. Lopez, in the community office.', '«Who…?» → человек.'),
      cr('Wasn\'t the lab supposed to be finished by now?', ['Yes, but the equipment arrived late.', 'The lab is supposed to.', 'I finished it now.', 'It\'s a science lab.'], 'Yes, but the equipment arrived late.', 'Удивление → объяснение задержки.'),
      cr('Let\'s meet at the main entrance at six.', ['Sounds good — see you then.', 'The entrance is main.', 'I met him at six.', 'Six is a number.'], 'Sounds good — see you then.', 'Договорённость → согласие.'),
      cr('Which professor do you recommend for statistics?', ['Dr. Chen explains things really clearly.', 'Statistics are numbers.', 'I recommend it.', 'The professor is in.'], 'Dr. Chen explains things really clearly.', '«Which…?» → конкретный выбор + причина.'),
      cr('Did you hear that the pool is closing for repairs?', ['No — for how long?', 'I heard you.', 'The pool is deep.', 'I repaired my bike.'], 'No — for how long?', 'Новость → уточняющий вопрос.'),
    ],
  },
]

export const CONVERSATIONS_3 = [
  {
    task: 'conversation', title: 'Conversation · Practice 7', timeSec: 60,
    context: 'Listen to a conversation between two students.',
    script: 'Woman: Hey, are you signing up for the trip to the national park next month?\nMan: I wanted to, but I heard it costs two hundred dollars. That\'s a lot for me right now.\nWoman: Actually, the geography department pays half for students in their courses. You\'re taking Physical Geography, aren\'t you?\nMan: I am! So it would only be a hundred?\nWoman: Right. You just need a form signed by your professor before Friday.\nMan: Great, I\'ll go to her office hours tomorrow.',
    questions: [
      q('Why was the man unsure about going on the trip?', ['He thought it was too expensive', 'He had too much homework', 'He did not like the national park', 'He was not invited'], 'He thought it was too expensive', 'Detail: «it costs two hundred dollars. That\'s a lot for me».'),
      q('What will the man probably do next?', ['Get a form signed by his professor', 'Pay two hundred dollars', 'Change his geography course', 'Ask the woman to lend him money'], 'Get a form signed by his professor', 'Next action: «I\'ll go to her office hours tomorrow».'),
    ],
  },
  {
    task: 'conversation', title: 'Conversation · Practice 8', timeSec: 60,
    context: 'Listen to a conversation between a student and a librarian.',
    genders: { Student: 'male', Librarian: 'female' },
    script: 'Student: Hi. I need an article for my history paper, but the library website says it\'s not available here.\nLibrarian: Let me check. You\'re right — we don\'t subscribe to that journal. But you can request it through interlibrary loan. Another university will send us a copy.\nStudent: How long does that take? My paper is due next Wednesday.\nLibrarian: Articles usually arrive by email within two or three days. Books take longer.\nStudent: Perfect. Could you show me how to fill out the request?\nLibrarian: Of course. Go to "Services" on the website, and…',
    questions: [
      q('What is the student\'s problem?', ['The library does not have an article he needs', 'He cannot find the library website', 'His paper is overdue', 'He lost a library book'], 'The library does not have an article he needs', 'Main problem: «it\'s not available here».'),
      q('What does the librarian say about interlibrary loan?', ['Articles usually come quickly by email', 'It only works for books', 'It takes several weeks', 'Students must pay for it'], 'Articles usually come quickly by email', 'Detail: «within two or three days» по email.'),
    ],
  },
  {
    task: 'conversation', title: 'Conversation · Practice 9', timeSec: 60,
    context: 'Listen to a conversation between two students.',
    script: 'Man: Nina, you look tired. Are you okay?\nWoman: I\'ve been up late every night this week. My new roommate watches videos until two in the morning.\nMan: Have you talked to her about it?\nWoman: Not really. I don\'t want to start an argument — we just moved in together.\nMan: You could suggest using headphones after eleven. Put it as a house rule for both of you, not a complaint about her.\nWoman: That\'s a good way to say it. I\'ll bring it up tonight.',
    questions: [
      q('Why is the woman tired?', ['Her roommate is noisy late at night', 'She is studying for exams', 'She works a night job', 'She just moved to a new city'], 'Her roommate is noisy late at night', 'Detail: «watches videos until two in the morning».'),
      q('What does the man suggest?', ['Proposing a rule that applies to both roommates', 'Moving to a different room', 'Complaining to the housing office', 'Buying earplugs'], 'Proposing a rule that applies to both roommates', 'Advice: «Put it as a house rule for both of you».'),
    ],
  },
  {
    task: 'conversation', title: 'Conversation · Practice 10', timeSec: 60,
    context: 'Listen to a conversation between a student and a professor.',
    genders: { Student: 'female', Professor: 'male' },
    script: 'Student: Professor Ellis, I\'m interested in doing research next summer. Do you know of any opportunities?\nProfessor: Actually, my lab is studying how city noise affects birdsong. I\'m looking for two assistants to record birds in local parks.\nStudent: That sounds amazing. Do I need any experience?\nProfessor: Not with birds — we\'ll train you. But you\'d need to get up very early. Birds sing most at dawn.\nStudent: That\'s fine with me. How do I apply?\nProfessor: Send me a short email explaining why you\'re interested, along with your class schedule for the spring.',
    questions: [
      q('Why does the student go to see the professor?', ['To ask about summer research opportunities', 'To discuss a grade', 'To report a problem in a park', 'To ask for help with a bird identification'], 'To ask about summer research opportunities', 'Purpose: «I\'m interested in doing research next summer».'),
      q('What does the professor say about the job?', ['It requires starting work very early in the morning', 'It requires experience with birds', 'It takes place in the professor\'s lab only', 'It is only for graduate students'], 'It requires starting work very early in the morning', 'Detail: «you\'d need to get up very early».'),
    ],
  },
  {
    task: 'conversation', title: 'Conversation · Practice 11', timeSec: 60,
    context: 'Listen to a conversation between a student and an employee at the campus gym.',
    genders: { Student: 'male', Employee: 'female' },
    script: 'Student: Hi, I\'d like to sign up for the swimming class on Tuesday evenings.\nEmployee: I\'m sorry, that class filled up this morning. There\'s still space in the Saturday morning class, though.\nStudent: Saturday mornings I work at the bookstore. Is there a waiting list for Tuesday?\nEmployee: There is. People often drop out in the first week, so you have a good chance. I just need your name and email.\nStudent: Okay, let\'s do that. And could you also tell me when the pool is open for free swimming?',
    questions: [
      q('Why can\'t the student join the Tuesday class right away?', ['It has no more space', 'It has been cancelled', 'It is only for advanced swimmers', 'It costs too much'], 'It has no more space', 'Detail: «that class filled up this morning».'),
      q('Why does the student not take the Saturday class?', ['He has to work then', 'He prefers to swim alone', 'He does not like mornings', 'It is too expensive'], 'He has to work then', 'Detail: «Saturday mornings I work at the bookstore».'),
    ],
  },
  {
    task: 'conversation', title: 'Conversation · Practice 12', timeSec: 60,
    context: 'Listen to a conversation between two students.',
    script: 'Woman: Did you finish the survey for our psychology project?\nMan: I sent it out, but only twelve people have answered so far. We need at least fifty.\nWoman: Where did you post it?\nMan: Just in our class group chat.\nWoman: That\'s probably the problem. Most of our classmates are busy with their own projects. What if we set up a table in the student center at lunchtime? People could fill it out on a tablet in two minutes.\nMan: Good idea. I\'ll ask the student union if we can borrow a table on Thursday.',
    questions: [
      q('What problem are the students discussing?', ['Too few people have answered their survey', 'Their survey questions are unclear', 'Their project is due tomorrow', 'They lost the survey results'], 'Too few people have answered their survey', 'Main idea: «only twelve… We need at least fifty».'),
      q('What does the woman suggest?', ['Asking people to complete the survey in person', 'Posting the survey in more chats', 'Making the survey shorter', 'Changing the project topic'], 'Asking people to complete the survey in person', 'Suggestion: стол в студенческом центре, анкета на планшете.'),
    ],
  },
]

export const ANNOUNCEMENTS_3 = [
  {
    task: 'announcement', title: 'Announcement · Practice 7', timeSec: 60,
    context: 'Listen to an announcement in a library.',
    script: 'Librarian: Good evening. The library will close in thirty minutes, at eleven p.m. Please start packing up and return any books you don\'t plan to borrow to the carts on each floor. Remember that during final exam week, which starts on Monday, the library will be open twenty-four hours a day. Group study rooms can be booked online for a maximum of three hours at a time. Thank you, and good luck with your studies.',
    questions: [
      q('What are students asked to do now?', ['Prepare to leave and return unused books', 'Book a study room online', 'Move to another floor', 'Check out books before Monday'], 'Prepare to leave and return unused books', '«start packing up and return any books… to the carts».'),
      q('What will change during final exam week?', ['The library will never close', 'Study rooms can be used all day', 'Books cannot be borrowed', 'The library will close earlier'], 'The library will never close', '«open twenty-four hours a day».'),
    ],
  },
  {
    task: 'announcement', title: 'Announcement · Practice 8', timeSec: 60,
    context: 'Listen to an announcement in a class.',
    genders: { Professor: 'male' },
    script: 'Professor: One quick note about your final papers. Several of you have asked whether you can write about a topic we didn\'t cover in class. The answer is yes — but you need my approval first. Send me a one-paragraph proposal by email no later than next Monday. If I don\'t approve it, you\'ll still have plenty of time to choose one of the topics on the list. And please, don\'t just send a title. I need to see what question you\'re trying to answer.',
    questions: [
      q('What is the announcement mainly about?', ['Choosing a topic for the final paper', 'The date of the final exam', 'How to cite sources correctly', 'A change in the class schedule'], 'Choosing a topic for the final paper', 'Main idea.'),
      q('What must students include in their proposal?', ['The question their paper will try to answer', 'Only a title', 'A list of sources', 'A full first draft'], 'The question their paper will try to answer', '«I need to see what question you\'re trying to answer».'),
    ],
  },
  {
    task: 'announcement', title: 'Announcement · Practice 9', timeSec: 60,
    context: 'Listen to an announcement in a dormitory.',
    script: 'Resident advisor: Hi everyone, quick announcement. The fire department will do its yearly inspection of our building this Wednesday between ten a.m. and noon. Inspectors will enter every room, so please make sure nothing is blocking your door or window. Candles, electric heaters, and extension cords plugged into other extension cords are not allowed — if you have any, take them out before Wednesday. If you won\'t be home, that\'s fine; a staff member will let the inspectors in.',
    questions: [
      q('Why is the resident advisor making the announcement?', ['To prepare residents for a safety inspection', 'To announce a fire drill', 'To explain a new heating system', 'To ask residents to stay home on Wednesday'], 'To prepare residents for a safety inspection', 'Purpose.'),
      q('What does the resident advisor say about residents who are out on Wednesday?', ['A staff member will open their rooms', 'They must reschedule the inspection', 'They will receive a fine', 'They must leave their keys at the desk'], 'A staff member will open their rooms', '«a staff member will let the inspectors in».'),
    ],
  },
  {
    task: 'announcement', title: 'Announcement · Practice 10', timeSec: 60,
    context: 'Listen to an announcement at the beginning of a class.',
    genders: { Professor: 'female' },
    script: 'Professor: Before we start, I have good news. Our guest speaker next week will be Dr. Amara Okafor, who designed the water system for a city of two million people. Because we expect a big audience, the talk will be in the main auditorium instead of our usual room. It\'s open to the public, so feel free to bring friends. And I\'d like each of you to prepare one question for her — I\'ll collect them at the start of the session.',
    questions: [
      q('What change does the professor announce?', ['Next week\'s class will meet in a larger room', 'The guest speaker has cancelled', 'Class will start later next week', 'The course will have a new professor'], 'Next week\'s class will meet in a larger room', '«in the main auditorium instead of our usual room».'),
      q('What are students asked to do?', ['Prepare a question for the speaker', 'Write a report on the talk', 'Bring at least one friend', 'Read a book by the speaker'], 'Prepare a question for the speaker', '«prepare one question for her».'),
    ],
  },
  {
    task: 'announcement', title: 'Announcement · Practice 11', timeSec: 60,
    context: 'Listen to an announcement at a campus event.',
    script: 'Announcer: Welcome to the spring sports day! Just a few reminders. Water stations are located next to the track and at the tennis courts — please drink regularly, because it\'s going to be hot this afternoon. If you\'ve signed up for the relay race, go to the registration tent by one-thirty to collect your team shirt. And the closing ceremony, with prizes for the winning teams, will be at five o\'clock in front of the main stand. Have fun!',
    questions: [
      q('Why does the announcer tell people to drink regularly?', ['The weather will be hot', 'There is a drinking competition', 'The water stations will close early', 'The relay race is very long'], 'The weather will be hot', '«because it\'s going to be hot this afternoon».'),
      q('What should relay runners do by one-thirty?', ['Pick up their team shirts', 'Go to the main stand', 'Sign up for the race', 'Collect their prizes'], 'Pick up their team shirts', '«go to the registration tent… to collect your team shirt».'),
    ],
  },
  {
    task: 'announcement', title: 'Announcement · Practice 12', timeSec: 60,
    context: 'Listen to an announcement on the campus radio.',
    script: 'Radio host: This is campus radio with a transport update. Because of construction on Oak Street, bus line twelve will not stop at the Science Building for the next two weeks. Instead, the nearest stop will be on Hill Road, about a five-minute walk away. The bike-sharing station by the Science Building will stay open, and for these two weeks, the first thirty minutes of every ride will be free for students. We\'ll let you know as soon as the work is finished.',
    questions: [
      q('What problem does the announcement describe?', ['A bus will not stop at one of its usual stops', 'The bike-sharing station is closing', 'Bus line twelve has been cancelled', 'The Science Building is closed'], 'A bus will not stop at one of its usual stops', '«bus line twelve will not stop at the Science Building».'),
      q('What is offered to students during the construction?', ['Free short bike rides', 'Free bus tickets', 'A new shuttle service', 'Parking near the Science Building'], 'Free short bike rides', '«the first thirty minutes of every ride will be free».'),
    ],
  },
]

export const ACADEMIC_TALKS_3 = [
  {
    task: 'academic-talk', title: 'Academic Talk · Practice 7', timeSec: 100,
    context: 'Listen to part of a talk in an astronomy class.', genders: { Professor: 'female' },
    script: 'Professor: How do astronomers find planets around other stars? These planets are far too small and dim to photograph directly in most cases. So instead, we watch the star. The most successful method is called the transit method. When a planet passes in front of its star, as seen from Earth, it blocks a tiny bit of the star\'s light — often less than one percent.\nIf we see the star dim by the same amount at regular intervals, that\'s strong evidence of a planet. The time between dips tells us how long the planet takes to orbit, and the amount of dimming tells us how big the planet is compared with the star.\nThere is one limitation, though. We only see a transit if the planet\'s orbit is lined up almost exactly with our line of sight. So for every planet we detect this way, there are many others we simply can\'t see.',
    questions: [
      q('What is the talk mainly about?', ['A method for detecting planets around distant stars', 'How to photograph distant planets', 'Why stars change color', 'The history of the telescope'], 'A method for detecting planets around distant stars', 'Main idea: transit method.'),
      q('According to the professor, what happens during a transit?', ['A planet blocks a small amount of a star\'s light', 'A star becomes much brighter', 'A planet reflects light toward Earth', 'Two stars pass in front of each other'], 'A planet blocks a small amount of a star\'s light', 'Detail.'),
      q('What can astronomers learn from the amount of dimming?', ['The size of the planet compared with the star', 'The temperature of the planet', 'The distance to the star', 'The length of the planet\'s day'], 'The size of the planet compared with the star', 'Detail: «the amount of dimming tells us how big the planet is».'),
      q('What limitation of the method does the professor mention?', ['It works only when the orbit lines up with our view', 'It requires very expensive cameras', 'It cannot detect large planets', 'It works only for nearby stars'], 'It works only when the orbit lines up with our view', 'Detail: «only if the planet\'s orbit is lined up… with our line of sight».'),
    ],
  },
  {
    task: 'academic-talk', title: 'Academic Talk · Practice 8', timeSec: 100,
    context: 'Listen to part of a talk in an engineering class.', genders: { Professor: 'male' },
    script: 'Professor: Many Roman buildings, like the Pantheon in Rome, are still standing after nearly two thousand years. Modern concrete, by comparison, often starts cracking within decades. Why did Roman concrete last so long?\nFor a long time, researchers thought the Romans simply used better ingredients, such as volcanic ash. That\'s part of the answer. But a recent study looked at the small white lumps of lime found throughout Roman concrete. People used to think these lumps were a sign of careless mixing.\nIt turns out they may be the secret. When a crack forms and water gets in, the water reacts with the lime and forms new mineral crystals that fill the crack. In other words, the concrete can repair itself. Engineers are now trying to copy this idea to make modern concrete that lasts longer.',
    questions: [
      q('What is the talk mainly about?', ['Why ancient Roman concrete has lasted so long', 'How the Pantheon was designed', 'The dangers of volcanic ash', 'Why modern buildings are taller'], 'Why ancient Roman concrete has lasted so long', 'Main idea.'),
      q('What did people previously believe about the white lumps of lime?', ['They showed the concrete was mixed carelessly', 'They made the concrete stronger', 'They were added for decoration', 'They came from modern repairs'], 'They showed the concrete was mixed carelessly', 'Detail: «a sign of careless mixing».'),
      q('According to the professor, what happens when water enters a crack?', ['It reacts with lime and forms crystals that fill the crack', 'It makes the crack larger', 'It washes the lime away', 'It freezes and breaks the concrete'], 'It reacts with lime and forms crystals that fill the crack', 'Detail: самовосстановление.'),
      q('Why does the professor mention modern engineers?', ['To show that the discovery may have practical uses today', 'To criticize modern building methods', 'To explain how the study was paid for', 'To compare Roman and modern salaries'], 'To show that the discovery may have practical uses today', 'Purpose: инженеры копируют идею.'),
    ],
  },
  {
    task: 'academic-talk', title: 'Academic Talk · Practice 9', timeSec: 100,
    context: 'Listen to part of a talk in a psychology class.', genders: { Professor: 'female' },
    script: 'Professor: Let\'s look at one of the most reliable findings in the psychology of learning: the spacing effect. Imagine two students who each study a list of words for one hour. The first studies for the whole hour the night before the test. The second studies for fifteen minutes on four different days. On the test, both may do about equally well. But a month later, the second student remembers far more.\nWhy? One explanation is that when we come back to material after a break, we have partly forgotten it, and the effort of remembering it again makes the memory stronger.\nThe interesting thing is that most students feel that cramming works better. When you review the same material again and again in one session, it feels familiar, and that familiarity feels like learning. Unfortunately, it\'s often an illusion.',
    questions: [
      q('What is the main topic of the talk?', ['The advantage of spreading study over time', 'Why tests should be given every day', 'How to memorize long word lists', 'The causes of test anxiety'], 'The advantage of spreading study over time', 'Main idea: spacing effect.'),
      q('Why does the professor describe two students?', ['To illustrate the difference between two ways of studying', 'To show that one student is more intelligent', 'To explain how tests are graded', 'To describe a famous experiment in detail'], 'To illustrate the difference between two ways of studying', 'Purpose of example.'),
      q('According to the professor, why does spaced study strengthen memory?', ['The effort of recalling partly forgotten material helps', 'Short sessions are less tiring', 'Students sleep more between sessions', 'The material becomes more familiar'], 'The effort of recalling partly forgotten material helps', 'Detail: «the effort of remembering it again makes the memory stronger».'),
      q('What does the professor imply about cramming?', ['It feels effective but often is not', 'It is the best way to study for a test', 'Most students avoid it', 'It works well for long-term memory'], 'It feels effective but often is not', 'Inference: «that familiarity feels like learning… it\'s often an illusion».'),
    ],
  },
  {
    task: 'academic-talk', title: 'Academic Talk · Practice 10', timeSec: 100,
    context: 'Listen to part of a talk in an anthropology class.', genders: { Professor: 'male' },
    script: 'Professor: Centuries before European sailors crossed the Pacific, Polynesian navigators were traveling thousands of kilometers between tiny islands — without compasses or maps. How did they do it?\nFirst, they used the stars. Navigators memorized the points on the horizon where dozens of stars rose and set, which gave them a kind of compass in the sky. During the day, they read the ocean swells — long, regular waves created by distant winds. An experienced navigator could feel changes in the swell through the movement of the canoe.\nThey also watched for signs that land was near. Certain seabirds fly out to sea in the morning to fish and return to land in the evening, so following them at dusk could lead a canoe to an island still below the horizon. This knowledge was passed down orally, from master navigators to their students, over many years of training.',
    questions: [
      q('What is the talk mainly about?', ['How Polynesian navigators found their way across the ocean', 'Why Europeans explored the Pacific', 'How canoes were built in Polynesia', 'The behavior of seabirds'], 'How Polynesian navigators found their way across the ocean', 'Main idea.'),
      q('According to the professor, how did navigators use the stars?', ['They memorized where stars rose and set on the horizon', 'They drew maps of the night sky', 'They followed the brightest star only', 'They used stars to predict the weather'], 'They memorized where stars rose and set on the horizon', 'Detail.'),
      q('Why does the professor mention seabirds?', ['Their movements could show the direction of land', 'They were used to carry messages', 'They were an important food source', 'They warned sailors of storms'], 'Their movements could show the direction of land', 'Detail: птицы вечером возвращаются на сушу.'),
      q('How was navigation knowledge passed on?', ['By teaching it in person over many years', 'Through written books', 'By carving maps in wood', 'It was not passed on'], 'By teaching it in person over many years', 'Detail: «passed down orally… over many years of training».'),
    ],
  },
  {
    task: 'academic-talk', title: 'Academic Talk · Practice 11', timeSec: 100,
    context: 'Listen to part of a talk in a music class.', genders: { Professor: 'female' },
    script: 'Professor: Today most orchestras tune to a note called A, set at 440 vibrations per second. But this standard is surprisingly recent. In the eighteenth and nineteenth centuries, the pitch of A varied from city to city — and even from one church organ to another. A piece played in one town could sound noticeably higher or lower in the next.\nDuring the nineteenth century, pitch gradually crept upward. Orchestras found that tuning higher made their instruments sound brighter and more brilliant. Singers, however, complained, because the high notes became harder and harder to reach.\nAfter long debates, an international conference in 1939 recommended 440 as the standard. Even today, though, some orchestras tune slightly higher, and groups that play older music on historical instruments often tune lower, to match the sound the composers would have known.',
    questions: [
      q('What is the main topic of the talk?', ['How a standard pitch for tuning developed', 'How to tune a violin', 'Why singers prefer high notes', 'The history of church organs'], 'How a standard pitch for tuning developed', 'Main idea.'),
      q('According to the professor, why did pitch rise in the nineteenth century?', ['Higher tuning made instruments sound brighter', 'Singers asked for it', 'New instruments could not play low notes', 'An international conference required it'], 'Higher tuning made instruments sound brighter', 'Detail.'),
      q('Why did singers complain?', ['High notes became more difficult to sing', 'They had to learn new songs', 'Orchestras played too loudly', 'Concerts became longer'], 'High notes became more difficult to sing', 'Detail.'),
      q('Why do some groups tune lower today?', ['To sound like the music of the composers\' own time', 'Because their instruments are broken', 'To make high notes brighter', 'Because the 1939 standard requires it'], 'To sound like the music of the composers\' own time', 'Detail: исторические инструменты и звук эпохи.'),
    ],
  },
  {
    task: 'academic-talk', title: 'Academic Talk · Practice 12', timeSec: 100,
    context: 'Listen to part of a talk in a biology class.', genders: { Professor: 'male' },
    script: 'Professor: Tardigrades, sometimes called "water bears," are tiny animals, usually less than one millimeter long. They live almost everywhere — in moss, in soil, in the deep sea. And they are famous for surviving conditions that would kill almost anything else.\nTheir secret is a state called cryptobiosis. When their environment dries out, a tardigrade pulls in its legs, loses almost all the water in its body, and curls into a small ball called a tun. In this state, its metabolism slows to less than a hundredth of a percent of normal. It can stay like this for years.\nResearchers have found special proteins that form a glass-like material inside the cells, protecting them while they are dry. When water returns, the tardigrade rehydrates and becomes active again within hours. Scientists hope these proteins might one day help preserve medicines that normally need to be kept cold.',
    questions: [
      q('What is the talk mainly about?', ['How tardigrades survive extreme conditions', 'Where tardigrades can be found', 'How tardigrades find food', 'Why tardigrades are called water bears'], 'How tardigrades survive extreme conditions', 'Main idea.'),
      q('What happens to a tardigrade when its environment dries out?', ['It loses most of its body water and curls into a ball', 'It moves quickly to find water', 'It grows a hard shell', 'It lays eggs and dies'], 'It loses most of its body water and curls into a ball', 'Detail: tun.'),
      q('What role do the special proteins play?', ['They protect the cells while the animal is dry', 'They help the animal swim', 'They speed up its metabolism', 'They help it digest moss'], 'They protect the cells while the animal is dry', 'Detail: glass-like material.'),
      q('Why does the professor mention medicines?', ['To describe a possible practical use of the research', 'To warn that tardigrades can cause disease', 'To explain how tardigrades are studied', 'To compare tardigrades with bacteria'], 'To describe a possible practical use of the research', 'Purpose: применение открытия.'),
    ],
  },
]
