import { ask } from './helpers.js'
import { CR_SETS_4_6 } from './cr-sets.js'

// Listening, practice sets 4–6 (rewritten 2026-12-29, level B2–C1; the rules
// are at the top of listening.js). The right answer comes first here.

export const CHOOSE_RESPONSE_2 = CR_SETS_4_6

export const CONVERSATIONS_2 = [
  {
    task: 'conversation', title: 'Conversation · Practice 4', timeSec: 60, genders: { Man: 'male', Woman: 'female' },
    context: `Listen to a conversation between two students.`,
    script: `Man: Priya, have you looked at the shared document this morning?
Woman: No, why? Did Kevin finally add his section?
Man: He did. And it's good, actually. It's just that it's four pages long, and the entire report is supposed to be ten.
Woman: Four? We agreed on two each. What did he put in there?
Man: Everything. There's a whole page on the history of the company, which, I mean, it's interesting, but nobody asked for it.
Woman: Well, I don't want to be the one to cut it. Last time I touched his writing, he didn't speak to me for a week.
Man: What if we don't cut it? We could move the history into an appendix. It doesn't count toward the limit, and he gets to keep every word.
Woman: Oh, that's clever. You tell him, though. He likes you.`,
    questions: [
      ask(`What is the problem with Kevin's section?`, `It takes up too much of the report`, `It was added after the deadline had passed`, `It repeats what the others have written`, `It is written in a careless style`, `Четыре страницы вместо двух при лимите в десять. О качестве сказано: «it's good, actually».`),
      ask(`Why does the woman say, "he didn't speak to me for a week"?`, `To explain why she won't edit his work`, `To complain that Kevin is hard to reach`, `To suggest that Kevin leave the group`, `To show that Kevin works very slowly`, `Он обиделся на правки, поэтому она не хочет сокращать сама.`),
    ],
  },
  {
    task: 'conversation', title: 'Conversation · Practice 5', timeSec: 60, genders: { Student: 'male', Professor: 'female' },
    context: `Listen to a conversation between a student and a professor.`,
    script: `Student: Professor Grant, I was hoping we could talk about my midterm. I honestly don't understand the grade.
Professor: Sure. Do you have it with you? Ah, yes, I remember this one. You clearly know the theory. I could tell that from the first paragraph.
Student: That's why I was surprised. I couldn't find a single mistake marked.
Professor: Because there isn't one. Look at the question again. What does it ask you to do?
Student: "Use the theory to explain the case below." Oh. I never actually got to the case, did I?
Professor: You got there in the last two lines. I gave you as much credit for those as I could.
Student: So if I'd written half as much about the theory...
Professor: You'd have had time for the part that counts. Let's not waste a good mistake, though. Take last year's question, spend five minutes on an outline, just an outline, and bring it to me on Monday.`,
    questions: [
      ask(`Why did the student receive a low grade?`, `He hardly addressed what the question asked`, `He misunderstood an important part of the theory`, `He made several mistakes that were not marked`, `He ran out of time before writing about the theory`, `Теорию он знает и описал слишком подробно, а до случая почти не дошёл.`),
      ask(`Why does the professor want the student to write only an outline?`, `To practice planning an answer`, `To raise his grade on the midterm`, `To save her some time on marking`, `To review the theory once more`, `Его ошибка — распределение времени и плана, а не знания.`),
    ],
  },
  {
    task: 'conversation', title: 'Conversation · Practice 6', timeSec: 60, genders: { Student: 'female', Employee: 'male' },
    context: `Listen to a conversation between a student and an employee at the campus housing office.`,
    script: `Student: Hi. I put in a request for a room change three weeks ago, and I haven't heard a thing.
Employee: Three weeks is about normal, I'm afraid. What was the reason for the request?
Student: My roommate's a drummer. In theory, she only practices in the music building. In theory. I haven't slept since September.
Employee: I see. Well, noise requests go to the bottom of the pile unless there's been a report from your resident advisor. Has there?
Student: I didn't want to get her in trouble. She's actually really nice.
Employee: It's not a complaint against her. It just tells us that you tried to work things out first. Without it, honestly, you could be waiting until January.
Student: And with it?
Employee: I moved someone last Friday, and she'd filed hers on the Tuesday.`,
    questions: [
      ask(`Why has the student not spoken to her resident advisor?`, `She was worried about the effect on her roommate`, `She did not know that a report was required`, `She expected the housing office to contact her`, `She had already solved the problem by herself`, `«I didn't want to get her in trouble»: боялась навредить соседке.`),
      ask(`What does the employee imply about filing a report?`, `It would speed things up considerably`, `It would go on her roommate's record`, `It is the only way to change rooms`, `It has to be done on a Tuesday`, `Пример: подала во вторник, переехала в пятницу. «Only way» неверно: можно ждать до января.`),
    ],
  },
]

export const ANNOUNCEMENTS_2 = [
  {
    task: 'announcement', title: 'Announcement · Practice 4', timeSec: 60, genders: { Professor: 'male' },
    context: `Listen to an announcement in a class.`,
    script: `Professor: Before you pack up, the course evaluations opened this morning. I know, I know, you get one of these for every class, and you assume they go straight into a drawer. So let me tell you about last year. Two-thirds of the group wrote that the weekly quizzes made them anxious and taught them nothing. I didn't enjoy reading that. But you'll have noticed that you're not taking weekly quizzes. That said, "great class" doesn't help me, and neither does "boring." Tell me which week lost you, and why. It's anonymous, and I can't open the results until your grades are in, so you can afford to be honest. It closes on Sunday.`,
    questions: [
      ask(`Why does the professor mention the weekly quizzes?`, `To show that he acts on what students write`, `To explain how this year's grades are calculated`, `To announce that quizzes will begin next week`, `To suggest that last year's group was lazy`, `Студенты пожаловались, и тестов больше нет. Это довод: отзывы работают.`),
      ask(`What kind of comments does the professor want?`, `Detailed criticism of particular weeks`, `Short answers that are easy to compare`, `Suggestions for a new type of quiz`, `Positive remarks about the class`, `«Tell me which week lost you, and why». Общие слова не помогают.`),
    ],
  },
  {
    task: 'announcement', title: 'Announcement · Practice 5', timeSec: 60, genders: { Announcer: 'female' },
    context: `Listen to an announcement at the student union.`,
    script: `Announcer: Your attention, please. For those of you here for the international food festival, there's been a change of plan. You may have noticed that the tents on the main lawn are no longer where we put them. Given the wind, we're moving everything into the ballroom upstairs. The performances will start at three, as advertised. The food will take a little longer, because the kitchen up there can only handle four teams at a time, so please don't all arrive hungry at three o'clock. If you're on one of the cooking teams, find Marisol at the ballroom door; she has the new order. And if you were planning to volunteer for the cleanup on the lawn, we could use you now rather than at six.`,
    questions: [
      ask(`What does the speaker imply about the food?`, `It will not all be ready at the same time`, `It will be served outside, as was planned`, `There will be less of it than was advertised`, `It has to be finished before the performances`, `Кухня вмещает четыре команды за раз, поэтому еда будет появляться постепенно.`),
      ask(`Why are cleanup volunteers needed earlier than planned?`, `The wind has left things out of place`, `The festival is going to finish early`, `The ballroom has not been prepared yet`, `Too few people signed up for the evening`, `Палатки «no longer where we put them» = их разбросало ветром, лужайку надо убирать сейчас.`),
    ],
  },
  {
    task: 'announcement', title: 'Announcement · Practice 6', timeSec: 60, genders: { 'Lab instructor': 'female' },
    context: `Listen to an announcement at the beginning of a lab session.`,
    script: `Lab instructor: Morning, everyone. Goggles on, and then give me two minutes. You'll see that your benches have been rearranged. On Tuesday, someone in the other section stepped away to answer a message and left a burner on beside a stack of paper towels. Nobody was hurt, but it was a matter of luck, and I don't like depending on luck. So from today, two rules. If you leave your bench, for any reason, the flame goes off. Not "down." Off. And phones stay in the lockers, which some of you will find harder than the chemistry. The eyewash station has moved as well. It used to be by the windows, and by the windows is where you'll run if you haven't found the new one. So find it now, before we light anything.`,
    questions: [
      ask(`Why does the instructor describe what happened on Tuesday?`, `To explain why the rules have changed`, `To praise the way students reacted`, `To identify the person responsible`, `To show how to put out a small fire`, `Случай в другой группе — причина новых правил.`),
      ask(`Why does the instructor mention the windows?`, `Students might go to the wrong place in an emergency`, `The windows must be opened before the experiment`, `The benches used to block the way to the windows`, `Paper towels are now kept beside the windows`, `По привычке побегут туда, где станция была раньше. Поэтому её нужно найти заранее.`),
    ],
  },
]

export const ACADEMIC_TALKS_2 = [
  {
    task: 'academic-talk', title: 'Academic Talk · Practice 4', timeSec: 120, genders: { Professor: 'male' },
    context: `Listen to part of a talk in a geology class.`,
    script: `Professor: You all know the standard story of how caves form. Rainwater picks up carbon dioxide as it passes through the soil, it becomes a weak acid, and over a very long time it eats its way down through limestone. That's true of the great majority of caves, and if I asked you about it on an exam, you'd get full marks. But I'd like to show you some caves that don't fit.
Carlsbad Cavern, in New Mexico, has a chamber big enough to hold several football fields. It sits in a desert. Now, you could argue that the climate used to be wetter, and it was. But there's something else. A cave carved by running water normally shows signs of it, the way a riverbed does: channels, gravel, a recognizable direction of flow. In Carlsbad, geologists found almost none of that. What they did find was gypsum. Huge blocks of it, on the cave floor.
That turned out to be the clue. Gypsum is what you're left with when sulfuric acid reacts with limestone. And sulfuric acid doesn't come from rain. In this case, the source was gas rising from oil deposits deep below. When the gas met water containing oxygen, it formed an acid that's far stronger than anything soil can produce. So this cave was dissolved from below, not from above.
Why should you care? Partly because these caves are rare and spectacular. But mostly because of what it says about evidence. The gypsum had been noticed long before anyone understood it. People walked past it, wrote it down, and moved on, because everybody already knew how caves form.`,
    questions: [
      ask(`What is the main purpose of the talk?`, `To describe an exception to a familiar explanation`, `To prove that the usual account of caves is wrong`, `To explain why most large caves are in deserts`, `To compare the size of several famous caves`, `Обычная теория верна для большинства пещер. Карлсбад — исключение.`),
      ask(`Why does the professor mention a riverbed?`, `To suggest what was missing from Carlsbad Cavern`, `To explain where the gypsum had come from`, `To show that the desert once had many rivers`, `To describe the shape of the largest chamber`, `Следов текущей воды, как в русле реки, в пещере почти нет.`),
      ask(`According to the professor, what formed Carlsbad Cavern?`, `An acid produced by gas from deep underground`, `Rainwater that had passed through thick soil`, `Oil flowing slowly through cracks in the rock`, `Blocks of gypsum that collapsed and broke`, `Газ из нефтяных залежей + вода с кислородом = серная кислота.`),
      ask(`What point does the professor make at the end?`, `People can overlook evidence that they do not expect`, `Geologists should record everything that they find`, `Rare caves deserve better protection from visitors`, `New theories are usually accepted too quickly`, `Гипс видели и записывали, но не задумались: «все и так знали, как образуются пещеры».`),
    ],
  },
  {
    task: 'academic-talk', title: 'Academic Talk · Practice 5', timeSec: 120, genders: { Professor: 'female' },
    context: `Listen to part of a talk in a business class.`,
    script: `Professor: Here's a menu. A small popcorn costs three dollars, and a large costs seven. In a well-known classroom demonstration, most people buy the small. Now add a third option, a medium, for six fifty. Nobody in their right mind wants the medium. And yet, once it's on the board, a lot of people switch to the large. For fifty cents more, look how much you get! The medium is what we call a decoy. It's there to be rejected.
What makes this interesting is that it breaks a rule. If you prefer small to large, then adding an option you don't want shouldn't change your mind. Economists had assumed as much for a long time. The decoy suggests that we don't walk into the shop with a price in our heads. We build one on the spot, out of whatever we're shown.
So, should you all rush out and add a terrible product to your price list? Not so fast. When researchers tried to repeat these studies under more realistic conditions, the effect often shrank, and sometimes it disappeared. It works best when the choices are presented as neat numbers in a table, so that you can see at a glance that one option beats another. Give people actual popcorn to look at, or a brand they already love, and the decoy loses much of its power.
I still teach it, and I'll tell you why. It's a good reminder that comparisons are designed by somebody. But if a consultant offers to double your sales with one weird price, keep your hand on your wallet.`,
    questions: [
      ask(`What is the main topic of the talk?`, `How an unattractive option can affect choices, and its limits`, `Why customers generally prefer to buy the cheapest product`, `How to calculate the best price for three different sizes`, `Why economists no longer study the behavior of shoppers`, `Эффект приманки плюс его ограничения.`),
      ask(`What does the professor mean when she says the medium is "there to be rejected"?`, `Its purpose is to make another option look better`, `It should be removed because it does not sell`, `It is offered only to customers who complain`, `Its price was set too high by mistake`, `Средний размер не должен продаваться, он делает большой выгодным на вид.`),
      ask(`According to the professor, when is the effect strongest?`, `When options can be compared at a glance as numbers`, `When customers are already loyal to a certain brand`, `When customers can see the actual products`, `When the prices are higher than people expected`, `«Neat numbers in a table». Реальный товар и любимый бренд ослабляют эффект.`),
      ask(`Why does the professor say, "keep your hand on your wallet"?`, `To warn students about exaggerated claims`, `To recommend spending less on snacks`, `To suggest that consultants earn too much`, `To explain how a decoy increases sales`, `Предупреждение: обещаниям удвоить продажи одной ценой верить не стоит.`),
    ],
  },
  {
    task: 'academic-talk', title: 'Academic Talk · Practice 6', timeSec: 120, genders: { Professor: 'male' },
    context: `Listen to part of a talk in a literature class.`,
    script: `Professor: When people complain that Dickens is long, I sympathize, but I also think they're reading him wrong. Most of his novels came out in monthly parts, over about a year and a half. Imagine watching three seasons of a television series in one weekend and then complaining that it repeats itself. Of course it does. It was reminding you of what happened last month.
Publishing in parts did more than stretch the story. For one thing, it changed who could read it. A complete novel cost more than many working people earned in a week. A single part cost a shilling, and a shilling was possible, particularly if several people shared.
It also meant that Dickens was usually writing while the public was already reading. He was seldom more than a few numbers ahead. So when sales of Martin Chuzzlewit were disappointing, he could do something about it, and he packed his hero off to America. Scholars used to treat this as a slightly embarrassing story: the great artist chasing sales. I'd put it differently. A playwright hears the audience cough, and rewrites the scene. Nobody thinks less of the playwright. The monthly part gave a novelist something that novelists almost never have, which is a room full of people reacting.
There was a price, naturally. He couldn't go back. If he realized in part twelve that he should have planted a clue in part three, it was too late; part three was on ten thousand kitchen tables. That's why his working notes are so interesting. For the later novels, he planned each number on a sheet of paper, with little questions to himself about who should appear and what should be held back until next time.`,
    questions: [
      ask(`What is the talk mainly about?`, `How publishing in parts shaped Dickens's novels`, `Why Dickens is more popular than other novelists`, `How the price of books changed over a century`, `Why Dickens decided to travel to America`, `Влияние ежемесячных выпусков: читатели, реакция публики, ограничения.`),
      ask(`Why does the professor mention a television series?`, `To defend a feature that readers complain about`, `To argue that novels should be shorter today`, `To show that Dickens wrote mainly for money`, `To recommend a recent version of a novel`, `Повторы раздражают, если читать подряд, но выпуски выходили раз в месяц.`),
      ask(`What is the professor's view of Dickens's response to poor sales?`, `It resembled what people accept in the theater`, `It was an embarrassing moment in his career`, `It showed that he did not plan his novels at all`, `It damaged the quality of his later novels`, `Сравнение с драматургом: он слышит зал и переписывает сцену, и это нормально.`),
      ask(`What disadvantage of writing in parts does the professor describe?`, `Earlier sections could no longer be changed`, `Readers often lost interest before the end`, `Several people had to share a single copy`, `Notes for the later parts were often lost`, `«He couldn't go back»: часть три уже напечатана.`),
    ],
  },
]
