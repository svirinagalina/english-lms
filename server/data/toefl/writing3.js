import { bs } from './helpers.js'

// Writing, practice sets 7–12.

export const BUILD_SENTENCE_3 = [
  {
    task: 'build-sentence', title: 'Build a Sentence · Practice 7', timeSec: 360,
    items: [
      bs('Why are you carrying an umbrella?', 'The forecast said it would rain this afternoon.', { chunks: ['forecast', 'said', 'it would', 'rain', 'this afternoon'], prefix: 'The', explain: 'Согласование времён: said → would.' }),
      bs('Where did you put my keys?', 'I left them on the table next to the door.', { chunks: ['left them', 'on the table', 'next to', 'the door'], prefix: 'I' }),
      bs('What did the librarian ask you?', 'She asked whether I had a library card.', { chunks: ['asked', 'whether', 'I had', 'a library card'], prefix: 'She', distractor: 'did I have', explain: 'Косвенный вопрос: whether I had — прямой порядок слов, без did.' }),
      bs('How was your first week at the new job?', 'It was busy, but my coworkers were very friendly.', { chunks: ['was busy,', 'but', 'my coworkers', 'were', 'very friendly'], prefix: 'It' }),
      bs('Are you coming to the study session tonight?', 'I can\'t, because I have to work until nine.', { chunks: ['can\'t,', 'because', 'I have to', 'work', 'until nine'], prefix: 'I' }),
      bs('Did you enjoy the concert?', 'Yes, it was one of the best I have ever seen.', { chunks: ['it was', 'one of', 'the best', 'I have', 'ever seen'], prefix: 'Yes,', explain: 'one of the best + Present Perfect с ever.' }),
      bs('Why is Lisa so happy today?', 'She found out that she passed her driving test.', { chunks: ['found out', 'that', 'she passed', 'her driving test'], prefix: 'She' }),
      bs('Can you help me move on Saturday?', 'I would be glad to help if I finish work early.', { chunks: ['would be', 'glad', 'to help', 'if I', 'finish work early'], prefix: 'I', distractor: 'will finish', explain: 'После if в значении условия — Present Simple, не will.' }),
      bs('What is the new professor like?', 'She is strict, but her lectures are really interesting.', { chunks: ['is strict,', 'but', 'her lectures', 'are', 'really interesting'], prefix: 'She' }),
      bs('Have you decided where to go on vacation?', 'We are thinking about visiting the mountains.', { chunks: ['are', 'thinking about', 'visiting', 'the mountains'], prefix: 'We', explain: 'think about + -ing.' }),
    ],
  },
  {
    task: 'build-sentence', title: 'Build a Sentence · Practice 8', timeSec: 360,
    items: [
      bs('Why did you choose this university?', 'It has one of the best biology programs in the country.', { chunks: ['has', 'one of', 'the best', 'biology programs', 'in the country'], prefix: 'It' }),
      bs('Do you know when the next train leaves?', 'I think it leaves at a quarter past six.', { chunks: ['think', 'it leaves', 'at', 'a quarter past', 'six'], prefix: 'I' }),
      bs('What happened to your phone?', 'I dropped it while I was getting off the bus.', { chunks: ['dropped it', 'while', 'I was', 'getting off', 'the bus'], prefix: 'I', explain: 'Past Continuous для фона: while I was getting off.' }),
      bs('Is it difficult to get tickets for the game?', 'They are usually sold out within a few hours.', { chunks: ['are', 'usually', 'sold out', 'within', 'a few hours'], prefix: 'They', explain: 'usually — после be.' }),
      bs('Why didn\'t you call me back?', 'My phone battery died before I could answer.', { chunks: ['phone battery', 'died', 'before', 'I could', 'answer'], prefix: 'My' }),
      bs('Who told you about the job opening?', 'A friend who works there sent me the link.', { chunks: ['friend', 'who works there', 'sent', 'me', 'the link'], prefix: 'A' }),
      bs('Did you find the restaurant easily?', 'No, we got lost and had to ask for directions.', { chunks: ['we got lost', 'and', 'had to', 'ask for', 'directions'], prefix: 'No,' }),
      bs('What do you usually do on Sunday mornings?', 'I usually go for a long run in the park.', { chunks: ['usually', 'go for', 'a long run', 'in the park'], prefix: 'I', distractor: 'am going', explain: 'Привычка → Present Simple: I usually go.' }),
      bs('Why is the professor\'s office closed?', 'She is attending a conference in Chicago this week.', { chunks: ['is attending', 'a conference', 'in Chicago', 'this week'], prefix: 'She' }),
      bs('Should I take the train or fly?', 'Taking the train is cheaper and more relaxing.', { chunks: ['the train', 'is', 'cheaper', 'and', 'more relaxing'], prefix: 'Taking', explain: 'Герундий как подлежащее: Taking the train is…' }),
    ],
  },
  {
    task: 'build-sentence', title: 'Build a Sentence · Practice 9', timeSec: 360,
    items: [
      bs('What did your advisor say about your schedule?', 'She told me to take fewer classes next semester.', { chunks: ['told me', 'to take', 'fewer classes', 'next semester'], prefix: 'She', explain: 'tell + кто + to + глагол.' }),
      bs('Are you ready for the presentation?', 'Almost, but I still need to practice the ending.', { chunks: ['but', 'I still', 'need to', 'practice', 'the ending'], prefix: 'Almost,' }),
      bs('Where were you during the fire drill?', 'I was in the lab on the third floor.', { chunks: ['was', 'in the lab', 'on', 'the third floor'], prefix: 'I' }),
      bs('Why are you learning Spanish?', 'I am planning to study in Madrid next year.', { chunks: ['am planning', 'to study', 'in Madrid', 'next year'], prefix: 'I' }),
      bs('Do you know who organized the event?', 'I have no idea who was in charge.', { chunks: ['have', 'no idea', 'who', 'was', 'in charge'], prefix: 'I', distractor: 'did', explain: 'Косвенный вопрос: who was in charge, без did.' }),
      bs('How did the experiment turn out?', 'The results were very different from what we expected.', { chunks: ['results', 'were', 'very different', 'from', 'what we expected'], prefix: 'The' }),
      bs('Did you remember to lock the door?', 'I am sure I locked it before I left.', { chunks: ['am sure', 'I locked it', 'before', 'I left'], prefix: 'I' }),
      bs('What is the weather going to be like tomorrow?', 'It is supposed to be sunny and warm.', { chunks: ['is', 'supposed', 'to be', 'sunny', 'and warm'], prefix: 'It', explain: 'be supposed to = ожидается.' }),
      bs('Why don\'t you live on campus?', 'An apartment in town is much cheaper for me.', { chunks: ['apartment', 'in town', 'is', 'much cheaper', 'for me'], prefix: 'An', explain: 'much + сравнительная степень.' }),
      bs('Is there a good place to eat near here?', 'There is a small café around the corner.', { chunks: ['is', 'a small café', 'around', 'the corner'], prefix: 'There' }),
    ],
  },
  {
    task: 'build-sentence', title: 'Build a Sentence · Practice 10', timeSec: 360,
    items: [
      bs('Why was the flight delayed?', 'The plane could not take off because of the fog.', { chunks: ['plane', 'could not', 'take off', 'because of', 'the fog'], prefix: 'The', explain: 'because of + существительное.' }),
      bs('What did the doctor recommend?', 'He recommended that I get more sleep.', { chunks: ['recommended', 'that', 'I get', 'more sleep'], prefix: 'He' }),
      bs('How long have you lived in this city?', 'I have lived here since I was a child.', { chunks: ['have lived', 'here', 'since', 'I was', 'a child'], prefix: 'I', distractor: 'for', explain: 'since + момент в прошлом (since I was a child), for — с периодом.' }),
      bs('Can you lend me your bike tomorrow?', 'Sure, as long as you bring it back by noon.', { chunks: ['as long as', 'you bring it', 'back', 'by noon'], prefix: 'Sure,' }),
      bs('Why didn\'t you buy the jacket?', 'It was too expensive for my budget.', { chunks: ['was', 'too', 'expensive', 'for my budget'], prefix: 'It' }),
      bs('Do you like your new roommate?', 'Yes, we get along really well.', { chunks: ['we', 'get along', 'really', 'well'], prefix: 'Yes,' }),
      bs('What are you going to do after graduation?', 'I hope to find a job in marketing.', { chunks: ['hope', 'to find', 'a job', 'in marketing'], prefix: 'I' }),
      bs('Where is the nearest pharmacy?', 'There is one across the street from the bank.', { chunks: ['is one', 'across', 'the street', 'from the bank'], prefix: 'There' }),
      bs('Why did you leave the party early?', 'I had to get up early for an exam.', { chunks: ['had to', 'get up', 'early', 'for an exam'], prefix: 'I' }),
      bs('What did you think of the book?', 'It was not as good as the movie.', { chunks: ['was not', 'as good', 'as', 'the movie'], prefix: 'It', explain: 'Сравнение: not as … as.' }),
    ],
  },
  {
    task: 'build-sentence', title: 'Build a Sentence · Practice 11', timeSec: 360,
    items: [
      bs('Has the package arrived yet?', 'It was delivered to the front desk this morning.', { chunks: ['was delivered', 'to', 'the front desk', 'this morning'], prefix: 'It', explain: 'Пассив: was delivered.' }),
      bs('What did your sister ask you?', 'She wanted to know where I bought my laptop.', { chunks: ['wanted to know', 'where', 'I bought', 'my laptop'], prefix: 'She', distractor: 'did I buy', explain: 'Косвенный вопрос: where I bought — прямой порядок.' }),
      bs('Why are you studying in the hallway?', 'The library is too crowded to find a seat.', { chunks: ['library', 'is', 'too crowded', 'to find', 'a seat'], prefix: 'The', explain: 'too + прилагательное + to.' }),
      bs('Is the swimming pool open today?', 'It is closed for cleaning until Friday.', { chunks: ['is closed', 'for cleaning', 'until', 'Friday'], prefix: 'It' }),
      bs('How do you get to campus every day?', 'I usually ride my bike unless it rains.', { chunks: ['usually', 'ride', 'my bike', 'unless', 'it rains'], prefix: 'I', explain: 'unless = if not.' }),
      bs('What should I bring to the picnic?', 'You could bring some fruit or drinks.', { chunks: ['could', 'bring', 'some fruit', 'or drinks'], prefix: 'You' }),
      bs('Who won the debate competition?', 'The team from the law school won first prize.', { chunks: ['team', 'from', 'the law school', 'won', 'first prize'], prefix: 'The' }),
      bs('Did you finish your lab report?', 'I finished it, but I still need to check it.', { chunks: ['finished it,', 'but', 'I still', 'need to', 'check it'], prefix: 'I' }),
      bs('Why are you moving to a new apartment?', 'I want to live closer to my office.', { chunks: ['want', 'to live', 'closer', 'to my office'], prefix: 'I' }),
      bs('What time should we leave for the airport?', 'We should leave by seven to avoid traffic.', { chunks: ['should', 'leave', 'by seven', 'to avoid', 'traffic'], prefix: 'We', explain: 'to + глагол = цель.' }),
    ],
  },
  {
    task: 'build-sentence', title: 'Build a Sentence · Practice 12', timeSec: 360,
    items: [
      bs('Why does Mark look so worried?', 'He has not heard back from the company yet.', { chunks: ['has not', 'heard back', 'from', 'the company', 'yet'], prefix: 'He', explain: 'Present Perfect + yet в отрицании.' }),
      bs('Did the store have the shoes you wanted?', 'They did, but not in my size.', { chunks: ['did,', 'but', 'not', 'in my size'], prefix: 'They' }),
      bs('Can you tell me how the machine works?', 'You just press the green button and wait.', { chunks: ['just', 'press', 'the green button', 'and', 'wait'], prefix: 'You' }),
      bs('What made you interested in chemistry?', 'My high school teacher made it really exciting.', { chunks: ['high school teacher', 'made', 'it', 'really', 'exciting'], prefix: 'My' }),
      bs('Is the essay due on Monday or Tuesday?', 'It is due on Tuesday before class.', { chunks: ['is due', 'on Tuesday', 'before', 'class'], prefix: 'It' }),
      bs('Why are there so many people at the station?', 'Some of the trains have been cancelled.', { chunks: ['of the trains', 'have been', 'cancelled'], prefix: 'Some', explain: 'Пассив в Present Perfect: have been cancelled.' }),
      bs('Do you know if the museum is free?', 'I believe it is free on the first Sunday of the month.', { chunks: ['believe', 'it is free', 'on the first Sunday', 'of the month'], prefix: 'I', distractor: 'is it', explain: 'После believe — прямой порядок: it is free.' }),
      bs('How was the hike yesterday?', 'It was longer than we had planned.', { chunks: ['was', 'longer', 'than', 'we had', 'planned'], prefix: 'It' }),
      bs('What do you do when you feel stressed?', 'I listen to music or call a friend.', { chunks: ['listen', 'to music', 'or', 'call', 'a friend'], prefix: 'I' }),
      bs('Why did you change your major?', 'I realized that I enjoy economics more than law.', { chunks: ['realized', 'that', 'I enjoy', 'economics', 'more than law'], prefix: 'I' }),
    ],
  },
]

export const EMAILS_3 = [
  {
    task: 'email', title: 'Write an Email · Practice 7', timeSec: 420,
    scenario: 'You are taking an online course in data analysis. The video lectures for this week will not play on your computer, and the quiz on that material is due in three days.',
    toName: 'the course instructor, Mr. Patel',
    points: ['Describe the problem', 'Explain what you have already tried', 'Ask what you should do about the quiz'],
    to: 'r.patel@learnonline.edu', subject: 'Week 5 videos not playing',
    sample: 'Dear Mr. Patel,\n\nI am a student in your online Data Analysis course. Unfortunately, none of the video lectures for Week 5 will play on my computer. The page loads, but the videos show an error message and stop after a few seconds.\n\nI have already tried two different browsers, cleared my cache and restarted my laptop. The videos from earlier weeks still work perfectly, so I think the problem may be with the new files rather than with my computer.\n\nSince the Week 5 quiz is due on Friday, I am worried that I will not be able to prepare for it. Would it be possible to get the slides or a download link for the videos? Alternatively, could the deadline be extended until the problem is fixed?\n\nThank you for your help.\n\nBest regards,\nAnna Sokolova',
  },
  {
    task: 'email', title: 'Write an Email · Practice 8', timeSec: 420,
    scenario: 'Your friend Jordan has invited you to their birthday dinner next Saturday. You would love to go, but you have already promised to help your cousin move to a new apartment that day.',
    toName: 'Jordan',
    points: ['Thank Jordan for the invitation', 'Explain why you cannot come', 'Suggest another way to celebrate together'],
    to: 'jordan.miles@mail.com', subject: 'Your birthday dinner',
    sample: 'Hi Jordan,\n\nThank you so much for inviting me to your birthday dinner! It means a lot that you thought of me, and I know it\'s going to be a great evening.\n\nUnfortunately, I won\'t be able to come. A few weeks ago, I promised my cousin that I would help her move into her new apartment that Saturday. She doesn\'t have anyone else to help, and we will probably be carrying boxes until late at night.\n\nI really don\'t want to miss your birthday, though. How about having lunch together on Sunday? I\'d love to take you to that new Thai restaurant you mentioned — my treat.\n\nHave a wonderful time on Saturday!\n\nLove,\nMasha',
  },
  {
    task: 'email', title: 'Write an Email · Practice 9', timeSec: 420,
    scenario: 'You are the treasurer of the university hiking club. The club wants to buy new tents and first-aid kits, and the student union offers small grants for student clubs.',
    toName: 'the student union grants committee',
    points: ['Introduce the club and its activities', 'Explain what you need the money for', 'Explain how the purchase will benefit students'],
    to: 'grants@studentunion.edu', subject: 'Grant application — Hiking Club',
    sample: 'Dear Grants Committee,\n\nI am writing on behalf of the University Hiking Club, where I serve as treasurer. Our club has about 60 members, and we organize two weekend trips every month, as well as a training session for beginners at the start of each semester.\n\nWe would like to apply for a grant of $800 to buy four new tents and three first-aid kits. Our current tents are more than ten years old, and two of them leaked badly during our last trip. Our first-aid kits are also incomplete.\n\nWith new equipment, we could take more students on each trip, including beginners who do not own any camping gear. Most importantly, the first-aid kits would make our trips much safer for everyone.\n\nThank you for considering our application. I would be happy to provide a detailed budget if needed.\n\nSincerely,\nIlya Petrov\nTreasurer, University Hiking Club',
  },
  {
    task: 'email', title: 'Write an Email · Practice 10', timeSec: 420,
    scenario: 'Last week you stayed at a small hotel during a trip. When you got home, you realized you had left your phone charger and a book in the room.',
    toName: 'the hotel manager',
    points: ['Explain when you stayed and in which room', 'Describe what you left behind', 'Ask how you could get the items back'],
    to: 'info@seasidehotel.com', subject: 'Items left in room 214',
    sample: 'Dear Manager,\n\nI stayed at your hotel from October 3 to October 6 in room 214. I really enjoyed my stay, and the staff were very helpful.\n\nUnfortunately, when I got home I realized that I had left two things in the room: a white phone charger, which I think is still plugged in next to the bed, and a paperback book called "The Silent Coast," which may be on the desk by the window.\n\nCould you please let me know whether your staff have found these items? If so, I would be grateful if you could send them to my home address by post. I will of course pay for the postage — please tell me how much it costs and how I can pay.\n\nThank you very much for your help.\n\nKind regards,\nPavel Ivanov',
  },
  {
    task: 'email', title: 'Write an Email · Practice 11', timeSec: 420,
    scenario: 'Your neighbor, Mr. Lee, is going on vacation for two weeks and has asked you to water his plants and collect his mail. You have agreed, but you have a few questions before he leaves.',
    toName: 'Mr. Lee',
    points: ['Confirm that you are happy to help', 'Ask questions about the plants', 'Ask how you should get into the apartment'],
    to: 'd.lee@homemail.com', subject: 'Plants and mail while you are away',
    sample: 'Dear Mr. Lee,\n\nOf course I\'m happy to look after your plants and collect your mail while you are on vacation. I hope you have a wonderful trip!\n\nBefore you leave, I have a couple of questions about the plants. How often should I water them, and do they all need the same amount of water? I remember you have some cactuses on the balcony — should I water those too, or leave them alone?\n\nAlso, how should I get into the apartment? Could you leave a key with me, or would you prefer to leave it with the building manager? And should I put the mail on your kitchen table?\n\nPlease let me know when it would be convenient to go over everything.\n\nBest wishes,\nOlga',
  },
  {
    task: 'email', title: 'Write an Email · Practice 12', timeSec: 420,
    scenario: 'Your university is planning to close the computer lab in your building on weekends to save money. Many students, including you, use the lab on Saturdays and Sundays.',
    toName: 'the Director of IT Services, Dr. Brooks',
    points: ['Explain why you are writing', 'Describe how students use the lab on weekends', 'Suggest an alternative to closing it'],
    to: 'it.director@university.edu', subject: 'Weekend hours of the Engineering computer lab',
    sample: 'Dear Dr. Brooks,\n\nI am a third-year engineering student, and I am writing about the plan to close the computer lab in the Engineering Building on weekends.\n\nThis lab is very important for many of us. It is the only place on campus with the design software we need for our projects, and the licenses are too expensive for students to buy. On Saturdays and Sundays, the lab is usually full of students working on group assignments, because during the week we are busy with classes and labs.\n\nI understand that the university needs to save money. Instead of closing the lab completely, perhaps it could open for shorter hours on weekends, for example from 10 a.m. to 4 p.m. Another option would be to train student volunteers to supervise the lab instead of paid staff.\n\nThank you for considering students\' needs.\n\nSincerely,\nKirill Smirnov',
  },
]

export const DISCUSSIONS_3 = [
  {
    task: 'discussion', title: 'Academic Discussion · Practice 7', timeSec: 600,
    professor: { name: 'Dr. Alvarez', text: 'In our business management course, we are discussing where people work. Since the pandemic, many companies allow employees to work from home several days a week. Some managers want everyone back in the office full-time, because they believe it improves teamwork. Do you think companies should require employees to work in the office every day? Why or why not?' },
    students: [
      { name: 'Hannah', text: 'Yes. When people sit together, they share ideas in casual conversations. You can\'t replace that with video calls, and new employees especially learn a lot just by watching their colleagues.' },
      { name: 'Ravi', text: 'No. People save hours of commuting when they work from home, and many are more productive without the noise of an open office. Companies should trust their employees.' },
    ],
    sample: 'I think companies should not require office work every day, but they should agree on a few fixed days when the whole team is there. Hannah makes a good point about new employees, who really do learn by watching others. However, Ravi is right that daily commuting wastes a lot of time and energy. A mixed model solves both problems. For example, my sister\'s company asks everyone to come in on Tuesdays and Thursdays. On those days they hold meetings and train new staff, and on the other days people do focused work at home. She says the team is both closer and more productive than before.',
  },
  {
    task: 'discussion', title: 'Academic Discussion · Practice 8', timeSec: 600,
    professor: { name: 'Dr. Nakamura', text: 'This week we are discussing artificial intelligence in education. Tools that can write essays and solve problems are now freely available. Some teachers want to ban these tools completely in schools, while others think students should be taught how to use them well. What do you think schools should do, and why?' },
    students: [
      { name: 'Lucas', text: 'Schools should ban them. If students let AI write their essays, they will never learn to think and write on their own. Those are the most important skills school should teach.' },
      { name: 'Amira', text: 'Banning them is unrealistic — students will use them at home anyway. It\'s better to teach students how to use AI responsibly, because they will need it in their future jobs.' },
    ],
    sample: 'In my opinion, schools should teach students to use AI, but only after they have learned the basic skills without it. Lucas is right that a student who never writes alone will not learn to organize ideas. At the same time, Amira is correct that a ban is impossible to enforce. A sensible solution is to separate the two. Students could write some essays in class by hand, where AI cannot help them, and in other assignments use AI openly, for example to get feedback on a draft and then explain which suggestions they accepted and why. This way they develop their own thinking and also learn to judge what the tool produces.',
  },
  {
    task: 'discussion', title: 'Academic Discussion · Practice 9', timeSec: 600,
    professor: { name: 'Dr. Okonkwo', text: 'In our urban studies class, we have been looking at public transportation. Some cities have made buses and trains completely free for everyone, paid for by taxes. Supporters say this reduces traffic and pollution. Critics say the money would be better spent on improving the service. Should cities make public transportation free? Explain your view.' },
    students: [
      { name: 'Emma', text: 'Yes. Free transport helps people with low incomes the most, and if more people leave their cars at home, the air gets cleaner for everyone.' },
      { name: 'Victor', text: 'I disagree. People don\'t avoid buses because of the price but because they are slow and unreliable. Free buses that come every forty minutes won\'t change anything.' },
    ],
    sample: 'I agree with Victor that the quality of the service matters more than the price. If a bus comes rarely and is often late, most people will keep driving even if the ride is free. Emma is right that cheap transport helps people with low incomes, but that goal can be reached more efficiently with discounted passes for students, pensioners and low-income families. The rest of the money could then be used to buy more buses and create bus-only lanes. In my city, a new express line that runs every five minutes quickly became so popular that people sold their cars, even though tickets still cost money. Reliability, not price, changed their behavior.',
  },
  {
    task: 'discussion', title: 'Academic Discussion · Practice 10', timeSec: 600,
    professor: { name: 'Dr. Price', text: 'In our ethics course, we are discussing zoos. Modern zoos say that they protect endangered species and educate the public. However, some people believe that keeping wild animals in captivity is wrong, no matter how good the conditions are. Do you think zoos should continue to exist? Why or why not?' },
    students: [
      { name: 'Tom', text: 'Zoos are necessary. Some species exist today only because zoos bred them and returned them to the wild. Without zoos, they would have disappeared.' },
      { name: 'Leila', text: 'I don\'t think zoos are justified. Animals like elephants and dolphins travel long distances in nature. Even the biggest enclosure is a prison for them.' },
    ],
    sample: 'I believe zoos should continue to exist, but they should change which animals they keep. Tom is right that breeding programs have saved species from extinction; for example, some rare antelopes survived only in zoos before being returned to the wild. However, Leila makes a strong point about large animals that need huge territories. For elephants or dolphins, even a modern enclosure cannot provide a natural life, and they suffer from stress. Therefore, zoos should stop keeping such animals and focus on smaller endangered species that can live well in captivity and actually benefit from breeding programs. In this way, zoos would keep their conservation role without causing unnecessary suffering.',
  },
  {
    task: 'discussion', title: 'Academic Discussion · Practice 11', timeSec: 600,
    professor: { name: 'Dr. Weber', text: 'In our education policy class, we are discussing the cost of university. In some countries, higher education is free, paid for by the government. In others, students pay high fees and often take out loans. Should university education be free for all students? Explain your opinion.' },
    students: [
      { name: 'Sara', text: 'Yes. Education benefits the whole society, not just the student. Talented young people from poor families shouldn\'t miss out on university because of money.' },
      { name: 'Michael', text: 'Not completely free. When something is free, people value it less. Some students would enroll without a clear plan and drop out, and taxpayers would pay for that.' },
    ],
    sample: 'In my view, university should be free for students who keep up good results, but not unconditionally. Sara is right that a talented student should never lose the chance to study because their family is poor, and society gains from having more educated people. On the other hand, Michael has a point that some students take free education less seriously. A good compromise is the system used in some countries, where tuition is free as long as students pass their exams on time, while those who fail several courses have to start paying. This keeps the door open for everyone, but it also encourages responsibility and protects public money.',
  },
  {
    task: 'discussion', title: 'Academic Discussion · Practice 12', timeSec: 600,
    professor: { name: 'Dr. Fischer', text: 'In our science policy seminar, we are discussing space exploration. Governments spend billions of dollars on missions to the Moon and Mars. Some people argue that this money should be spent on solving problems on Earth, such as poverty and climate change. Others believe space exploration is a worthwhile investment. What is your view?' },
    students: [
      { name: 'Grace', text: 'We have so many urgent problems here on Earth. It doesn\'t make sense to spend billions sending people to Mars while millions don\'t have clean water.' },
      { name: 'Daniel', text: 'Space programs actually help life on Earth. Satellites give us weather forecasts and GPS, and many everyday technologies were first developed for space missions.' },
    ],
    sample: 'I think space exploration is a worthwhile investment, especially when it helps us understand and protect our own planet. Grace is right that problems like poverty are urgent, but space budgets are actually very small compared with what governments spend on other areas, so cutting them would not solve those problems. Moreover, as Daniel says, space research often produces practical benefits. For example, satellites now measure melting ice, rising seas and forest fires around the world. Without this data, scientists could not study climate change accurately. Therefore, instead of stopping space programs, governments should direct more of them toward observing Earth.',
  },
]
