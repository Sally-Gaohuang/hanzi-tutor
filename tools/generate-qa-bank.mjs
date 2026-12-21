// Generate the 2700-entry 汉字问答 bank: 27 chars × 100 templates
// (GPT A–J categories merged with Doubao rendering-engine approach:
// metadata in qa-meta.js + templates here + tags for search).
// Run: node tools/generate-qa-bank.mjs
// Writes ../qa-bank.json and the 跑 100题 sample for review.
import { writeFile } from "node:fs/promises";
import { CHAR_META, FAMILIES_META } from "../qa-meta.js";

const fam = (m) => FAMILIES_META.find((f) => f.name === m.family);
const mates = (m) => fam(m).members.filter((c) => c !== m.char);
const metaOf = (c) => CHAR_META.find((m) => m.char === c);
const mateList = (m) => mates(m).join("、");
const wordsList = (m) => m.words.map((x) => `${x.w}（${x.p}）`).join("、");
const otherRadicalMate = (m) =>
  CHAR_META.find((x) => x.char !== m.char && x.radical === m.radical) || null;
const RADICAL_EXAMPLES = { "氵":"河、海、洗","扌":"打、拍、抱","足":"跑、跳、踢","火":"灯、烧、炮",
 "衤":"裤、裙、袍","刂":"别、到、刨","讠":"说、话、请","日":"明、晴、晓","忄":"情、怕、快","目":"睛、眼、看",
 "虫":"蜻、蚂、蜂","饣":"饭、饶、饱","纟":"绕、红、线","爪":"爬、爱","口":"吧、吗、唱","父":"爸、爷",
 "耒":"耙、耕","女":"妈、姐、妹","口（两个口）":"骂","石":"码、砖","王":"玛、玩、球" };
const radLabel = (m) => (m.radicalName === "爪" ? "「爪」" : m.radicalName);
const WORD_GLOSS = { "眼睛":"看东西的器官", "蜻蜓":"一种有两对翅膀、常在水边飞的昆虫",
  "蚂蚁":"一种小小的昆虫，常成群搬食物", "玛瑙":"一种漂亮的石头，可以做首饰" };
const F7_DESCRIBE = new Set(["泡","炮","袍","晴","情","清","睛","晓","饶","妈","码","玛"]);
const TONE_OF = (p) => { const m2 = /[āēīōūǖ]/.test(p) ? 1 : /[áéíóúǘ]/.test(p) ? 2 : /[ǎěǐǒǔǚ]/.test(p) ? 3 : /[àèìòùǜ]/.test(p) ? 4 : 0; return m2; };
const TONE_WORD = {0:"轻声",1:"第一声",2:"第二声",3:"第三声",4:"第四声"};
function phoneticDiff(m) {
  const ph = m.phoneticPinyin, pt = TONE_OF(ph);
  const plain = (x) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const ini = (x) => (plain(x).match(/^(zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw])/) || [""])[0];
  const fin = (x) => plain(x).slice(ini(x).length);
  const diffs = [];
  if (ini(m.pinyin) !== ini(ph)) diffs.push(`声母不同（「${m.phonetic}」声母 ${ini(ph)}，「${m.char}」声母 ${ini(m.pinyin)}）`);
  if (fin(m.pinyin) !== fin(ph)) diffs.push(`韵母不同（「${m.phonetic}」韵母 ${fin(ph)}，「${m.char}」韵母 ${fin(m.pinyin)}）`);
  if (m.tone !== pt) diffs.push(`声调不同（「${m.phonetic}」${TONE_WORD[pt]}，「${m.char}」${TONE_WORD[m.tone]}）`);
  return diffs.length ? diffs.join("，") : "声母、韵母、声调都相同";
}
const samePlainMate = (m) =>
  CHAR_META.find((x) => x.char !== m.char && x.plain === m.plain) || null;

// Each template: (m) => [question, answer, intentKeywords[]]
// Quality rules: 声旁只说"提示读音"; no forced antonym/idiom/homophone
// (fallback wording); 口诀标注记忆方法; short answers, SG primary level.
const CATEGORIES = [
["A 拼音读音", [
 (m)=>[`「${m.char}」怎么读？`,`「${m.char}」读 ${m.pinyin}。组词：${m.words[0].w}（${m.words[0].p}）。`,["读","拼音"]],
 (m)=>[`「${m.char}」是第几声？`,`「${m.char}」读 ${m.pinyin}，是${m.toneName}。`,["读","声调"]],
 (m)=>[`「${m.char}」的声母是什么？`,`「${m.char}」（${m.pinyin}）的声母是 ${m.initial}。`,["读","声母","拼音"]],
 (m)=>[`「${m.char}」的韵母是什么？`,`「${m.char}」（${m.pinyin}）的韵母是 ${m.final}。`,["读","韵母","拼音"]],
 (m)=>[`「${m.char}」的拼音怎么写？`,`「${m.char}」的拼音是 ${m.pinyin}：声母 ${m.initial}，韵母 ${m.final}，${m.toneName}。`,["读","拼音"]],
 (m)=>[`读「${m.char}」时，嘴巴要注意什么？`,`读 ${m.pinyin}：先发声母 ${m.initial}，再接韵母 ${m.final}，注意${m.toneName}。慢慢读三遍：${m.pinyin}、${m.pinyin}、${m.pinyin}。`,["读","拼音"]],
 (m)=>[m.poly?`「${m.char}」有几个读音？`:`「${m.char}」只有一个读音吗？`,
   m.poly?`${m.poly}。记住游戏里的读音 ${m.pinyin}。`:`在游戏里「${m.char}」读 ${m.pinyin}，先记这一个读音就够了。`,["读","多音字"]],
 (m)=>{const s=samePlainMate(m);return [`哪个字和「${m.char}」读音接近？`,
   s?`「${s.char}」读 ${s.pinyin}，和「${m.char}」（${m.pinyin}）读音接近。看偏旁分意思：「${m.char}」是${m.radicalName}，「${s.char}」是${s.radicalName}。`
    :`「${m.char}」的声旁「${m.phonetic}」读 ${m.phoneticPinyin}，读音接近。记住：声旁提示读音，偏旁提示意思。`,["读","同音","区别"]];},
 (m)=>[`「${m.words[0].w}」怎么读？`,`「${m.words[0].w}」读 ${m.words[0].p}，意思是 ${m.words[0].en}。`,["读","组词"]],
 (m)=>[`听一听：${m.pinyin} 是哪个字？`,`${m.pinyin} 是「${m.char}」，意思是${m.meaningZh}。组词：${m.words[0].w}。`,["读","猜","听"]],
]],
["B 偏旁部首", [
 (m)=>[`「${m.char}」的偏旁是什么？`,
   m.radicalName==="爪"?`「${m.char}」的偏旁是「爪」，${m.radicalMeaning}。`
   :`「${m.char}」的偏旁是「${m.radical}」，叫${m.radicalName}，${m.radicalMeaning}。`,["偏旁"]],
 (m)=>[m.radicalName==="爪"?`「爪」是什么意思？`:`「${m.radical}」（${radLabel(m)}）是什么意思？`,
   `${radLabel(m)}${m.radicalMeaning}。看到带「${m.radical}」的字，先想一想是不是和这方面有关。例子：${RADICAL_EXAMPLES[m.radical]}。`,["偏旁","意思"]],
 (m)=>[`为什么「${m.char}」带${radLabel(m)}？`,
   m.particle?`「${m.char}」是语气词，放在句尾。口字旁提示它和说话的语气有关，但它本身没有实在的意思，要看它在句子里的作用，如「${m.words[0].w}」。`
   :`因为${radLabel(m)}${m.radicalMeaning}，给意思线索；「${m.char}」在「${m.words[0].w}」里${m.sense}。偏旁只提示意思范围，确切意思看词语。`,["偏旁","为什么"]],
 (m)=>{const o=otherRadicalMate(m);return [`还有哪个字带${radLabel(m)}？`,
   o?`「${o.char}」（${o.pinyin}）也带${radLabel(m)}。带${radLabel(m)}的字，意思常常${m.radicalMeaning}。`
    :`游戏里带${radLabel(m)}的字先记「${m.char}」。以后遇到带「${m.radical}」的字，意思多半${m.radicalMeaning}。`,["偏旁","家族"]];},
 (m)=>[`「${m.char}」的偏旁在左边还是右边？`,
   m.char==="刨"?`「刨」的偏旁「刂」在右边，声旁「包」在左边，这是特别的一点，要记牢。`
   :m.structure==="上下结构"?`「${m.char}」是上下结构，偏旁「${m.radical}」在上边，声旁「${m.phonetic}」在下边。`
   :m.structure==="半包围结构"?`「${m.char}」是半包围结构，偏旁「${m.radical}」半包着声旁「${m.phonetic}」。`
   :`「${m.char}」是左右结构，偏旁「${m.radical}」在左边，声旁「${m.phonetic}」在右边。`,["偏旁","结构"]],
 (m)=>[`去掉${radLabel(m)}，「${m.char}」剩下什么？`,`去掉「${m.radical}」，剩下声旁「${m.phonetic}」（${m.phoneticPinyin}），它提示读音。`,["偏旁","拆字"]],
 (m)=>[`「${m.char}」的部首是什么？`,m.radicalName==="爪"?`查字典时「${m.char}」按部首「爪」查。`:`查字典时「${m.char}」按偏旁「${m.radical}」（${radLabel(m)}）查。形旁和部首常常是同一个，先记这个。`,["偏旁","部首","字典"]],
 (m)=>[`看到${radLabel(m)}，可以猜什么？`,`可以猜意思范围：带${radLabel(m)}的字，意思常常${m.radicalMeaning}。比如「${m.char}」在「${m.words[0].w}」里${m.sense}；猜完要看词语确认。`,["偏旁","猜","意思"]],
 (m)=>[`「${m.char}」和「${mates(m)[0]}」偏旁一样吗？`,
   `不一样。「${m.char}」是${radLabel(m)}（${m.radicalMeaning}），「${mates(m)[0]}」是${radLabel(metaOf(mates(m)[0]))}。声旁都是「${m.phonetic}」，读音接近，偏旁不同，意思通常不同。`,["偏旁","区别","家族"]],
 (m)=>[`怎样记住「${m.char}」的偏旁？`,`${m.tip}`,["偏旁","记字","口诀"]],
]],
["C 形声字奥秘", [
 (m)=>[`「${m.char}」是形声字吗？`,`是。「${m.char}」由${m.radicalName}（提示意思）和声旁「${m.phonetic}」（提示读音）组成。记住：形旁提示意思，声旁提示读音。`,["形声字","声旁"]],
 (m)=>[`「${m.char}」的声旁是什么？`,`声旁是「${m.phonetic}」（${m.phoneticPinyin}），提示读音，所以「${m.char}」读 ${m.pinyin}，和「${m.phonetic}」接近。`,["声旁","读"]],
 (m)=>{const d = phoneticDiff(m); const same = d.startsWith("声母、韵母、声调都相同");
   return [same?`「${m.char}」读 ${m.pinyin}，和声旁「${m.phonetic}」${m.phoneticPinyin} 一样吗？`
                :`为什么「${m.char}」读 ${m.pinyin}，和「${m.phonetic}」${m.phoneticPinyin} 不完全一样？`,
   same?`一样：声母、韵母、声调都相同。但声旁只是提示读音，家族里其他字会有不同。记准实际读音：「${m.char}」读 ${m.pinyin}。`
        :`声旁只是提示读音，不保证完全一样。这里${d}。记准实际读音：「${m.char}」读 ${m.pinyin}，不要读成「${m.phonetic}」的 ${m.phoneticPinyin}。`,
   ["声旁","读","为什么"]];},
 (m)=>[`「${m.char}」哪一部分提示意思？`,`${m.radicalName}「${m.radical}」提示意思，${m.radicalMeaning}；声旁「${m.phonetic}」提示读音。`,["形声字","偏旁"]],
 (m)=>[`「${m.char}」哪一部分提示读音？`,`声旁「${m.phonetic}」（${m.phoneticPinyin}）提示读音；${m.radicalName}提示意思。`,["形声字","声旁"]],
 (m)=>[`不认识「${m.char}」时，怎么猜？`,`先拆：${m.radicalName}${m.radicalMeaning}，猜意思；声旁「${m.phonetic}」${m.phoneticPinyin}，猜读音接近 ${m.pinyin}。猜完再查证。`,["猜","形声字"]],
 (m)=>[`「${m.char}」和家族里的字有什么共同点？`,`它们声旁都是「${m.phonetic}」，读音接近；偏旁不同，意思通常不同。${m.family}家族有：${fam(m).members.join("、")}。`,["家族","声旁"]],
 (m)=>[`形声字有什么好处？`,`好处是好猜、好记：形旁提示意思，声旁提示读音。比如「${m.char}」，看${m.radicalName}猜意思，看「${m.phonetic}」猜读音 ${m.pinyin}。`,["形声字","方法"]],
 (m)=>[`「${m.phonetic}」加${m.radicalName}，变成什么字？`,`变成「${m.char}」，读 ${m.pinyin}，意思是${m.meaningZh}。`,["造字","猜"]],
 (m)=>[`所有带「${m.phonetic}」的字读音都一样吗？`,`不完全一样，声旁只提示读音。${m.family}家族：${fam(m).members.map(c=>`${c} ${metaOf(c).pinyin}`).join("、")}，读音接近但不完全相同。`,["声旁","家族","读"]],
]],
["D 字义理解", [
 (m)=>[`「${m.char}」是什么意思？`,`「${m.char}」（${m.pinyin}）意思是${m.meaningZh}。英文：${m.meaningEn}。组词：${m.words[0].w}。`,["意思"]],
 (m)=>[`「${m.char}」用英文怎么说？`,`「${m.char}」英文是 ${m.meaningEn}。组词「${m.words[0].w}」是 ${m.words[0].en}。`,["意思","英文","english"]],
 (m)=>[`「${m.words[0].w}」是什么意思？`,`「${m.words[0].w}」（${m.words[0].p}）意思是 ${m.words[0].en}。例句：${m.sentences[0]}`,["意思","组词"]],
 (m)=>[`什么时候会用到「${m.char}」？`,`说到${m.meaningZh}的时候。比如：${m.sentences[0]}`,["意思","造句"]],
 (m)=>[m.antonym?`「${m.char}」的反义词是什么？`:`「${m.char}」有反义词吗？`,
   m.antonym?`${m.antonym}。`:`「${m.char}」没有很常用的反义词，不用硬记。先记意思：${m.meaningZh}，组词：${m.words[0].w}。`,["意思","反义词","区别"]],
 (m)=>[`「${m.char}」和「${mates(m)[0]}」意思有什么不同？`,
   `「${m.char}」${m.meaningZh}（${radLabel(m)}）；「${mates(m)[0]}」${metaOf(mates(m)[0]).meaningZh}（${radLabel(metaOf(mates(m)[0]))}）。看偏旁和词语一起分。`,["意思","区别","家族"]],
 (m)=>[`用一句话说清「${m.char}」的意思。`,`「${m.char}」就是${m.meaningZh}。记住组词「${m.words[0].w}」，意思就记住了。`,["意思"]],
 (m)=>[`「${m.char}」在「${m.words[0].w}」里是什么意思？`,
   m.particle?`「${m.char}」在「${m.words[0].w}」里是语气词，放在句尾，没有实在的意思，只改变说话的语气。`
   :m.bound?`「${m.char}」${m.sense}。整个词「${m.words[0].w}」英文是 ${m.words[0].en}，不要单独拆开解释。`
   :`在「${m.words[0].w}」里，「${m.char}」${m.sense}。整个词「${m.words[0].w}」英文是 ${m.words[0].en}。`,["意思","组词"]],
 (m)=>[`小朋友怎样记住「${m.char}」的意思？`,
   m.particle?`记住它的位置和用法：「${m.char}」是语气词，放在句尾读轻声。读例句「${m.sentences[0]}」，感受句子的语气。`
   :m.bound?`「${m.char}」要放在词里记：先记「${m.words[0].w}」（${m.words[0].en}）；${radLabel(m)}只给线索（${m.radicalMeaning}），不要单独拆开解释。`
   :m.link?`分开记：${m.link}。${m.tip}`
   :`分开记：${radLabel(m)}只给线索（${m.radicalMeaning}），「${m.char}」在「${m.words[0].w}」里${m.sense}。${m.tip}`,["意思","记字"]],
 (m)=>[`「${m.char}」的意思和偏旁有关系吗？`,
   m.particle?`有提示作用：口字旁和说话有关，但「${m.char}」是语气词，没有实在的意思，不能把偏旁的意思当成字的意思。`
   :m.bound?`有联系，但要放在词里理解：「${m.char}」在「${m.words[0].w}」里${m.sense}；${radLabel(m)}只给线索（${m.radicalMeaning}）。`
   :m.link?`有联系，但不相等：${m.link}。`
   :`有联系，但不相等：${radLabel(m)}只提示${m.radicalMeaning.replace(/^和/,"和")}这一类意思，「${m.char}」在「${m.words[0].w}」里${m.sense}，确切意思要看词语。`,["意思","偏旁"]],
]],
["E 组词搭配", [
 (m)=>m.particle?[`「${m.char}」常放在句子的哪里？`,`「${m.char}」是语气词，常放在句尾读轻声，如「${m.words[0].w}」「${m.words[1].w}」。它不是用来组词的，要看它在句子最后的作用。`,["语气词","句尾"]]
   :[`「${m.char}」可以组什么词？`,`可以组：${wordsList(m)}。先记「${m.words[0].w}」。`,["组词"]],
 (m)=>m.particle?[`举一个「${m.char}」在句尾的例子。`,`「${m.sentences[0]}」「${m.char}」在句尾读轻声 ${m.pinyin}。`,["语气词","句尾"]]
   :[`用「${m.char}」组一个词。`,`「${m.words[0].w}」（${m.words[0].p}），意思是 ${m.words[0].en}。`,["组词"]],
 (m)=>m.particle?[`「${m.char}」最常见的句尾用法是哪个？`,`「${m.words[0].w}」最常见。例句：${m.sentences[0]}`,["语气词","句尾"]]
   :[`「${m.char}」最常用的词是哪个？`,`「${m.words[0].w}」（${m.words[0].p}）最常用。例句：${m.sentences[0]}`,["组词"]],
 (m)=>m.words.length>1
   ?[`「${m.words[m.words.length-1].w}」是什么意思？`,`「${m.words[m.words.length-1].w}」（${m.words[m.words.length-1].p}）意思是 ${m.words[m.words.length-1].en}。`,["组词","意思"]]
   :[`「${m.char}」还能组别的词吗？`,`「${m.char}」最常用的词就是「${m.words[0].w}」（${m.words[0].p}），先把这一个记牢。`,["组词","意思"]],
 (m)=>m.particle?[`「${m.char}」可以放在句首吗？`,`不可以。「${m.char}」是语气词，要放在句尾，如「${m.words[0].w}」。放在句首句子就不通顺了。`,["语气词","句尾"]]
   :[`「${m.char}」放在词的前面，可以组什么？`,
   m.words.find(w=>w.w.startsWith(m.char))?`可以组「${m.words.find(w=>w.w.startsWith(m.char)).w}」（${m.words.find(w=>w.w.startsWith(m.char)).p}）。`
   :`「${m.char}」常放在词的后面，如「${m.words[0].w}」。先记这个词。`,["组词"]],
 (m)=>m.particle?[`「${m.char}」放在句尾，有什么作用？`,`${m.sense}。比如「${m.sentences[0]}」读的时候「${m.char}」读轻声。`,["语气词","句尾"]]
   :[`「${m.char}」放在词的后面，可以组什么？`,
   m.words.find(w=>w.w.endsWith(m.char))?`可以组「${m.words.find(w=>w.w.endsWith(m.char)).w}」（${m.words.find(w=>w.w.endsWith(m.char)).p}）。`
   :`「${m.char}」常放在词的前面，如「${m.words[0].w}」。先记这个词。`,["组词"]],
 (m)=>[m.idiom?`有带「${m.char}」的成语吗？`:`「${m.char}」有成语吗？`,
   m.idiom?`有：${m.idiom}。`:`「${m.char}」没有很常用的成语，不用硬凑。记组词就好：${wordsList(m)}。`,["组词","成语"]],
 (m)=>[`「${m.words[0].w}」和「${m.words[1]?m.words[1].w:m.words[0].w}」哪个更常用？`,
   `两个都常用。先记「${m.words[0].w}」，再记「${m.words[1]?m.words[1].w:m.words[0].w}」。`,["组词"]],
 (m)=>m.particle?[`考试时「${m.char}」要注意什么？`,`注意位置：放在句尾读轻声，如「${m.sentences[0]}」不要把它当成组词的字。`,["语气词","考试"]]
   :[`考试时「${m.char}」常组什么词？`,`常组「${m.words[0].w}」。写句子时可以用：${m.sentences[0]}`,["组词","考试"]],
 (m)=>m.particle?[`读一读带「${m.char}」的句子。`,`${m.sentences.join("")}「${m.char}」在句尾读轻声。`,["语气词","读"]]
   :[`用「${m.char}」组词，再读一遍。`,`${wordsList(m)}。每个词读两遍，记住「${m.words[0].w}」。`,["组词","读"]],
]],
["F 造句应用", [
 (m)=>[`用「${m.words[0].w}」造句。`,`可以这样说：「${m.sentences[0]}」`,["造句","组词"]],
 (m)=>[`用「${m.char}」造一个句子。`,`「${m.sentences[0]}」`,["造句"]],
 (m)=>[`再用「${m.char}」造一个不同的句子。`,`「${m.sentences[1]}」`,["造句"]],
 (m)=>[`读句子「${m.sentences[0]}」，「${m.words[0].w}」在这里是什么意思？`,
   m.particle?`「${m.words[0].w}」里「${m.char}」是${m.sense}。读句子时感受它的语气。`
   :m.bound?`「${m.words[0].w}」在这里指${WORD_GLOSS[m.words[0].w]}（英文 ${m.words[0].en}）。「${m.char}」要和整个词一起记，不要单独拆开解释。`
   :`「${m.words[0].w}」在这里指${m.sense}（英文 ${m.words[0].en}）。把这个意思放回句子里读一遍，就懂了。`,["造句","意思","理解"]],
 (m)=>[`把「${m.words[0].w}」放进一句话里。`,`「${m.sentences[0]}」先读一遍，再换一个主语自己说一句。`,["造句"]],
 (m)=>[`写作文时怎样用「${m.char}」？`,`先组词「${m.words[0].w}」，再写完整句：「${m.sentences[0]}」`,["造句","作文"]],
 (m)=>{const q = m.sentences[0];
   const kind = m.particle ? "语气" : /[？?]$/.test(q) ? "问句" : F7_DESCRIBE.has(m.char) ? "描写" : "动作";
   const prompt = kind==="语气" ? `「${m.char}」要放在句子的哪里？语气才对？`
     : kind==="问句" ? `用「${m.words[0].w}」提问，句子要怎样写？`
     : kind==="描写" ? `用「${m.words[0].w}」写描写句，要说清什么？`
     : `用「${m.words[0].w}」写动作句，要说清什么？`;
   const ans = kind==="语气" ? `「${m.char}」是语气词，放在句尾读轻声。比如：「${q}」不要把「${m.char}」放在句首或词中间。`
     : kind==="问句" ? `把要问的事情说清楚，句尾用问号。比如：「${q}」`
     : kind==="描写" ? `说清描写的是什么、怎么样。比如：「${q}」`
     : `说清谁在做、做什么，事情写完整。比如：「${q}」`;
   return [prompt, ans, ["造句"]];},
 (m)=>[`用「${m.words[1]?m.words[1].w:m.words[0].w}」说一句话。`,`可以说：「${m.sentences[1]}」`,["造句","组词"]],
 (m)=>[`口头造句：「${m.char}」。`,`参考答案：「${m.sentences[0]}」你也可以换个说法，只要用对「${m.words[0].w}」。`,["造句","口头"]],
 (m)=>[`造句时「${m.char}」容易写错吗？`,`注意偏旁${m.radicalName}，不要写成家族里的其他字。写完读一遍：「${m.sentences[0]}」`,["造句","易错"]],
]],
["G 易错辨析", [
 (m)=>[`「${m.char}」和「${mates(m)[0]}」怎样分？`,
   `看偏旁：「${m.char}」${radLabel(m)}，${m.sense}；「${mates(m)[0]}」${radLabel(metaOf(mates(m)[0]))}，${metaOf(mates(m)[0]).sense}。声旁相同，形旁只提示意思范围，确切意思要看词语。`,["区别","易错","家族"]],
 (m)=>[`「${m.char}」最容易和哪个字混？`,
   `容易和家族字混：${mateList(m)}。它们声旁都是「${m.phonetic}」，要看偏旁分：「${m.char}」是${m.radicalName}。`,["区别","易错"]],
 (m)=>[`写「${m.char}」时最容易错在哪里？`,`容易把偏旁写错或漏写。记住${m.radicalName}「${m.radical}」${m.radicalMeaning}，声旁是「${m.phonetic}」。`,["易错","写","笔画"]],
 (m)=>[`「${m.char}」在「${m.words[0].w}」里读 ${m.pinyin}，不要读成什么？`,
   m.g4?`${m.g4}。读音要跟着词语记。`
   :`不要读成声旁「${m.phonetic}」的 ${m.phoneticPinyin}。声旁只提示读音，「${m.char}」在「${m.words[0].w}」里读 ${m.pinyin}。`,["易错","读"]],
 (m)=>{const s=samePlainMate(m);return [`读音接近的「${m.char}」和${s?`「${s.char}」`:"同音字"}，写的时候怎样分？`,
   s?`读音接近，看偏旁和意思：「${m.char}」${m.meaningZh}，组词${m.words[0].w}；「${s.char}」${s.meaningZh}，组词${s.words[0].w}。`
    :`「${m.char}」读 ${m.pinyin}。遇到读音接近的字，看偏旁分意思：${m.radicalName}${m.radicalMeaning}。`,["区别","同音","易错"]];},
 (m)=>[`选字填空：我喜欢（ ）步。应该选哪个字？`,
   m.char==="跑"?`选「跑」：跑步。足字旁和脚有关。`
   :`先想意思再看偏旁。比如「跑步」选足字旁的「跑」；「${m.char}」是${m.radicalName}，组词「${m.words[0].w}」，意思对得上才选。`,["易错","选字","考试"]],
 (m)=>[`「${m.char}」的偏旁写错了会变成什么？`,`偏旁一换，就变成家族里的另一个字，意思会变。写「${m.char}」一定要写${m.radicalName}。`,["易错","偏旁","写"]],
 (m)=>[`怎样检查自己有没有写对「${m.char}」？`,`三查：偏旁是${m.radicalName}吗？声旁是「${m.phonetic}」吗？组词「${m.words[0].w}」读得通吗？`,["易错","检查"]],
 (m)=>[`「${m.char}」和「${mates(m)[mates(m).length-1]}」读音一样吗？`,
   m.pinyin===metaOf(mates(m)[mates(m).length-1]).pinyin
     ?`读音一样：都是 ${m.pinyin}。声旁相同、声调也相同，要看偏旁和词语分意思。`
     :`不完全一样：「${m.char}」${m.pinyin}，「${mates(m)[mates(m).length-1]}」${metaOf(mates(m)[mates(m).length-1]).pinyin}。声旁相同，读音有不同，记准每个字的实际读音。`,["区别","读","家族"]],
 (m)=>[`老师提醒：「${m.char}」要注意什么？`,`注意三点：读音 ${m.pinyin}，偏旁${m.radicalName}，组词「${m.words[0].w}」。`,["易错","考试"]],
]],
["H 书写笔画", [
 (m)=>[`「${m.char}」有几画？`,`「${m.char}」共 ${m.strokes} 画。`,["笔画","写"]],
 (m)=>[`「${m.char}」是什么结构？`,`「${m.char}」是${m.structure}：${m.radicalName}和声旁「${m.phonetic}」组成。`,["结构","写"]],
 (m)=>[`写「${m.char}」先写哪一部分？`,
   m.structure==="上下结构"?`先写上边的「${m.radical}」，再写下边的「${m.phonetic}」。先上后下。`
   :m.char==="刨"?`先写左边的声旁「包」，再写右边的偏旁「刂」。先左后右。`
   :m.structure==="半包围结构"?`先写外边的「${m.radical}」，再写里边的「${m.phonetic}」。`
   :`先写左边的${m.radicalName}「${m.radical}」，再写右边的声旁「${m.phonetic}」。先左后右。`,["写","笔顺"]],
 (m)=>[`「${m.char}」写的时候要注意什么？`,
   m.structure==="上下结构"?`${m.structure}，共 ${m.strokes} 画。上边「${m.radical}」写小一点，下边「${m.phonetic}」稳住重心。`
   :m.structure==="半包围结构"?`${m.structure}，共 ${m.strokes} 画。先写「${m.radical}」，再写里边的「${m.phonetic}」，不要写出格子。`
   :m.char==="刨"?`${m.structure}，共 ${m.strokes} 画。左边声旁「包」稍宽，右边偏旁「刂」稍窄。`
   :`${m.structure}，共 ${m.strokes} 画。左边${m.radicalName}稍窄，右边声旁「${m.phonetic}」稍宽。`,["写","笔画"]],
 (m)=>[`「${m.radical}」这个偏旁有几画？`,m.radicalName==="爪"?`「爪」有 ${m.radicalStrokes} 画；「${m.char}」全字共 ${m.strokes} 画。`:`「${m.radical}」（${radLabel(m)}）有 ${m.radicalStrokes} 画；「${m.char}」全字共 ${m.strokes} 画。`,["笔画","偏旁","写"]],
 (m)=>[`抄写「${m.char}」三遍，怎样抄才有效？`,`边抄边念：${m.pinyin}，${m.radicalName}加「${m.phonetic}」，组词「${m.words[0].w}」。抄一遍，遮住写一遍。`,["写","记字"]],
 (m)=>[`「${m.char}」在田字格里怎样占位？`,
   m.structure==="上下结构"?`上边「${m.radical}」占上面一小部分，下边「${m.phonetic}」占下面大部分，上下对齐。`
   :m.structure==="半包围结构"?`「${m.radical}」在左上方半包着「${m.phonetic}」，整体居中，不要偏到一边。`
   :m.char==="刨"?`左边声旁「包」稍宽，右边偏旁「刂」稍窄，左右靠紧。`
   :`左边${m.radicalName}稍窄，右边「${m.phonetic}」稍宽，左右靠紧、上下对齐。`,["写","结构"]],
 (m)=>[`听写「${m.words[0].w}」要注意什么？`,`先想偏旁：${m.radicalName}；再想声旁：「${m.phonetic}」。写完检查 ${m.strokes} 画有没有漏。`,["写","听写","考试"]],
 (m)=>[`「${m.char}」的笔顺口诀是什么？`,
   m.char==="刨"?`记字方法（口诀）：先左后右，先写声旁「包」，再写偏旁「刂」。`
   :m.structure==="上下结构"?`记字方法（口诀）：先上后下，先写「${m.radical}」，再写「${m.phonetic}」。`
   :m.structure==="半包围结构"?`记字方法（口诀）：先写「${m.radical}」，再写里边的「${m.phonetic}」。`
   :`记字方法（口诀）：先左后右，先${m.radicalName}，后「${m.phonetic}」；偏旁想意思，声旁想读音。`,["写","笔顺","口诀"]],
 (m)=>[`写错「${m.char}」怎样改？`,`对照正确写法：${m.radicalName}加「${m.phonetic}」，共 ${m.strokes} 画。错在哪里圈出来，再写三遍。`,["写","易错"]],
]],
["I 汉字家族", [
 (m)=>[`「${m.char}」是哪个家族的？`,`「${m.char}」是${m.family}字家族的，声旁「${m.phonetic}」提示读音。家族成员：${fam(m).members.join("、")}。`,["家族"]],
 (m)=>[`${m.family}家族有哪些字？`,`${m.family}家族（${fam(m).pinyin}）有：${fam(m).members.map(c=>`${c} ${metaOf(c).pinyin}`).join("、")}。`,["家族"]],
 (m)=>[`「${m.char}」的家族兄弟姐妹是谁？`,`是${mateList(m)}。大家声旁都是「${m.phonetic}」，偏旁不同意思不同。`,["家族"]],
 (m)=>[`为什么${m.family}家族的字读音接近？`,`因为声旁都是「${m.phonetic}」（${m.phoneticPinyin}），声旁提示读音，所以读音接近但声调可不同。`,["家族","声旁","读"]],
 (m)=>[`在${m.family}家族里，「${m.char}」靠什么认出来？`,`靠偏旁${m.radicalName}：${m.radicalMeaning}。其他成员偏旁都不同。`,["家族","偏旁","区别"]],
 (m)=>[`学完「${m.char}」，下一个学哪个家族字好？`,`可以学「${mates(m)[0]}」（${metaOf(mates(m)[0]).pinyin}）：声旁相同，只换偏旁${metaOf(mates(m)[0]).radicalName}，对比着记最牢。`,["家族","方法"]],
 (m)=>[`把${m.family}家族按偏旁排一排。`,`${fam(m).members.map(c=>`${c}（${radLabel(metaOf(c))}）`).join("、")}。形旁提示意思。`,["家族","偏旁"]],
 (m)=>[`「${m.char}」在游戏第几关出现？`,
   m.char==="刨"?`「刨」声旁是「包」，属于包家族；游戏里它在马家族关卡出现，因为立刀旁「刂」在那里学。先过偏旁档案馆，再玩声旁转盘，最后造字工坊。`
   :`「${m.char}」在${m.family}家族关卡学习。先过偏旁档案馆，再玩声旁转盘，最后造字工坊。`,["家族","游戏"]],
 (m)=>[`五个家族分别是什么？`,`包、青、尧、巴、马五个家族。「${m.char}」属于${m.family}家族。`,["家族"]],
 (m)=>[`家族学习法有什么好处？`,`一次学一组：声旁相同记读音，偏旁不同分意思。比如${m.family}家族 ${fam(m).members.join("、")}，对比着学记得牢。`,["家族","方法"]],
]],
["J 趣味挑战", [
 (m)=>[`猜一猜：${m.radicalName}加「${m.phonetic}」，是什么字？`,`是「${m.char}」，读 ${m.pinyin}，意思是${m.meaningZh}。`,["猜","造字"]],
 (m)=>[`谜语：${m.radicalMeaning}，读音像「${m.phonetic}」。猜哪个字？`,`猜「${m.char}」（${m.pinyin}）。偏旁${m.radicalName}给意思线索，声旁「${m.phonetic}」给读音线索。`,["猜","谜语"]],
 (m)=>[`挑战：不看答案，说出「${m.char}」的组词。`,`参考答案：${wordsList(m)}。说出一个就算过关。`,["挑战","组词"]],
 (m)=>[`挑战：用「${m.words[0].w}」说一句话。`,`参考答案：「${m.sentences[0]}」`,["挑战","造句"]],
 (m)=>[`快速问答：「${m.char}」的偏旁？读音？意思？`,`偏旁${m.radicalName}，读音 ${m.pinyin}，意思${m.meaningZh}。三秒内答完算高手。`,["挑战","偏旁","读","意思"]],
 (m)=>[`找一找：家族里哪个字和「${m.char}」声调相同？`,
   (()=>{const s=mates(m).map(metaOf).find(x=>x.tone===m.tone);
     return s?`「${s.char}」读 ${s.pinyin}，和「${m.char}」${m.pinyin} 声调相同，都是${m.toneName}。`
            :`家族里没有和「${m.char}」声调完全相同的字，「${m.char}」是${m.toneName}，要特别记住。`;})(),["挑战","读","家族"]],
 (m)=>[`画一画：怎样画出「${m.char}」的意思？`,`画一个和「${m.words[0].w}」有关的画面，再在旁边写上「${m.char}」和拼音 ${m.pinyin}。画加写，记得牢。`,["趣味","记字"]],
 (m)=>[`讲故事：「${m.char}」的故事。`,`从前有个字叫「${m.char}」，它带着${m.radicalName}，${m.radicalMeaning}；它的朋友「${m.phonetic}」告诉大家它的读音 ${m.pinyin}。它最喜欢的词是「${m.words[0].w}」。`,["趣味","故事"]],
 (m)=>[`比赛：谁先说出带${radLabel(m)}的字？`,`参考答案：「${m.char}」。带${radLabel(m)}的字意思常常${m.radicalMeaning}。`,["挑战","偏旁","比赛"]],
 (m)=>[`毕业题：「${m.char}」全部秘密说一遍。`,`读音 ${m.pinyin}（${m.toneName}），偏旁${m.radicalName}（${m.radicalMeaning}），声旁「${m.phonetic}」提示读音，意思${m.meaningZh}，组词${m.words[0].w}，${m.structure}，共 ${m.strokes} 画，属于${m.family}家族。`,["挑战","复习"]],
]],
];

const entries = [];
for (const m of CHAR_META) {
  CATEGORIES.forEach(([category, templates], ci) => {
    templates.forEach((tpl, ti) => {
      const [question, answer, intents] = tpl(m);
      entries.push({
        id: `${m.char}-${"ABCDEFGHIJ"[ci]}${ti + 1}`,
        char: m.char, family: m.family, category,
        question, answer,
        keywords: [...new Set([m.char, m.plain, m.pinyin, m.family, m.radical, m.radicalName,
          m.phonetic, m.meaningEn.split(";")[0].trim(), ...m.words.map(w => w.w), ...intents])],
        popular: ti === 0,
      });
    });
  });
}
if (entries.length !== 2700) throw new Error(`expected 2700, got ${entries.length}`);
// Programmatic validation (GPT re-audit classes): fail generation on any defect.
const problems = [];
for (const m of CHAR_META) {
  if (!m.sentences[0].includes(m.words[0].w)) problems.push(`${m.char} sentence0 lacks ${m.words[0].w}`);
  const w1 = m.words[1] || m.words[0];
  if (!m.sentences[1].includes(w1.w)) problems.push(`${m.char} sentence1 lacks ${w1.w}`);
  if (!m.radicalStrokes) problems.push(`${m.char} missing radicalStrokes`);
  if (!m.sense) problems.push(`${m.char} missing word-context sense`);
  for (const w of m.words) {
    const plain = w.p.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s/g, "");
    if (!plain.includes(m.plain)) problems.push(`${m.char} word ${w.w} pinyin ${w.p} mismatches ${m.pinyin}`);
  }
}
for (const e of entries) {
  const designated = /用「(.+?)」(?:造句|说一句话)。/.exec(e.question) || /把「(.+?)」放进/.exec(e.question);
  if (designated && !e.answer.includes(designated[1])) problems.push(`${e.id} answer lacks designated ${designated[1]}`);
  if (/各占一半/.test(e.answer)) problems.push(`${e.id} contradictory occupancy`);
  if (e.id.endsWith("-H5") && !/有 \d+ 画/.test(e.answer)) problems.push(`${e.id} H5 no radical stroke count`);
  if (["吧","吗"].includes(e.char) && /想画面|正好对得上/.test(e.answer)) problems.push(`${e.id} particle radical-as-meaning`);
  if (e.char==="刨" && /刨子|páozi/.test(e.question + e.answer) && !/bào/.test(e.answer)) problems.push(`${e.id} 刨子 mislabelled`);
  // R2 must-fix classes, bank-wide
  if (/偏旁定意思|偏旁决定意思|接近就对了|要有谁|中心词|爪字头|管意思|意思全变|正好对得上/.test(e.question + e.answer)) problems.push(`${e.id} absolute/banned phrasing`);
  if (e.id.endsWith("-C3") && !((/不同|都相同/.test(e.answer)) && /记准实际读音/.test(e.answer))) problems.push(`${e.id} C3 exact difference missing`);
  if (e.id.endsWith("-F7") && /要有谁/.test(e.answer)) problems.push(`${e.id} F7 uniform prompt`);
  if (e.id.endsWith("-D8")) { const m = metaOf(e.char); if (!m.particle && !e.answer.includes(m.sense.slice(0, 6))) problems.push(`${e.id} D8 word-context sense missing`); }
  if (e.id.endsWith("-G4")) { const m = metaOf(e.char); if (m.g4 && !e.answer.includes(m.words[0].w)) problems.push(`${e.id} G4 polyphonic not tied to word`); }
  if (["吧","吗"].includes(e.char) && e.category.startsWith("E") && /组什么|组一个词|放在词的/.test(e.question)) problems.push(`${e.id} particle word-formation template`);
}
if (metaOf("爬").radicalName !== "爪") problems.push("爬 radicalName must be 爪");
for (const e of entries) {
  if (/原是|石砌|古代|古时|古人|最初/.test(e.answer)) problems.push(`${e.id} unverified etymology claim`);
  if (e.id === "爬-F4" && /手脚着地/.test(e.answer)) problems.push("爬-F4 spliced crawl sense in 爬山 context");
  if (e.id.endsWith("-F4") && /另一个意思|要看上下文分开记/.test(e.answer)) problems.push(`${e.id} F4 spliced senses`);
  if (e.id.endsWith("-F7") && /描写句/.test(e.question) && !/怎么样/.test(e.answer)) problems.push(`${e.id} F7 describe pattern mismatch`);
}
if (problems.length) throw new Error("QA validation failed:\n" + problems.join("\n"));
await writeFile(new URL("../qa-bank.json", import.meta.url),
  JSON.stringify({ count: entries.length, entries }, null, 1));

const sample = entries.filter((e) => e.char === "跑");
let md = `# 跑 · 100题样本（Golden Sample）\n\n供 Sally / GPT 审核。27字×100题共2700题，模板相同、数据不同。\n`;
let lastCat = "";
for (const e of sample) {
  if (e.category !== lastCat) { md += `\n## ${e.category}\n`; lastCat = e.category; }
  md += `\n**${e.id} ${e.question}**\n\n${e.answer}\n`;
}
await writeFile(new URL("../../qa-bank/跑-100题样本.md", import.meta.url), md);
console.log(`wrote ${entries.length} entries, sample ${sample.length}`);
