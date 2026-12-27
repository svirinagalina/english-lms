import { cw } from './helpers.js'

// Reading: Complete the Words, practice sets 25–36: a slightly harder level
// (academic vocabulary, longer gaps), marked in the title.

const hard = (n, text) => cw(`Complete the Words · Practice ${n} · Harder level`, text)

export const COMPLETE_WORDS_5 = [
  hard(25,
    'The placebo effect occurs when patients improve after receiving a treatment with no active ingredient. Researchers have {{observed}} that the effect is {{particularly}} strong in conditions that {{involve}} pain or anxiety. Merely {{expecting}} relief can cause the {{brain}} to release natural painkillers, {{although}} the underlying disease remains {{unchanged}}. For this reason, clinical {{trials}} routinely compare a new {{drug}} with a placebo to {{determine}} whether it is genuinely effective.'),
  hard(26,
    'Astronomers estimate that most of the matter in the universe cannot be seen. This invisible {{substance}}, known as dark matter, {{neither}} emits nor absorbs light. Its {{existence}} is inferred from the {{motion}} of galaxies, which rotate {{far}} too quickly to be {{held}} together by visible stars {{alone}}. Despite decades of increasingly {{sensitive}} experiments, physicists have not {{yet}} detected a dark matter {{particle}} directly.'),
  hard(27,
    'The Rosetta Stone, discovered in Egypt in 1799, allowed scholars to read hieroglyphs. The stone {{bears}} the same {{decree}} in three scripts, including ancient Greek, {{which}} scholars already understood. By {{comparing}} the versions, Jean-François Champollion {{demonstrated}} that hieroglyphs represented sounds {{as}} well as ideas. His {{breakthrough}}, announced in 1822, gave {{historians}} access to thousands of {{inscriptions}} that had remained unreadable {{for}} more than a millennium.'),
  hard(28,
    'Invasive species are organisms that spread rapidly after being introduced to a new environment. Because they often {{lack}} natural predators there, their {{populations}} can expand without any {{effective}} control. They compete with {{native}} species for food and {{habitat}}, sometimes driving them to {{extinction}}. Eradicating an established invader {{is}} costly and rarely successful, {{so}} many governments concentrate on {{prevention}}, inspecting cargo and restricting {{imports}} of certain plants and animals.'),
  hard(29,
    'Inflation is a general rise in prices that reduces the purchasing power of money. Moderate inflation {{is}} usually considered a sign {{of}} a healthy economy, {{whereas}} rapid inflation can quickly {{erode}} household savings. Central banks {{typically}} respond by raising interest {{rates}}, which makes borrowing more {{expensive}} and discourages spending. However, {{excessive}} increases may slow economic {{growth}} and lead to higher {{unemployment}}.'),
  hard(30,
    'Permafrost is ground that remains frozen for at least two consecutive years. It {{covers}} vast areas of the Arctic {{and}} stores enormous quantities of {{carbon}} in the form of {{partially}} decayed plants. As temperatures {{rise}}, microbes begin to break {{down}} this material, releasing carbon {{dioxide}} and methane into the {{atmosphere}}. These gases accelerate warming, {{which}} in turn thaws even {{more}} permafrost.'),
  hard(31,
    'Linear perspective transformed European painting during the early Renaissance. Artists discovered that {{parallel}} lines appear to meet {{at}} a single point on the horizon. By applying this {{principle}}, they could create a {{convincing}} illusion of depth on a flat {{surface}}. The architect Filippo Brunelleschi is {{generally}} credited with the first {{demonstrations}}, while Leon Battista Alberti {{later}} described the method in {{writing}}, making it accessible to {{painters}} throughout Italy.'),
  hard(32,
    'Hydrothermal vents are openings in the seafloor that release extremely hot, mineral-rich water. Scientists were {{astonished}} in 1977 to find {{entire}} communities of animals thriving {{around}} them in total darkness. {{Instead}} of relying on sunlight, these ecosystems {{depend}} on bacteria that obtain {{energy}} from chemicals such as {{hydrogen}} sulfide. The discovery challenged {{existing}} assumptions about life and {{raised}} the possibility that similar {{organisms}} could exist beyond Earth.'),
  hard(33,
    'Linguists warn that roughly half of the world\'s languages may disappear by the end of this century. A language {{becomes}} endangered when parents no {{longer}} pass it on to {{their}} children, often because a {{dominant}} language offers better economic {{opportunities}}. When the last fluent {{speaker}} dies, valuable knowledge about {{local}} plants, history, and customs {{may}} vanish as well. Consequently, {{researchers}} are working with communities {{to}} record and revive threatened languages.'),
  hard(34,
    'Cognitive dissonance is the discomfort people feel when their actions contradict their beliefs. To {{reduce}} this tension, individuals frequently {{adjust}} their attitudes rather than {{their}} behavior. A smoker, for {{instance}}, may come to believe that {{the}} health risks have been {{exaggerated}}. The theory, proposed by Leon Festinger {{in}} the 1950s, helps to {{explain}} why people sometimes defend {{poor}} decisions so strongly, even {{when}} the evidence is against them.'),
  hard(35,
    'Bats navigate in complete darkness by means of echolocation. They {{emit}} high-pitched calls and analyze the echoes that return from {{nearby}} objects. The delay between call {{and}} echo reveals the distance {{to}} an object, while subtle {{differences}} in frequency indicate its {{speed}} and direction. Some moths {{have}} evolved a remarkable defense: {{they}} produce clicks of their {{own}} that can interfere with a bat\'s {{signals}}.'),
  hard(36,
    'Dendrochronology is the science of dating wood by examining the growth rings of trees. A tree normally {{adds}} one ring each year, {{and}} the width of the {{ring}} reflects the weather conditions {{during}} that season. Wide rings {{suggest}} abundant rainfall, whereas narrow {{ones}} point to drought. By {{matching}} overlapping patterns from living {{trees}} and ancient timber, researchers {{have}} constructed continuous records that {{extend}} back more than twelve thousand years.'),
]
