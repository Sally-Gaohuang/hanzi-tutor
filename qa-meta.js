// Enriched metadata for the 27 workshop characters, used by
// tools/generate-qa-bank.mjs to build the 2700-entry 汉字问答 bank.
// Pinyin/radical/phonetic/example cross-checked against workshop-data.js
// (verified game data). Stroke counts are standard simplified-Chinese counts
// (radical strokes + phonetic strokes). Words/sentences hand-written for
// Singapore primary level. Polyphone notes only where a second common
// reading exists; the game teaches the listed pinyin.
const F = {
  "包": "bāo", "青": "qīng", "尧": "yáo", "巴": "bā", "马": "mǎ",
};
// char, family, pinyin, radical, radicalName, radicalMeaning, structure,
// strokes, meaningZh, meaningEn, words[[word,pinyin,en]...], sentences[],
// extra {poly, idiom, antonym, tip}
const ROWS = [
["泡","包","pào","氵","三点水","和水有关","左右结构",8,"水里的气泡；用水浸","bubble; to soak",
 [["水泡","shuǐpào","bubble"],["泡泡","pàopao","bubbles"],["泡沫","pàomò","foam"],["气泡","qìpào","air bubble"]],
 ["手上起了一个小水泡。","肥皂水里有很多泡泡。"],{}],
["抱","包","bào","扌","提手旁","和手的动作有关","左右结构",8,"用手臂围住","to hug; to hold in arms",
 [["拥抱","yōngbào","to hug"],["抱抱","bàobao","a hug"],["怀抱","huáibào","embrace"],["抱住","bàozhù","to hold tight"]],
 ["妈妈拥抱了我。","我想和妈妈抱抱。"],{}],
["跑","包","pǎo","足","足字旁","和脚、跑跳行走有关","左右结构",12,"两脚快速向前","to run",
 [["跑步","pǎobù","to run; jogging"],["赛跑","sàipǎo","race (running)"],["逃跑","táopǎo","to run away"],["跑道","pǎodào","running track"]],
 ["我每天早上跑步。","同学们在操场上赛跑。"],{antonym:"走（慢慢走）和跑（快速走）相对"}],
["炮","包","pào","火","火字旁","和火、温度有关","左右结构",9,"发射炮弹的武器；鞭炮","cannon; firecracker",
 [["大炮","dàpào","cannon"],["鞭炮","biānpào","firecrackers"],["炮火","pàohuǒ","gunfire"],["礼炮","lǐpào","salute gun"]],
 ["大炮的声音很响。","过年时我们放鞭炮。"],{poly:"「炮」另有读音 páo（如炮制中药），本游戏只教 pào（大炮、鞭炮）"}],
["袍","包","páo","衤","衣字旁","和衣服、布料有关","左右结构",10,"长衣服","robe; gown",
 [["长袍","chángpáo","long robe"],["旗袍","qípáo","cheongsam"],["袍子","páozi","robe"],["棉袍","miánpáo","cotton robe"]],
 ["这件长袍很暖和。","奶奶穿了一件旗袍。"],{}],
["刨","包","páo","刂","立刀旁","和刀有关","左右结构",7,"用手或工具挖土","to dig (soil)",
 [["刨土","páotǔ","to dig soil"],["刨坑","páokēng","to dig a pit"],["刨开","páokāi","to dig open"]],
 ["小狗在院子里刨土。","他在地上刨坑种树。"],
 {poly:"「刨」另有读音 bào（如刨子、刨地），本游戏只教 páo（刨土）"}],
["请","青","qǐng","讠","言字旁","和说话、语言有关","左右结构",10,"有礼貌地请求；邀请","please; to invite",
 [["请问","qǐngwèn","excuse me"],["请坐","qǐngzuò","please sit"],["邀请","yāoqǐng","to invite"],["申请","shēnqǐng","to apply"]],
 ["请问，洗手间在哪里？","请坐，喝杯水。"],{}],
["晴","青","qíng","日","日字旁","太阳、光亮、时间","左右结构",12,"天气好，有太阳","sunny; clear (weather)",
 [["晴天","qíngtiān","sunny day"],["晴朗","qínglǎng","sunny and clear"],["放晴","fàngqíng","to clear up"],["晴空","qíngkōng","clear sky"]],
 ["今天是晴天，我们去公园。","今天天气晴朗。"],{antonym:"晴天和阴天、雨天相对"}],
["情","青","qíng","忄","竖心旁","心情、感受","左右结构",11,"感情；事情的情况","feeling; situation",
 [["心情","xīnqíng","mood"],["感情","gǎnqíng","feelings"],["事情","shìqing","matter; thing"],["友情","yǒuqíng","friendship"]],
 ["我今天心情很好。","我们感情很好。"],{}],
["清","青","qīng","氵","三点水","和水有关","左右结构",11,"干净透明；明白","clear; clean",
 [["清水","qīngshuǐ","clear water"],["清楚","qīngchu","clear"],["清早","qīngzǎo","early morning"],["清凉","qīngliáng","cool and refreshing"]],
 ["杯子里有清水。","老师讲得很清楚。"],{antonym:"清（干净）和浊、脏相对"}],
["睛","青","jīng","目","目字旁","眼睛","左右结构",13,"眼睛（眼珠）","eye",
 [["眼睛","yǎnjing","eyes"],["目不转睛","mù bù zhuǎn jīng","staring without blinking"]],
 ["她的眼睛很大。","他目不转睛地看着黑板。"],{bound:true,idiom:"目不转睛：眼睛盯着看，一动不动"}],
["蜻","青","qīng","虫","虫字旁","虫子、小动物","左右结构",14,"蜻蜓的蜻","dragonfly (in 蜻蜓)",
 [["蜻蜓","qīngtíng","dragonfly"],["蜻蜓点水","qīngtíng diǎn shuǐ","skimming the surface"]],
 ["一只蜻蜓停在荷叶上。","他学习蜻蜓点水，不够认真。"],{bound:true,idiom:"蜻蜓点水：比喻做事不深入，只碰表面"}],
["浇","尧","jiāo","氵","三点水","和水有关","左右结构",9,"把水洒在东西上","to water; to pour",
 [["浇水","jiāoshuǐ","to water"],["浇花","jiāohuā","to water flowers"],["浇地","jiāodì","to water the fields"]],
 ["我每天给花浇水。","妈妈在阳台浇花。"],{}],
["晓","尧","xiǎo","日","日字旁","太阳、光亮、时间","左右结构",10,"天刚亮；知道","dawn; to know",
 [["拂晓","fúxiǎo","dawn"],["知晓","zhīxiǎo","to know"],["晓得","xiǎode","to know"],["破晓","pòxiǎo","daybreak"]],
 ["拂晓时，天慢慢亮了。","这件事大家都知晓。"],{}],
["饶","尧","ráo","饣","食字旁","食物、富足","左右结构",9,"富足；宽容放过","rich; to forgive",
 [["富饶","fùráo","rich; abundant"],["丰饶","fēngráo","fertile; abundant"],["饶命","ráomìng","spare my life"],["饶恕","ráoshù","to forgive"]],
 ["这片土地很富饶。","这片土地丰饶美丽。"],{}],
["绕","尧","rào","纟","绞丝旁","缠绕、绕来绕去，和丝线有关","左右结构",9,"围着转；弯过去","to wind; to go around",
 [["环绕","huánrào","to surround"],["绕路","ràolù","to take a detour"],["围绕","wéirào","to revolve around"],["缠绕","chánrào","to twine"]],
 ["小路环绕着湖边。","前面修路，我们绕路走。"],{}],
["把","巴","bǎ","扌","提手旁","和手的动作有关","左右结构",7,"握住；量词（一把）","to hold; handle",
 [["把手","bǎshou","handle"],["把握","bǎwò","to grasp; confidence"],["一把","yì bǎ","a handful / one (umbrella)"],["把关","bǎguān","to guard a pass"]],
 ["请握住门把手。","我有把握完成作业。"],{}],
["爬","巴","pá","爪","爪字头","手脚伏地移动","半包围结构",8,"手脚着地移动；攀登","to crawl; to climb",
 [["爬山","páshān","to climb a mountain"],["爬行","páxíng","to crawl"],["爬树","páshù","to climb a tree"],["爬起来","pá qǐlai","to get up (from crawling)"]],
 ["我们周末去爬山。","小宝宝在地上爬行。"],{}],
["吧","巴","ba","口","口字旁","嘴巴、吃喝、发声","左右结构",7,"语气词（好吧、走吧）","particle (suggestion)",
 [["好吧","hǎo ba","all right"],["走吧","zǒu ba","let's go"],["来吧","lái ba","come on"]],
 ["好吧，我答应你。","我们走吧，天快黑了。"],
 {particle:true,poly:"「吧」在句尾读轻声 ba（好吧）；另有读音 bā（如酒吧），本游戏只教语气词 ba",tip:"记字方法：把「吧」放在句子最后读轻声，如「好吧」「走吧」，表示答应或提议。"}],
["爸","巴","bà","父","父字头","父亲","上下结构",8,"父亲","father; dad",
 [["爸爸","bàba","dad"],["老爸","lǎobà","dad (casual)"],["爸妈","bàmā","mum and dad"]],
 ["爸爸送我去学校。","老爸送我去学校。"],{}],
["耙","巴","pá","耒","耒字旁","农具","左右结构",10,"耙子，农具","rake",
 [["耙子","pázi","rake"],["钉耙","dīngpá","iron rake"],["铁耙","tiěpá","iron rake"]],
 ["农民用耙子整理土地。","猪八戒的武器是钉耙。"],
 {poly:"名词耙子读 pázi；动词耙地读 bàdì，本游戏只教 pá（耙子）"}],
["吗","马","ma","口","口字旁","嘴巴、吃喝、发声","左右结构",6,"疑问语气词（好吗）","question particle",
 [["好吗","hǎo ma","okay?"],["是吗","shì ma","really?"],["可以吗","kěyǐ ma","may I?"]],
 ["你好吗？","是吗？那太好了。"],
 {particle:true,poly:"「吗」在句尾读轻声 ma（好吗）；另有读音 má（如干吗），本游戏只教语气词 ma",tip:"记字方法：把「吗」放在问句最后读轻声，如「好吗」，表示提问。"}],
["妈","马","mā","女","女字旁","女性","左右结构",6,"母亲","mother; mum",
 [["妈妈","māma","mum"],["姑妈","gūmā","aunt (father's sister)"],["姨妈","yímā","aunt (mother's sister)"],["大妈","dàmā","auntie (older woman)"]],
 ["妈妈做的饭很好吃。","姑妈来看我们了。"],{}],
["骂","马","mà","口（两个口）","双口","和嘴巴、说话有关","上下结构",9,"用难听的话责备人","to scold; to curse",
 [["骂人","màrén","to scold someone"],["责骂","zémà","to rebuke"],["咒骂","zhòumà","to curse"]],
 ["不要骂人，要好好说话。","他做错了事，被老师责骂。"],{antonym:"骂和夸、表扬相对"}],
["码","马","mǎ","石","石字旁","石头","左右结构",8,"号码；码头","code; number; wharf",
 [["码头","mǎtóu","wharf; dock"],["号码","hàomǎ","number"],["密码","mìmǎ","password"],["码字","mǎzì","to type words"]],
 ["船停在码头边。","请写下你的电话号码。"],{}],
["蚂","马","mǎ","虫","虫字旁","虫子、小动物","左右结构",9,"蚂蚁的蚂","ant (in 蚂蚁)",
 [["蚂蚁","mǎyǐ","ant"],["蚂蚁窝","mǎyǐwō","anthill"]],
 ["蚂蚁搬着食物回家。","一群蚂蚁回到蚂蚁窝。"],
 {poly:"蚂蚁读 mǎyǐ；蚂蚱读 màzha，本游戏只教 mǎ（蚂蚁）"}],
["玛","马","mǎ","王","王字旁","玉石","左右结构",7,"玛瑙的玛","agate (in 玛瑙)",
 [["玛瑙","mǎnǎo","agate"]],
 ["玛瑙是一种漂亮的石头。","她戴着玛瑙手链。"],{bound:true}],
];

const TONE_MARKS = { "ā":1,"á":2,"ǎ":3,"à":4,"ē":1,"é":2,"ě":3,"è":4,"ī":1,"í":2,"ǐ":3,"ì":4,
  "ō":1,"ó":2,"ǒ":3,"ò":4,"ū":1,"ú":2,"ǔ":3,"ù":4,"ǖ":1,"ǘ":2,"ǚ":3,"ǜ":4 };
const INITIALS = ["zh","ch","sh","b","p","m","f","d","t","n","l","g","k","h","j","q","x","r","z","c","s","y","w"];
export function plainPinyin(p) {
  return p.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ü/g, "u");
}
function toneOf(p) {
  for (const ch of p) if (TONE_MARKS[ch]) return TONE_MARKS[ch];
  return 0; // neutral
}
function splitPinyin(p) {
  const plain = plainPinyin(p);
  const initial = INITIALS.find((i) => plain.startsWith(i)) || "";
  return { initial: initial || "（无声母）", final: plain.slice(initial.length) };
}
const RADICAL_STROKES = { "氵":3,"扌":3,"足":7,"火":4,"衤":5,"刂":2,"讠":2,"日":4,"忄":3,
  "目":5,"虫":6,"饣":3,"纟":3,"爪":4,"口":3,"父":4,"耒":6,"女":3,"口（两个口）":6,"石":5,"王":4 };
const TONE_NAME = { 0:"轻声", 1:"第一声（阴平）", 2:"第二声（阳平）", 3:"第三声（上声）", 4:"第四声（去声）" };

export const CHAR_META = ROWS.map(([char, family, pinyin, radical, radicalName, radicalMeaning,
  structure, strokes, meaningZh, meaningEn, words, sentences, extra]) => {
  const phonetic = char === "刨" ? "包" : family;
  const tone = toneOf(pinyin);
  const { initial, final } = splitPinyin(pinyin);
  return {
    char, family, pinyin, plain: plainPinyin(pinyin), tone, toneName: TONE_NAME[tone],
    initial, final, radical, radicalName, radicalMeaning, phonetic,
    phoneticPinyin: F[phonetic], structure, strokes, meaningZh, meaningEn,
    words: words.map(([w, p, en]) => ({ w, p, en })), sentences,
    poly: extra.poly || null, idiom: extra.idiom || null, antonym: extra.antonym || null,
    particle: !!extra.particle, bound: !!extra.bound, radicalStrokes: RADICAL_STROKES[radical],
    tip: extra.tip || `记字方法（口诀）：${radicalName}想意思，${phonetic}字想读音——「${char}」${radicalMeaning}，读 ${pinyin}。`,
  };
});
export const FAMILIES_META = Object.keys(F).map((name) => ({
  name, pinyin: F[name],
  members: CHAR_META.filter((m) => m.family === name).map((m) => m.char),
}));
