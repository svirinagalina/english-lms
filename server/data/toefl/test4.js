import { q, cw, bs } from './helpers.js'

const cr = (prompt, options, answer, explain = '') => ({ prompt, ...q('', options, answer, explain) })

export const TEST_4 = {
  title: 'TOEFL iBT Simulation Test 4',
  minutes: 75,
  sections: {
    reading: {
      intro: '<b>Reading.</b> Module 1, then Module 2 (harder or easier depending on your results). Each task has its own timer.',
      routing: [
        cw('Complete the Words', 'The human heart is a muscular pump about the size of a fist. It {{beats}} around one hundred thousand times {{each}} day, pushing blood through a {{network}} of vessels that reaches every {{part}} of the body. Blood carries {{oxygen}} and nutrients to the cells {{and}} removes waste products. Regular {{exercise}} makes the heart stronger, so {{it}} can pump more blood {{with}} each {{beat}}.'),
        {
          task: 'daily-life', title: 'Read in Daily Life', timeSec: 120, passageTitle: 'Notice',
          passage: '<b>WRITING CENTER — FINALS WEEK</b>\n\nDuring finals week (Dec 9–13), appointments are limited to 30 minutes so that more students can be seen. Walk-in visits will not be available.\n\nBook online at least 24 hours in advance. If you cannot attend, please cancel so another student can take your spot.',
          questions: [
            q('What change is made during finals week?', ['Appointments are shorter', 'The center is closed', 'Only walk-in visits are allowed', 'Appointments are longer'], 'Appointments are shorter'),
            q('Why are students asked to cancel appointments they cannot attend?', ['So other students can use the time', 'To avoid paying a fee', 'So the center can close early', 'To book a longer session'], 'So other students can use the time'),
          ],
        },
        {
          task: 'academic-passage', title: 'Read an Academic Passage', timeSec: 360, passageTitle: 'Coffee and Coffeehouses',
          passage: 'Coffee was first cultivated in the region around Yemen, and by the fifteenth century it was widely drunk in the Arabian Peninsula. From there, the drink spread through the Ottoman Empire and, in the seventeenth century, reached Europe.\n\nIn European cities such as London, coffeehouses quickly became much more than places to drink coffee. For the price of a single cup, customers could stay for hours, read newspapers, and debate politics and science with strangers. Because they were cheap and open to men of many social classes, coffeehouses were sometimes called "penny universities."\n\nSome coffeehouses developed into important institutions. Merchants and ship owners gathered at one London coffeehouse to exchange news about shipping, and that meeting place eventually grew into Lloyd\'s, one of the world\'s largest insurance markets. Not everyone approved, however: the English king tried to close coffeehouses in 1675, fearing they encouraged criticism of the government. The order was withdrawn within days after strong public protest.',
          questions: [
            q('According to paragraph 1, where was coffee first grown?', ['In the region around Yemen', 'In London', 'In the Ottoman capital', 'Across Europe'], 'In the region around Yemen'),
            q('Why were coffeehouses called "penny universities"?', ['People could learn and discuss ideas there cheaply', 'They were located near universities', 'Students worked there to pay for school', 'They charged university professors one penny'], 'People could learn and discuss ideas there cheaply'),
            q('The word "institutions" in the passage is closest in meaning to', ['established organizations', 'large buildings', 'famous people', 'old traditions'], 'established organizations'),
            q('Why did the king try to close coffeehouses?', ['He feared they encouraged criticism of the government', 'He thought coffee was unhealthy', 'He wanted to protect insurance companies', 'They were too expensive'], 'He feared they encouraged criticism of the government'),
            q('What can be inferred about the king\'s order?', ['Public opinion forced the king to change his decision', 'It closed coffeehouses for many years', 'It applied only to Lloyd\'s', 'It was supported by merchants'], 'Public opinion forced the king to change his decision'),
          ],
        },
      ],
      upper: [
        cw('Complete the Words', 'Antibiotic resistance occurs when bacteria evolve so that drugs no longer kill them. Each {{time}} an antibiotic is used, the most {{vulnerable}} bacteria die, while a few {{resistant}} ones may survive and multiply. {{Overuse}} of antibiotics, for example to {{treat}} viral infections they cannot cure, {{accelerates}} this process. Health experts {{therefore}} urge doctors to prescribe them {{only}} when necessary and patients {{to}} finish {{the}} full course.'),
        {
          task: 'daily-life', title: 'Read in Daily Life', timeSec: 150, passageTitle: 'Email',
          passage: '<b>From:</b> Dr. Samuel Okoro\n<b>To:</b> Research assistants\n<b>Subject:</b> Data collection — revised plan\n\nTeam,\n\nThe ethics committee has approved our study, with one condition: participants under 18 must now provide a signed form from a parent, not just their own consent. I realize this will slow us down at the two high schools.\n\nTo stay on schedule, let\'s begin with the university sample next week and move the school visits to March. Please print the new parental forms (attached) and bring them to Thursday\'s meeting, where we\'ll go over the procedure.\n\nSam',
          questions: [
            q('What new requirement did the ethics committee add?', ['Young participants need a parent\'s signed permission', 'The study must include more schools', 'Participants must be over 18', 'The study must end in March'], 'Young participants need a parent\'s signed permission'),
            q('How does Dr. Okoro plan to deal with the delay?', ['By changing the order in which groups are studied', 'By cancelling the school visits', 'By hiring more assistants', 'By asking the committee to reconsider'], 'By changing the order in which groups are studied'),
            q('What should the assistants bring on Thursday?', ['Printed copies of the parental forms', 'Signed consent forms from students', 'Their data from the university', 'A schedule of the school visits'], 'Printed copies of the parental forms'),
          ],
        },
        {
          task: 'academic-passage', title: 'Read an Academic Passage', timeSec: 360, passageTitle: 'Memory Is Reconstructive',
          passage: 'We often think of memory as a recording that we replay when we remember. Decades of research suggest otherwise. Each time we recall an event, we reconstruct it from fragments, filling gaps with expectations, knowledge, and information acquired later. As a result, memories can change without our noticing.\n\nIn a classic series of experiments, participants watched a film of a car accident and were then asked how fast the cars were going when they "hit" or "smashed into" each other. Those who heard "smashed" gave higher speed estimates, and a week later they were more likely to report having seen broken glass — although there had been none.\n\nSuch findings have serious implications for the legal system, where eyewitness testimony can be decisive. Confident witnesses are not necessarily accurate ones; confidence can actually grow as a memory is retold. Consequently, many researchers recommend that police record a witness\'s first account, ask open rather than leading questions, and treat later recollections with caution.',
          questions: [
            q('What is the author\'s main point in paragraph 1?', ['Remembering involves rebuilding events, which can alter them', 'Memories are exact recordings of the past', 'People forget most events quickly', 'Expectations have no effect on memory'], 'Remembering involves rebuilding events, which can alter them'),
            q('Why does the author describe the car accident experiment?', ['To provide evidence that wording can change memories', 'To show how fast cars were going', 'To explain how accidents happen', 'To argue that films are unreliable'], 'To provide evidence that wording can change memories'),
            q('The word "decisive" in the passage is closest in meaning to', ['able to determine the outcome', 'easy to understand', 'often mistaken', 'quickly forgotten'], 'able to determine the outcome'),
            q('According to paragraph 3, what is true about confident witnesses?', ['Their memories may still be inaccurate', 'They are usually correct', 'They rarely change their stories', 'They should be questioned with leading questions'], 'Their memories may still be inaccurate'),
            q('Which recommendation is NOT mentioned in the passage?', ['Showing witnesses photographs of the scene', 'Recording a witness\'s first account', 'Asking open questions', 'Being careful with later recollections'], 'Showing witnesses photographs of the scene'),
          ],
        },
      ],
      lower: [
        cw('Complete the Words', 'Breakfast is often called the most important meal of the day. After a long {{night}}, the body needs energy to start {{the}} morning. A good breakfast can {{help}} students pay attention in {{class}}. Healthy choices include fruit, eggs, {{and}} bread. Some people are not {{hungry}} in the morning, so they {{eat}} later. Doctors say it is {{best}} to eat something {{small}} rather than {{nothing}}.'),
        {
          task: 'daily-life', title: 'Read in Daily Life', timeSec: 120, passageTitle: 'Sign',
          passage: '<b>COMPUTER LAB</b>\n\nOpen 8 a.m. – 11 p.m.\nNo food. Drinks with lids only.\nPrinting: 10 cents per page.\nPlease log out when you leave.',
          questions: [
            q('What is allowed in the computer lab?', ['A drink with a lid', 'A sandwich', 'An open cup of coffee', 'Snacks'], 'A drink with a lid'),
            q('How much does it cost to print five pages?', ['50 cents', '10 cents', '5 cents', '1 dollar'], '50 cents'),
          ],
        },
        {
          task: 'academic-passage', title: 'Read an Academic Passage', timeSec: 360, passageTitle: 'Penguins',
          passage: 'Penguins are birds, but they cannot fly. Instead, they are excellent swimmers. Their wings work like flippers, and their bodies have a smooth shape that helps them move quickly through water.\n\nMost penguins live in the Southern Hemisphere, and some live in very cold places like Antarctica. They have thick layers of fat and tightly packed feathers that keep them warm. Emperor penguins stand close together in large groups to share body heat during winter storms.\n\nPenguins eat fish, squid, and small sea animals called krill. Some penguins can dive more than 500 meters deep to find food.',
          questions: [
            q('What is special about penguins as birds?', ['They cannot fly but swim very well', 'They fly very high', 'They live only in hot places', 'They do not eat fish'], 'They cannot fly but swim very well'),
            q('What helps penguins stay warm?', ['Fat and tightly packed feathers', 'Long legs', 'Warm water', 'Their flippers'], 'Fat and tightly packed feathers'),
            q('Why do emperor penguins stand close together?', ['To share body heat', 'To catch fish', 'To protect their eggs from birds', 'To make noise'], 'To share body heat'),
            q('The word "dive" in the passage is closest in meaning to', ['go down under water', 'fly in the air', 'walk on ice', 'eat quickly'], 'go down under water'),
            q('Where do most penguins live?', ['In the Southern Hemisphere', 'In the Arctic', 'In deserts', 'In rivers'], 'In the Southern Hemisphere'),
          ],
        },
      ],
    },
    listening: {
      intro: '<b>Listening.</b> Module 1, then Module 2. Each recording plays only once — use headphones.',
      lower: [
        {
          task: 'choose-response', title: 'Choose a Response', timeSec: 120,
          items: [
            cr('Is this your pen?', ['Yes, thank you!', 'It writes well.', 'I have a pencil.', 'Pens are cheap.'], 'Yes, thank you!'),
            cr('How do you get to school?', ['I usually walk.', 'At eight o\'clock.', 'School is fun.', 'I got it.'], 'I usually walk.'),
            cr('Let\'s watch a movie tonight.', ['Sure, which one?', 'I watched TV.', 'Tonight is dark.', 'The movie was long.'], 'Sure, which one?'),
            cr('Sorry I\'m late.', ['That\'s okay, we just started.', 'It\'s late at night.', 'I\'m sorry too.', 'You were early.'], 'That\'s okay, we just started.'),
          ],
        },
        {
          task: 'conversation', title: 'Listen to a Conversation', timeSec: 50,
          script: 'Woman: Excuse me, where can I find the science books?\nMan: They\'re on the second floor, on the left side.\nWoman: Is there an elevator?\nMan: Yes, it\'s just behind the front desk.',
          questions: [
            q('What is the woman looking for?', ['Science books', 'The front desk', 'A computer', 'The exit'], 'Science books'),
            q('Where is the elevator?', ['Behind the front desk', 'On the second floor', 'Next to the exit', 'On the left side'], 'Behind the front desk'),
          ],
        },
        {
          task: 'academic-talk', title: 'Listen to an Academic Talk', timeSec: 90,
          script: 'Professor: Today we\'re going to talk about rainbows. You can see a rainbow when the sun is behind you and there is rain in front of you.\nSunlight looks white, but it is really made of many colors. When sunlight goes into a raindrop, the light bends and separates into different colors — red, orange, yellow, green, blue, and violet.\nEach raindrop sends one color to your eyes, and millions of raindrops together make the whole rainbow. That\'s why two people standing in different places actually see slightly different rainbows.',
          questions: [
            q('What is the talk mainly about?', ['How rainbows form', 'Why it rains', 'How the sun moves', 'Why the sky is blue'], 'How rainbows form'),
            q('Where must the sun be for you to see a rainbow?', ['Behind you', 'In front of you', 'Directly above you', 'Below the horizon'], 'Behind you'),
            q('What happens when sunlight enters a raindrop?', ['It bends and separates into colors', 'It becomes white', 'It disappears', 'It turns into rain'], 'It bends and separates into colors'),
            q('Why do two people see slightly different rainbows?', ['Different raindrops send colors to each person', 'They have different eyes', 'The rainbow moves quickly', 'One person is closer to the sun'], 'Different raindrops send colors to each person'),
          ],
        },
      ],
    },
    writing: {
      intro: '<b>Writing.</b> Build a Sentence, then Write an Email (7 minutes) and an Academic Discussion post (10 minutes).',
      tasks: [
        {
          task: 'build-sentence', title: 'Build a Sentence', timeSec: 300,
          items: [
            bs('When is your next exam?', 'It is on Thursday morning at nine.', { chunks: ['is', 'on', 'Thursday morning', 'at nine'], prefix: 'It' }),
            bs('What did the receptionist want to know?', 'She wanted to know whether I had an appointment.', { chunks: ['wanted to know', 'whether', 'I had', 'an appointment'], prefix: 'She', distractor: 'did I' }),
            bs('Why is everyone so quiet today?', 'The final results are going to be announced soon.', { chunks: ['final results', 'are going', 'to be', 'announced', 'soon'], prefix: 'The' }),
            bs('Do you like your new apartment?', 'It is small, but it is close to campus.', { chunks: ['is small,', 'but', 'it is', 'close to', 'campus'], prefix: 'It' }),
            bs('What are you doing this weekend?', 'I am visiting my cousins who live by the sea.', { chunks: ['am visiting', 'my cousins', 'who', 'live', 'by the sea'], prefix: 'I' }),
            bs('Have you been to the new museum?', 'Not yet, but I have heard great things about it.', { chunks: ['but', 'I have', 'heard', 'great things', 'about it'], prefix: 'Not yet,' }),
          ],
        },
        {
          task: 'email', title: 'Write an Email', timeSec: 420,
          scenario: 'Your neighbor in the apartment building, Mrs. Davis, often plays loud music late at night. You have exams next week and have trouble sleeping. You have never talked to her about it before.',
          toName: 'your neighbor, Mrs. Davis',
          points: ['Introduce yourself and explain the problem politely', 'Explain why it is especially important for you now', 'Suggest a solution that could work for both of you'],
          to: 'davis.home@mail.com', subject: 'A small request from your neighbor in 4B',
        },
        {
          task: 'discussion', title: 'Academic Discussion', timeSec: 600,
          professor: { name: 'Dr. Rossi', text: 'In our education policy class, we are discussing grading. Some educators believe that schools should stop giving traditional letter grades and instead provide only written feedback. They argue that grades make students focus on scores rather than learning. Others think grades are necessary to motivate students and to compare their performance. What is your view?' },
          students: [
            { name: 'Emma', text: 'I support replacing grades with feedback. When I get a grade, I look at the number and ignore the comments. Feedback alone would make me read what I need to improve.' },
            { name: 'Kenji', text: 'Grades are necessary. Universities and employers need a simple way to compare students, and without grades many students wouldn\'t study as hard.' },
          ],
        },
      ],
    },
    speaking: {
      intro: '<b>Speaking.</b> Allow the microphone. Listen and Repeat (7 sentences), then a short interview (4 questions, 45 seconds each). Recording starts automatically.',
      tasks: [
        {
          task: 'listen-repeat', title: 'Listen and Repeat', gender: 'male',
          scenario: 'You are learning to work at the campus swimming pool. Listen to the head lifeguard and repeat what he says.',
          sentences: [
            'Please walk, do not run.',
            'Swimming caps are required here.',
            'The deep end is on the right side.',
            'Lanes are marked for slow and fast swimmers.',
            'Children must stay in the shallow area unless they can swim well.',
            'The pool closes for cleaning every day from one to two.',
            'If you see someone in trouble, call a lifeguard immediately.',
          ],
        },
        {
          task: 'interview', title: 'Take an Interview', responseSec: 45,
          scenario: 'You are taking part in a study about sports and exercise. A researcher will ask you some questions.',
          questions: [
            'What kind of physical activity do you enjoy most?',
            'Do you prefer exercising alone or in a group? Why?',
            'Some people think professional athletes are paid too much. What is your opinion?',
            'Should physical education be required for all university students? Explain your view.',
          ],
        },
      ],
    },
  },
}
