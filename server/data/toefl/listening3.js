import { ask } from './helpers.js'
import { CR_SETS_7_12 } from './cr-sets.js'

// Listening, practice sets 7–12 (rewritten 2026-12-29, level B2–C1; the rules
// are at the top of listening.js). The right answer comes first here.

export const CHOOSE_RESPONSE_3 = CR_SETS_7_12

const conv = (n, context, genders, script, questions) => ({ task: 'conversation', title: `Conversation · Practice ${n}`, timeSec: 60, context, genders, script, questions })
const ann = (n, context, genders, script, questions) => ({ task: 'announcement', title: `Announcement · Practice ${n}`, timeSec: 60, context, genders, script, questions })
const talk = (n, field, gender, script, questions) => ({ task: 'academic-talk', title: `Academic Talk · Practice ${n}`, timeSec: 120, context: `Listen to part of a talk in ${field} class.`, genders: { Professor: gender }, script, questions })

export const CONVERSATIONS_3 = [
  conv(7, `Listen to a conversation between two students.`, { Woman: 'female', Man: 'male' },
    `Woman: So, are you in for the national park trip? They're closing the list tonight.
Man: I was, until I read the small print. The bus gets back at eleven on Sunday night.
Woman: And?
Man: And I've got a Monday morning shift at the bakery. It starts at four. In the morning.
Woman: Ouch. Couldn't you swap with someone?
Man: I've swapped twice this month already. If I ask again, my manager's going to start wondering whether I want the job.
Woman: What if you didn't come back on the bus? My cousin's driving up on Saturday, just for the day, and she's got an empty seat going home.
Man: So I'd get one night instead of two. Honestly, that's better than nothing. Would she mind?
Woman: She'd probably pay you to keep her awake. Let me text her before you sign anything.`,
    [
      ask(`Why is the man unwilling to change his shift?`, `He has already asked for this too often`, `He would lose a whole day's pay`, `His manager is away for the month`, `None of the others can start so early`, `«I've swapped twice this month already»: боится показаться ненадёжным.`),
      ask(`What will the man probably do?`, `Return from the trip a day early`, `Take the bus home on Sunday night`, `Drive to the park with the woman`, `Stay at home for the whole weekend`, `Уедет в субботу с кузиной: «one night instead of two».`),
    ]),
  conv(8, `Listen to a conversation between a student and a librarian.`, { Student: 'male', Librarian: 'female' },
    `Student: Hi. I'm trying to find out how local people reacted when the railway came through here, in the 1870s. I've got three books, but they all say pretty much the same thing.
Librarian: Let me guess. They all quote the same two newspaper articles.
Student: How did you know?
Librarian: Because those are the two that were digitized first. Most people never look past them. There was another paper, though, the Valley Herald, and it hated the railway.
Student: That's exactly what I need! Is it online?
Librarian: No, and that's the catch. It's on microfilm, in the basement, and there's no index. You'd have to scroll through it week by week.
Student: How long would that take?
Librarian: For the whole decade? Longer than you've got. But if you can tell me when the first train arrived, I'd start a month before that and stop a month after.`,
    [
      ask(`Why do the student's three books say similar things?`, `Their authors used the sources that were easiest to find`, `Their authors all worked for the same local newspaper`, `Most local people had the same opinion of the railway`, `The books were all published in the same decade`, `Все цитируют две статьи, которые оцифровали первыми.`),
      ask(`What does the librarian suggest that the student do?`, `Limit his search to a short period`, `Ask someone to create an index`, `Choose a more recent topic`, `Look for a digital copy instead`, `Месяц до и месяц после первого поезда, а не всё десятилетие.`),
    ]),
  conv(9, `Listen to a conversation between two students.`, { Man: 'male', Woman: 'female' },
    `Man: Nina, you've been staring at that page for ten minutes.
Woman: Have I? I've read it, I just couldn't tell you what it says. I was up until three again.
Man: The economics project?
Woman: No, that's done. It's the tutoring. I said I'd take on one more student, and one turned into four. They're all lovely, and they've all got exams next week.
Man: So have you.
Woman: I know. But I can't exactly drop them now, can I?
Man: No, not a week before. But do you have to see them one at a time? They're all doing the same course, aren't they?
Woman: More or less. I suppose I could put them together for the last few sessions. They might even explain things to each other.
Man: And you might even sleep.`,
    [
      ask(`Why is the woman so tired?`, `She has accepted more work than she intended`, `She has been finishing an economics project`, `She has been worrying about a friend's exams`, `She is taking more courses than usual this term`, `«One turned into four»: учеников стало четыре вместо одного. Проект уже сдан.`),
      ask(`What does the man suggest?`, `Teaching the students as a group`, `Finding someone to replace her`, `Moving the sessions to next week`, `Telling two of the students to stop`, `«Do you have to see them one at a time?» — намёк объединить их.`),
    ]),
  conv(10, `Listen to a conversation between a student and a professor.`, { Student: 'female', Professor: 'male' },
    `Student: Professor Ellis, I wanted to ask about doing research with you this summer.
Professor: I'm flattered, but I have to be honest. I've got no funding until the fall, and I don't let people work in my lab for free.
Student: I wouldn't mind. I just want the experience.
Professor: I'm sure, and that's precisely the problem. If I say yes to you, I'm saying that the job belongs to whoever can afford to do it for nothing.
Student: I hadn't thought of it that way.
Professor: Most people don't. Now, Dr. Banerjee, over in chemistry, does have money, and she's been complaining to me that nobody who applies can write decent code. You can, if I remember your project correctly.
Student: But I don't know much chemistry.
Professor: She has plenty of people who do. Tell her I sent you, and lead with the code.`,
    [
      ask(`Why does the professor refuse to let the student work without pay?`, `He thinks it would be unfair to other students`, `He doubts that she has enough experience`, `The university does not permit unpaid work`, `He is planning to be away for the summer`, `«The job belongs to whoever can afford to do it for nothing» = это нечестно по отношению к остальным.`),
      ask(`What does the professor imply about the job in chemistry?`, `The student's programming skills matter most`, `The student should study some chemistry first`, `The position has already attracted strong applicants`, `The pay is lower than he is able to offer`, `Химиков там хватает, а программировать никто не умеет. «Lead with the code».`),
    ]),
  conv(11, `Listen to a conversation between a student and an employee at the campus gym.`, { Student: 'male', Employee: 'female' },
    `Student: Hi. I think I've been charged twice for the climbing course.
Employee: Let's have a look. Hmm, no, there are two payments, but they're for different things. One's the course, and the other is the equipment.
Student: But the website said that equipment was included.
Employee: It is, for beginners. You signed up for the intermediate group. They're expected to bring their own, so if you don't, we rent it to you.
Student: I only chose intermediate because the beginner group was full. I've never climbed anything in my life.
Employee: Oh. Then never mind the fee, we've got a bigger problem. They start on the high wall on day one.
Student: Ah.
Employee: Look, a second beginner group is opening on Thursdays. It isn't on the website yet. I'll move you across, and the equipment charge will take care of itself.`,
    [
      ask(`Why was the student charged for equipment?`, `He registered for a more advanced group`, `He forgot to bring his own equipment`, `The website had not been updated yet`, `The course fee went up unexpectedly`, `Снаряжение включено только для начинающих, а он записался в среднюю группу.`),
      ask(`What does the employee mean when she says the charge "will take care of itself"?`, `It will be canceled when he changes groups`, `It will be used to pay for a later course`, `He will have to contact the website himself`, `He can decide later whether to pay it`, `В группе начинающих снаряжение бесплатно, поэтому сбор снимут сам собой.`),
    ]),
  conv(12, `Listen to a conversation between two students.`, { Woman: 'female', Man: 'male' },
    `Woman: How are we doing with the sleep survey?
Man: A hundred and forty replies. I was really pleased, until I looked at who'd answered.
Woman: Let me guess. All psychology students?
Man: Worse. I posted the link at two in the morning, and over half of the replies came in within the hour.
Woman: So we've surveyed the people who were awake at two in the morning. About sleep.
Man: Exactly. The average is four and a half hours a night. It would make a great headline.
Woman: And a terrible paper. Can we throw those out?
Man: We could, but that leaves us with about sixty. I'd rather keep them, mark them as a separate group, and send it out again tomorrow at lunchtime.
Woman: Then we could actually compare the two. That might be more interesting than what we planned.`,
    [
      ask(`What is wrong with the replies?`, `Many came from people who are not typical`, `Most came from students of psychology`, `Too few people completed the survey`, `Some people answered more than once`, `Ответили те, кто не спал в два ночи, — нетипичная группа для опроса о сне.`),
      ask(`What do the students decide to do with the early replies?`, `Treat them as a group of their own`, `Remove them before writing the paper`, `Use them to write a news headline`, `Ask the same people to answer again`, `«Mark them as a separate group»: потом две группы можно сравнить.`),
    ]),
]

export const ANNOUNCEMENTS_3 = [
  ann(7, `Listen to an announcement in a library.`, { Librarian: 'female' },
    `Librarian: Good evening, everyone. It's ten-thirty, which normally means that I ask you all to go home. Tonight, I'm only asking some of you. As of this week, the ground floor stays open until two, and the upper floors close at eleven, as usual. So if you're upstairs, you don't have to leave the building; you just have to leave your favorite chair. Please bring everything with you, including anything you're "saving" a desk with, because the cleaners have been told that whatever is left is lost property. And one thing for those of you with library books: the front desk closes with the upper floors. After eleven, the machine by the door will be happy to help, but it won't argue with you about a fine.`,
    [
      ask(`What is different this week?`, `Part of the library is open later than before`, `The whole library closes at eleven o'clock`, `Desks can now be reserved in advance`, `The cleaners will start work earlier`, `Первый этаж теперь открыт до двух.`),
      ask(`What does the librarian imply about the machine by the door?`, `It cannot settle problems with a fine`, `It is frequently out of order at night`, `It is quicker than the front desk`, `It accepts only books from upstairs`, `«It won't argue with you about a fine» = спорный штраф обсуждают только с сотрудником, до одиннадцати.`),
    ]),
  ann(8, `Listen to an announcement in a class.`, { Professor: 'male' },
    `Professor: A quick word about the final paper, because I've had the same email from about nine of you. Yes, you may use an AI tool to check your grammar. I'd be a hypocrite to say no; I use one myself. What you may not do is let it write the argument, and before you ask how I'd know, let me tell you how it works. In the last week of term, each of you is going to sit down with me for ten minutes and talk about your paper. I'll pick a paragraph and ask you why it's there. If you wrote it, those will be the easiest ten minutes of your semester. So keep your notes and your early drafts, bring them along, and sign up for a time on the sheet by the door. The early slots tend to go to the people who've finished. I leave you to draw your own conclusions about the late ones.`,
    [
      ask(`Why does the professor want to meet each student?`, `To confirm that the ideas are their own`, `To help them correct their grammar`, `To teach them how to use an AI tool`, `To give them advice on a first draft`, `Беседа покажет, сам ли студент построил аргумент.`),
      ask(`What does the professor suggest about people who choose late slots?`, `They may not have finished their papers`, `They will get less time to speak with him`, `They are likely to receive better grades`, `They will not need to bring their drafts`, `Ранние места берут те, кто закончил. Вывод о поздних — обратный.`),
    ]),
  ann(9, `Listen to an announcement in a dormitory.`, { 'Resident advisor': 'male' },
    `Resident advisor: Hey, everyone, can I borrow you for a minute? The fire inspection is on Wednesday. They don't tell us what time, and they do open doors, so assume that they'll see your room exactly as it is. Last year, we lost points for two things. One was extension cords plugged into other extension cords. The other, and I still can't quite believe this, was a hammock hanging from a sprinkler pipe. If the building fails again, they'll come back every month, and nobody wants that, least of all me. So here's the deal. I'm coming around tomorrow evening, and I'm not taking names. Anything I find, you get to fix quietly. Anything they find goes in a report with your room number on it.`,
    [
      ask(`Why does the speaker mention last year's inspection?`, `To point out problems that could be avoided`, `To explain why the inspectors are strict`, `To complain that the inspection was unfair`, `To show that conditions have become worse`, `Удлинители и гамак — примеры того, что нельзя повторить.`),
      ask(`What is the purpose of the speaker's visit tomorrow?`, `To let residents correct problems without a penalty`, `To make a list of residents who have broken rules`, `To collect the extension cords that are not allowed`, `To tell residents what time the inspectors will arrive`, `«I'm not taking names … you get to fix quietly».`),
    ]),
  ann(10, `Listen to an announcement at the beginning of a class.`, { Professor: 'female' },
    `Professor: Before we begin, some of you will have noticed that next week's reading has disappeared from the syllabus. It hasn't been canceled; it's been replaced by the author. Dr. Amara Cole is going to be on campus on Wednesday, and she's agreed to give us an hour. Now, I've sat through a lot of guest visits, and I know what happens. The guest asks whether there are any questions, and thirty people study their shoes. So we're going to prepare. Read chapter two, and only chapter two, and by Monday night send me one question that you couldn't answer by reading further. That rules out "What happens in chapter three?" I'll choose ten, and if yours is one of them, you'll be asking it yourself, out loud.`,
    [
      ask(`Why has the reading been removed from the syllabus?`, `The class will meet the person who wrote it`, `The students found the text too difficult`, `The professor has to be away next week`, `The author has published a newer version`, `«It's been replaced by the author»: придёт сама автор.`),
      ask(`Why does the professor say that people "study their shoes"?`, `To describe students who avoid speaking up`, `To complain that students dress too casually`, `To suggest that guest visits are too long`, `To explain why the class is moving to a new room`, `Смотрят в пол, лишь бы не задавать вопрос.`),
    ]),
  ann(11, `Listen to an announcement at a campus event.`, { Announcer: 'male' },
    `Announcer: Good morning, and welcome to the charity run! If you're here for the ten-kilometer race, you've got twenty minutes, so finish that coffee. If you're here for the five, you've got a bit longer than you think, because we're starting you at ten-fifteen instead of ten. The river path flooded overnight, so both races now share the bridge, and we'd rather not have eight hundred people meet in the middle of it. The new route adds about three hundred meters. That means your time today won't count as an official record, and I'm sorry about that, but your donation counts just as much as it did yesterday. Everything else is unchanged. Water is at the second and fourth kilometer, and bags can be left at the blue tent.`,
    [
      ask(`Why is one of the races starting later?`, `To keep the two groups of runners apart`, `To give the river path more time to dry`, `To allow late runners to register`, `To let volunteers set up the water stations`, `Обе дистанции идут через один мост, 800 человек там не разойдутся.`),
      ask(`What does the speaker say about today's times?`, `They will not be recognized as official results`, `They will be corrected for the extra distance`, `They will be compared with last year's results`, `They will be announced beside the blue tent`, `Маршрут длиннее на 300 метров, поэтому официальный рекорд невозможен.`),
    ]),
  ann(12, `Listen to an announcement on campus radio.`, { 'Radio host': 'female' },
    `Radio host: This is campus radio, and if you're sitting on the number nine bus right now, wondering why it's turned left, this one's for you. Oak Street is closed from the museum to the river, and it'll stay closed for three weeks while the city replaces a water main. The nine and the fourteen are both going around by Hill Road, which, the bus company says, adds five minutes. I came in that way this morning, and, well, let's call it an optimistic five minutes. If you've got an exam, take the tram. It doesn't use Oak Street at all, and your student pass is good on it through the end of the month, which it normally isn't. After that, they'll want to see a ticket again.`,
    [
      ask(`What does the speaker imply about the detour?`, `It takes longer than the bus company claims`, `It is faster than the usual route in the morning`, `It will be needed for less than three weeks`, `It affects only one of the two bus lines`, `«An optimistic five minutes» = на деле дольше.`),
      ask(`What is unusual about the tram this month?`, `Students can ride it without buying a ticket`, `It follows the same route as the number nine`, `It runs more often than it normally does`, `It stops running earlier in the evening`, `Студенческий проездной обычно на трамвай не действует, а сейчас действует.`),
    ]),
]

export const ACADEMIC_TALKS_3 = [
  talk(7, `an astronomy`, 'female',
    `Professor: The first planet found around a star like our own was a shock. It was discovered in 1995, it's roughly half as massive as Jupiter, and it goes around its star in about four days. Four days! Nobody's theory had predicted a giant planet that close in. And over the next few years, astronomers found more of them, so many that you might have concluded that this is simply what planetary systems look like, and that ours is the odd one out.
Before you conclude that, think about how those planets were found. We usually can't see them. In the early days, we looked for a star that wobbles. A planet pulls on its star, and the star moves back and forth, very slightly. Now, which planets pull hardest? Big ones that are close in. And which ones repeat the pattern quickly enough that you can be sure of it within a few weeks? The same ones. So the method was practically designed to find the very planets that surprised us.
There's an old joke about a man looking for his keys under a street lamp. He didn't drop them there; that's just where the light is. Early planet hunting was a bit like that.
The later method, watching for the tiny drop in brightness when a planet passes in front of its star, has its own preferences, but it's far more sensitive to small planets. And once a space telescope had stared at the same stars for several years, the picture changed completely. Hot giants turned out to be rare, found around perhaps one star in a hundred. The most common planets we've found so far are somewhere between Earth and Neptune in size. And here's the awkward part. We don't have one of those at home, so we still might be a little odd after all.`,
    [
      ask(`What is the main point of the talk?`, `The way planets are detected affects which ones we find`, `Most of the planets found so far are similar to Jupiter`, `Small planets are impossible to detect from the Earth`, `The planet found in 1995 was later proved not to exist`, `Метод отбора: ранний способ находил именно большие и близкие планеты.`),
      ask(`Why does the professor tell the joke about the keys?`, `To compare early searches to looking where it is easiest`, `To suggest that astronomers often lose valuable data`, `To explain how light reveals the position of a planet`, `To show that the first discovery was a lucky accident`, `Ищут там, где светло, а не там, где потеряли.`),
      ask(`According to the professor, what did the later observations show?`, `Giant planets close to their stars are unusual`, `Stars with planets are extremely rare`, `Planets the size of the Earth are the most common`, `The wobble of stars had been measured wrongly`, `Горячие гиганты — примерно у одной звезды из ста.`),
      ask(`Why does the professor say that we "still might be a little odd"?`, `Our solar system lacks the most common type of planet`, `Our solar system has more giant planets than most others`, `The Earth is much closer to the Sun than was expected`, `The Sun is brighter than the stars that were studied`, `Планет размером между Землёй и Нептуном у нас нет.`),
    ]),
  talk(8, `an engineering`, 'male',
    `Professor: Modern concrete by the sea is in trouble within a few decades. Salt water gets in, the steel inside rusts, and the whole thing starts to crack. Meanwhile, there are Roman harbor walls that have been sitting in salt water for two thousand years. So you'll often hear that the Romans had a secret recipe, and that it was better than ours. I'd like us to take that claim apart.
First, the part that's true. The Romans mixed lime with volcanic ash, and in sea water that mixture goes on reacting. New minerals slowly grow in the gaps. More recently, a team looked at the small white lumps that you find all through Roman concrete. People used to put them down to careless mixing. The team argued that they're there for a reason: when a crack forms and water gets in, the lumps dissolve and fill the crack again. In the laboratory, samples made this way sealed themselves within a couple of weeks. It's a persuasive result, though I should say that not everyone agrees the Romans did it on purpose.
Now, the part that's misleading. We're comparing the Roman buildings that survived with every modern building there is. You don't see the ones that fell down, because, well, they fell down. And the Romans didn't put steel in their concrete, so there was nothing to rust. That's an advantage by the sea, but it also means they couldn't build a thin, flat floor across a wide room, let alone a skyscraper. Their walls had to be massive.
So, was it better? It was better at being a Roman harbor. If there's something to copy, it isn't the recipe so much as the idea that a material might repair itself, because making cement is responsible for a considerable share of the world's carbon emissions, and the greenest building is the one you don't have to build twice.`,
    [
      ask(`What is the professor's main purpose?`, `To examine a popular claim about Roman concrete`, `To explain how to mix concrete the Roman way`, `To argue that modern concrete should not be used`, `To describe how the Romans built their harbors`, `«I'd like us to take that claim apart»: что в этом мифе верно, а что нет.`),
      ask(`What does the professor say about the white lumps?`, `They may help the concrete to repair itself`, `They were certainly added on purpose`, `They make the concrete crack more easily`, `They are found only in harbor walls`, `Комочки растворяются и заполняют трещину. Было ли это намеренно — спорят.`),
      ask(`Why does the professor mention buildings that fell down?`, `To show that the comparison is not a fair one`, `To prove that the Romans were poor engineers`, `To explain why the Romans began to use steel`, `To describe the effects of a major earthquake`, `Ошибка выжившего: видим только уцелевшие здания.`),
      ask(`What does the professor imply is the most useful lesson for builders today?`, `Longer-lasting materials could reduce emissions`, `Volcanic ash is cheaper than modern cement`, `Buildings should be as massive as Roman ones`, `Steel ought to be replaced in tall buildings`, `Производство цемента даёт много выбросов. «The greenest building is the one you don't have to build twice».`),
    ]),
  talk(9, `a psychology`, 'female',
    `Professor: Suppose you have an exam next week, and you've read the chapter once. You have two options. You can read it again, or you can close the book and try to write down everything you remember. In a well-known set of experiments, students did one or the other, and then they were asked how well they thought they'd do. The people who had reread the text were confident. The people who had tested themselves were gloomy.
Five minutes later, the confident group was right. They did do better. But a week later, the results had turned around, and by quite a margin. The students who'd struggled to remember had kept far more of it. Psychologists call this the testing effect, and it's one of the most reliable findings we have.
What I find fascinating isn't the effect itself. It's that we're so bad at noticing it. After rereading, the text feels easy, and we mistake that ease for knowledge. But all you've learned is to recognize the page. Testing yourself feels awful, because every gap shows. In other words, the method that works is the one that feels as if it isn't working. If you choose how to study by how it feels, you'll choose badly.
There are a couple of qualifications. If you test yourself and remember almost nothing, there's not much to strengthen, so you do need to understand the material first. And you should check your answers, or you may practice your mistakes. Some people have also asked whether it works only for simple facts. The evidence suggests that it helps with more complex material as well, although the advantage isn't always as large.
So when I give you a short quiz on Monday, please don't think of it as a way of measuring you. Think of it as a favor. I realize that's a hard sell.`,
    [
      ask(`What aspect of the testing effect interests the professor most?`, `People's feelings about it are misleading`, `It works better for younger students`, `It was discovered by accident`, `It disappears after about a week`, `«It's that we're so bad at noticing it».`),
      ask(`What happened five minutes after the students had studied?`, `Those who had reread the text did better`, `Those who had tested themselves did better`, `The two groups did equally well`, `Both groups had forgotten most of the text`, `Сразу после — лучше у перечитавших, через неделю — наоборот.`),
      ask(`Why does the professor mention practicing mistakes?`, `To explain why answers should be checked`, `To argue against using simple facts`, `To show that quizzes can be too difficult`, `To describe what rereading leads to`, `Без проверки можно закрепить ошибку.`),
      ask(`What does the professor mean when she says, "that's a hard sell"?`, `Students may not welcome the quiz`, `The quiz will be very difficult`, `The textbook is too expensive`, `Few people believe the experiments`, `«Hard sell» = в этом трудно убедить: контрольная редко кажется подарком.`),
    ]),
  talk(10, `an anthropology`, 'male',
    `Professor: By about the thirteenth century, people had settled almost every habitable island in the Pacific, an area larger than all the world's land put together. They had no compass, no charts, and no metal. When Europeans arrived and asked themselves how this was possible, many found the obvious answer hard to accept. In the 1950s, a historian named Andrew Sharp argued that long voyages of this kind couldn't have been planned. In his view, people were blown off course, and now and then they were lucky.
You can see the appeal. There were no written records to contradict him. But there were people. On a few islands in Micronesia, navigators were still being trained in the old way, and one of them, Mau Piailug, agreed to do something rather brave. In 1976, he guided a reconstructed sailing canoe from Hawaii to Tahiti, about four thousand kilometers, without instruments. He'd never made that journey before. He watched where particular stars rose and set. When clouds hid the stars, he lay down in the hull and felt the direction of the ocean swells.
Now, let's be careful about what that shows. It proves that such a voyage was possible, not that it happened. For that, we need other evidence. Computer simulations suggested that drifting alone would almost never have brought people to places like Hawaii. And then there's the sweet potato. It comes from South America, and it was growing in Polynesia centuries before any European ship arrived. Somebody, it seems, went there and came back.
The voyage had another effect, which had nothing to do with winning an argument. When the canoe reached Tahiti, over fifteen thousand people were waiting on the shore. A skill that had nearly disappeared was suddenly something that young people wanted to learn, and today there are schools that teach it.`,
    [
      ask(`What is the talk mainly about?`, `Evidence that Pacific voyages were deliberate`, `The training of navigators in modern schools`, `The arrival of the first Europeans in Hawaii`, `The design of traditional sailing canoes`, `Спор: случайный дрейф или намеренная навигация.`),
      ask(`Why does the professor say, "But there were people"?`, `To introduce a source that Sharp had overlooked`, `To explain that the islands were already crowded`, `To point out that Sharp had many supporters`, `To suggest that written records had been destroyed`, `Письменных источников нет, зато живы сами носители навыка.`),
      ask(`According to the professor, what did the 1976 voyage prove?`, `That such a journey could be made without instruments`, `That people had sailed from Tahiti to South America`, `That the ancient voyages had been carefully planned`, `That the stars are more reliable than ocean swells`, `«Possible, not that it happened».`),
      ask(`Why does the professor mention the sweet potato?`, `It suggests that Polynesians reached South America`, `It was the main food carried on long voyages`, `It was brought to the islands by European ships`, `It shows how quickly plants can cross an ocean`, `Растение родом из Южной Америки, а в Полинезии росло задолго до европейцев.`),
    ]),
  talk(11, `a music`, 'female',
    `Professor: When an orchestra tunes, one instrument plays an A, and everyone else matches it. These days, that A is usually set at 440 vibrations per second, or somewhere close to it. It feels like a fact of nature. It's actually the result of a committee meeting in 1939, and before that, of about two hundred years of confusion.
In the eighteenth century, every town had its own A. We know this because some of the tuning forks survive, and so do the organs, and you can't easily retune an organ. A singer who traveled from one city to another might find the same song noticeably higher or lower. Nobody minded very much, because nobody had to play together over long distances.
Then, in the nineteenth century, the pitch began to creep upward. Why? A higher A makes string instruments sound more brilliant, and concert halls were getting bigger, so every orchestra had a reason to be just slightly brighter than its rival. And once your rival had done the same, you had to go up again. You can probably think of other competitions that work like that.
The people who suffered were the singers. You can put a new string on a violin, but you can't do that to a human being. They complained, loudly, as you'd expect, and in 1859 the French government did something remarkable. It passed a law setting the A at 435. Other countries followed, more or less, with slightly different numbers, until the international agreement on 440.
And did that settle it? Not entirely. Plenty of European orchestras now play at 442 or 443. Groups that perform baroque music often go down to 415. So if somebody tells you that 440 is the "natural" pitch, or, for that matter, that some other number has healing powers, you'll know what to say.`,
    [
      ask(`What is the main idea of the talk?`, `Standard pitch is a matter of agreement, not nature`, `Baroque music sounds better at its original pitch`, `Singers have always decided how orchestras tune`, `Modern orchestras are louder than those of the past`, `«It feels like a fact of nature» — но это решение комитета.`),
      ask(`How do we know that pitch used to vary from town to town?`, `Some old instruments and tuning forks still exist`, `Singers described the differences in their letters`, `A committee collected the information in 1939`, `Early concert programs mention the pitch used`, `Сохранились камертоны и органы, а орган трудно перенастроить.`),
      ask(`Why did pitch rise during the nineteenth century?`, `Orchestras competed to have a brighter sound`, `Singers preferred to perform at a higher pitch`, `Violin strings were made of a new material`, `Governments wanted all orchestras to match`, `Каждый хотел звучать ярче соперника.`),
      ask(`What does the professor suggest about numbers with "healing powers"?`, `There is no good reason to believe in them`, `They were used by orchestras in the past`, `They deserve to be studied more seriously`, `They are close to the pitch used in France`, `Ирония: раз высота — договорённость, особой силы в числах нет.`),
    ]),
  talk(12, `a biology`, 'male',
    `Professor: Tardigrades have become famous for being impossible to kill. You may have seen the headlines: they can live in boiling water, they can live in outer space, they'll outlive us all. I'm fond of them, too, but almost every one of those sentences contains the same mistake, and the mistake is the word "live."
An active tardigrade, one that's walking around in a wet piece of moss, is fairly delicate. Keep it in warm water, say, thirty-seven degrees, for a day, and quite a few will die. The amazing feats belong to a different state. When the moss dries out, the animal pulls in its legs, loses nearly all its water, and curls up into a tiny barrel that we call a tun. In that state, its metabolism practically stops. And it's the tun that survives the vacuum, the extreme cold, and the radiation. It isn't living in space. It's waiting.
So the interesting question becomes, how do you dry out a cell without destroying it? If you or I lost that much water, our proteins would stick together and our membranes would tear. For years, the favorite answer was a sugar called trehalose, which protects some other animals when they dry out. The trouble is that many tardigrades make hardly any of it. What they do have is a set of unusual proteins, which seem to form a kind of glass around the contents of the cell and hold everything in place until the water returns.
Does this matter outside the world of moss? It could. A lot of vaccines have to be kept cold all the way from the factory to the patient, and where there's no reliable electricity, that's often what goes wrong. If we could dry a vaccine the way a tardigrade dries itself, you could send it in an envelope. We aren't there yet, but several groups are working on it.`,
    [
      ask(`What mistake does the professor find in the headlines?`, `They confuse surviving with being active`, `They exaggerate the size of the animals`, `They describe the wrong kind of animal`, `They ignore the danger of boiling water`, `Ошибка в слове «live»: тихоходка в космосе не живёт, а пережидает.`),
      ask(`What does the professor say about active tardigrades?`, `They can be harmed by moderately warm water`, `They can survive for years without any food`, `They are more resistant than those in a tun`, `They are able to live without any moisture`, `При 37 градусах за сутки многие погибают.`),
      ask(`Why does the professor mention trehalose?`, `To present an explanation that proved insufficient`, `To name the substance that forms a protective glass`, `To explain what active tardigrades normally eat`, `To give an example of a sugar used in vaccines`, `Сахар был любимым объяснением, но у многих тихоходок его почти нет.`),
      ask(`What does the professor imply by saying that a vaccine could be sent "in an envelope"?`, `It would no longer need to be kept cold`, `It would be sent directly to the patients`, `It would be produced in smaller amounts`, `It would work faster than other vaccines`, `Высушенную вакцину не нужно охлаждать по дороге.`),
    ]),
]
