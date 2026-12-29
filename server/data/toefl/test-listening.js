import { ask, reply as r } from './helpers.js'

// Listening of the four simulation tests: Module 1 (everyone) and the harder
// Module 2 (rewritten 2026-12-29, level B2–C1; the rules are at the top of
// listening.js). The easier Module 2 stays in testN.js / testN-full.js: the
// exam gives it to people who found Module 1 hard. The right answer comes first
// here. Each module: 9 / 8 responses, 2 conversations, 2 / 1 announcements,
// 2 talks — 25 / 22 questions, as before.

const cr = (items) => ({ task: 'choose-response', title: 'Choose a Response', timeSec: items.length * 30, items })
const conv = (genders, script, questions) => ({ task: 'conversation', title: 'Listen to a Conversation', timeSec: 60, genders, script, questions })
const ann = (genders, script, questions) => ({ task: 'announcement', title: 'Listen to an Announcement', timeSec: 60, genders, script, questions })
const talk = (gender, script, questions) => ({ task: 'academic-talk', title: 'Listen to an Academic Talk', timeSec: 110, genders: { Professor: gender }, script, questions })

const WM = { Woman: 'female', Man: 'male' }

export const LISTENING_1 = {
  routing: [
    cr([
      r(`Do you want to split a taxi to the airport on Friday?`, `I'm actually taking the train this time.`, `It took me almost an hour to get there.`, `Friday's flight was completely full, too.`, `Yes, the airport is just past the stadium.`),
      r(`I can't seem to log in to the course page.`, `They changed all the passwords last night.`, `I took that course in my second year.`, `The page is torn, but you can still read it.`, `Then log out before you leave, please.`),
      r(`Weren't you going to study at Leo's place tonight?`, `He's come down with something.`, `He placed second in his group.`, `I studied there until midnight, yes.`, `It's a nice place for studying, I agree.`),
      r(`Would you rather present first or last?`, `I'd like to get it over with.`, `The last one was the best, I thought.`, `I presented on Tuesday with Hannah.`, `Yes, if nobody else would like to.`),
      r(`This chapter's a lot longer than I expected.`, `You can skip the section on methods.`, `I expected you a little earlier, too.`, `It took me longer to get here as well.`, `Then you'll be done with it in no time.`),
      r(`Who do I see about a lost key?`, `There's a form at the front desk.`, `I saw it on the table this morning.`, `The key is to start early enough.`, `He lost his about a week ago, too.`),
      r(`How was the career fair?`, `I left with more questions than I came with.`, `I think that's perfectly fair, don't you?`, `It's in the sports hall until five o'clock.`, `She's had a very long and successful career.`),
      r(`Could we go over the budget once more before we send it?`, `I've got a few minutes right now.`, `I went over there once last spring.`, `We sent more than we should have.`, `It was well under budget, they said.`),
      r(`I didn't realize the museum was free for students.`, `Only on weekdays, I'm afraid.`, `I'm free on most afternoons, too.`, `Then we should have paid less for it.`, `The students are free to go now.`),
    ]),
    conv(WM, `Man: Excuse me, is this where I pick up a replacement ID card?
Woman: It is. Did you upload a photo?
Man: Twice. It keeps saying "rejected," and it won't say why.
Woman: Let me look. Oh, I see. You're wearing headphones around your neck.
Man: Seriously? You can barely see them.
Woman: The computer can. It doesn't like hats, headphones, or, for some reason, striped shirts. I can take one here, but the printer's down until tomorrow morning.
Man: The thing is, I need to get into the library tonight. My group's meeting there at seven.
Woman: Then what you need is a day pass, not a card. I can write you one now, and you can pick up the card tomorrow.`, [
      ask(`Why was the man's photo rejected?`, `He was wearing something that is not allowed`, `He uploaded the same photo two times`, `The picture was too dark to be printed`, `The computer system was not working`),
      ask(`How will the man get into the library tonight?`, `With a temporary pass from the office`, `With the card that he picks up later`, `With help from a member of his group`, `With a card that the woman prints now`),
    ]),
    conv(WM, `Woman: Hi, can you print posters here? It's for the science fair.
Man: We can. What size?
Woman: The biggest you've got. I need it by noon tomorrow.
Man: The biggest takes two days, because we send it out. If you can live with the next size down, I can do it while you wait.
Woman: How much smaller is it?
Man: About a hand's width on each side. To be honest, at a fair, people stand so close that they can't take in the big ones anyway.
Woman: Okay, but my text was already pretty small.
Man: Then I'd cut some text before I'd pay for a bigger sheet. Do you have the file with you?
Woman: On my laptop. Give me half an hour with it.`, [
      ask(`Why does the man recommend the smaller size?`, `It can be ready in time for the fair`, `It is the only size he can print in color`, `It is what most of his customers choose`, `It costs half as much as the biggest one`),
      ask(`What will the woman probably do next?`, `Shorten the text on her poster`, `Look for a different print shop`, `Measure the space at the fair`, `Go home to fetch her laptop`),
    ]),
    ann({ Professor: 'female' }, `Professor: Before you go, a change for next week. We won't be in this room; we'll be in the computer lab, Room 210, because it's time you met the statistics software. It's free for students, and the link is on the course page. Now, I'd love to tell you that it installs in five minutes. It took me an evening. So if you want it on your own laptop, start this weekend, and not at five to nine on Tuesday. If your laptop is old, or if you simply have better things to do, don't bother; the lab computers already have it. All you'd lose is the chance to do the homework in bed.`, [
      ask(`Why does the professor say, "It took me an evening"?`, `To warn students to allow enough time`, `To apologize for being late with something`, `To suggest that the software is not useful`, `To explain why the class is being moved`),
      ask(`What does the professor say about installing the software?`, `It is convenient but not required`, `It must be done before next Tuesday`, `It has to be done in the computer lab`, `It works only on the newest laptops`),
    ]),
    ann({ Announcer: 'male' }, `Announcer: Good morning. Starting Monday, the campus shuttle will run every ten minutes rather than every twenty. Before you cheer, there's a trade-off. To make that possible, the shuttle will no longer stop at the medical center or at West Gate. If you live near West Gate, the closest stop is now the stadium, about a six-minute walk. Anyone with an appointment at the medical center can call the number on the back of their student card, and a car will pick them up at no charge. We'll try this until the end of March, and then we'll ask you what you think. Going by the emails so far, some of you haven't felt the need to wait.`, [
      ask(`What is the disadvantage of the new shuttle service?`, `It will stop at fewer places than before`, `It will run less often than it does now`, `It will no longer be free for students`, `It will take longer to reach the stadium`),
      ask(`What does the speaker imply at the end?`, `Some people have already complained`, `Most people support the new schedule`, `The change is going to be permanent`, `Emails will not be answered until March`),
    ]),
    talk('male', `Professor: In the 1970s, two psychologists asked a group of divers to learn a list of words. Some learned the list on the beach, and some learned it underwater. Later, they were tested, either in the same place or in the other one. Divers who'd learned underwater remembered more underwater. Those who'd learned on the beach did better on the beach. The idea is that when we store a memory, we store some of the surroundings along with it, and those surroundings can help us find it again.
It's a wonderful story, and it's in every textbook, including yours. Students usually draw a practical conclusion from it: study in the room where you'll take the exam. Well, you can try. But the effect in ordinary rooms is small, because one classroom is a lot like another. Nobody takes exams at the bottom of the sea. What's more, when a different team repeated the diving experiment a few years ago, they didn't find the effect at all.
If I were you, I'd draw the opposite conclusion. Study in several places. That way, the memory isn't tied to any one of them, and you'll have a better chance of finding it wherever you happen to be.`, [
      ask(`What is the talk mainly about?`, `How surroundings may influence memory`, `Why divers have an excellent memory`, `How to prepare a good word list`, `Why textbooks should be updated`),
      ask(`Why does the professor say, "Nobody takes exams at the bottom of the sea"?`, `To suggest that the finding has limited practical use`, `To make fun of the psychologists who did the study`, `To explain why the experiment was difficult to repeat`, `To point out a mistake that the divers had made`),
      ask(`What does the professor say about the more recent study?`, `It failed to produce the original result`, `It was carried out in ordinary classrooms`, `It showed an even stronger effect`, `It used a longer list of words`),
      ask(`What does the professor advise students to do?`, `Vary the places in which they study`, `Study in the room used for the exam`, `Avoid studying close to the sea`, `Return to the same place every day`),
    ]),
    talk('female', `Professor: You've probably noticed that a city feels hotter than the countryside around it. This is called the urban heat island, and if I asked you to explain it, I expect you'd say: traffic, air conditioners, all those people. They do contribute. But they aren't the main reason, and there's a clue that tells you so. The difference is greatest not at noon but after sunset.
Think about what happens at night. A field cools quickly. A city is made of concrete and asphalt, which have been soaking up heat all day, and now they let it go, slowly, for hours. The streets are narrow, so the heat that leaves one wall runs into another instead of escaping to the sky. And there are few plants. Plants cool the air by releasing water, much as you cool yourself by sweating.
This matters for a practical reason. In a heat wave, what harms people most is often not the hottest hour of the day but the fact that the night gives them no rest. So when a city announces that it's planting trees or painting its roofs white, please don't think of it as decoration.`, [
      ask(`What is the main purpose of the talk?`, `To explain why cities stay warm`, `To compare the climates of two cities`, `To describe the effects of city traffic`, `To suggest where new cities should be built`),
      ask(`Why does the professor mention sunset?`, `To offer evidence about the main cause`, `To explain when traffic is at its heaviest`, `To recommend a time to go outside`, `To show how measurements are made`),
      ask(`According to the professor, how do plants affect the air?`, `They cool it by giving off water`, `They keep heat from leaving the street`, `They release heat slowly at night`, `They protect walls from the wind`),
      ask(`What does the professor imply about white roofs?`, `They can help to protect people's health`, `They are chosen mainly for their appearance`, `They are more effective than planting trees`, `They are too expensive for most cities`),
    ]),
  ],
  upper: [
    cr([
      r(`You wouldn't believe how long I've been on hold with the registrar.`, `You'd be quicker walking over there.`, `I believe it's about two hours long.`, `Just hold on to it until they ask for it.`, `I'm glad you got through so quickly.`),
      r(`Shouldn't the results have been posted by now?`, `They're rechecking one of the questions.`, `I sent it by post the day before yesterday.`, `Yes, I was very pleased with my results.`, `They should be posted on the inside, not outside.`),
      r(`I'd have thought you'd be thrilled about the award.`, `I am — it just hasn't sunk in yet.`, `I thought about it before I applied.`, `They give it out every spring, I think.`, `It's a shame that I didn't win it.`),
      r(`Is there any way around the language requirement?`, `You could always sit the placement test.`, `Just go around the back of the building.`, `They require it in all three languages.`, `It's the only language I speak well.`),
      r(`He's not exactly known for answering emails, is he?`, `I've found that a phone call works better.`, `No, I don't know his exact email address.`, `He answered mine within about five minutes.`, `He's best known for his work on climate.`),
      r(`I've half a mind to drop the whole project.`, `Sleep on it before you do anything.`, `Half of it should be enough, I think.`, `I don't mind which half you give me.`, `Then I'll pick it up on my way home.`),
      r(`So we're presenting in the big hall after all?`, `Unless somebody changes their mind again.`, `After all of the other groups have finished.`, `It's the biggest present I've ever received.`, `No, the hall is a lot larger than this one.`),
      r(`How was I supposed to know she was standing right behind me?`, `I was trying to signal to you.`, `She's supposed to know it as well.`, `I'm right behind you on this one.`, `You were standing next to me, I think.`),
    ]),
    conv({ Student: 'female', Professor: 'male' }, `Student: Professor Ahmed, do you have a second? I've found the perfect report for my paper on solar energy, and I'm not sure I'm allowed to use it.
Professor: What makes you doubt it?
Student: It's published by a company that sells solar panels.
Professor: Ah. Well, that doesn't make it false.
Student: No, but if I were reading my own paper, that's the first thing I'd attack.
Professor: Good. Then attack it. Say who paid for it, right there in the text. And then look at where they got their numbers. Companies like that rarely measure anything themselves.
Student: You think they've taken them from somewhere else?
Professor: I'd bet on the government energy agency. If I'm right, you can cite the original, and your problem disappears. If I'm wrong, at least you'll know what you're dealing with.`, [
      ask(`Why is the student uncertain about the report?`, `Its publisher may have an interest in the results`, `Its numbers do not match those of the government`, `It has been criticized by other researchers`, `It was not written by a professional scientist`),
      ask(`Why does the professor want her to find where the numbers came from?`, `She might be able to use a more neutral source`, `She might discover that the company made them up`, `She needs a larger number of sources for her paper`, `She has misunderstood what the numbers mean`),
    ]),
    conv({ Student: 'male', Advisor: 'female' }, `Student: Thanks for seeing me. I've been offered a summer position at a research institute, and I have to answer by tomorrow.
Advisor: Congratulations! And yet you don't look like someone who's celebrating.
Student: Well, I'm still waiting to hear from the hospital, and that's the one I really want.
Advisor: When will they decide?
Student: Next Friday, they say. Would it be terrible to accept this one and then pull out if the other comes through?
Advisor: It happens, but people remember. It's a small field, and the institute has taken our students for years. I'd hate for you to be the reason it stopped.
Student: So I just let it go?
Advisor: I didn't say that. Have you told either of them about the other? Institutes extend deadlines all the time, and hospitals can move surprisingly fast when they think they're about to lose someone.`, [
      ask(`What does the advisor imply about accepting the offer and withdrawing later?`, `It could harm future students`, `It is not permitted by the college`, `It is common, so it causes no harm`, `It would upset the hospital`),
      ask(`What does the advisor suggest that the student do?`, `Be open with both of the employers`, `Turn down the institute's offer`, `Accept the offer before tomorrow`, `Wait until next Friday to reply`),
    ]),
    ann({ Professor: 'male' }, `Professor: A note about the final project before we start. Several of you have asked whether you can work alone. You can. I won't stop you, and I won't take off any points for it. But let me be clear about what you'd be choosing. The project was designed for three people, and it doesn't get smaller because you do. In the four years I've been teaching this course, eleven people have done it alone. Two of them got top marks. I also remember the other nine, because they were in my office in the last week of term. If your reason is that you had a bad experience in a group, come and talk to me first. I'm quite good at putting groups together, and I do take requests, discreetly.`, [
      ask(`What is the professor's attitude toward working alone?`, `He allows it but does not recommend it`, `He believes that it leads to higher marks`, `He plans to forbid it from next year on`, `He thinks it is suitable for most students`),
      ask(`Why does the professor mention nine people?`, `To suggest how difficult they found the project`, `To show how many of them received top marks`, `To explain how large the groups are going to be`, `To give the number of requests he has received`),
    ]),
    talk('female', `Professor: Here's an embarrassing fact about astronomy. When we add up everything we can see in a galaxy, the stars, the gas, the dust, there isn't nearly enough of it. The stars at the edge are moving so fast that they ought to fly off into space. They don't. So either there's something there that we can't see, or we've misunderstood gravity.
Most astronomers go for the first answer and call it dark matter. We need about five times as much of it as ordinary matter. Now, a skeptic would say, isn't that a little convenient? You can't make the numbers work, so you invent something invisible. And I have some sympathy, because we've been looking for a dark matter particle for decades, in very expensive detectors, and we've found nothing.
A minority prefers the second answer. Change the law of gravity slightly, for very weak forces, and the stars at the edge behave exactly as they should, with no invisible matter at all. For single galaxies, it works beautifully, better than it has any right to.
So why hasn't it won? Because of cases like the Bullet Cluster. There, two groups of galaxies have passed through each other. The gas, which is most of the ordinary matter, collided and was left behind in the middle. If gravity simply followed ordinary matter, that's where it should be strongest. But when we map the gravity, most of it has moved on, along with the galaxies, as if something heavy and invisible had sailed straight through. That's hard to explain by changing an equation. It doesn't prove what dark matter is. But if you ask me where to put your money, that's the picture I'd show you.`, [
      ask(`What is the main purpose of the talk?`, `To weigh two explanations of a puzzle`, `To announce the discovery of a particle`, `To describe how galaxies are formed`, `To explain why detectors are so expensive`),
      ask(`What does the professor say about the skeptic's objection?`, `She can understand why someone would raise it`, `She considers it a sign of poor education`, `She believes it has been answered by experiments`, `She thinks that only a minority should discuss it`),
      ask(`According to the professor, what is the strength of the second explanation?`, `It describes individual galaxies very well`, `It explains what happened in the Bullet Cluster`, `It predicts how many particles should exist`, `It does not require any change to existing laws`),
      ask(`Why is the Bullet Cluster important?`, `The gravity there does not match the visible matter`, `The gas there is moving faster than the galaxies`, `It contains more stars than any other cluster`, `It is where dark matter particles were detected`),
    ]),
    talk('male', `Professor: Does the language you speak change the way you think? In its strongest form, the idea says that if your language has no word for something, you can't think it. That version is dead, and I'd like to leave it buried. You've all had the experience of knowing exactly what you mean and not being able to find the word.
But a weaker version has come back to life, and there's some neat evidence for it. Russian has no single word for blue. Light blue is one color, dark blue is another, and speakers have to choose. In one experiment, Russian and English speakers looked at three blue squares and had to say, as fast as possible, which two were the same. When the squares fell on different sides of the Russian boundary, Russian speakers were faster. English speakers showed no such difference.
Here's the part I like. In a second round, people had to repeat a number silently to themselves while they did the task. That keeps the language part of the mind busy. And the Russian advantage disappeared. So it isn't that Russians have different eyes. It looks as if language was quietly helping them decide, and when it was given another job, the help stopped.
How much should we make of this? We're talking about a fraction of a second. I wouldn't use it to explain a nation's poetry, though people have tried. What it suggests to me is that language is less like a pair of colored glasses that you can never take off, and more like a friend who whispers in your ear.`, [
      ask(`What is the talk mainly about?`, `Evidence that language has a modest effect on thought`, `Reasons why some languages have more words for colors`, `Differences in eyesight between groups of people`, `Methods for learning the vocabulary of a new language`),
      ask(`What does the professor think of the strongest form of the idea?`, `It has been shown to be wrong`, `It deserves further research`, `It is true only of color words`, `It is supported by the experiment`),
      ask(`Why did some people have to repeat a number silently?`, `To prevent them from using language in the task`, `To help them remember the order of the squares`, `To test whether they were good at mathematics`, `To make the experiment more enjoyable for them`),
      ask(`Why does the professor compare language to a friend who whispers?`, `To suggest an influence that is slight and not constant`, `To explain why people talk to themselves when thinking`, `To argue that a second language is learned from friends`, `To show that language always controls what people see`),
    ]),
  ],
}

export const LISTENING_2 = {
  routing: [
    cr([
      r(`Are you going to finish that sandwich?`, `Help yourself — I'm full.`, `I finished it last night.`, `It's from the new café.`, `No, I'm going there now.`),
      r(`I think the projector's stopped working.`, `Is the cable plugged in all the way?`, `I stopped working there in the summer.`, `Then we can start the film right now.`, `The project works better without it.`),
      r(`Isn't Maya joining us for dinner?`, `She said she'd catch up with us later.`, `Yes, I made it myself this afternoon.`, `She joined the team back in September.`, `Dinner was better than I had expected.`),
      r(`What made you choose this university?`, `My sister wouldn't stop talking about it.`, `I made it in time for the first lecture.`, `You can choose up to three of them.`, `It was founded over a century ago.`),
      r(`Do you need this chair, or can I take it?`, `Someone's coming back for it, sorry.`, `I'll take two of them, if that's possible.`, `It's more comfortable than it looks.`, `Yes, they're both the same height.`),
      r(`I'm still waiting for the feedback on my essay.`, `She hands it back in class, I think.`, `I gave it back to the library already.`, `There's no need to wait for me, really.`, `I got the impression that you liked it.`),
      r(`Do you think it'll be cold up there?`, `I'm bringing a jacket just in case.`, `I caught one last week, but I'm better.`, `It's up there, next to the blue one.`, `I thought that it was very well done.`),
      r(`The line for tickets goes all the way around the corner.`, `Let's try again after the first act.`, `Turn left at the corner, then go straight.`, `Good, then we can walk straight in.`, `I've already lined them up by the wall.`),
      r(`Who's giving the talk this afternoon?`, `It's been moved to tomorrow, you know.`, `They gave it to me for my birthday.`, `I talked to them about it this morning.`, `About two hundred people, I should think.`),
    ]),
    conv(WM, `Woman: Ben, did you get through the reading for the seminar?
Man: The first article, yes. The second one lost me on page three.
Woman: The part about sampling?
Man: Is that what it was about?
Woman: Ha. Same here. Professor Novak said she'd go over it, but only if somebody asks. And nobody ever does, because we all assume that we're the only one who's lost.
Man: So ask.
Woman: Why me?
Man: Because she likes you. Okay, fine. What if we write down two or three questions tonight and take turns? Then neither of us looks like the one who didn't do the reading.
Woman: Deal. But you're going first.`, [
      ask(`According to the woman, why don't students ask questions?`, `They believe that everyone else understands`, `They think that the professor is unfriendly`, `They have usually not read the articles`, `They prefer to discuss the reading later`),
      ask(`What do the students agree to do?`, `Prepare some questions to share in class`, `Read the second article aloud together`, `Meet the professor before the seminar`, `Ask a classmate to explain the sampling`),
    ]),
    conv(WM, `Man: Hi, I'd like to book a tennis court for Saturday morning.
Woman: Let's see. I've got nine o'clock, or nothing until four.
Man: Nine's a bit early. My friend's coming in by train, and she doesn't get here until nine-thirty.
Woman: Well, if you book nine, you've got it until ten-thirty. You'd lose a little time, but you'd still have most of an hour.
Man: And if somebody cancels a later one?
Woman: You'd get a message, provided you're on the waiting list. But I'll be honest with you, nobody's canceled on a Saturday since the weather turned nice.
Man: All right, I'll take what I can get.
Woman: Good choice. And here's a tip: courts are held for fifteen minutes, so somebody has to be standing on it by nine-fifteen.`, [
      ask(`What does the woman imply about the waiting list?`, `It is unlikely to be of any help`, `It is only for early bookings`, `It has been closed since spring`, `It costs extra on Saturdays`),
      ask(`What will the man probably have to do on Saturday?`, `Arrive at the court before his friend does`, `Meet his friend at the station at nine`, `Play in the afternoon instead`, `Call the office to confirm his booking`),
    ]),
    ann({ Announcer: 'female' }, `Announcer: Attention, residents of North Hall. Tomorrow, between ten and noon, we'll be testing the fire alarm. It's going to go off several times, and it's going to be loud. You don't need to leave the building. However, and please listen to this part, if you hear it at any other time tomorrow, it isn't a test, and "I thought it was the test" won't impress the fire department. If you've got an exam to study for, the quiet room in South Hall will be open to you from nine. And if you have a pet that you're not supposed to have, I haven't said anything, but you might want to take it for a long walk.`, [
      ask(`What should residents do if the alarm sounds in the afternoon?`, `Leave the building at once`, `Ignore it until the evening`, `Go to the quiet room`, `Contact the front desk`),
      ask(`What does the speaker imply about pets?`, `Some residents are breaking a rule`, `They are welcome in South Hall`, `They are not frightened by the alarm`, `The rule about them has been changed`),
    ]),
    ann({ Professor: 'male' }, `Professor: One more thing. The midterm was going to be on Thursday the tenth. It's now on the seventeenth. I'd like to say that I did it out of kindness, but the truth is that the room was double-booked, and the dance department got there first. So you have an extra week. I've taught long enough to know what most of you will do with it, which is nothing until the sixteenth. For anybody who'd like to surprise me, I've put three old exams on the course page. They don't have answers. That's on purpose. Compare yours with a friend's, and if you can't agree, that's the question to bring to my office.`, [
      ask(`Why has the date of the midterm changed?`, `The room was not available`, `Students needed more time to study`, `The professor will be away that day`, `Three exams were on the same day`),
      ask(`Why do the old exams have no answers?`, `The professor wants students to discuss them`, `The professor has not had time to write them`, `The questions no longer match the course`, `The answers can be found in the textbook`),
    ]),
    talk('female', `Professor: Look out of any window on this campus and you'll see a path that no architect drew. It cuts across the corner of the lawn, it's made of mud, and it's the shortest way to the coffee. Planners call these desire paths, and they've argued for years about what they mean.
The traditional view is that they're a kind of misbehavior. You've provided a perfectly good sidewalk, people refuse to use it, so you put up a fence. The trouble with a fence is that people walk around it, and then you have two paths.
The other view is that a desire path is free information. A few hundred people have voted with their feet and told you where the sidewalk should have been. Some universities have taken this quite literally. They put up new buildings, planted grass, waited to see where it wore away, and only then laid the pavement.
It's an attractive idea, though I'd add a warning. A path shows you what's convenient for the people who already use a place. It can't tell you about someone in a wheelchair who looked at the slope and turned back. The people who never came don't leave any footprints. So, use it as evidence, by all means, but it isn't the whole of the evidence.`, [
      ask(`What is the talk mainly about?`, `What planners can learn from unofficial paths`, `How universities can protect their lawns`, `Why sidewalks are so expensive to build`, `Why people walk less than they used to`),
      ask(`What does the professor say about fences?`, `They often make the problem worse`, `They are useful around new buildings`, `They are cheaper than sidewalks`, `They are the most popular solution`),
      ask(`Why did some universities wait before laying the pavement?`, `To see which routes people would choose`, `To save money during construction`, `To give the new grass time to grow`, `To ask students for their opinions`),
      ask(`Why does the professor mention someone in a wheelchair?`, `To show that the evidence from paths is incomplete`, `To suggest that lawns are easier to cross than sidewalks`, `To explain why the architects chose a longer route`, `To give an example of someone who uses a desire path`),
    ]),
    talk('male', `Professor: Every autumn, monarch butterflies fly from Canada and the northern United States to a few mountain forests in central Mexico. It can be over four thousand kilometers. What makes this so strange is that none of them has ever been there. The ones that left Mexico in the spring are long dead. These are their great-grandchildren.
So nobody can be showing them the way. They have to be born with the instructions. We know that they use the sun as a compass, but think about what that requires. The sun moves. If you simply flew toward it, you'd go east in the morning and west in the afternoon. To hold a steady course, you need to know what time it is.
Researchers expected to find that clock in the brain, and there is one there. But the clock that matters for the compass turned out to be in the antennae. When scientists painted the antennae black, so that no light could get in, the butterflies still flew strongly in one direction. It just wasn't the right one. With clear paint, they were fine.
That explains how they fly south. How they find those particular forests, a few small spots on the map, we honestly don't know. Every time I teach this class, I hope that I'll have to change that last sentence.`, [
      ask(`Why does the professor say that these butterflies are great-grandchildren?`, `To show that the route cannot have been learned`, `To explain why the number of monarchs is falling`, `To prove that monarchs live longer than others`, `To compare the journeys north and south`),
      ask(`Why do the butterflies need to know the time?`, `The position of the sun changes during the day`, `They can fly only during the early morning`, `The forests are warm for only a few hours`, `They have to leave Canada on a certain date`),
      ask(`What was the purpose of the clear paint?`, `To check that paint itself was not the cause`, `To protect the antennae from strong sunlight`, `To make the butterflies easier to follow`, `To let more light than usual reach the clock`),
      ask(`What does the professor imply at the end?`, `An important question has not been answered`, `The class will be different next year`, `The explanation of the compass is wrong`, `The forests may soon disappear`),
    ]),
  ],
  upper: [
    cr([
      r(`I was just about to give up on you.`, `Sorry — the bus never showed up.`, `Don't give up, you're almost there.`, `I gave mine up a long time ago, too.`, `Thanks, but I've already got one.`),
      r(`Do you honestly expect me to carry all of this by myself?`, `I'll take the heavy ones.`, `I expect it'll arrive tomorrow.`, `Honestly, I made it myself.`, `Yes, they carry that brand here.`),
      r(`Let's not make a big deal of the grade, all right?`, `My lips are sealed.`, `It's a very good deal.`, `I made it all myself.`, `All right, let's call everyone.`),
      r(`I'd sooner write three essays than give one speech.`, `Funny — I'm exactly the other way around.`, `The sooner you hand them in, the better.`, `So would you like to give the first speech?`, `I've written three of them this week as well.`),
      r(`Did the landlord ever get around to fixing the heater?`, `We gave up and bought a small one.`, `He gets around mostly by bicycle.`, `No, it's around the corner from us.`, `Yes, and it's been freezing ever since.`),
      r(`It could have been worded a bit more politely, but she's got a point.`, `I just wish she hadn't said it in front of everyone.`, `The point of the pencil broke while she was writing.`, `So you think she's completely wrong about it, then?`, `Yes, I've never met anyone quite as polite as she is.`),
      r(`Are we still on for tomorrow?`, `As far as I'm concerned.`, `It's on the second shelf.`, `Yes, I turned it on.`, `We were on it all day.`),
      r(`I can't make heads or tails of these instructions.`, `They read as if a machine had translated them.`, `Then let's toss a coin to see who goes first.`, `I made mine out of paper, and it worked fine.`, `Yes, I thought they were very clear, too.`),
    ]),
    conv({ Student: 'female', Professor: 'male' }, `Student: Hi, I saw that you're looking for a research assistant.
Professor: I am. Have you taken Cell Biology?
Student: Not yet. I'm registered for the fall. But I spent last summer in a hospital lab, so I can handle samples, and I've kept records that other people had to rely on.
Professor: Hmm. To tell you the truth, I can teach anybody to handle samples. It's the second thing that caught my attention. The last person I hired was brilliant and never wrote anything down.
Student: I probably write down too much.
Professor: There's no such thing. All right. The posting says that Cell Biology is required, and I can't simply ignore that. What I can do is take you on as a volunteer until the fall, two afternoons a week, and turn it into a paid position once you're enrolled.
Student: Would I be able to think it over? I do need to earn something this summer.
Professor: Of course. Just don't take too long; there are two other people who'd say yes today.`, [
      ask(`What impressed the professor most about the student?`, `Her experience of keeping careful records`, `Her knowledge of cell biology`, `Her skill at handling samples`, `Her willingness to work without pay`),
      ask(`Why does the student hesitate to accept?`, `She cannot easily afford to work for free`, `She is not sure that she will pass the course`, `She would prefer to return to the hospital`, `She has been offered two other positions`),
    ]),
    conv({ Student: 'male', Professor: 'female' }, `Student: Professor Moore, about my lab report. I lost most of the points in the discussion section, and I thought my results were good.
Professor: Your results were excellent. They matched the textbook almost perfectly.
Student: So what went wrong?
Professor: Tell me how you got them.
Student: Well, the first two trials were way off, so we figured we'd messed something up, and we did a third one.
Professor: And in the report?
Student: I reported the third. Oh.
Professor: You see, I'd have been delighted to read about the first two. Why were they off? The temperature? The timing? That's a discussion. "Our results agreed with the textbook" isn't.
Student: I thought you'd take off points for the mistakes.
Professor: I took them off for the silence. Rewrite the section by Friday, with all three trials, and I'll read it again.`, [
      ask(`Why did the student lose points?`, `He did not mention the trials that had failed`, `He got results that differed from the textbook`, `He carried out fewer trials than were required`, `He handed in the report later than he should have`),
      ask(`What does the professor mean when she says, "I took them off for the silence"?`, `The student should have been open about problems`, `The student should have spoken more during the lab`, `The discussion section was much shorter than usual`, `The student should have asked for help much earlier`),
    ]),
    ann({ Announcer: 'male' }, `Announcer: This is for graduate students who are hoping for a travel grant. The deadline is the first of the month, and it's a real deadline; the system locks at midnight, and it doesn't care about your wireless connection. Last year, we turned down almost forty applications without reading a word of the proposal. In nearly every case, the reason was the same. The letter from the supervisor was missing. Your supervisor has to upload that letter personally, and supervisors, wonderful as they are, travel, and forget, and mean to do it tomorrow. So my advice is to give them a deadline of your own, and to make it a week earlier than ours. You don't have to tell them why.`, [
      ask(`Why were many applications rejected last year?`, `They were not complete`, `The proposals were too short`, `They arrived after midnight`, `Too many people had applied`),
      ask(`What does the speaker advise students to do?`, `Ask their supervisors for the letter early`, `Upload the letter for their supervisors`, `Submit the proposal before the letter`, `Avoid using a wireless connection`),
    ]),
    talk('female', `Professor: In 1993, a short paper reported that college students did slightly better on a particular puzzle, folding and cutting paper in their minds, after they'd listened to ten minutes of Mozart. The effect lasted about a quarter of an hour. That's all it said. Nothing about babies, nothing about intelligence in general. Within a few years, there were special recordings for newborns, and the governor of one American state had asked for money to send a compact disc to every new mother.
How did we get from one to the other? I think there were three steps. The newspapers dropped the details. Parents, understandably, wanted it to be true. And companies had something to sell them.
Meanwhile, other laboratories were trying to repeat the finding, and the results were mixed at best. Then somebody had a rather good idea. What if it isn't about Mozart? They compared it with a cheerful piece by Schubert, and with a passage from a Stephen King novel. People who liked the story better than the music did better after the story. So the most likely explanation is almost disappointing. If you're in a good mood and wide awake, you do a bit better on a puzzle, for a little while.
I don't tell you this to spoil Mozart for you. And I don't blame the original authors, who were quite careful. What I'd like you to notice is where the claim grew. It wasn't in the laboratory. So whenever you read that science has shown something wonderful, go back and find the first paper. It's usually shorter, and quieter, than you'd expect.`, [
      ask(`What is the professor's main point?`, `A small finding was exaggerated as it spread`, `Classical music improves children's intelligence`, `The original researchers misled the public`, `Newspapers should not write about science`),
      ask(`Why does the professor mention a governor?`, `To show how far belief in the effect had gone`, `To name the person who paid for the first study`, `To explain why other laboratories lost interest`, `To give an example of someone who had doubts`),
      ask(`What did the comparison with a story suggest?`, `Mood and alertness explain the effect`, `Stories are more useful than music`, `Only familiar music has an effect`, `The puzzle was too easy to be useful`),
      ask(`What does the professor advise students to do?`, `Look at the study on which a claim is based`, `Read only papers that are short and clear`, `Listen to music before solving a problem`, `Ignore studies that have not been repeated`),
    ]),
    talk('male', `Professor: We like to picture the artist as somebody alone in a studio, following an inner vision. If you'd described that to a painter in fifteenth-century Florence, he'd have wondered who was paying.
Paintings then were ordered, and we still have some of the contracts. They're wonderful reading, because they tell you what people thought they were buying. A contract might fix the size, the date, the number of figures. Very often, it said something about blue. The best blue, ultramarine, was made from a stone that came all the way from Afghanistan, and it could cost as much as gold. So a careful client would write down exactly which quality of blue was to be used, sometimes even its price per ounce, and where. For the robe of the Virgin, yes. For the sky, something cheaper would do.
If you look at a painting with that in mind, the color stops being just a color. A viewer at the time could see that robe and know what it had cost, and therefore how devoted, or how rich, the family was.
Now, over the course of the century, something shifts. The contracts talk less about gold and blue, and more about who's going to hold the brush. Clients begin to ask that the master paint the faces himself, and not leave them to his assistants. They're still paying for something expensive and visible. But what's expensive now is skill. You could say that this is where our idea of the artist begins. I'd only add that it didn't begin with the artists. It began with the customers.`, [
      ask(`What is the talk mainly about?`, `What contracts reveal about how art was valued`, `How painters in Florence learned to mix colors`, `Why wealthy families stopped ordering paintings`, `How artists managed to work without assistants`),
      ask(`Why did some contracts describe the blue in such detail?`, `Its quality affected the cost and showed wealth`, `Painters often forgot which color they should use`, `Blue was the most difficult color to paint with`, `The color of the sky had a religious meaning`),
      ask(`How did contracts change over the century?`, `They paid more attention to who did the painting`, `They gave painters more time to finish the work`, `They began to include more expensive materials`, `They no longer mentioned the painter's assistants`),
      ask(`What does the professor conclude about our modern idea of the artist?`, `It grew out of what buyers wanted`, `It was invented by a single painter`, `It was common before the fifteenth century`, `It has little to do with skill`),
    ]),
  ],
}

export const LISTENING_3 = {
  routing: [
    cr([
      r(`Is there somewhere around here I can charge my phone?`, `Try the tables along the back wall.`, `They charged me five dollars for it.`, `I'll phone you when I get there.`, `Yes, it's around ten past four.`),
      r(`Your brother's visiting this weekend, isn't he?`, `He had to put it off, actually.`, `I visited him back in October.`, `It's going to be a long weekend.`, `Yes, I'm visiting him on Sunday.`),
      r(`I can't read a word of my own handwriting.`, `You should've typed your notes.`, `I'll give you my word on that.`, `Then let me borrow your notes.`, `I read it twice, and I loved it.`),
      r(`Which of these two titles sounds better?`, `Neither one really says what it's about.`, `The sound was better in the front row.`, `I've read both of them more than once.`, `Yes, it sounds like a very good idea.`),
      r(`Did you remember to email the coach?`, `I ran into him at lunch instead.`, `I remember him from last season.`, `The coach leaves at half past six.`, `No, he hasn't written back to me.`),
      r(`There's hardly any milk left.`, `I'll pick some up on my way back.`, `It's on the left, behind the juice.`, `Good, so we won't need to buy any.`, `It was hard to find, but it's here.`),
      r(`How about if I do the research and you do the writing?`, `Could we do it the other way around?`, `I did my research at another university.`, `She writes about ten pages every day.`, `Because neither of us had the time.`),
      r(`Why's the parking lot so empty today?`, `It's a holiday for most people.`, `I parked right by the entrance.`, `There's a lot more to do today.`, `It holds about three hundred cars.`),
      r(`You'll need a coat if you're walking home.`, `Somebody's giving me a ride.`, `I need to walk a lot more.`, `I left home without eating.`, `It's a coat of white paint.`),
    ]),
    conv(WM, `Woman: Hi. I borrowed this calculator from the math department, and I'm afraid it's a little late.
Man: Let's see. It was due last Friday, so that's a five-dollar fine.
Woman: I know, I'm sorry. I was in bed with the flu all week.
Man: Oh, that's rough. Well, if you have a note from the health center, I can cancel it.
Woman: I didn't go. I just slept. I suppose I'll have to pay.
Man: Hang on. Did you email anybody that week? A professor, to say you weren't coming to class?
Woman: Two of them. Why?
Man: Forward me one of those. It doesn't have to be a doctor; it just has to be something written on the day. My boss only wants to know that people aren't making it up at the counter.
Woman: You're very kind.
Man: I've had the flu.`, [
      ask(`What does the man need in order to cancel the fine?`, `Written evidence from the time of the illness`, `A letter signed by the woman's doctor`, `Permission from the head of the department`, `An explanation of how she caught the flu`),
      ask(`What does the man mean when he says, "I've had the flu"?`, `He understands how the woman felt`, `He is worried about becoming ill again`, `He was also absent from work last week`, `He doubts that the woman was really ill`),
    ]),
    conv(WM, `Woman: Hi, is this the computer help desk? I can't get onto the Wi-Fi in my dorm room.
Man: Does it work in the hallway?
Woman: Perfectly. It's only in my room, and only since the weekend.
Man: Did you change anything over the weekend? Move the furniture, buy something new?
Woman: Well, I got a second-hand microwave. Don't tell me it's the microwave.
Man: Is it next to your desk?
Woman: It is my desk. I mean, my laptop sits right beside it. But I hardly ever have it on.
Man: Then it's probably not to blame. Some old ones do interfere, but only while they're running. Try this. Unplug everything you've brought in since Friday, and see if the signal comes back. If it does, plug things in again one at a time.
Woman: And if it doesn't?
Man: Then it's our problem, and I'll come over.`, [
      ask(`Why does the man ask about the weekend?`, `To find out what might have caused the problem`, `To arrange a good time to visit the woman`, `To check whether other students were affected`, `To learn whether the woman had been away`),
      ask(`What does the man say about the microwave?`, `It would cause trouble only when in use`, `It is not permitted in dorm rooms`, `It should be moved into the hallway`, `It is certainly the cause of the problem`),
    ]),
    ann({ Professor: 'female' }, `Professor: All right, a change to your reading list. The article for week eight, the one by Martinez, has gone behind a paywall. The library is negotiating, which in my experience means that we'll have it by summer. So I've replaced it with chapter eleven of the textbook. It covers the same idea, but, I'll be frank, it makes it sound a lot simpler than it is. Martinez spends ten pages on the cases where the theory fails, and the textbook gives them a footnote. I'll cover those cases myself in the lecture. What that means for you is that, for week eight, reading the chapter and skipping the lecture won't work. For some of you, I realize, that'll be a change of strategy.`, [
      ask(`What does the professor imply about the library?`, `It will not get the article in time`, `It has refused to pay for the article`, `It has lost its copy of the article`, `It will be closed until the summer`),
      ask(`Why is it important to attend the lecture in week eight?`, `The chapter leaves out something important`, `The professor will hand out copies of the article`, `The textbook contains a number of mistakes`, `Students will be tested on the footnotes`),
    ]),
    ann({ Announcer: 'male' }, `Announcer: Attention, library users. For the next two weekends, the library will stay open around the clock. That's the good news. The less good news is that we don't have enough staff to run the whole building all night, so between midnight and eight, only the first floor will be available, and the main door will be locked. To get in, use your student card at the side entrance, on Pine Street. Each card opens the door for one person. I mention this because last term, one card let in fourteen. The café will be open until two. After that, there's a coffee machine, and I'm told that the soup button is best avoided.`, [
      ask(`Why does the speaker mention "fourteen"?`, `To give an example of a rule being broken`, `To say how many people can enter at once`, `To explain why more staff are needed`, `To show how popular the library is`),
      ask(`What will be available at three in the morning?`, `The first floor and a coffee machine`, `The main entrance and the first floor`, `The café and the side entrance`, `The whole building except the café`),
    ]),
    talk('male', `Professor: An octopus can match the color of the sea floor in less than a second. We know how it's done, more or less. The skin contains thousands of tiny bags of pigment, and muscles pull them open or let them shrink. What we don't know is how the animal decides which color to use, because, as far as we can tell, the octopus is color-blind.
Let that sink in. Its eyes have only one type of light-sensitive cell. You need at least two to compare colors. It's as if a painter could produce a perfect copy of a sunset without ever having seen red.
There are a few suggestions. One is that the octopus doesn't match color at all, only brightness, and that brightness is usually good enough to fool a fish. That may be part of it, but it doesn't explain how close some of the matches are. Another has to do with the odd shape of its pupil. Different colors don't focus at quite the same distance, so an octopus might, in principle, judge a color by how blurred it looks. And then there's the strangest suggestion. The same light-sensitive protein that's found in the eye has turned up in the skin. Perhaps the skin does some seeing of its own.
I should stress that nobody's shown that any of this actually guides the behavior. For now, enjoy the problem.`, [
      ask(`What is the main topic of the talk?`, `A puzzle about how octopuses match colors`, `The way in which octopus skin produces color`, `The reasons why most fish are color-blind`, `The differences between an octopus and a fish`),
      ask(`Why does the professor mention a painter?`, `To emphasize how surprising the ability is`, `To explain how pigments are mixed in the skin`, `To suggest that octopuses enjoy bright colors`, `To describe an experiment with a picture`),
      ask(`What is a weakness of the idea about brightness?`, `It cannot account for very accurate matches`, `It works only if the fish are color-blind`, `It requires more than one type of cell`, `It ignores the shape of the pupil`),
      ask(`What does the professor say about the three suggestions?`, `None of them has been confirmed`, `The strangest is probably correct`, `They cannot all be true at once`, `They have all been tested on fish`),
    ]),
    talk('female', `Professor: How different is one cent from nothing? As a matter of arithmetic, about as close as two prices can get. As a matter of psychology, there's a canyon between them.
Researchers set up a table with two kinds of chocolate. One was a fine truffle, for fifteen cents. The other was an ordinary little chocolate, for one cent. Most people did the sensible thing and paid for the truffle. Then the researchers took one cent off both. So now the truffle cost fourteen, and the ordinary one was free. The difference between them hadn't changed. But now, more than two-thirds of the customers took the free one.
Why? One explanation is laziness: you don't have to look for your wallet. So the experiment was repeated in a cafeteria line, where people were paying anyway, and it still worked. It seems that "free" removes something other than cost. It removes the fear of making a bad choice. If I pay a cent and don't like it, I've been a little foolish. If it was free, what have I lost?
Well, quite possibly, a very good truffle. And that's the point I'd like you to take away. When an online store offers you free delivery if you'll only spend another twenty dollars, ask yourself what you'd have bought if delivery had simply cost five.`, [
      ask(`What is the main point of the talk?`, `People react to "free" in a special way`, `Customers prefer high-quality products`, `Small changes in price have no effect`, `Stores should give away more products`),
      ask(`Why was the experiment repeated in a cafeteria line?`, `To rule out another explanation`, `To test a larger group of customers`, `To sell more expensive chocolate`, `To compare students with shoppers`),
      ask(`According to the professor, what does a price of zero remove?`, `The worry about choosing badly`, `The need to compare two products`, `The pleasure of getting a bargain`, `The desire to buy anything else`),
      ask(`What does the professor imply about free delivery?`, `It can lead people to spend more than necessary`, `It is usually cheaper than paying five dollars`, `It is offered mainly for expensive products`, `It is less attractive than a lower price`),
    ]),
  ],
  upper: [
    cr([
      r(`I hate to be the one to say it, but we're not going to make it.`, `What if we cut the last two slides?`, `Great, then I'll tell them we'll be early.`, `I made it myself, so please be gentle.`, `Then you should let someone else go.`),
      r(`How on earth did you talk him into that?`, `It took me all of lunch.`, `He's in the talk right now.`, `It's an earth science class.`, `I'd rather you talked to him.`),
      r(`She's bound to notice the coffee stain on page two.`, `Then let's print that page again.`, `It's bound in dark blue leather.`, `She noticed me straight away, too.`, `I'll have mine black, if that's all right.`),
      r(`You know what they say about leaving things to the last minute.`, `I know, but I work better under pressure.`, `They said they'd be leaving in a minute.`, `Yes, I finished mine almost a week ago.`, `I don't know what they said, I wasn't there.`),
      r(`Wouldn't it be simpler to start from scratch?`, `Simpler, maybe, but not faster.`, `It started to itch this morning.`, `It'll only leave a small scratch.`, `Yes, it was very simple to use.`),
      r(`I was hoping you'd have changed your mind by now.`, `You'll need a better argument than that.`, `I change it about once every three months.`, `I hope that it'll be over by then, too.`, `Yes, I've still got exactly the same one.`),
      r(`If it's all the same to you, I'll take the early shift.`, `Be my guest — I'm no good before ten.`, `They're not the same, if you look closely.`, `Then you'd better sleep in tomorrow.`, `I took it to the same place as you did.`),
      r(`Nobody told me there'd be math involved.`, `It's only a bit of adding up.`, `They were involved from the start.`, `I told nobody, just as you asked.`, `Math was always my best subject.`),
    ]),
    conv({ Student: 'male', Professor: 'female' }, `Student: Professor Kaplan, I'd like to write my thesis on community gardens, but everybody tells me that it's too broad.
Professor: Everybody's right. What is it about gardens that you'd like to know?
Student: Whether they actually bring neighbors together. People always say that they do.
Professor: And how would you tell?
Student: I thought I'd interview gardeners. I've got a list of about thirty.
Professor: And they'll say that they've made friends, and they'll be telling the truth. But who joins a community garden?
Student: People who like to garden?
Professor: And who like company. So they might have made just as many friends in a choir.
Student: Hmm. So I'd need people who wanted to join and couldn't.
Professor: Now you're talking. Most of these gardens have waiting lists, you know. Some of them are years long.
Student: So half of my work's already been done for me.`, [
      ask(`What problem does the professor see in the student's original plan?`, `Gardeners may be sociable people to begin with`, `Gardeners may not be honest in the interviews`, `Thirty interviews are too many for one thesis`, `Other researchers have studied the same gardens`),
      ask(`Why does the professor mention waiting lists?`, `They could provide a group for comparison`, `They show how popular gardening has become`, `They might make it difficult to visit a garden`, `They explain why neighbors do not meet often`),
    ]),
    conv({ Student: 'female', Archivist: 'male' }, `Student: Hi. I'm writing about a strike that happened here in 1926, and I was told that you've got the local newspapers.
Archivist: We have, but they're too fragile to handle, so you'd be working from photographs. What have you found so far?
Student: Two accounts, and they can't both be true. One says that there were fifty strikers, and the other says five hundred.
Archivist: Let me guess. The first one was the Morning Post?
Student: How did you know?
Archivist: The owner of the Post was married to the factory owner's sister. I'd read it, but I'd read it as you'd read a letter from the management.
Student: So it was five hundred.
Archivist: I didn't say that. The other paper was printed by the union. What you want is somebody who had no reason to care. The police had to report how many officers they sent, and why, and those reports are two shelves down.`, [
      ask(`What does the archivist imply about the Morning Post?`, `It favored the side of the factory`, `It printed very few local stories`, `It was more reliable than the other paper`, `It was too fragile to be photographed`),
      ask(`Why does the archivist recommend the police reports?`, `They are likely to be more neutral`, `They describe the strike in more detail`, `They are easier to read than newspapers`, `They were written by the strikers themselves`),
    ]),
    ann({ Professor: 'male' }, `Professor: Before you leave, let me clear up some confusion about the peer reviews. You're going to read two papers by your classmates and write a page on each. I've had messages asking whether a harsh review will lower the other person's grade. It won't. I grade the paper, and I don't look at your review until I've finished. What I do grade is the review itself. So a page that says "great job, I loved it" isn't kind to anybody. It gives the writer nothing, and it gives you about a C. Equally, I don't want a list of misplaced commas. Find the weakest step in the argument, explain why it's weak, and suggest a repair. If you truly can't find one, tell me what the strongest objection would be, and how the writer has already answered it.`, [
      ask(`What were some students worried about?`, `That their criticism might hurt a classmate`, `That they would not finish reading in time`, `That their own papers would be made public`, `That their reviews would not count at all`),
      ask(`What does the professor consider a good review?`, `One that examines the reasoning of the paper`, `One that corrects as many errors as possible`, `One that encourages the writer with praise`, `One that is longer than a single page`),
    ]),
    talk('female', `Professor: There's a famous set of paintings that show people skating on the River Thames, with tents and food stalls out on the ice. They're often used to illustrate the Little Ice Age, the cool period that lasted, very roughly, from the fourteenth century to the nineteenth. I use them, too, but mostly as a warning.
The old London Bridge had so many thick supports that it acted almost like a dam. The water above it moved slowly, and slow water freezes. When the bridge was replaced in the 1830s, the river never froze over in the city again. So, yes, the winters were colder, but the paintings tell us at least as much about a bridge.
For better evidence, we turn to things that can't be influenced by architecture. Tree rings are narrow in cold summers. Glaciers leave piles of rock where they used to end. Put these together and the cooling is real, though it's modest, well under one degree on average, and it didn't happen everywhere at the same time.
What caused it? The sun was probably slightly weaker for part of the period. But the start is hard to explain that way. The ice sheets hold a better clue. There are layers of sulfur from a series of huge volcanic eruptions in the thirteenth century. Now, volcanic dust falls out of the sky within a few years, so how could it cool the climate for centuries? Possibly because the sea ice spread. Ice reflects sunlight, which keeps things cold, which preserves the ice. In other words, the volcanoes may have given the system a push, and the ice did the rest. "Little Ice Age" is a terrible name, by the way. It was neither an ice age nor, if you lived through it, little.`, [
      ask(`Why does the professor discuss the old London Bridge?`, `To show that the paintings can be misleading`, `To explain why the skating paintings are famous`, `To prove that the winters were not colder`, `To describe how rivers were crossed at that time`),
      ask(`According to the professor, what is true of the cooling?`, `It was small and varied from place to place`, `It was strongest in the city of London`, `It was greater than scientists had believed`, `It ended because the glaciers disappeared`),
      ask(`What role may sea ice have played?`, `It made the effect of the eruptions last longer`, `It prevented volcanic dust from spreading`, `It caused the volcanoes to become active`, `It weakened the light coming from the sun`),
      ask(`What does the professor think of the name "Little Ice Age"?`, `It gives the wrong impression`, `It should be used more widely`, `It describes the period fairly well`, `It was invented by the painters`),
    ]),
    talk('male', `Professor: In 1995, wolves were brought back to Yellowstone National Park after an absence of about seventy years. What happened next has become one of the most popular stories in ecology. The wolves ate some of the elk, and frightened the rest. The elk stopped standing around by the rivers, eating young willow trees. The trees grew back, and with them came birds, and beavers, until, in some versions, the wolves had changed the course of the rivers themselves. We call this a trophic cascade: remove or restore the animal at the top, and the effects tumble all the way down.
Cascades are real. There are lakes and coastlines where they've been demonstrated beyond any doubt. The question is whether Yellowstone is such a clear example, and here, I'm afraid, the film is better than the data.
For one thing, wolves weren't the only change. Bears and mountain lions increased in the same years, and they eat elk, too. Hunters outside the park were shooting more of them as well. For another, the early studies often measured the tallest young trees. If you measure only the tallest, you'll see wonderful growth. When researchers chose trees at random, the recovery was much weaker. And in places where the beavers had disappeared, the streams had cut so deep that the willows couldn't reach the water, wolves or no wolves.
That last point is the one I find important. It suggests that an ecosystem isn't a machine, where you put back the missing part and it runs again. By the time the part comes back, the rest has moved on. I'm very glad that the wolves are there. But I'd be sorry if people learned from this story that it's easy to repair what we break.`, [
      ask(`What is the professor's main point about Yellowstone?`, `The popular account is simpler than the evidence`, `The wolves have done more harm to it than good`, `Trophic cascades do not occur in nature`, `The park needs a larger number of wolves`),
      ask(`What was wrong with some of the early studies?`, `They looked at trees that were not typical`, `They were paid for by a film company`, `They counted elk outside the park`, `They ignored the growth of young trees`),
      ask(`Why does the professor mention bears and hunters?`, `To suggest other reasons for the decline in elk`, `To list the dangers that wolves have to face`, `To explain why wolves had left the park`, `To give more examples of trophic cascades`),
      ask(`What lesson does the professor want students to take from the story?`, `Damage to nature can be hard to reverse`, `Animals should never be moved to new areas`, `Ecosystems recover quickly if left alone`, `Films are a poor way to teach ecology`),
    ]),
  ],
}

export const LISTENING_4 = {
  routing: [
    cr([
      r(`Have you seen my notebook? It's got a green cover.`, `Someone handed one in at the desk.`, `I've covered most of it already.`, `Green has always suited you well.`, `I've seen that film at least twice.`),
      r(`Let's grab a coffee before the lecture.`, `There's a machine right outside the room.`, `The lecture was about coffee growers.`, `I grabbed the last seat by the door.`, `Then we'd better hurry, it's over now.`),
      r(`I'm not sure this is the right bus.`, `Let's ask the driver before it leaves.`, `Turn right just after the bus station.`, `You're right, it's a very nice one.`, `I'm sure I left it on the bus.`),
      r(`When does your lease run out?`, `I've already signed for another year.`, `I run in the park before breakfast.`, `We ran out of it earlier this week.`, `At least two people live there now.`),
      r(`Aren't these seats reserved?`, `Only the ones with a card on them.`, `Yes, she's always been rather shy.`, `I'd like to reserve two, please.`, `They're much softer than they look.`),
      r(`I've never been so tired in my life.`, `Did you work the night shift again?`, `Yes, I've lived here all my life, too.`, `I've never been there, either.`, `I'm glad you got a good night's sleep.`),
      r(`Could you turn that down a little?`, `Sorry, I didn't think it carried.`, `They turned me down last year, too.`, `It's down the hall, on your right.`, `I'd be happy to turn left instead.`),
      r(`Who taught you to cook like this?`, `I picked it up from videos, mostly.`, `I'd like it cooked a little longer.`, `She taught here for thirty years.`, `I thought it was you, to be honest.`),
      r(`Is the deadline today or tomorrow?`, `Midnight tonight, so you've got a few hours.`, `I was here yesterday, but not today.`, `The line gets shorter in the afternoon.`, `Yes, I'm almost certain that it is.`),
    ]),
    conv({ Man: 'male', Woman: 'female' }, `Man: Nina, are you taking Professor Grey's statistics class next semester?
Woman: I'd love to, but it filled up in about four minutes. I was number nine on the waiting list when I looked.
Man: Nine's not bad. Last year, a dozen people dropped it after the first problem set.
Woman: That's supposed to encourage me?
Man: Well, it means that you'd get in. The thing is, you need to go to class from day one, even though you're not enrolled. She doesn't let anybody in who's missed the first week.
Woman: So I'd do the reading and the homework for a course that I might not even be in.
Man: Two weeks, at most. And I still have her problem sets from last year, if you'd like to see what everyone was running away from.
Woman: Now that might actually help me decide.`, [
      ask(`Why does the man say that being number nine is "not bad"?`, `Many students leave the course early on`, `The professor usually opens a second class`, `The waiting list was longer last year`, `The class has more than nine free places`),
      ask(`What does the woman want to do before making up her mind?`, `Look at last year's assignments`, `Speak with Professor Grey`, `Attend class for two weeks`, `Check the list one more time`),
    ]),
    conv({ Man: 'male', Woman: 'female' }, `Man: Hi, I'd like to change my meal plan. I'm on the full one, and I only eat here at lunch.
Woman: Okay. The change period ended on Friday, but let me see what I can do. Why the change?
Man: I moved off campus, and I've got a kitchen now.
Woman: Oh, then you're fine. A change of address counts as a special case. I just need something with your new address on it.
Man: Would a phone bill do?
Woman: Perfect. Now, before you drop to the smallest plan, how many lunches a week are we talking about?
Man: Four, sometimes five.
Woman: The smallest covers three. After that, you'd pay the guest price, and by the end of the month, you'd have spent more than on the middle one.
Man: Huh. I'm glad you asked.`, [
      ask(`Why is the man allowed to change his plan?`, `He has recently moved`, `He asked before Friday`, `He has paid too much`, `He seldom eats lunch`),
      ask(`What does the woman imply about the smallest plan?`, `It would end up costing the man more`, `It is not available to new students`, `It includes too many meals for him`, `It can be used only by guests`),
    ]),
    ann({ Announcer: 'female' }, `Announcer: Good evening, students. As you can see from any window, the snow has arrived ahead of schedule. All classes before noon tomorrow are canceled. For afternoon classes, we'll decide by ten in the morning, and you'll get a message either way, so there's no need to call us. We do enjoy hearing from you, but six hundred of you called last time, and the line went down. The dining hall in the student union will open at eight, as usual, because the staff are staying overnight. If you see them, say thank you. The other dining halls will stay closed until the paths have been cleared.`, [
      ask(`What does the speaker ask students not to do?`, `Telephone to ask about classes`, `Walk on the paths in the morning`, `Leave messages during the night`, `Go to the student union early`),
      ask(`Why will one dining hall be able to open on time?`, `Its workers will already be there`, `Its paths will be cleared first`, `It has a larger staff than the others`, `It is close to the dormitories`),
    ]),
    ann({ Announcer: 'male' }, `Announcer: Hello, everyone. We're looking for volunteers for Open Day, on the twenty-first. If the words "guided tour" make you want to hide, stay with me for a moment. We've got plenty of guides. What we're short of is people who'll simply sit at a table and be asked questions. Visitors tell us every year that the tour was fine, but what they remember is ten minutes with a student who told them what the food is really like. You don't need to prepare anything, and we won't give you a script. In fact, we'd rather that you didn't sound as if you had one. It's three hours, there's lunch, and, yes, the lunch will be better than usual. We know who's coming.`, [
      ask(`What kind of volunteers are needed?`, `Students who can speak naturally with visitors`, `Students who have experience as tour guides`, `Students who can help to prepare the lunch`, `Students who can write a short speech`),
      ask(`What does the speaker imply about the food on campus?`, `It is improved for special occasions`, `It is what visitors like the most`, `It is free for all of the students`, `It is discussed during the tours`),
    ]),
    talk('female', `Professor: Why are chili peppers hot? It seems like a strange thing for a plant to do. A fruit exists to be eaten. An animal swallows it, wanders off, and leaves the seeds somewhere else. So why would you fill your fruit with something that hurts?
The answer is that it doesn't hurt everybody. The chemical, capsaicin, fits a pain sensor that mammals have. Birds have the same kind of sensor, but theirs doesn't respond to it. A bird can eat the hottest pepper in the world and feel nothing. And that suits the plant very well, because mammals chew, and crush the seeds, whereas birds swallow them whole, and carry them a good deal farther.
So for a while, we had a neat story. Hot peppers choose their customers. Then a researcher working in Bolivia noticed that some wild plants made hot fruit, and others of the same species, only a few hundred kilometers away, didn't. If heat were only about mammals, that would be puzzling, since there are mammals in both places. What was different was the rain. In the wetter areas, there was more of a fungus that destroys the seeds, and capsaicin slows it down. There, nearly all the plants were hot.
So which is it, mammals or fungus? I'd say that the question's badly put. Nothing in evolution says that a trait can have only one job. As for the one mammal that learned to enjoy the pain, and carried chili peppers to every corner of the globe, well, from the plant's point of view, that was a wonderful accident.`, [
      ask(`Why does the professor mention that mammals chew their food?`, `To explain why they are not useful to the plant`, `To explain why they feel pain more than birds do`, `To show that they prefer fruit with few seeds`, `To compare the size of mammals and birds`),
      ask(`What did the research in Bolivia suggest?`, `Capsaicin also protects seeds from disease`, `Hot peppers need less rain than others do`, `Mammals are absent from the wetter areas`, `The two groups of plants were not related`),
      ask(`What does the professor say about the question "mammals or fungus"?`, `Both answers could be right`, `Only one answer fits the evidence`, `It cannot be studied in the wild`, `It has been settled in favor of mammals`),
      ask(`What does the professor call "a wonderful accident"?`, `The fact that people came to like hot food`, `The discovery of a fungus in Bolivia`, `The way that birds carry seeds over long distances`, `The sensor that mammals and birds share`),
    ]),
    talk('male', `Professor: If you look at a map of the eastern United States, you can draw a line through a whole string of cities: Philadelphia, Baltimore, Washington, Richmond. It isn't the coast. It's the place where the rivers come down from the hills in a series of rapids. In the eighteenth century, a boat could come up from the sea as far as that, and no farther. So everything had to be unloaded and carried around the rapids. And where goods stop, people sell food, and rent rooms, and mend wheels. Towns grew up on those spots for a very good reason.
Here's what's interesting. That reason disappeared. First came canals, then railways, and by about 1900, nobody was carrying anything around a waterfall. You might have expected the towns to fade away. Two economists checked, and in general, they hadn't. Places that were once stopping points are still more crowded, today, than similar places nearby.
Why? Because by then, the town had become its own reason. People move to where the jobs are, companies move to where the workers are, and nobody wants to be the first to leave. Economists call this path dependence.
It's worth remembering when somebody asks you why a city is where it is. The honest answer is often, "Because of something that hasn't mattered for a hundred years."`, [
      ask(`Why did towns first develop in these places?`, `Goods could not travel any farther by boat`, `The land was better than it was on the coast`, `The rapids provided power for the railways`, `Travelers came to admire the waterfalls`),
      ask(`What did the two economists find?`, `The towns kept their advantage over time`, `The towns became smaller after 1900`, `The towns moved closer to the railways`, `The towns were no larger than others nearby`),
      ask(`What does the professor mean when he says that the town "had become its own reason"?`, `People came because others were already there`, `The town had built its own canals and railways`, `The town no longer needed any new companies`, `People had forgotten how the town had begun`),
      ask(`What is the main idea of the talk?`, `Past conditions can go on shaping where people live`, `Rivers are still the most important routes for trade`, `Cities should be moved when conditions change`, `Railways made the older cities less important`),
    ]),
  ],
  upper: [
    cr([
      r(`Remind me never to volunteer for anything again.`, `You said exactly the same thing last year.`, `I'll remind you on the morning before it.`, `Sure, what time would you like to start?`, `I've never been a volunteer there, either.`),
      r(`I'm told the second half of the course is where it gets interesting.`, `I only hope I last that long.`, `I'd like the other half, please.`, `Then I'm glad that we've finished it.`, `It gets dark by the second half.`),
      r(`You could cut the tension in that meeting with a knife.`, `I was glad I had an excuse to leave early.`, `I'd use a pair of scissors for that, I think.`, `It's good to hear that everyone was relaxed.`, `They're going to meet again to cut the budget.`),
      r(`Do you think she'd notice if I handed it in a day late?`, `She wrote down the time on mine.`, `She handed it to me yesterday.`, `I noticed that it was late, too.`, `It'll be ready in a day or so.`),
      r(`We're not out of the woods yet.`, `No, but the worst is behind us.`, `I love walking there in the fall.`, `Then turn left after the bridge.`, `Good, we can finally relax now.`),
      r(`I would have called, but I didn't want to wake you.`, `I was up all night with that report.`, `Please call me before you wake up.`, `Thanks for calling, it was no trouble.`, `I'll wake you at seven, if you'd like.`),
      r(`Is it worth going to the lecture if I've read the book?`, `She tends to argue with it, so yes.`, `It's worth about twenty dollars.`, `I've read the book as well, thanks.`, `Yes, the lecture went on for hours.`),
      r(`So much for a quiet evening.`, `How was I to know they'd bring a drum?`, `That much should be enough for everyone.`, `Yes, it's been wonderfully peaceful here.`, `I'd like a quiet room, if you've got one.`),
    ]),
    conv({ Student: 'female', Librarian: 'male' }, `Student: Hi. I need an article from a journal that you don't subscribe to.
Librarian: We can request it from another library. That usually takes three to five days.
Student: My paper's due on Friday.
Librarian: Then it might come in time, and it might not. Is it essential, or would it just be nice to have?
Student: I'm not sure. It's quoted in everything I've read, so I feel as if I should.
Librarian: Hmm. If everybody quotes it, then what do they quote? Is it always the same line?
Student: Now that you mention it, yes. Always the same two sentences.
Librarian: Then I'd want to see what comes after them. You'd be amazed how often the third sentence begins with "however." Look, the author's still teaching. People are usually flattered to be asked. Write to her for a copy, and I'll put the request in as well, just to be safe.`, [
      ask(`What does the librarian suggest about articles that are often quoted?`, `Their full meaning may have been overlooked`, `They are generally the most reliable sources`, `They are easy to find in other libraries`, `They should not be used in a student paper`),
      ask(`What will the student probably do next?`, `Contact the author of the article`, `Ask for more time to finish her paper`, `Subscribe to the journal herself`, `Choose a source that is easier to get`),
    ]),
    conv({ Student: 'male', Professor: 'female' }, `Student: Professor Lin, I'm struggling with my research question. I want to look at how social media affects teenagers.
Professor: Which social media, which teenagers, and what effect?
Student: That's what I'm struggling with.
Professor: All right. What made you interested in the first place? Not the academic reason. The real one.
Student: My sister, I suppose. She's fourteen. She deletes a photo if it doesn't get enough likes within an hour.
Professor: Now, that's something I haven't read a hundred times. How many is enough? Who decides? Does everybody do it, or only some of them?
Student: I could ask her friends.
Professor: You could ask teenagers who aren't your sister's friends, with their parents' permission, and with a form that the ethics committee has approved. That takes a month, so I'd start with the form.
Student: Before I've got the question?
Professor: You've got the question. You had it when you walked in.`, [
      ask(`Why does the professor ask for "the real reason"?`, `To help the student find a specific focus`, `To find out whether the student is honest`, `To suggest that the topic is not academic`, `To learn more about the student's family`),
      ask(`What does the professor advise the student to do first?`, `Apply for approval to do the study`, `Interview his sister and her friends`, `Read more studies of social media`, `Write a clearer research question`),
    ]),
    ann({ Announcer: 'female' }, `Announcer: This is a message for everyone in the West Campus apartments. The hot water will be off on Thursday, from eight in the morning until about four in the afternoon. I say "about" because last time, "four" turned out to be nine, and I've learned my lesson. Cold water won't be affected. If you'd like a hot shower, the gym has agreed to let residents in without a membership; just show your apartment key. And there's one more thing. A technician will need to get into the apartments with odd numbers, for ten minutes or so, to check the heater. You don't have to be at home, but if you've got a dog, we'd ask you to be, or to leave the dog with a friend. Our technician is very brave, but he's asked me to say so.`, [
      ask(`Why does the speaker say, "I've learned my lesson"?`, `The work may take longer than planned`, `She forgot to announce the work last time`, `The work was done on the wrong day before`, `She no longer lives in the apartments`),
      ask(`Who should be at home on Thursday?`, `Dog owners in certain apartments`, `Everyone in an odd-numbered apartment`, `Residents who need hot water`, `People who do not belong to the gym`),
    ]),
    talk('male', `Professor: Look at the top row of letters on your keyboard. Q, W, E, R, T, Y. It was laid out in the 1870s, for a machine that no longer exists, and nobody would arrange it like that today. So why do you still use it? Because everybody else does. You learned it because the keyboards had it, and the keyboards have it because you learned it.
That's a network effect: the more people use something, the more useful it is to each of them. One telephone is worthless. A million telephones are not. And there's a darker side to it. If you're the first to grow, you might win, even if you're not the best. Economists worry about this, for obvious reasons.
The keyboard is the standard example. The story goes that a much better layout, called Dvorak, came along in the 1930s, and we were locked out of it by habit. It's a great story. Unfortunately, when two economists went back to the evidence, they found that the most impressive tests of Dvorak had been run by, well, a man named Dvorak. Independent tests showed a much smaller advantage, or none.
Now, that doesn't mean lock-in never happens. But it should make you suspicious of how easily we believe in it. And history has plenty of networks that looked unbeatable and then emptied out in a few years. I can name some social media sites that you're too young to remember. If people can belong to two networks at once, and leaving is cheap, size protects you much less than you'd think.
So when you hear that some company "can't be beaten" because of its network, don't ask how many users it has. Ask how hard it is to leave.`, [
      ask(`Why does the professor mention telephones?`, `To illustrate how value depends on other users`, `To give an example of an outdated machine`, `To show that the best product usually wins`, `To explain why keyboards were first invented`),
      ask(`What did the two economists discover?`, `The case for the Dvorak layout had been weak`, `The Dvorak layout was faster than people thought`, `The first keyboard was designed in the 1930s`, `Most people had already changed to Dvorak`),
      ask(`Why does the professor mention old social media sites?`, `To show that a large network can still fail`, `To recommend that students avoid using them`, `To explain how a new network attracts users`, `To argue that they were better than new ones`),
      ask(`According to the professor, what best protects a network's position?`, `The difficulty of switching to another one`, `The total number of people who use it`, `The quality of the product it offers`, `The number of years it has existed`),
    ]),
    talk('female', `Professor: In March 1964, a young woman named Kitty Genovese was murdered in New York. Two weeks later, a newspaper reported that thirty-eight people had watched from their windows and that not one had called the police. It was a shocking story, and it launched a whole field of research. Two psychologists wondered whether the problem was not that people were heartless but that there were so many of them. If I'm the only witness, it's up to me. If there are thirty-eight of us, surely somebody's already called.
Their experiments supported this. People who thought that they were alone with someone in trouble usually helped, and quickly. People who believed that others were listening were slower, and many did nothing. That's the bystander effect.
But the newspaper story was wrong. There weren't thirty-eight people at their windows. Most of those who heard something didn't know what they were hearing, and it seems that at least one person did call. So here's an odd situation: a solid line of research, inspired by an event that didn't happen as described.
And lately, the picture's become more interesting. A few years ago, researchers went through security camera recordings of real arguments and fights in public places, in three countries. In nine cases out of ten, at least one stranger stepped in. And the more people were present, the more likely it was that somebody would.
Does that contradict the experiments? Not necessarily. Each person may well be less likely to act in a crowd. But a crowd contains more people, and you need only one. So if you're ever in trouble, the chances are better than the textbooks may have led you to believe. And if you want to improve them further, don't shout "somebody help." Point at someone.`, [
      ask(`What is the talk mainly about?`, `How ideas about helping in a crowd have developed`, `Why newspapers often report crimes incorrectly`, `How security cameras help to prevent violence`, `Why people in large cities are less kind to others`),
      ask(`What does the professor find odd about the research?`, `It was based on an inaccurate report`, `It ignored the results of experiments`, `It was carried out by journalists`, `It took place in only one country`),
      ask(`What did the security camera recordings show?`, `Strangers usually intervened in conflicts`, `Large crowds made fights more violent`, `People were slower to help than expected`, `Most fights were stopped by the police`),
      ask(`Why does the professor advise pointing at someone?`, `It makes one person feel responsible`, `It is quicker than calling the police`, `It helps the cameras to record the event`, `It frightens the person who is attacking`),
    ]),
  ],
}
