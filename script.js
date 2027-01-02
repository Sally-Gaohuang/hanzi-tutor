// Hanzi Tutor page: character card, character picker, a 5-question quiz and the
// 5-round radical-race game.
// The assistant calls the same functions as the page's own buttons, through
// site-actions.js, so both follow one set of rules. Operations refuse bad input by
// returning {ok: false, reason, field} and change nothing; they throw only on
// unexpected failures. No operation moves focus.
import { CHARACTER_BANK, characterById, characterIds } from "./bank.js?v=20261223a";
import { RaceGame, RACE_ROUNDS, ROUND_SECONDS, RACE_SITE_URL } from "./race.js?v=20261223a";
import { familyIds } from "./family-components.js?v=20261223a";
import { WorkshopGame } from "./workshop.js?v=20261223a";
import TEXT from "./workshop-text.js?v=20261223a";
import { sound } from "./sound.js?v=20261223a";
import { initQa } from "./qa.js?v=20261223a";
import {
  FAMILY_ORDER,
  allWorkshopChars,
  collectibleRadicalsForFamily,
  familyById,
  familyLearnChars,
  workshopCharById,
} from "./workshop-data.js?v=20261223a";

// The Idiom Library peer site's home page. The visitor's link, returned by
// getState() so the agent can give it. Local check value: replace with the
// public https URL before hosting.
const IDIOM_LIBRARY_URL =
  "https://sally-gaohuang.github.io/hanzi-tutor/idiom-library/";

// Where the game points when a visitor wants to learn Chinese properly.
const POSSIBLE_HANZI_URL = "https://www.possiblehanzi.com";
const RACE_BEST_KEY = "hanzi-race-best";

const QUIZ_LENGTH = 5;
const OPTION_LETTERS = ["A", "B", "C", "D"];

// Small pictorial icons for the radical rows, matching the 偏旁档案馆 mockup.
const RADICAL_ICONS = {
  氵: "💧",
  扌: "👆",
  足: "🦶",
  火: "🔥",
  衤: "👕",
  讠: "💬",
  日: "☀️",
  忄: "❤️",
  口: "👄",
  虫: "🐛",
  木: "🌳",
  钅: "🔩",
  纟: "🧵",
  贝: "🐚",
  刂: "🔪",
};

// Wheel segment colours, cycling like the 声旁转盘 mockup.
const WHEEL_SEGMENT_COLORS = [
  "#6fb7e8",
  "#f08a7a",
  "#a78bfa",
  "#f6c453",
  "#f28c4a",
  "#7fd1b9",
  "#f27ba7",
  "#9bb8e8",
];

let currentCharId = "学";
let quiz = null;
let version = 0;
let raceGame = new RaceGame();
let raceTimer = null;
let raceSelected = [];
let raceReveal = null;
let raceBest = loadRaceBest();

function raceBestKey(family) {
  return family ? `${RACE_BEST_KEY}-${family.id}` : RACE_BEST_KEY;
}

function loadRaceBest(key = RACE_BEST_KEY) {
  try {
    if (typeof localStorage === "undefined") {
      return null;
    }
    const saved = localStorage.getItem(key);
    return saved ? JSON.parse(saved) : null;
  } catch (error) {
    return null;
  }
}

function saveRaceBest(best, key = RACE_BEST_KEY) {
  raceBest = best;
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(key, JSON.stringify(best));
    }
  } catch (error) {
    // The best score is a nice-to-have; the game works without storing it.
  }
}

function stopRaceTimer() {
  if (raceTimer !== null) {
    clearInterval(raceTimer);
    raceTimer = null;
  }
}

function startRaceTimer() {
  stopRaceTimer();
  raceTimer = setInterval(() => {
    const left = raceGame.secondsLeft();
    if (left === null || raceReveal) {
      stopRaceTimer();
      return;
    }
    const timer = document.getElementById("race-timer");
    timer.textContent = `还剩 ${Math.ceil(left)} 秒`;
    if (left <= 0) {
      stopRaceTimer();
      expireRaceRound();
    }
  }, 1000);
}

function formatRaceDuration(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.round(totalSeconds % 60);
  return `${minutes}分${seconds}秒`;
}

function shuffle(values) {
  const copy = [...values];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildQuestions() {
  const picked = shuffle(characterIds()).slice(0, QUIZ_LENGTH);
  return picked.map((charId) => {
    const entry = characterById(charId);
    const kind = Math.random() < 0.5 ? "pinyin" : "meaning";
    const correct = kind === "pinyin" ? entry.pinyin : entry.meaning_en;
    const others = shuffle(
      CHARACTER_BANK.filter((other) => other.id !== charId).map((other) =>
        kind === "pinyin" ? other.pinyin : other.meaning_en,
      ),
    ).slice(0, 3);
    const options = shuffle([correct, ...others]);
    return {
      charId,
      kind,
      prompt:
        kind === "pinyin"
          ? `「${entry.char}」读什么？`
          : `「${entry.char}」是什么意思？`,
      options,
      correctIndex: options.indexOf(correct),
    };
  });
}

function publicQuiz() {
  if (!quiz) {
    return {
      active: false,
      total: QUIZ_LENGTH,
      answered: 0,
      correct: 0,
      finished: false,
      current: null,
      results: [],
    };
  }
  const current = quiz.finished ? null : quiz.questions[quiz.index];
  return {
    active: true,
    total: QUIZ_LENGTH,
    index: quiz.index,
    answered: quiz.answers.length,
    correct: quiz.answers.filter((answer) => answer.correct).length,
    finished: quiz.finished,
    current: current
      ? {
          char: current.charId,
          kind: current.kind,
          prompt: current.prompt,
          options: current.options,
        }
      : null,
    results: quiz.answers.map((answer) => ({
      char: answer.charId,
      kind: answer.kind,
      chosen: answer.chosen,
      correct: answer.correct,
    })),
  };
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

// V1 homepage: the game, race, learn, quiz and assistant sections start
// folded away behind the homepage buttons and menu. Revealing a section
// unhides it and scrolls it into view; revealing an already-open section
// does nothing, so in-game navigation never makes the page jump.
function revealSection(id) {
  const section = document.getElementById(id);
  if (!section || !section.hidden) {
    return;
  }
  section.hidden = false;
  if (typeof section.scrollIntoView === "function") {
    section.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

function renderPicker() {
  const picker = document.getElementById("char-picker");
  picker.replaceChildren();
  for (const entry of CHARACTER_BANK) {
    const button = element("button", entry.char, "char-pick");
    button.type = "button";
    button.setAttribute("aria-label", `Learn ${entry.char}`);
    button.addEventListener("click", () => showCharacter(entry.id));
    picker.append(button);
  }
}

function renderCard() {
  const entry = characterById(currentCharId);
  document.getElementById("card-char").textContent = entry.char;
  document.getElementById("card-pinyin").textContent = entry.pinyin;
  document.getElementById("card-meaning-en").textContent = entry.meaning_en;
  document.getElementById("card-meaning-cn").textContent = entry.meaning_cn;
  const words = document.getElementById("card-words");
  words.replaceChildren();
  for (const example of entry.examples) {
    const item = element("li");
    item.append(
      element("strong", `${example.word} `),
      element("span", `${example.pinyin} — ${example.meaning}`),
    );
    words.append(item);
  }
  document.getElementById("card-note").textContent =
    `汉字卡：${entry.id}`;
}

function renderQuiz() {
  const status = document.getElementById("quiz-status");
  const question = document.getElementById("quiz-question");
  const options = document.getElementById("quiz-options");
  const result = document.getElementById("quiz-result");
  const feedback = document.getElementById("quiz-feedback");
  // 上一题的答对/答错横幅一直留到答下一题，学生看得清清楚楚。
  const last = quiz?.feedback;
  feedback.textContent = last ? last.text : "";
  feedback.className = last ? `quiz-feedback ${last.correct ? "is-correct" : "is-wrong"}` : "";
  feedback.hidden = !last;
  options.replaceChildren();
  if (!quiz) {
    status.textContent = "还没开始。点下面开始，或让汉字老师考你。";
    document.getElementById("quiz-start").textContent = "开始小测验";
    question.textContent = "";
    result.textContent = "";
    document.getElementById("quiz-start").disabled = false;
    return;
  }
  const view = publicQuiz();
  if (quiz.finished) {
    status.textContent = `小测验完成：答对 ${view.correct} / ${view.total} 题。`;
    document.getElementById("quiz-start").textContent = "再来一轮";
    question.textContent = "";
    result.textContent = view.results
      .map(
        (answer, i) =>
          `第${i + 1}题「${answer.char}」：${answer.correct ? "答对了" : "答错了"}（你选了 ${answer.chosen}）。`,
      )
      .join(" ");
    document.getElementById("quiz-start").disabled = false;
    return;
  }
  const current = quiz.questions[quiz.index];
  status.textContent = `第 ${quiz.index + 1} / ${QUIZ_LENGTH} 题 · 已答对 ${view.correct} 题`;
  document.getElementById("quiz-start").textContent = "重新开始";
  question.textContent = current.prompt;
  result.textContent = "";
  current.options.forEach((option, i) => {
    const button = element(
      "button",
      `${OPTION_LETTERS[i]}. ${option}`,
      "quiz-option",
    );
    button.type = "button";
    button.addEventListener("click", () => submitAnswer(OPTION_LETTERS[i]));
    options.append(button);
  });
  document.getElementById("quiz-start").disabled = false;
}

function renderRace() {
  const status = document.getElementById("race-status");
  const clue = document.getElementById("race-clue");
  const timer = document.getElementById("race-timer");
  const tray = document.getElementById("race-tray");
  const selected = document.getElementById("race-selected");
  const assembly = document.getElementById("race-assembly");
  const reveal = document.getElementById("race-reveal");
  const end = document.getElementById("race-end");
  const share = document.getElementById("race-share");
  const startButton = document.getElementById("race-start");
  const nextButton = document.getElementById("race-next");
  const view = raceGame.publicRace();
  tray.replaceChildren();
  if (!view.finished) {
    // A fresh or running race never shows the last race's share image.
    const preview = document.getElementById("race-share-preview");
    if (preview) {
      preview.hidden = true;
      preview.replaceChildren();
    }
  }
  if (!view.active) {
    status.textContent =
      "No race yet. Start one below, or ask the tutor to start a race.";
    clue.textContent = "";
    timer.textContent = "";
    selected.textContent = "";
    assembly.hidden = true;
    reveal.hidden = true;
    end.hidden = true;
    share.hidden = true;
    startButton.disabled = false;
    return;
  }
  startButton.disabled = !view.finished;
  if (view.finished) {
    const totalSeconds = view.results.reduce(
      (sum, answer) => sum + answer.seconds,
      0,
    );
    status.textContent = `Race finished: ${view.correct} out of ${view.total} correct, ${view.score} points.`;
    clue.textContent = "";
    timer.textContent = "";
    selected.textContent = "";
    assembly.hidden = true;
    reveal.hidden = true;
    end.hidden = false;
    end.textContent =
      `Total time ${formatRaceDuration(totalSeconds)}` +
      (raceBest
        ? ` · Best score ${raceBest.score} points (${raceBest.correct} of ${raceBest.total} correct).`
        : "");
    const shareText = raceGame.shareText();
    share.hidden = false;
    document.getElementById("race-share-text").value = shareText || "";
    document.getElementById("race-copy-status").textContent = "";
    return;
  }
  end.hidden = true;
  share.hidden = true;
  const current = view.current;
  const modeLabel = view.family ? ` — ${view.family.label}` : "";
  status.textContent = `Round ${current.round} of ${current.total}${modeLabel} — Score so far: ${view.correct} correct, ${view.score} points.`;
  // The clue never shows the glyph: the glyph is the answer. The Chinese
  // meaning always contains the character itself, so the clue is the pinyin
  // plus the English meaning only.
  clue.textContent = `${current.pinyin} — ${current.meaning_en}`;
  selected.textContent = raceSelected
    .map((index) => current.tray[index])
    .join(" + ");
  assembly.hidden = raceSelected.length === 0;
  current.tray.forEach((tile, index) => {
    const button = element("button", tile, "race-tile");
    button.type = "button";
    button.disabled = raceReveal !== null || raceSelected.includes(index);
    if (raceSelected.includes(index)) {
      button.className = "race-tile selected";
    }
    button.addEventListener("click", () => toggleRaceTile(index));
    tray.append(button);
  });
  if (raceReveal) {
    reveal.hidden = false;
    document.getElementById("race-reveal-char").textContent =
      raceReveal.revealed.char;
    document.getElementById("race-reveal-pinyin").textContent =
      raceReveal.revealed.pinyin;
    // Family members have no Chinese meaning in the data: show the English
    // meaning on its own for them.
    document.getElementById("race-reveal-meaning").textContent = raceReveal
      .revealed.meaning_cn
      ? `${raceReveal.revealed.meaning_en} · ${raceReveal.revealed.meaning_cn}`
      : raceReveal.revealed.meaning_en;
    document.getElementById("race-reveal-result").textContent =
      raceReveal.timedOut
        ? `Time ran out! The right order is ${raceReveal.correctOrder.join(" + ")}.`
        : raceReveal.correct
          ? `Correct! +${raceReveal.points} points.`
          : `Not quite — the right order is ${raceReveal.correctOrder.join(" + ")}.`;
    nextButton.textContent = raceReveal.finished ? "查看成绩" : "下一题";
  } else {
    reveal.hidden = true;
    timer.textContent = `还剩 ${ROUND_SECONDS} 秒`;
  }
}

function toggleRaceTile(index) {
  if (raceReveal) {
    return;
  }
  const view = raceGame.publicRace();
  if (!view.active || view.finished || !view.current) {
    return;
  }
  const at = raceSelected.indexOf(index);
  if (at >= 0) {
    raceSelected.splice(at, 1);
  } else {
    raceSelected.push(index);
  }
  renderRace();
  // Auto-check once the tapped count equals the round's component count.
  if (raceSelected.length === view.current.componentCount) {
    const chosen = raceSelected.map(
      (tileIndex) => view.current.tray[tileIndex],
    );
    raceSelected = [];
    submitRaceAssembly(chosen);
  }
}

export function getState() {
  const entry = characterById(currentCharId);
  return {
    bank: CHARACTER_BANK.map((item) => ({
      ...item,
      examples: item.examples.map((ex) => ({ ...ex })),
    })),
    currentCharacter: entry
      ? { ...entry, examples: entry.examples.map((ex) => ({ ...ex })) }
      : null,
    quiz: publicQuiz(),
    race: raceGame.publicRace(),
    raceBest,
    workshop: workshopGame.publicState(),
    version,
    pageFacts: {
      offers:
        "Teaches 31 Chinese characters (pinyin, meaning, example words), runs a 5-question quiz on them, runs the 偏旁密码 workshop game (three stages on five sound families: radical archive, sound wheel, character workshop), and runs a 5-round radical-race game on 22 of them, plus a family mode on the 包 and 马 sound families.",
      bankNote:
        "31 character cards with pinyin, meaning and example words.",
      raceNote:
        "Radical race: build 5 characters from their parts in 30 seconds.",
      familyNote:
        "Family mode: one game, one sound family — 包 or 马.",
      idiomLibraryUrl: IDIOM_LIBRARY_URL,
      idiomLibraryLabel: "Idiom Library",
      possibleHanziUrl: POSSIBLE_HANZI_URL,
      possibleHanziLabel: "Possible Hanzi",
    },
  };
}

export function showCharacter(charId) {
  const entry = characterById(charId);
  if (!entry) {
    return {
      ok: false,
      reason: `There is no character “${charId}” in the 31-character bank.`,
      field: "charId",
    };
  }
  currentCharId = charId;
  version++;
  renderCard();
  revealSection("learn");
  return {
    ok: true,
    character: { ...entry, examples: entry.examples.map((ex) => ({ ...ex })) },
    version,
  };
}

export function startQuiz() {
  quiz = {
    questions: buildQuestions(),
    index: 0,
    answers: [],
    finished: false,
    feedback: null,
  };
  version++;
  sound.playMusic("gameplay");
  renderQuiz();
  revealSection("quiz");
  return { ok: true, quiz: publicQuiz(), version };
}

export function submitAnswer(answer) {
  if (!quiz || quiz.finished) {
    return {
      ok: false,
      reason: "There is no quiz in progress. Start one first.",
      field: "answer",
    };
  }
  if (
    typeof answer !== "string" ||
    !answer.trim() ||
    answer.trim().length > 20
  ) {
    return {
      ok: false,
      reason: "Give one answer: a letter A–D, or the pinyin or meaning shown.",
      field: "answer",
    };
  }
  const current = quiz.questions[quiz.index];
  const given = answer.trim();
  let chosenIndex = -1;
  if (/^[A-Da-d]$/.test(given)) {
    chosenIndex = OPTION_LETTERS.indexOf(given.toUpperCase());
  } else {
    chosenIndex = current.options.findIndex(
      (option) => option.toLowerCase() === given.toLowerCase(),
    );
  }
  if (chosenIndex < 0 || chosenIndex >= current.options.length) {
    return {
      ok: false,
      reason: `“${given}” is not one of the options. Choose A, B, C or D, or one of the options shown.`,
      field: "answer",
    };
  }
  const correct = chosenIndex === current.correctIndex;
  quiz.answers.push({
    charId: current.charId,
    kind: current.kind,
    chosen: current.options[chosenIndex],
    correct,
  });
  quiz.feedback = correct
    ? { correct: true, text: "答对了！" }
    : {
        correct: false,
        text: `答错了，正确答案是 ${current.options[current.correctIndex]}。`,
      };
  quiz.index++;
  if (quiz.index >= QUIZ_LENGTH) {
    quiz.finished = true;
  }
  // 答题语音：答对播 Sally 选的 cheerful 鼓励声（样本2），答错轻轻
  // 一声 "Uh oh"；录音播不了时用合成音兜底。静音由 sound 内部处理。
  const scoreNow = quiz.answers.filter((a) => a.correct).length;
  if (correct) {
    if (quiz.finished && scoreNow === QUIZ_LENGTH) {
      if (!sound.victory() && !sound.encourage()) sound.play("fanfare");
    } else if (!sound.encourage()) {
      sound.play("correct");
    }
  } else if (!sound.speak("Uh oh", { lang: "en-US", rate: 0.9, pitch: 1.1 })) {
    sound.play("wrong");
  }
  if (quiz.finished) sound.playMusic("menu");
  version++;
  renderQuiz();
  const view = publicQuiz();
  return {
    ok: true,
    correct,
    correctAnswer: current.options[current.correctIndex],
    chosen: current.options[chosenIndex],
    answered: view.answered,
    score: view.correct,
    total: QUIZ_LENGTH,
    finished: view.finished,
    nextQuestion: view.current,
    version,
  };
}

export function getScore() {
  const view = publicQuiz();
  if (!view.active) {
    return {
      ok: true,
      active: false,
      message: "No quiz in progress yet.",
      answered: 0,
      correct: 0,
      total: QUIZ_LENGTH,
      finished: false,
      results: [],
    };
  }
  return {
    ok: true,
    active: true,
    answered: view.answered,
    correct: view.correct,
    total: QUIZ_LENGTH,
    finished: view.finished,
    results: view.results,
  };
}

export function startRace() {
  stopRaceTimer();
  raceSelected = [];
  raceReveal = null;
  const result = raceGame.start();
  raceBest = loadRaceBest(raceBestKey(result.race.family));
  version++;
  sound.playMusic("gameplay");
  renderRace();
  revealSection("race");
  startRaceTimer();
  return { ...result, version };
}

export function startFamilyRace(familyId) {
  stopRaceTimer();
  raceSelected = [];
  raceReveal = null;
  const result = raceGame.startFamily(familyId);
  if (!result.ok) {
    return result;
  }
  raceBest = loadRaceBest(raceBestKey(result.race.family));
  version++;
  sound.playMusic("gameplay");
  renderRace();
  revealSection("race");
  startRaceTimer();
  return { ...result, version };
}

// Race feedback tones: ding per correct build, soft low tone per miss,
// fanfare for a perfect 5/5 finish.
function playEncouragement() {
  if (!sound.encourage()) sound.play("fanfare");
}

function playVictory() {
  if (!sound.victory()) playEncouragement();
}

function playRaceSound(result) {
  if (result.finished && result.correctCount === result.total) {
    playVictory();
  } else if (result.correct) {
    sound.play("correct");
  } else {
    sound.play("wrong");
  }
  if (result.finished) sound.playMusic("menu");
}

export function submitRaceAssembly(components) {
  const result = raceGame.submit(components);
  if (!result.ok) {
    return result;
  }
  playRaceSound(result);
  stopRaceTimer();
  raceReveal = result;
  raceSelected = [];
  version++;
  if (result.finished) {
    const view = raceGame.publicRace();
    if (!raceBest || view.score > raceBest.score) {
      saveRaceBest(
        {
          score: view.score,
          correct: view.correct,
          total: RACE_ROUNDS,
          date: new Date().toISOString().slice(0, 10),
        },
        raceBestKey(view.family),
      );
    }
  }
  renderRace();
  return { ...result, version };
}

export function expireRaceRound() {
  const result = raceGame.expire();
  if (!result.ok) {
    return result;
  }
  playRaceSound(result);
  stopRaceTimer();
  raceReveal = result;
  raceSelected = [];
  version++;
  renderRace();
  return { ...result, version };
}

export function getRaceScore() {
  const score = raceGame.getScore();
  return { ...score, best: raceBest };
}

export function raceShareText() {
  const text = raceGame.shareText();
  if (!text) {
    return {
      ok: false,
      reason: "Finish a race first — the share text is made at the end.",
      field: "share",
    };
  }
  return { ok: true, shareText: text };
}

// ---------------------------------------------------------------------------
// 《偏旁密码 · 形声字工坊》 workshop game.
//
// One WorkshopGame holds the progress (localStorage, pzmm_ keys); this section
// renders it as a single-page flow P0-P10 plus PA (gallery), PB (wrong book)
// and PC (rule cards). The assistant calls the same functions as the page's
// own buttons, through site-actions.js, so both follow one set of rules.
// Copy comes from workshop-text.js (verbatim); the character bank from
// workshop-data.js. Tap a tile to place it; tap it again to take it back.
// Drag-and-drop also works where the browser supports it.
// ---------------------------------------------------------------------------

let workshopGame = new WorkshopGame({
  storage: typeof localStorage !== "undefined" ? localStorage : null,
});

// Sound (2026-12-15): gentle synthesized feedback tones + tap-to-listen
// reading, one global toggle. The toggle lives on the homepage, in the
// workshop nav and in the race section so a teacher can silence the
// classroom fast; all three buttons always show the same state.
const SOUND_TOGGLE_IDS = [
  "home-sound-toggle",
  "workshop-nav-sound",
  "race-sound-toggle",
];

function syncSoundToggles() {
  const label = sound.isEnabled() ? TEXT.V1.SOUND_ON : TEXT.V1.SOUND_OFF;
  for (const id of SOUND_TOGGLE_IDS) {
    const button = document.getElementById(id);
    if (button) {
      button.textContent = label;
      button.setAttribute("aria-pressed", String(sound.isEnabled()));
    }
  }
}

// A small speaker button that reads the character and its example word
// aloud （点读）: "泡，水泡". User-triggered only; silent when muted or the
// device has no Chinese voice.
function listenButton(char, example) {
  const button = element("button", TEXT.V1.BTN_LISTEN, "listen-btn");
  button.type = "button";
  button.setAttribute("aria-label", `${TEXT.V1.LISTEN_LABEL}：${char}`);
  button.addEventListener("click", () => {
    sound.speak(example ? `${char}，${example}` : char);
  });
  return button;
}

// Which big unlocks already existed before an answer, so a finish can
// tell a NEW family/stage/badge unlock (fanfare) from a replay.
function snapshotUnlocks() {
  const state = workshopGame.state;
  return {
    stage2: state.stage2Unlocked === true,
    stage3: state.stage3Unlocked === true,
    badge: state.badgeCraftMaster === true,
  };
}

// Level/challenge finish feedback: a short rising fanfare for 3 stars or
// a new unlock, otherwise the plain correct ding when the level passed,
// the soft low tone when it did not. The stage-3 challenge has no stars,
// so its bands mirror them (8+/10 fanfare, 5+/10 ding); a wrong-book
// re-challenge dings when the character was answered correctly and stays
// silent when it was skipped.
function playFinishSound(result, before) {
  const newlyUnlocked =
    result.badgeEarned === true ||
    Boolean(result.ruleCardEarned) ||
    (before && !before.stage2 && result.stage2Unlocked === true) ||
    (before && !before.stage3 && result.stage3Unlocked === true);
  if (result.stars === 3 || newlyUnlocked) {
    playVictory();
  } else if (result.stage === 3) {
    if (result.correctCount >= 8) {
      playVictory();
    } else if (result.correctCount >= 5) {
      sound.play("correct");
    } else {
      sound.play("wrong");
    }
  } else if (result.kind === "wrongbook") {
    if (result.correctCount >= 1) {
      sound.play("correct");
    }
  } else if (result.passed) {
    sound.play("correct");
  } else {
    sound.play("wrong");
  }
}
let workshopPage = { id: "P0" };
let workshopTimer = null;
let workshopTimerEl = null;
let workshopFinish = null;
let workshopSaveErrorShown = false;
// P7 wheel: the meaning option the player tapped (confirmed with 确认).
let workshopWheelSelected = null;
// P7 wheel: the last character formed and answered correctly, shown as a
// recap card (with its full info) while waiting for the next spin.
let workshopLastFormed = null;
// P7 wheel: accumulated rotation in degrees; the spun segment turns to the top.
let workshopWheelRotation = 0;

// Short teaching remarks from the spec (requirements section 6, rules 1-4),
// shown on the learn cards. The bank's own "note" field also carries internal
// review remarks (for example 绕's "重点校验"), which stay out of the page.
const WORKSHOP_LEARN_NOTE = {
  刨: "刨另有读音 bào，本游戏只教 páo",
  耙: "名词耙子 pázi，动词 bà",
};

function wsButton(
  label,
  onClick,
  className = "workshop-btn",
  disabled = false,
) {
  const button = element("button", label, className);
  button.type = "button";
  if (disabled) {
    button.disabled = true;
  }
  button.addEventListener("click", onClick);
  return button;
}

function wsStars(star) {
  return "★".repeat(star) + "☆".repeat(3 - star);
}

function wsLockModal(stage) {
  openWorkshopModal({
    title: TEXT.GLOBAL.LOCK_LEVEL_TITLE,
    body: typeof stage === "string" ? stage : stage ? workshopGame.unlockReason(stage) : TEXT.GLOBAL.LOCK_LEVEL_BODY,
    buttons: [
      { label: TEXT.GLOBAL.BTN_KNOW, primary: true, onClick: () => {} },
    ],
  });
}

function showWorkshopToast(text) {
  const toast = document.getElementById("workshop-toast");
  toast.textContent = text;
  if (toast._timer) {
    clearTimeout(toast._timer);
  }
  toast._timer = setTimeout(() => {
    toast.textContent = "";
  }, 3000);
}

function openWorkshopModal({ title, body, buttons, content }) {
  const modal = document.getElementById("workshop-modal");
  modal.replaceChildren();
  modal.hidden = false;
  const box = element("div", undefined, "workshop-modal-box");
  box.append(element("h3", title));
  if (body) {
    for (const line of String(body).split("\n")) {
      box.append(element("p", line));
    }
  }
  // V1: optional rich content (character card, share-image preview) between
  // the text and the buttons.
  if (content) {
    box.append(content);
  }
  const row = element("div", undefined, "workshop-modal-buttons");
  for (const button of buttons) {
    const item = element(
      "button",
      button.label,
      button.primary ? "workshop-btn-primary" : "workshop-btn",
    );
    item.type = "button";
    item.addEventListener("click", () => {
      closeWorkshopModal();
      if (button.onClick) {
        button.onClick();
      }
    });
    row.append(item);
  }
  box.append(row);
  modal.append(box);
}

function closeWorkshopModal() {
  const modal = document.getElementById("workshop-modal");
  modal.replaceChildren();
  modal.hidden = true;
}

// V1: the 国风 character card shown when an answer is correct — big glyph,
// pinyin, radical meaning, example word and one family knowledge line. The
// card is saved into 我的字卡集 by the game logic; this only renders it.
function characterCardNode(card, collection) {
  const entry = workshopCharById(card.char);
  const node = element("div", undefined, "char-card-popup");
  if (!entry) {
    return node;
  }
  node.append(
    element(
      "span",
      card.isNew ? TEXT.V1.CARD_NEW_BADGE : TEXT.V1.CARD_OWNED_BADGE,
      `char-card-badge${card.isNew ? " is-new" : ""}`,
    ),
  );
  node.append(element("div", entry.char, "char-card-glyph"));
  node.append(element("p", entry.pinyin, "char-card-pinyin"));
  if (entry.english) {
    node.append(element("p", entry.english, "char-card-english"));
  }
  node.append(listenButton(entry.char, entry.example));
  node.append(
    element(
      "p",
      TEXT.V1.CARD_RADICAL_LINE.replace("{radical}", entry.radical).replace(
        "{meaning}",
        entry.radicalMeaning,
      ),
      "char-card-line",
    ),
  );
  node.append(
    element(
      "p",
      TEXT.V1.CARD_EXAMPLE_LINE.replace("{example}", entry.example),
      "char-card-line",
    ),
  );
  const kin = allWorkshopChars()
    .filter(
      (other) => other.phonetic === entry.phonetic && other.id !== entry.id,
    )
    .slice(0, 4)
    .map((other) => other.char);
  if (kin.length > 0) {
    node.append(
      element(
        "p",
        TEXT.V1.CARD_FAMILY_LINE.replaceAll("{phonetic}", entry.phonetic).replace(
          "{chars}",
          kin.join("、"),
        ),
        "char-card-kin",
      ),
    );
  }
  if (collection) {
    node.append(
      element(
        "p",
        TEXT.V1.CARD_COLLECTED_LINE.replace(
          "X",
          String(collection.collected),
        ).replace("Y", String(collection.total)),
        "char-card-progress",
      ),
    );
  }
  return node;
}

// V1: the craft-master badge as a medallion instead of plain text.
function badgeMedallionNode() {
  const earned = workshopGame.state.badgeCraftMaster;
  const node = element(
    "div",
    undefined,
    `workshop-badge-medallion${earned ? " earned" : " locked"}`,
  );
  node.append(element("span", "★", "workshop-badge-star"));
  node.append(
    element(
      "span",
      earned ? TEXT.V1.BADGE_EARNED : TEXT.V1.BADGE_LOCKED,
      "workshop-badge-label",
    ),
  );
  return node;
}

// V1: keep the homepage 字卡集 button's progress label current.
function updateHomeCardsProgress() {
  const label = document.getElementById("home-cards-progress");
  if (!label) {
    return;
  }
  const progress = workshopGame.collectionProgress();
  label.textContent = TEXT.V1.HOME_CARDS_PROGRESS.replace(
    "X",
    String(progress.collected),
  ).replace("Y", String(progress.total));
}

function stopWorkshopTimer() {
  if (workshopTimer !== null) {
    clearInterval(workshopTimer);
    workshopTimer = null;
  }
  workshopTimerEl = null;
}

function nextWorkshopDifficultyLabel() {
  for (const stage of [1, 2]) {
    const progress =
      stage === 1 ? workshopGame.state.stage1 : workshopGame.state.stage2;
    for (const familyId of FAMILY_ORDER) {
      for (const difficulty of ["easy", "normal", "hard"]) {
        if (!progress[familyId][difficulty].completed) {
          return difficulty === "easy"
            ? TEXT.GLOBAL.DIFF_BADGE_EASY
            : difficulty === "normal"
              ? TEXT.GLOBAL.DIFF_BADGE_NORMAL
              : TEXT.GLOBAL.DIFF_BADGE_HARD;
        }
      }
    }
  }
  return TEXT.GLOBAL.DIFF_BADGE_HARD;
}

function workshopTopInfo() {
  const state = workshopGame.state;
  const badge = state.badgeCraftMaster
    ? TEXT.P1.TOP_INFO_BADGE_GET
    : TEXT.P1.TOP_INFO_BADGE_LOCK;
  return `${TEXT.P1.TOP_INFO_TOTAL}${state.totalScore} · ${TEXT.P1.TOP_INFO_STREAK}${state.currentStreak} · ${badge} · 难度：${nextWorkshopDifficultyLabel()}`;
}

function showWorkshop(pageId, opts = {}) {
  stopWorkshopTimer();
  closeWorkshopModal();
  sound.playMusic(["P4", "P7", "P9"].includes(pageId) ? "gameplay" : "menu");
  workshopPage = { id: pageId, ...opts };
  workshopGame.setLastPage(pageId);
  version++;
  revealSection("workshop");
  renderWorkshop();
}

function workshopPageClass(pageId) {
  if (pageId === "P2" || pageId === "P3") {
    return "workshop-view workshop-page-archive";
  }
  if (pageId === "P6" || pageId === "P7") {
    return "workshop-view workshop-page-wheel";
  }
  if (pageId === "P8" || pageId === "P9") {
    return "workshop-view workshop-page-forge";
  }
  if (pageId === "PD") {
    return "workshop-view workshop-page-collection";
  }
  return "workshop-view";
}

function renderWorkshop() {
  const topinfo = document.getElementById("workshop-topinfo");
  if (topinfo) {
    topinfo.textContent = workshopTopInfo();
  }
  // V1: homepage collection progress and the wrong-book count stay current.
  updateHomeCardsProgress();
  const wrongbookNav = document.getElementById("workshop-nav-wrongbook");
  if (wrongbookNav) {
    const count = workshopGame.state.wrongBook.length;
    wrongbookNav.textContent =
      count > 0 ? `${TEXT.P1.NAV_WRONGBOOK} (${count})` : TEXT.P1.NAV_WRONGBOOK;
  }
  const view = document.getElementById("workshop-view");
  view.replaceChildren();
  view.className = workshopPageClass(workshopPage.id);
  if (workshopGame.corrupt && !workshopSaveErrorShown) {
    workshopSaveErrorShown = true;
    openWorkshopModal({
      title: TEXT.GLOBAL.SAVE_ERROR_TITLE,
      body: TEXT.GLOBAL.SAVE_ERROR_BODY,
      buttons: [
        {
          label: TEXT.GLOBAL.BTN_RESET,
          primary: true,
          onClick: () => {
            workshopGame.resetAll();
            renderWorkshop();
          },
        },
        { label: TEXT.GLOBAL.BTN_CANCEL, onClick: () => {} },
      ],
    });
  }
  const renderers = {
    P0: renderWorkshopP0,
    P1: renderWorkshopP1,
    P2: renderWorkshopP2,
    P3: renderWorkshopP3,
    P4: renderWorkshopP4,
    P5: renderWorkshopP5,
    P6: renderWorkshopP6,
    P7: renderWorkshopP7,
    P8: renderWorkshopP8,
    P9: renderWorkshopP9,
    P10: renderWorkshopP10,
    PA: renderWorkshopPA,
    PB: renderWorkshopPB,
    PC: renderWorkshopPC,
    PD: renderWorkshopPD,
  };
  (renderers[workshopPage.id] || renderWorkshopP1)(view);
  const modalOpen = !document.getElementById("workshop-modal").hidden;
  if (!modalOpen && (workshopPage.id === "P4" || workshopPage.id === "P7")) {
    startWorkshopQuestionTimer();
  }
  if (workshopPage.id === "P9") {
    startWorkshopChallengeTimer();
  }
}

function startWorkshopQuestionTimer() {
  stopWorkshopTimer();
  const view = workshopGame.currentQuestionView();
  if (!view || view.timeLimitSeconds === undefined) {
    return;
  }
  workshopTimer = setInterval(() => {
    const left = workshopGame.secondsLeft();
    if (workshopTimerEl) {
      workshopTimerEl.textContent =
        left === null ? "" : `还剩 ${Math.ceil(left)} 秒`;
    }
    if (left !== null && left <= 0) {
      stopWorkshopTimer();
      const result = workshopGame.expireQuestion();
      if (result.ok) {
        sound.play("wrong");
        openWorkshopModal({
          title: TEXT.P4.TIMEOUT_MODAL_TITLE,
          body: TEXT.P4.TIMEOUT_BODY,
          buttons: [
            {
              label: TEXT.P4.BTN_RETRY,
              primary: true,
              onClick: () => renderWorkshop(),
            },
            { label: TEXT.P4.BTN_SKIP, onClick: () => skipWorkshopQuestion() },
          ],
        });
      }
    }
  }, 1000);
}

function startWorkshopChallengeTimer() {
  stopWorkshopTimer();
  workshopTimer = setInterval(() => {
    const left = workshopGame.challengeSecondsLeft();
    if (workshopTimerEl) {
      workshopTimerEl.textContent = `倒计时：${Math.ceil(left)}s`;
    }
    if (left !== null && left <= 0) {
      stopWorkshopTimer();
      closeWorkshopModal();
      const before = snapshotUnlocks();
      const result = workshopGame.expireChallenge();
      if (result.ok) {
        playFinishSound(result, before);
        workshopFinish = result;
        showWorkshop("P10");
      }
    }
  }, 1000);
}

function renderScoreLines(parent, breakdown) {
  parent.append(element("p", TEXT.P5.SCORE_LIST_LABEL));
  const lines = element("ul");
  lines.append(
    element("li", TEXT.P5.SCORE_LINE1.replace("X", String(breakdown.base))),
  );
  lines.append(
    element("li", TEXT.P5.SCORE_LINE2.replace("X", String(breakdown.retry))),
  );
  if (breakdown.clear) {
    lines.append(element("li", TEXT.P5.SCORE_LINE3));
  }
  if (breakdown.star3) {
    lines.append(element("li", TEXT.P5.SCORE_LINE4));
  }
  if (breakdown.streak) {
    lines.append(element("li", TEXT.P5.SCORE_LINE5));
  }
  lines.append(
    element("li", TEXT.P5.SCORE_LINE6.replace("X", String(breakdown.total))),
  );
  parent.append(lines);
}

function renderLevelCards(parent, stage, familyId) {
  const progress =
    stage === 1 ? workshopGame.state.stage1 : workshopGame.state.stage2;
  for (const difficulty of ["easy", "normal", "hard"]) {
    const slot = progress[familyId][difficulty];
    const unlocked = workshopGame.levelUnlocked(stage, familyId, difficulty);
    const name =
      difficulty === "easy"
        ? TEXT.P3.LEVEL_EASY_NAME
        : difficulty === "normal"
          ? TEXT.P3.LEVEL_NORMAL_NAME
          : TEXT.P3.LEVEL_HARD_NAME;
    const desc =
      difficulty === "easy"
        ? TEXT.P3.LEVEL_EASY_DESC
        : difficulty === "normal"
          ? TEXT.P3.LEVEL_NORMAL_DESC
          : TEXT.P3.LEVEL_HARD_DESC;
    const card = element(
      "div",
      undefined,
      `workshop-level-card${unlocked ? "" : " locked"}`,
    );
    card.append(element("h3", name));
    card.append(element("p", desc));
    const stars = element(
      "p",
      `${wsStars(slot.star)}${slot.completed ? "" : "（未通关）"}`,
      "stars",
    );
    card.append(stars);
    if (!unlocked) {
      card.append(element("p", difficulty === "normal" ? "🔒 先过简单关" : "🔒 先过普通关", "workshop-muted"));
    }
    card.addEventListener("click", () => {
      if (unlocked) {
        startWorkshopLevel(stage, familyId, difficulty);
      } else {
        wsLockModal(`先过${familyId}家族${difficulty === "normal" ? "简单" : "普通"}关，才能打开这一关。`);
      }
    });
    parent.append(card);
  }
}

function renderFamilyCards(parent, stage, onSelect) {
  for (const familyId of FAMILY_ORDER) {
    const family = familyById(familyId);
    const unlocked = workshopGame.familyUnlocked(stage, familyId);
    const progress =
      stage === 1 ? workshopGame.state.stage1 : workshopGame.state.stage2;
    const best = Math.max(
      progress[familyId].easy.star,
      progress[familyId].normal.star,
      progress[familyId].hard.star,
    );
    const card = element(
      "div",
      undefined,
      `workshop-family-card${unlocked ? "" : " locked"}`,
    );
    card.append(element("h3", `${family.id} ${family.pinyin}`));
    card.append(element("p", wsStars(best), "stars"));
    if (!unlocked) {
      const prev = FAMILY_ORDER[FAMILY_ORDER.indexOf(familyId) - 1];
      card.append(element("p", stage === 2 ? `🔒 ${workshopGame.unlockReason(2)}` : `🔒 先过${prev}家族简单关`, "workshop-muted"));
    }
    card.addEventListener("click", () => {
      if (unlocked) {
        onSelect(familyId);
      } else if (stage === 2) {
        wsLockModal(2);
      } else {
        const prev = FAMILY_ORDER[FAMILY_ORDER.indexOf(familyId) - 1];
        wsLockModal(`先过${prev}家族简单关，才能打开${familyId}家族。`);
      }
    });
    parent.append(card);
  }
}

function renderLearnCards(parent, familyId) {
  const learn = familyLearnChars(familyId);
  for (const member of learn) {
    const card = element("div", undefined, "card workshop-learn-card");
    card.append(element("div", member.id, "big-char"));
    card.append(element("p", member.pinyin));
    card.append(
      element("p", `形旁 ${member.radical}：${member.radicalMeaning}`),
    );
    card.append(element("p", `例词：${member.example}`));
    if (WORKSHOP_LEARN_NOTE[member.id]) {
      card.append(element("p", WORKSHOP_LEARN_NOTE[member.id]));
    }
    parent.append(card);
  }
  if (familyId === "包") {
    // 刨 stays in the 包 family bank as a marked row, but is taught in 马.
    const card = element("div", undefined, "card workshop-learn-card");
    card.append(element("div", "刨", "big-char"));
    card.append(element("p", "páo"));
    card.append(element("p", "档案馆里放到马家族学（竞速按声旁包出现）"));
    card.append(element("p", WORKSHOP_LEARN_NOTE["刨"]));
    parent.append(card);
  }
}

function renderRadicalGrid(parent) {
  const grid = element("div", undefined, "workshop-grid");
  for (const entry of workshopGame.gallery()) {
    const cell = element(
      "div",
      undefined,
      `workshop-radical${entry.unlocked ? "" : " locked"}`,
    );
    cell.append(element("div", entry.unlocked ? entry.radical : "?", "glyph"));
    if (entry.unlocked) {
      cell.append(element("div", entry.name));
      cell.append(element("div", entry.meaning, "workshop-muted"));
    }
    grid.append(cell);
  }
  parent.append(grid);
}

function renderRadicalRows(parent, entries) {
  const list = element("div", undefined, "workshop-radical-list");
  const firstUnlocked = entries.find((entry) => entry.unlocked);
  for (const entry of entries) {
    const row = element(
      "div",
      undefined,
      `workshop-radical-row${entry.unlocked ? "" : " locked"}`,
    );
    const tile = element("div", entry.radical, "workshop-radical-tile");
    tile.setAttribute("data-radical", entry.radical);
    row.append(tile);
    row.append(
      element(
        "div",
        RADICAL_ICONS[entry.radical] || "✦",
        "workshop-radical-icon",
      ),
    );
    const meta = element("div", undefined, "workshop-radical-meta");
    meta.append(element("div", entry.name, "workshop-radical-name"));
    meta.append(element("div", entry.meaning, "workshop-muted"));
    row.append(meta);
    if (!entry.unlocked) {
      row.append(element("div", "🔒", "workshop-radical-lock"));
    }
    const bubble = element(
      "div",
      `密码：${entry.meaning}`,
      "workshop-radical-bubble",
    );
    bubble.hidden = !(firstUnlocked && entry.radical === firstUnlocked.radical);
    row.append(bubble);
    if (entry.unlocked) {
      row.addEventListener("click", () => {
        bubble.hidden = !bubble.hidden;
      });
    }
    list.append(row);
  }
  parent.append(list);
}

function renderWorkshopP0(view) {
  view.append(element("h3", TEXT.P0.PAGE_TITLE, "workshop-duplicate-title"));
  view.append(element("p", TEXT.P0.WELCOME_TITLE));
  view.append(element("p", TEXT.P0.WELCOME_LINE1));
  view.append(element("p", TEXT.P0.WELCOME_LINE2));
  view.append(element("p", TEXT.P0.WELCOME_LINE3));
  view.append(element("p", TEXT.P0.WELCOME_LINE4));
  view.append(
    wsButton(
      TEXT.P0.BTN_START,
      () => showWorkshop("P1"),
      "workshop-btn-primary",
    ),
  );
  const hasSave = workshopGame.state.hasSave;
  const lastPage = workshopGame.state.lastPage;
  view.append(
    wsButton(
      TEXT.P0.BTN_CONTINUE,
      () => showWorkshop(lastPage && lastPage !== "P0" ? lastPage : "P1"),
      "workshop-btn",
      !hasSave,
    ),
  );
  view.append(
    wsButton(TEXT.P0.BTN_HELP, () =>
      openWorkshopModal({
        title: TEXT.P0.HELP_MODAL_TITLE,
        body: TEXT.P0.HELP_MODAL_BODY,
        buttons: [
          { label: TEXT.P0.BTN_HELP_CONFIRM, primary: true, onClick: () => {} },
        ],
      }),
    ),
  );
}

function renderWorkshopP1(view) {
  view.append(element("h3", TEXT.P1.PAGE_TITLE, "workshop-duplicate-title"));
  view.append(badgeMedallionNode());
  const stage1 = element("div", undefined, "workshop-stage-card");
  stage1.append(element("h3", TEXT.P1.CARD_STAGE1_TITLE));
  stage1.addEventListener("click", () => showWorkshop("P2"));
  view.append(stage1);
  const stage2 = element(
    "div",
    undefined,
    `workshop-stage-card${workshopGame.state.stage2Unlocked ? "" : " locked"}`,
  );
  stage2.append(element("h3", TEXT.P1.CARD_STAGE2_TITLE));
  if (!workshopGame.state.stage2Unlocked) {
    stage2.append(element("p", `🔒 ${workshopGame.unlockReason(2)}`, "workshop-muted"));
  }
  stage2.addEventListener("click", () => {
    if (workshopGame.state.stage2Unlocked) {
      showWorkshop("P6");
    } else {
      wsLockModal(2);
    }
  });
  view.append(stage2);
  const stage3 = element(
    "div",
    undefined,
    `workshop-stage-card${workshopGame.state.stage3Unlocked ? "" : " locked"}`,
  );
  stage3.append(element("h3", TEXT.P1.CARD_STAGE3_TITLE));
  if (!workshopGame.state.stage3Unlocked) {
    stage3.append(element("p", `🔒 ${workshopGame.unlockReason(3)}`, "workshop-muted"));
  }
  stage3.addEventListener("click", () => {
    if (workshopGame.state.stage3Unlocked) {
      showWorkshop("P8");
    } else {
      wsLockModal(3);
    }
  });
  view.append(stage3);
  view.append(
    wsButton("重置进度", () =>
      openWorkshopModal({
        title: "重置进度",
        body: "这会删除全部偏旁密码进度、分数、图鉴、字卡集、错题本和规律卡，回到一开始。这个操作不能撤销。",
        buttons: [
          {
            label: TEXT.GLOBAL.BTN_RESET,
            primary: true,
            onClick: () => {
              workshopGame.resetAll();
              showWorkshop("P0");
            },
          },
          { label: TEXT.GLOBAL.BTN_CANCEL, onClick: () => {} },
        ],
      }),
    ),
  );
}

function renderWorkshopP2(view) {
  view.append(element("h3", TEXT.P2.PAGE_TITLE, "workshop-archive-title"));
  view.append(element("p", "解锁偏旁密码", "workshop-archive-pill"));
  view.append(element("p", TEXT.P2.SUBTITLE));
  view.append(element("p", TEXT.P2.DESC));
  const count = workshopGame.state.unlockedRadicals.length;
  view.append(
    element(
      "p",
      TEXT.P2.UNLOCK_COUNT.replace("X", String(count)).replace("14", "15"),
    ),
  );
  // Families first: the next family must be visible without scrolling past
  // all 15 radical rows, or players think they are stuck at 包.
  renderFamilyCards(view, 1, (familyId) =>
    showWorkshop("P3", { family: familyId }),
  );
  renderRadicalRows(view, workshopGame.gallery());
  const bottom = element("div", undefined, "workshop-bottom-row");
  bottom.append(
    wsButton(
      "去转盘造字",
      () => {
        if (workshopGame.state.stage2Unlocked) {
          showWorkshop("P6");
        } else {
          wsLockModal(2);
        }
      },
      "workshop-btn-primary workshop-go-wheel",
    ),
  );
  bottom.append(
    element("span", `已解锁 ${count} / 15`, "workshop-unlock-count"),
  );
  view.append(bottom);
  view.append(wsButton(TEXT.P2.BTN_BACK_HOME, () => showWorkshop("P1")));
}

function renderWorkshopP3(view) {
  const familyId = workshopPage.family;
  const family = familyById(familyId);
  if (!family) {
    showWorkshop("P2");
    return;
  }
  view.append(
    element("h3", TEXT.P3.PAGE_TITLE_TEMPLATE.replace("{family}", familyId)),
  );
  if (familyId === "包") {
    const figure = element("figure", undefined, "workshop-comic");
    const comic = document.createElement("img");
    comic.setAttribute("src", "assets/comic-bao.webp");
    comic.setAttribute(
      "alt",
      "形声字“包”四格漫画：认识声旁包，氵+包=泡，火+包=炮，足+包=跑",
    );
    figure.append(comic);
    view.append(figure);
  }
  if (
    (familyId === "包" || familyId === "马") &&
    !workshopGame.state.visitedFamilyNotice[familyId]
  ) {
    workshopGame.markFamilyNoticeSeen(familyId);
    openWorkshopModal({
      title:
        familyId === "包"
          ? TEXT.P3.BAO_NOTICE_MODAL_TITLE
          : TEXT.P3.MA_FAMILY_NOTICE_MODAL_TITLE,
      body:
        familyId === "包"
          ? TEXT.P3.BAO_NOTICE_MODAL_BODY
          : TEXT.P3.MA_FAMILY_NOTICE_MODAL_BODY,
      buttons: [
        { label: TEXT.P3.BTN_NOTICE_CONFIRM, primary: true, onClick: () => {} },
      ],
    });
  }
  const familyRadicalIds = collectibleRadicalsForFamily(familyId);
  const galleryByRadical = new Map(
    workshopGame.gallery().map((entry) => [entry.radical, entry]),
  );
  const familyRadicalEntries = familyRadicalIds.map((radical) =>
    galleryByRadical.get(radical),
  );
  const familyUnlockedCount = familyRadicalEntries.filter(
    (entry) => entry.unlocked,
  ).length;
  view.append(
    element(
      "p",
      `本家族偏旁：已解锁 ${familyUnlockedCount} / ${familyRadicalEntries.length}`,
    ),
  );
  renderRadicalRows(view, familyRadicalEntries);
  renderLearnCards(view, familyId);
  renderLevelCards(view, 1, familyId);
  const nextFamily = FAMILY_ORDER[FAMILY_ORDER.indexOf(familyId) + 1];
  if (nextFamily && workshopGame.familyUnlocked(1, nextFamily)) {
    view.append(
      wsButton(
        `去${nextFamily}家族 →`,
        () => showWorkshop("P3", { family: nextFamily }),
        "workshop-btn-primary",
      ),
    );
  }
  view.append(
    wsButton(TEXT.P3.BTN_BACK_FAMILY_OVERVIEW, () => showWorkshop("P2")),
  );
}

function renderWorkshopQuestion(view, question, constants) {
  const top = element("p", undefined, "workshop-question-top");
  top.append(element("span", `${constants.TOP_FAMILY}${question.family}  `));
  top.append(
    element(
      "span",
      `${constants.TOP_QUESTION_NO.replace("X", String(question.question))}  `,
    ),
  );
  top.append(element("span", `${constants.TOP_SCORE}${question.score}  `));
  top.append(element("span", `${constants.TOP_STREAK}${question.streak} `));
  // V1: the streak as dots (three first-try correct answers earn the bonus),
  // so the run is visible at a glance, not just a number.
  const dots = element(
    "span",
    "●".repeat(Math.min(question.streak, 3)) +
      "○".repeat(Math.max(0, 3 - question.streak)),
    "workshop-streak-dots",
  );
  dots.setAttribute("aria-label", `${TEXT.V1.STREAK_LABEL} ${question.streak}`);
  top.append(dots);
  view.append(top);
  if (question.timeLimitSeconds !== undefined) {
    const timer = element("p", `还剩 ${question.timeLimitSeconds} 秒`);
    workshopTimerEl = timer;
    view.append(timer);
  }
  view.append(element("div", question.char, "workshop-big-char"));
  if (question.showPinyin !== false) {
    view.append(element("p", question.pinyin));
  }
  if (question.hint) {
    view.append(element("p", `提示：${question.hint}`));
  }
  view.append(element("p", TEXT.P4.QUESTION_TITLE));
  const options = element("div", undefined, "workshop-options");
  question.options.forEach((option, i) => {
    options.append(
      wsButton(
        `${OPTION_LETTERS[i]}. ${option}`,
        () => submitWorkshopAnswer(option),
        "workshop-option",
      ),
    );
  });
  view.append(options);
  view.append(wsButton(TEXT.P4.BTN_SKIP, () => skipWorkshopQuestion()));
}

function renderWorkshopP4(view) {
  const session = workshopGame.session;
  const question = workshopGame.currentQuestionView();
  if (!session || !question || session.kind === "challenge") {
    view.append(element("p", "没有进行中的关卡。"));
    view.append(
      wsButton(
        TEXT.P2.BTN_BACK_HOME,
        () => showWorkshop("P1"),
        "workshop-btn-primary",
      ),
    );
    return;
  }
  renderWorkshopQuestion(view, question, TEXT.P4);
  view.append(
    wsButton(TEXT.P5.BTN_BACK_FAMILY, () =>
      showWorkshop("P3", { family: session.familyId }),
    ),
  );
}

// V1: the cards unlocked this session, as mini tiles on the result screen.
function unlockedCardsRow(result) {
  const unlocked = result.unlockedCards || [];
  if (unlocked.length === 0) {
    return null;
  }
  const wrap = element("div", undefined, "workshop-unlocked");
  wrap.append(element("p", TEXT.V1.SHARE_UNLOCKED, "workshop-unlocked-label"));
  const row = element("div", undefined, "workshop-unlocked-row");
  for (const charId of unlocked) {
    const entry = workshopCharById(charId);
    const tile = element("div", undefined, "workshop-unlocked-tile");
    tile.append(element("div", charId, "workshop-unlocked-glyph"));
    if (entry) {
      tile.append(element("div", entry.pinyin, "workshop-unlocked-pinyin"));
    }
    row.append(tile);
  }
  wrap.append(row);
  return wrap;
}

function renderWorkshopP5(view) {
  const result = workshopFinish;
  if (!result) {
    view.append(element("p", "没有结算可以看。"));
    view.append(
      wsButton(
        TEXT.P2.BTN_BACK_HOME,
        () => showWorkshop("P1"),
        "workshop-btn-primary",
      ),
    );
    return;
  }
  if (result.kind === "wrongbook") {
    view.append(element("h3", `${TEXT.PB.PAGE_TITLE} · 重新挑战`));
    view.append(
      element(
        "p",
        result.correctCount === 1 ? "答对啦！" : "这次没答对，再练一次吧。",
      ),
    );
    view.append(
      element(
        "p",
        result.removedFromWrongBook
          ? "已经掌握，从错题本移除了。"
          : "还在错题本里，继续加油。",
      ),
    );
    renderScoreLines(view, result.scoreBreakdown);
    view.append(
      wsButton("返回错题本", () => showWorkshop("PB"), "workshop-btn-primary"),
    );
    view.append(wsButton(TEXT.P2.BTN_BACK_HOME, () => showWorkshop("P1")));
    return;
  }
  view.append(
    element(
      "h3",
      TEXT.P5.PAGE_TITLE_TEMPLATE.replace("{family}", result.family).replace(
        "{levelName}",
        result.levelName,
      ),
    ),
  );
  view.append(
    element(
      "p",
      TEXT.P5.ANSWER_COUNT.replace("X", String(result.correctCount)),
    ),
  );
  view.append(element("p", `${TEXT.P5.STAR_LABEL}${wsStars(result.stars)}`));
  if (result.passed) {
    view.append(element("p", TEXT.P5.PASS_TITLE));
    if (result.stars === 3) {
      view.append(element("p", TEXT.P5.PASS_STAR_TITLE));
    }
  } else {
    view.append(element("p", TEXT.P5.FAIL_TITLE));
  }
  renderScoreLines(view, result.scoreBreakdown);
  const unlockedRow = unlockedCardsRow(result);
  if (unlockedRow) {
    view.append(unlockedRow);
  }
  view.append(
    wsButton(
      TEXT.V1.BTN_SHARE_IMAGE,
      () => showShareImage(result),
      "workshop-btn-primary workshop-share-btn",
    ),
  );
  if (!result.passed) {
    view.append(
      wsButton(
        TEXT.P5.BTN_RETRY_LEVEL,
        () =>
          startWorkshopLevel(result.stage, result.family, result.difficulty),
        "workshop-btn-primary",
      ),
    );
  } else if (result.nextLevel) {
    const nextFamily =
      FAMILY_ORDER[FAMILY_ORDER.indexOf(result.family) + 1];
    if (
      nextFamily &&
      result.difficulty === "easy" &&
      workshopGame.familyUnlocked(result.stage, nextFamily)
    ) {
      view.append(element("p", `🎉 ${nextFamily}家族已解锁！`));
      view.append(
        wsButton(
          `去${nextFamily}家族 →`,
          () => startWorkshopLevel(result.stage, nextFamily, "easy"),
          "workshop-btn-primary",
        ),
      );
    }
    view.append(
      wsButton(
        TEXT.P5.BTN_NEXT_LEVEL,
        () =>
          startWorkshopLevel(
            result.nextLevel.stage,
            result.nextLevel.family,
            result.nextLevel.difficulty,
          ),
        "workshop-btn-primary",
      ),
    );
    view.append(
      wsButton(TEXT.P5.BTN_REPLAY_LEVEL, () =>
        startWorkshopLevel(result.stage, result.family, result.difficulty),
      ),
    );
  }
  view.append(
    wsButton(TEXT.P5.BTN_BACK_FAMILY, () =>
      // Wheel results return to the Stage-2 family page (P6), not the
      // Stage-1 archive page (P3).
      result.stage === 2
        ? showWorkshop("P6")
        : showWorkshop("P3", { family: result.family }),
    ),
  );
}

function renderWorkshopP6(view) {
  view.append(element("h3", TEXT.P6.PAGE_TITLE));
  view.append(element("p", TEXT.P6.SUBTITLE));
  view.append(element("p", TEXT.P6.DESC));
  // A family counts as completed once its easy wheel level is passed —
  // the same point the next family opens. Requiring all three
  // difficulties left this at 0/5 after passing 包 easy.
  const done = FAMILY_ORDER.filter(
    (familyId) => workshopGame.state.stage2[familyId].easy.completed,
  ).length;
  view.append(element("p", TEXT.P6.COMPLETE_COUNT.replace("X", String(done))));
  renderFamilyCards(view, 2, (familyId) => {
    workshopPage.selectedFamily = familyId;
    renderWorkshop();
  });
  if (workshopPage.selectedFamily) {
    view.append(element("h3", `${workshopPage.selectedFamily} 家族`));
    renderLevelCards(view, 2, workshopPage.selectedFamily);
  }
  view.append(wsButton(TEXT.P6.BTN_BACK_HOME, () => showWorkshop("P1")));
}

function renderWorkshopP7(view) {
  const session = workshopGame.session;
  const level = workshopGame.publicLevel();
  if (!session || session.kind !== "wheel") {
    view.append(element("p", "没有进行中的转盘。"));
    view.append(
      wsButton(
        TEXT.P2.BTN_BACK_HOME,
        () => showWorkshop("P1"),
        "workshop-btn-primary",
      ),
    );
    return;
  }
  view.append(element("h3", TEXT.P6.PAGE_TITLE, "workshop-wheel-title"));
  view.append(element("p", TEXT.P7.WHEEL_HINT));
  const question = workshopGame.currentQuestionView();
  const wheel = element("div", undefined, "workshop-wheel-circle");
  const n = session.ring.length;
  const disc = element("div", undefined, "workshop-wheel-disc");
  const stops = session.ring
    .map((_, i) => {
      const from = (i * 360) / n;
      const to = ((i + 1) * 360) / n;
      const color = WHEEL_SEGMENT_COLORS[i % WHEEL_SEGMENT_COLORS.length];
      return `${color} ${from}deg ${to}deg`;
    })
    .join(", ");
  disc.style.background = `conic-gradient(${stops})`;
  disc.style.transform = `rotate(${workshopWheelRotation}deg)`;
  wheel.append(disc);
  wheel.append(element("div", "", "workshop-wheel-pointer"));
  // Radicals already spun this level are spent (greyed, unclickable) so
  // the same character cannot come up twice. When every radical has
  // been used （尧： 4 radicals, 5 questions) all but the last refill.
  const usedRadicals = level.usedRadicals || [];
  const spent =
    usedRadicals.length >= session.ring.length
      ? usedRadicals.slice(-1)
      : usedRadicals;
  session.ring.forEach((radical, i) => {
    const angle = ((i + 0.5) * 360) / n;
    const turned = angle + workshopWheelRotation;
    const label = wsButton(
      radical,
      () => spinWorkshopWheel(radical),
      `workshop-wheel-label${spent.includes(radical) ? " spent" : ""}`,
      question !== null || spent.includes(radical),
    );
    label.style.transform = `translate(-50%, -50%) rotate(${turned}deg) translateY(-5.75rem) rotate(${-turned}deg)`;
    wheel.append(label);
  });
  wheel.append(element("div", session.familyId, "workshop-wheel-center"));
  view.append(wheel);
  view.append(
    wsButton(
      "旋转",
      () => {
        const available = session.ring.filter(
          (radical) => !spent.includes(radical),
        );
        const pool = available.length ? available : session.ring;
        const pick = pool[Math.floor(Math.random() * pool.length)];
        spinWorkshopWheel(pick);
      },
      "workshop-btn-primary workshop-wheel-spin",
      question !== null,
    ),
  );
  if (question) {
    renderWorkshopWheelCard(view, question, level);
  } else {
    if (workshopLastFormed) {
      renderWorkshopWheelRecap(view, workshopLastFormed);
    }
    view.append(
      element(
        "p",
        `第 ${level.answered + 1} / 5 题（已答对 ${level.correct} / 5）：先转动转盘，拼出一个字。`,
      ),
    );
  }
  view.append(wsButton(TEXT.P5.BTN_BACK_FAMILY, () => showWorkshop("P6")));
}

function renderWorkshopWheelCard(view, question, level) {
  const row = workshopCharById(question.char);
  const top = element("p");
  top.append(element("span", `${TEXT.P7.TOP_FAMILY}${question.family}  `));
  top.append(
    element(
      "span",
      `${TEXT.P7.TOP_QUESTION_NO.replace("X", String(question.question))}  `,
    ),
  );
  top.append(element("span", `${TEXT.P7.TOP_SCORE}${question.score}  `));
  top.append(element("span", `已答对 ${level.correct} / 5  `));
  top.append(element("span", `${TEXT.P7.TOP_STREAK}${question.streak}`));
  view.append(top);
  if (question.timeLimitSeconds !== undefined) {
    const timer = element("p", `还剩 ${question.timeLimitSeconds} 秒`);
    workshopTimerEl = timer;
    view.append(timer);
  }
  const card = element("div", undefined, "workshop-formed-card");
  card.append(
    element(
      "p",
      `${row ? row.components.join(" + ") : ""} = ${question.char}`,
      "workshop-formed-equation",
    ),
  );
  card.append(element("p", `拼音：${question.pinyin}`));
  if (question.hint) {
    card.append(element("p", `提示：${question.hint}`));
  }
  view.append(card);
  view.append(
    element("p", wsStars(Math.min(level.correct, 3)), "workshop-stars"),
  );
  view.append(element("p", TEXT.P4.QUESTION_TITLE));
  const options = element("div", undefined, "workshop-options");
  question.options.forEach((option, i) => {
    options.append(
      wsButton(
        `${OPTION_LETTERS[i]}. ${option}`,
        () => {
          workshopWheelSelected = option;
          version++;
          renderWorkshop();
        },
        `workshop-option${workshopWheelSelected === option ? " selected" : ""}`,
      ),
    );
  });
  view.append(options);
  view.append(
    wsButton(
      "确认",
      () => {
        if (!workshopWheelSelected) {
          showWorkshopToast("请先选择一个答案");
          return;
        }
        const selected = workshopWheelSelected;
        workshopWheelSelected = null;
        submitWorkshopAnswer(selected);
      },
      "workshop-btn-primary workshop-confirm",
    ),
  );
  view.append(wsButton(TEXT.P4.BTN_SKIP, () => skipWorkshopQuestion()));
}

function renderWorkshopWheelRecap(view, formed) {
  const card = element("div", undefined, "workshop-formed-card");
  card.append(
    element(
      "p",
      `${formed.components.join(" + ")} = ${formed.char}`,
      "workshop-formed-equation",
    ),
  );
  card.append(element("p", `拼音：${formed.pinyin}`));
  card.append(
    element("p", `形旁：${formed.radical}，${formed.radicalMeaning}`),
  );
  card.append(element("p", `组词：${formed.example}`));
  view.append(card);
}

function renderWorkshopP8(view) {
  view.append(element("h3", TEXT.P8.PAGE_TITLE));
  view.append(element("p", TEXT.P8.SUBTITLE));
  view.append(element("p", TEXT.P8.DESC));
  view.append(
    wsButton(
      TEXT.P8.BTN_START_CHALLENGE,
      () => startWorkshopLevel(3),
      "workshop-btn-primary",
    ),
  );
  view.append(wsButton(TEXT.P8.BTN_BACK_HOME, () => showWorkshop("P1")));
}

function renderWorkshopP9(view) {
  const session = workshopGame.session;
  const challenge = workshopGame.publicChallenge();
  if (!session || session.kind !== "challenge") {
    view.append(element("p", "没有进行中的挑战。"));
    view.append(
      wsButton(
        TEXT.P2.BTN_BACK_HOME,
        () => showWorkshop("P1"),
        "workshop-btn-primary",
      ),
    );
    return;
  }
  const question = challenge.current;
  const top = element("p");
  const timer = element("span", `倒计时：${Math.ceil(challenge.secondsLeft)}s`);
  workshopTimerEl = timer;
  top.append(timer);
  top.append(
    element(
      "span",
      `  ${TEXT.P9.TOP_QUESTION_NO.replace("X", String(question.question))}  `,
    ),
  );
  top.append(element("span", `${TEXT.P9.TOP_SCORE} ${question.score}  `));
  top.append(element("span", `${TEXT.P9.TOP_STREAK} ${question.streak}`));
  view.append(top);
  const task = element("div", undefined, "workshop-task-card");
  task.append(element("span", "任务：", "workshop-task-label"));
  task.append(element("span", `造出 ${question.char}（${question.pinyin}）`));
  view.append(task);
  const layout = element("div", undefined, "workshop-forge-layout");
  const toolbox = element("div", undefined, "workshop-toolbox");
  toolbox.append(element("div", "偏旁工具箱", "workshop-toolbox-title"));
  session.tray.radicals.forEach((tile, index) => {
    const placed = session.buildRadicalIndices.includes(index);
    const button = wsButton(
      tile.value,
      () => {
        workshopGame.addBuildTile("radical", index);
        version++;
        renderWorkshop();
      },
      `workshop-tile${placed ? " selected" : ""}`,
      placed || session.awaitingMeaning !== null,
    );
    button.draggable = true;
    button.addEventListener("dragstart", (event) => {
      event.dataTransfer.setData("text/plain", `radical:${index}`);
    });
    toolbox.append(button);
  });
  layout.append(toolbox);
  const center = element("div", undefined, "workshop-forge-center");
  const row = workshopCharById(question.char);
  const equation = element("div", undefined, "workshop-equation");
  const placedRadicals = session.buildRadicalIndices.map((i) => ({
    type: "radical",
    index: i,
  }));
  const placedPhonetic =
    session.buildPhoneticIndex === null
      ? []
      : [{ type: "phonetic", index: session.buildPhoneticIndex }];
  if (placedRadicals.length === 0 && placedPhonetic.length === 0) {
    equation.append(
      element("span", "点下面的偏旁和声旁，把字拼在这里。", "empty"),
    );
  } else {
    for (const tile of placedRadicals) {
      equation.append(
        wsButton(
          session.tray.radicals[tile.index].value,
          () => {
            workshopGame.removeBuildTile(tile.type, tile.index);
            version++;
            renderWorkshop();
          },
          "workshop-tile selected",
        ),
      );
    }
    equation.append(element("span", " + "));
    if (placedPhonetic.length > 0) {
      const tile = placedPhonetic[0];
      equation.append(
        wsButton(
          session.tray.phonetics[tile.index].value,
          () => {
            workshopGame.removeBuildTile(tile.type, tile.index);
            version++;
            renderWorkshop();
          },
          "workshop-tile selected",
        ),
      );
    } else {
      equation.append(element("span", "？"));
    }
    equation.append(element("span", " = "));
    equation.append(element("span", question.built ? question.char : "？"));
  }
  equation.addEventListener("dragover", (event) => event.preventDefault());
  equation.addEventListener("drop", (event) => {
    event.preventDefault();
    const data = event.dataTransfer.getData("text/plain");
    if (!data) {
      return;
    }
    const [type, index] = data.split(":");
    workshopGame.addBuildTile(type, Number(index));
    version++;
    renderWorkshop();
  });
  center.append(equation);
  const panel = element("div", undefined, "workshop-char-panel");
  panel.append(
    element("div", question.built ? question.char : "？", "workshop-big-char"),
  );
  center.append(panel);
  if (session.awaitingMeaning !== null) {
    const info = element("div", undefined, "workshop-info-lines");
    info.append(element("p", `拼音：${question.pinyin}`));
    info.append(element("p", `形旁：${row ? row.radical : ""}`));
    info.append(element("p", `组词：${row ? row.example : ""}`));
    center.append(info);
  }
  layout.append(center);
  view.append(layout);
  view.append(element("p", "声旁："));
  const phoneticTray = element("div", undefined, "workshop-phonetic-tray");
  session.tray.phonetics.forEach((tile, index) => {
    const button = wsButton(
      tile.value,
      () => {
        workshopGame.addBuildTile("phonetic", index);
        version++;
        renderWorkshop();
      },
      "workshop-tile",
      session.buildPhoneticIndex === index || session.awaitingMeaning !== null,
    );
    button.draggable = true;
    button.addEventListener("dragstart", (event) => {
      event.dataTransfer.setData("text/plain", `phonetic:${index}`);
    });
    phoneticTray.append(button);
  });
  view.append(phoneticTray);
  if (session.awaitingMeaning === null) {
    view.append(
      wsButton(
        "提交答案",
        () => submitWorkshopBuild(),
        "workshop-btn-primary workshop-submit",
      ),
    );
  } else {
    view.append(element("p", TEXT.P4.QUESTION_TITLE));
    const options = element("div", undefined, "workshop-options");
    session.meaningOptions.forEach((option, i) => {
      options.append(
        wsButton(
          `${OPTION_LETTERS[i]}. ${option}`,
          () => submitWorkshopBuildAnswer(option),
          "workshop-option",
        ),
      );
    });
    view.append(options);
  }
  view.append(
    element(
      "p",
      TEXT.P9.TOP_QUESTION_NO.replace("X", String(question.question)),
    ),
  );
  const bar = element("div", undefined, "workshop-progress-bar");
  const fill = element("div", undefined, "workshop-progress-fill");
  fill.style.width = `${Math.round((challenge.answered / 10) * 100)}%`;
  bar.append(fill);
  view.append(bar);
  view.append(wsButton(TEXT.P8.BTN_BACK_HOME, () => showWorkshop("P1")));
}

function renderWorkshopP10(view) {
  const result = workshopFinish;
  if (!result) {
    view.append(element("p", "没有结算可以看。"));
    view.append(
      wsButton(
        TEXT.P2.BTN_BACK_HOME,
        () => showWorkshop("P1"),
        "workshop-btn-primary",
      ),
    );
    return;
  }
  view.append(element("h3", result.timedOut ? TEXT.P10.TIMEOUT_TITLE : TEXT.P10.PAGE_TITLE));
  view.append(
    element(
      "p",
      TEXT.P10.ANSWER_COUNT.replace("X", String(result.correctCount)),
    ),
  );
  view.append(element("p",
    result.timedOut ? TEXT.P10.TIMEOUT_TEXT
      : result.correctCount >= 8 ? TEXT.P10.FINISH_TEXT
      : result.correctCount >= 5 ? TEXT.P10.GOOD_TEXT
      : TEXT.P10.TRY_TEXT));
  renderScoreLines(view, result.scoreBreakdown);
  const unlockedRow = unlockedCardsRow(result);
  if (unlockedRow) {
    view.append(unlockedRow);
  }
  view.append(
    wsButton(
      TEXT.V1.BTN_SHARE_IMAGE,
      () => showShareImage(result),
      "workshop-btn-primary workshop-share-btn",
    ),
  );
  view.append(
    wsButton(
      TEXT.P10.BTN_RETRY_CHALLENGE,
      () => startWorkshopLevel(3),
      "workshop-btn-primary",
    ),
  );
  view.append(wsButton(TEXT.P10.BTN_BACK_HOME, () => showWorkshop("P1")));
}

function renderWorkshopPA(view) {
  view.append(element("h3", TEXT.PA.PAGE_TITLE));
  view.append(element("p", TEXT.PA.DESC));
  renderRadicalGrid(view);
  view.append(wsButton(TEXT.PA.BTN_BACK_HOME, () => showWorkshop("P1")));
}

function renderWorkshopPB(view) {
  view.append(element("h3", TEXT.PB.PAGE_TITLE));
  view.append(element("p", TEXT.PB.DESC));
  const items = workshopGame.wrongBook();
  if (items.length === 0) {
    view.append(element("p", "错题本是空的，继续加油！"));
  }
  for (const entry of items) {
    const card = element("div", undefined, "card");
    card.append(element("div", entry.char, "big-char"));
    card.append(element("p", entry.pinyin));
    card.append(element("p", `形旁 ${entry.radical}：${entry.radicalMeaning}`));
    card.append(element("p", `${entry.family} 家族 · 阶段${entry.stage}`));
    card.append(
      wsButton(
        TEXT.PB.BTN_RETRY_ITEM,
        () => startWrongBookChallenge(entry.index),
        "workshop-btn-primary",
      ),
    );
    card.append(
      wsButton("删除", () => removeWorkshopWrongBookItem(entry.index)),
    );
    view.append(card);
  }
  if (items.length > 0) {
    view.append(
      wsButton(TEXT.PB.BTN_CLEAR_ALL, () =>
        openWorkshopModal({
          title: TEXT.PB.CLEAR_CONFIRM_TITLE,
          body: "",
          buttons: [
            {
              label: TEXT.PB.BTN_CONFIRM,
              primary: true,
              onClick: () => clearWorkshopWrongBook(),
            },
            { label: TEXT.PB.BTN_CANCEL, onClick: () => {} },
          ],
        }),
      ),
    );
  }
  view.append(wsButton(TEXT.PB.BTN_BACK_HOME, () => showWorkshop("P1")));
}

function renderWorkshopPC(view) {
  view.append(element("h3", TEXT.PC.PAGE_TITLE));
  view.append(element("p", TEXT.PC.DESC));
  for (const familyId of FAMILY_ORDER) {
    if (workshopGame.state.ruleCards.includes(familyId)) {
      const card = element("div", undefined, "card");
      card.append(element("h3", `${familyId} 家族`));
      for (const line of TEXT.PC.RULE_CARD_TEXT.split("\n")) {
        card.append(element("p", line));
      }
      view.append(card);
    } else {
      view.append(
        element("div", `${familyId} 家族：未获得`, "workshop-placeholder"),
      );
    }
  }
  view.append(wsButton(TEXT.PC.BTN_BACK_HOME, () => showWorkshop("P1")));
}

// V1: 我的字卡集 — every bank character as a card tile; collected cards are
// full colour with pinyin and example word, the rest wait as grey slots.
function renderWorkshopPD(view) {
  const collection = workshopGame.cardCollection();
  view.append(element("h3", TEXT.V1.COLLECTION_TITLE, "workshop-collection-title"));
  view.append(element("p", TEXT.V1.COLLECTION_DESC));
  view.append(badgeMedallionNode());
  view.append(
    element(
      "p",
      TEXT.V1.COLLECTION_PROGRESS.replace(
        "X",
        String(collection.collectedCount),
      ).replace("Y", String(collection.total)),
      "workshop-collection-progress",
    ),
  );
  const bar = element("div", undefined, "workshop-progress-bar");
  const fill = element("div", undefined, "workshop-progress-fill");
  fill.style.width =
    collection.total > 0
      ? `${Math.round((collection.collectedCount / collection.total) * 100)}%`
      : "0%";
  bar.append(fill);
  view.append(bar);
  if (collection.collectedCount === 0) {
    view.append(element("p", TEXT.V1.COLLECTION_EMPTY, "workshop-muted"));
  }
  const grid = element("div", undefined, "char-card-grid");
  for (const card of collection.cards) {
    const tile = element(
      "div",
      undefined,
      `char-card-tile${card.collected ? " collected" : " locked"}`,
    );
    if (card.collected) {
      tile.append(element("div", card.char, "char-card-tile-glyph"));
      tile.append(element("div", card.pinyin, "char-card-tile-pinyin"));
      tile.append(element("div", card.example, "char-card-tile-example"));
      if (card.english) {
        tile.append(element("div", card.english, "char-card-tile-english"));
      }
      tile.append(listenButton(card.char, card.example));
    } else {
      tile.append(
        element("div", TEXT.V1.COLLECTION_LOCKED, "char-card-tile-glyph"),
      );
      tile.append(
        element("div", `${card.familyId} 家族`, "char-card-tile-pinyin"),
      );
      tile.append(element("div",
        card.char === "骂" ? "去阶段三造出来" : "答对这个字收集",
        "char-card-tile-example"));
    }
    grid.append(tile);
  }
  view.append(grid);
  view.append(
    wsButton(TEXT.V1.HOME_BTN_START, () => showWorkshop("P1"), "workshop-btn-primary"),
  );
}

// V1: the share image （生成分享图） — a canvas PNG of the session result:
// characters unlocked, best streak, collection progress. Suitable to send
// to teachers and parents. shareImageData is the pure part (tested);
// drawShareImage renders it and returns a data URL, or null where canvas
// is unavailable.
export function shareImageData(result) {
  return {
    title: TEXT.V1.SHARE_TITLE,
    guide: TEXT.V1.HOME_GUIDE,
    unlocked: [...(result.unlockedCards || [])],
    bestStreak: result.bestStreak || 0,
    collection: result.collection || workshopGame.collectionProgress(),
    score: result.scoreBreakdown ? result.scoreBreakdown.total : 0,
    stars: typeof result.stars === "number" ? result.stars : null,
    correctCount: result.correctCount || 0,
    total: result.total || 0,
    // Local date, not UTC: the image is shared the same evening in Singapore.
    date: (() => {
      const now = new Date();
      const pad = (n) => String(n).padStart(2, "0");
      return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    })(),
    url: "sally-gaohuang.github.io/hanzi-tutor",
  };
}

function shareRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawShareImage(data) {
  const canvas = document.createElement("canvas");
  if (typeof canvas.getContext !== "function") {
    return null;
  }
  const W = 750;
  const H = 1000;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return null;
  }
  const font = (weight, size) =>
    `${weight} ${size}px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif`;
  // Rice-white ground with a double gold frame.
  ctx.fillStyle = "#fffdf5";
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "#d9a441";
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 18, W - 36, H - 36);
  ctx.lineWidth = 2;
  ctx.strokeRect(32, 32, W - 64, H - 64);
  // Title and guiding line.
  ctx.textAlign = "center";
  ctx.fillStyle = "#14665a";
  ctx.font = font("700", 56);
  ctx.fillText(data.title, W / 2, 128);
  ctx.fillStyle = "#6b5d3f";
  ctx.font = font("400", 30);
  ctx.fillText(data.guide, W / 2, 182);
  ctx.strokeStyle = "#d9a441";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(90, 214);
  ctx.lineTo(W - 90, 214);
  ctx.stroke();
  // Characters unlocked this session, as card tiles.
  let y = 282;
  ctx.textAlign = "left";
  ctx.fillStyle = "#14665a";
  ctx.font = font("700", 34);
  ctx.fillText(TEXT.V1.SHARE_UNLOCKED, 70, y);
  y += 28;
  const shown = data.unlocked.slice(0, 10);
  if (shown.length === 0) {
    ctx.fillStyle = "#59636e";
    ctx.font = font("400", 30);
    ctx.fillText(TEXT.V1.SHARE_UNLOCKED_NONE, 70, y + 44);
    y += 84;
  } else {
    const tileW = 110;
    const tileH = 148;
    const gap = 15;
    const perRow = 5;
    shown.forEach((charId, i) => {
      const col = i % perRow;
      const row = Math.floor(i / perRow);
      const x = 70 + col * (tileW + gap);
      const top = y + row * (tileH + gap);
      ctx.fillStyle = "#fff8e7";
      shareRoundRect(ctx, x, top, tileW, tileH, 14);
      ctx.fill();
      ctx.strokeStyle = "#d9a441";
      ctx.lineWidth = 3;
      ctx.stroke();
      const entry = workshopCharById(charId);
      ctx.textAlign = "center";
      ctx.fillStyle = "#1f2328";
      ctx.font = font("700", 62);
      ctx.fillText(charId, x + tileW / 2, top + 82);
      ctx.fillStyle = "#6b5d3f";
      ctx.font = font("400", 26);
      ctx.fillText(entry ? entry.pinyin : "", x + tileW / 2, top + 124);
      ctx.textAlign = "left";
    });
    y += Math.ceil(shown.length / perRow) * (tileH + gap) + 16;
  }
  // Session stats.
  const stats = [
    [TEXT.V1.SHARE_STREAK, `${data.bestStreak}`],
    [
      TEXT.V1.SHARE_COLLECTION,
      `${data.collection.collected} / ${data.collection.total}`,
    ],
    [TEXT.V1.SHARE_SCORE, `${data.score}`],
  ];
  if (data.stars !== null) {
    stats.push([TEXT.V1.SHARE_STARS, wsStars(data.stars)]);
  }
  y += 30;
  for (const [label, value] of stats) {
    ctx.fillStyle = "#6b5d3f";
    ctx.font = font("400", 32);
    ctx.fillText(label, 70, y);
    ctx.textAlign = "right";
    ctx.fillStyle = "#14665a";
    ctx.font = font("700", 36);
    ctx.fillText(value, W - 70, y);
    ctx.textAlign = "left";
    y += 58;
    if (label === TEXT.V1.SHARE_COLLECTION && data.collection.total > 0) {
      // Collection progress bar under its row.
      const barW = W - 140;
      ctx.fillStyle = "#e8e2d0";
      shareRoundRect(ctx, 70, y - 38, barW, 16, 8);
      ctx.fill();
      ctx.fillStyle = "#e8a91c";
      const fillW = Math.max(
        16,
        (barW * data.collection.collected) / data.collection.total,
      );
      shareRoundRect(ctx, 70, y - 38, fillW, 16, 8);
      ctx.fill();
      y += 22;
    }
  }
  // Footer: motto, date and site.
  ctx.textAlign = "center";
  ctx.fillStyle = "#a31621";
  ctx.font = font("400", 28);
  ctx.fillText("发奋识遍天下字，立志读尽人间书", W / 2, H - 118);
  ctx.fillStyle = "#59636e";
  ctx.font = font("400", 26);
  ctx.fillText(`${data.date} · ${data.url}`, W / 2, H - 72);
  return canvas.toDataURL("image/png");
}

function downloadShareImage(url) {
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", "pianpang-mima-share.png");
  if (document.body && typeof document.body.append === "function") {
    document.body.append(link);
  }
  if (typeof link.click === "function") {
    link.click();
  }
  if (typeof link.remove === "function") {
    link.remove();
  }
}

function showShareImage(result) {
  const url = drawShareImage(shareImageData(result));
  if (!url) {
    showWorkshopToast(TEXT.V1.SHARE_FAILED);
    return;
  }
  const content = element("div", undefined, "workshop-share-preview-wrap");
  const img = document.createElement("img");
  img.setAttribute("src", url);
  img.setAttribute("alt", TEXT.V1.BTN_SHARE_IMAGE);
  img.className = "workshop-share-preview";
  content.append(img);
  content.append(element("p", TEXT.V1.SHARE_SAVE_HINT, "workshop-muted"));
  openWorkshopModal({
    title: TEXT.V1.BTN_SHARE_IMAGE,
    body: "",
    content,
    buttons: [
      {
        label: TEXT.V1.SHARE_DOWNLOAD,
        primary: true,
        onClick: () => downloadShareImage(url),
      },
      { label: TEXT.V1.SHARE_CLOSE, onClick: () => {} },
    ],
  });
}

// The race finish screen gets the same 生成分享图 button as the workshop
// result screens. The race does not collect character cards, so the image
// shows the characters built correctly this race as the unlocked tiles
// and the workshop collection progress as it stands.
export function raceShareImageData() {
  const view = raceGame.publicRace();
  if (!view.active || !view.finished) {
    return null;
  }
  let bestStreak = 0;
  let run = 0;
  for (const answer of view.results) {
    run = answer.correct ? run + 1 : 0;
    bestStreak = Math.max(bestStreak, run);
  }
  return shareImageData({
    unlockedCards: view.results
      .filter((answer) => answer.correct)
      .map((answer) => answer.char),
    bestStreak,
    scoreBreakdown: { total: view.score },
    correctCount: view.correct,
    total: view.total,
    stars: null,
  });
}

function showRaceShareImage() {
  const preview = document.getElementById("race-share-preview");
  if (!preview) {
    return;
  }
  const data = raceShareImageData();
  const url = data ? drawShareImage(data) : null;
  preview.replaceChildren();
  preview.hidden = false;
  if (!url) {
    preview.append(element("p", TEXT.V1.SHARE_FAILED, "workshop-muted"));
    return;
  }
  const img = document.createElement("img");
  img.setAttribute("src", url);
  img.setAttribute("alt", TEXT.V1.BTN_SHARE_IMAGE);
  img.className = "workshop-share-preview";
  preview.append(img);
  preview.append(element("p", TEXT.V1.SHARE_SAVE_HINT, "workshop-muted"));
  const download = element(
    "button",
    TEXT.V1.SHARE_DOWNLOAD,
    "workshop-btn-primary race-share-download",
  );
  download.type = "button";
  download.addEventListener("click", () => downloadShareImage(url));
  preview.append(download);
}

function showWorkshopResultModals(result) {
  if (result.ruleCardEarned) {
    openWorkshopModal({
      title: TEXT.P5.RULE_CARD_MODAL_TITLE,
      body: TEXT.PC.RULE_CARD_TEXT,
      buttons: [
        { label: TEXT.P5.BTN_TAKE_CARD, primary: true, onClick: () => {} },
      ],
    });
    return;
  }
  if (result.badgeEarned) {
    openWorkshopModal({
      title: TEXT.GLOBAL.BADGE_MODAL_TITLE,
      body: TEXT.GLOBAL.BADGE_MODAL_BODY,
      buttons: [
        {
          label: TEXT.GLOBAL.BTN_GOTO_STAGE3,
          primary: true,
          onClick: () => showWorkshop("P8"),
        },
        { label: TEXT.GLOBAL.BTN_KNOW, onClick: () => {} },
      ],
    });
  }
}

export function getWorkshopState() {
  return { ok: true, workshop: workshopGame.publicState(), version };
}

export function startWorkshopLevel(stage, family, difficulty) {
  stopWorkshopTimer();
  workshopWheelSelected = null;
  workshopLastFormed = null;
  workshopWheelRotation = 0;
  if (stage === 3) {
    const result = workshopGame.startChallenge();
    if (!result.ok) {
      return result;
    }
    workshopFinish = null;
    showWorkshop("P9");
    return { ...result, version };
  }
  const result = workshopGame.startLevel(stage, family, difficulty);
  if (!result.ok) {
    return result;
  }
  workshopFinish = null;
  showWorkshop(stage === 1 ? "P4" : "P7");
  return { ...result, version };
}

export function submitWorkshopAnswer(answer) {
  const session = workshopGame.session;
  if (session && session.kind === "challenge") {
    return submitWorkshopBuildAnswer(answer);
  }
  stopWorkshopTimer();
  const question = session ? session.questions[session.index] : null;
  const before = snapshotUnlocks();
  const result = workshopGame.answer(answer);
  if (!result.ok) {
    showWorkshopToast(result.reason);
    return result;
  }
  if (result.correct && session && session.kind === "wheel" && question) {
    const row = workshopCharById(question.char);
    if (row) {
      workshopLastFormed = {
        char: question.char,
        pinyin: question.pinyin,
        family: session.familyId,
        radical: row.radical,
        components: row.components,
        radicalMeaning: row.radicalMeaning,
        example: row.example,
      };
    }
  }
  version++;
  if (result.finished) {
    playFinishSound(result, before);
    workshopFinish = result;
    showWorkshop("P5");
    showWorkshopResultModals(result);
    return { ...result, version };
  }
  if (result.correct) {
    if (result.streakAwarded) playEncouragement();
    else sound.play("correct");
    if (result.streakAwarded) {
      showWorkshopToast(TEXT.P4.STREAK_3_TOAST);
    }
    const body =
      question && question.attempts === 1
        ? TEXT.P4.CORRECT_FIRST_BODY.replace(
            "{meaning}",
            question.radicalMeaning,
          ).replace("{family}", session.familyId)
        : TEXT.P4.CORRECT_SECOND_BODY;
    openWorkshopModal({
      title: TEXT.P4.CORRECT_MODAL_TITLE,
      body,
      // V1: the collected character card pops up with the feedback.
      content: result.card
        ? characterCardNode(result.card, result.collection)
        : null,
      buttons: [
        {
          label: TEXT.P4.BTN_NEXT_QUESTION,
          primary: true,
          onClick: () => renderWorkshop(),
        },
      ],
    });
  } else {
    sound.play("wrong");
    openWorkshopModal({
      title: TEXT.P4.WRONG_MODAL_TITLE,
      body: question
        ? TEXT.P4.WRONG_BODY.replace("{radical}", question.radical).replace(
            "{meaning}",
            question.radicalMeaning,
          )
        : "",
      buttons: [
        {
          label: TEXT.P4.BTN_RETRY,
          primary: true,
          onClick: () => {
            if (question) {
              question.startedAt = null;
            }
            renderWorkshop();
          },
        },
        { label: TEXT.P4.BTN_SKIP, onClick: () => skipWorkshopQuestion() },
      ],
    });
  }
  renderWorkshop();
  return { ...result, version };
}

export function skipWorkshopQuestion() {
  stopWorkshopTimer();
  const before = snapshotUnlocks();
  const result = workshopGame.skipQuestion();
  if (!result.ok) {
    return result;
  }
  version++;
  if (result.finished) {
    playFinishSound(result, before);
    workshopFinish = result;
    showWorkshop("P5");
    showWorkshopResultModals(result);
    return { ...result, version };
  }
  renderWorkshop();
  return { ...result, version };
}

export function spinWorkshopWheel(radical) {
  const session = workshopGame.session;
  const index = session && session.ring ? session.ring.indexOf(radical) : -1;
  const result = workshopGame.spin(radical);
  if (!result.ok) {
    showWorkshopToast(result.reason);
    return result;
  }
  if (index >= 0) {
    const n = session.ring.length;
    const mid = ((index + 0.5) * 360) / n;
    const current = ((workshopWheelRotation % 360) + 360) % 360;
    const pos = (((mid + current) % 360) + 360) % 360;
    workshopWheelRotation += 720 + ((360 - pos) % 360);
  }
  workshopWheelSelected = null;
  showWorkshopToast(TEXT.P7.TOAST_SPIN_SUCCESS);
  version++;
  renderWorkshop();
  return { ...result, version };
}

export function submitWorkshopBuild(radicals, phonetic) {
  const session = workshopGame.session;
  if (!session || session.kind !== "challenge" || session.finished) {
    return {
      ok: false,
      reason: "There is no workshop challenge in progress. Start one first.",
      field: "build",
    };
  }
  if (radicals !== undefined || phonetic !== undefined) {
    // The agent's one-call build: place the named tiles, then submit.
    const cleared = workshopGame.clearBuild();
    if (!cleared.ok) {
      return cleared;
    }
    const list = Array.isArray(radicals) ? radicals : [];
    const used = new Set();
    for (const radical of list) {
      const index = session.tray.radicals.findIndex(
        (tile, at) => tile.value === radical && !used.has(at),
      );
      if (index < 0) {
        return {
          ok: false,
          reason: `There is no free “${radical}” tile on the tray.`,
          field: "radicals",
        };
      }
      used.add(index);
      const added = workshopGame.addBuildTile("radical", index);
      if (!added.ok) {
        return added;
      }
    }
    if (typeof phonetic === "string" && phonetic) {
      const index = session.tray.phonetics.findIndex(
        (tile) => tile.value === phonetic,
      );
      if (index < 0) {
        return {
          ok: false,
          reason: `There is no “${phonetic}” phonetic tile on the tray.`,
          field: "phonetic",
        };
      }
      const added = workshopGame.addBuildTile("phonetic", index);
      if (!added.ok) {
        return added;
      }
    }
  }
  const result = workshopGame.submitBuild();
  if (!result.ok) {
    showWorkshopToast(result.reason);
    version++;
    renderWorkshop();
    return result;
  }
  version++;
  renderWorkshop();
  return { ...result, version };
}

export function submitWorkshopBuildAnswer(answer) {
  const before = snapshotUnlocks();
  const result = workshopGame.answerChallengeMeaning(answer);
  if (!result.ok) {
    showWorkshopToast(result.reason);
    return result;
  }
  version++;
  if (result.finished) {
    playFinishSound(result, before);
    workshopFinish = result;
    showWorkshop("P10");
    return { ...result, version };
  }
  if (result.correct) {
    sound.play("correct");
    // The 60-second clock keeps running, so no card popup here: a new card
    // is announced in the toast and waits in 我的字卡集.
    const cardNote =
      result.card && result.card.isNew
        ? ` ${result.card.char} ${TEXT.V1.CHALLENGE_CARD_TOAST}`
        : "";
    showWorkshopToast(`${TEXT.P4.CORRECT_MODAL_TITLE} +10 分！${cardNote}`);
  } else {
    sound.play("wrong");
    showWorkshopToast(
      `${TEXT.P4.WRONG_MODAL_TITLE}，正确答案是：${result.correctAnswer}`,
    );
  }
  renderWorkshop();
  return { ...result, version };
}

export function startWrongBookChallenge(index) {
  stopWorkshopTimer();
  const result = workshopGame.startWrongBookItem(index);
  if (!result.ok) {
    return result;
  }
  workshopFinish = null;
  showWorkshop("P4");
  return { ...result, version };
}

export function clearWorkshopWrongBook() {
  const result = workshopGame.clearWrongBook();
  version++;
  renderWorkshop();
  return { ...result, version };
}

export function removeWorkshopWrongBookItem(index) {
  const result = workshopGame.removeWrongBookItem(index);
  version++;
  renderWorkshop();
  return { ...result, version };
}

export const App = {
  page: {
    getState,
    showCharacter,
    startQuiz,
    submitAnswer,
    getScore,
    startRace,
    startFamilyRace,
    submitRaceAssembly,
    expireRaceRound,
    getRaceScore,
    raceShareText,
    stopRaceTimer,
    characterIds,
    getWorkshopState,
    startWorkshopLevel,
    submitWorkshopAnswer,
    skipWorkshopQuestion,
    spinWorkshopWheel,
    submitWorkshopBuild,
    submitWorkshopBuildAnswer,
    startWrongBookChallenge,
    clearWorkshopWrongBook,
    removeWorkshopWrongBookItem,
    stopWorkshopTimer,
  },
};

document
  .getElementById("quiz-start")
  .addEventListener("click", () => startQuiz());
document
  .getElementById("race-start")
  .addEventListener("click", () => startRace());
for (const familyId of familyIds()) {
  const button = document.getElementById(`race-family-${familyId}`);
  if (button) {
    button.addEventListener("click", () => startFamilyRace(familyId));
  }
}
document.getElementById("race-next").addEventListener("click", () => {
  raceReveal = null;
  renderRace();
  startRaceTimer();
});
// Sound toggle: one switch, three buttons (homepage, workshop nav, race
// section), always in sync. Default on; the choice persists in
// localStorage (pzmm_ prefix) and silences effects and reading together.
for (const id of SOUND_TOGGLE_IDS) {
  const button = document.getElementById(id);
  if (button) {
    button.addEventListener("click", () => {
      sound.toggle();
      if (sound.isEnabled()) sound.playMusic(sound.musicMode());
      syncSoundToggles();
    });
  }
}
syncSoundToggles();
// Browsers block autoplay: start the calm menu loop on the first tap/key.
for (const eventName of ["pointerdown", "keydown"]) {
  document.addEventListener(eventName, (event) => {
    // Clicking the sound toggle itself must never start the music first:
    // pointerdown fires before the toggle's click handler mutes.
    if (event.target && SOUND_TOGGLE_IDS.includes(event.target.id)) return;
    if (sound.isEnabled()) sound.playMusic(sound.musicMode());
  }, { once: true });
}
const raceShareImageButton = document.getElementById("race-share-image");
if (raceShareImageButton) {
  raceShareImageButton.addEventListener("click", () => showRaceShareImage());
}
document.getElementById("race-copy").addEventListener("click", async () => {
  const input = document.getElementById("race-share-text");
  const status = document.getElementById("race-copy-status");
  const text = input.value;
  if (!text) {
    return;
  }
  let copied = false;
  try {
    if (
      typeof navigator !== "undefined" &&
      navigator.clipboard &&
      navigator.clipboard.writeText
    ) {
      await navigator.clipboard.writeText(text);
      copied = true;
    }
  } catch (error) {
    copied = false;
  }
  if (!copied && typeof input.select === "function") {
    input.select();
    try {
      copied =
        typeof document.execCommand === "function"
          ? document.execCommand("copy")
          : false;
    } catch (error) {
      copied = false;
    }
  }
  status.textContent = copied
    ? "Copied — paste it anywhere to share."
    : "Copy did not work here — select the text above and copy it yourself.";
});
document
  .getElementById("workshop-nav-home")
  .addEventListener("click", () => showWorkshop("P1"));
document
  .getElementById("workshop-nav-cards")
  .addEventListener("click", () => showWorkshop("PD"));
document
  .getElementById("workshop-nav-gallery")
  .addEventListener("click", () => showWorkshop("PA"));
document
  .getElementById("workshop-nav-wrongbook")
  .addEventListener("click", () => showWorkshop("PB"));
document
  .getElementById("workshop-nav-rulecards")
  .addEventListener("click", () => showWorkshop("PC"));
document
  .getElementById("workshop-intro-toggle")
  .addEventListener("click", () => {
    const intro = document.getElementById("workshop-intro");
    const toggle = document.getElementById("workshop-intro-toggle");
    intro.hidden = !intro.hidden;
    toggle.textContent = intro.hidden
      ? TEXT.GLOBAL.BTN_INTRO_SHOW
      : TEXT.GLOBAL.BTN_INTRO_HIDE;
    toggle.setAttribute("aria-expanded", String(!intro.hidden));
  });
// V1 homepage: three big buttons into the game, the race and the card
// collection; long instructions and the secondary features stay folded
// behind 怎么玩 and 更多功能 until tapped.
document
  .getElementById("home-start")
  .addEventListener("click", () => showWorkshop("P1"));
document
  .getElementById("home-tutorial")
  .addEventListener("click", () => {
    const panel = document.getElementById("home-tutorial-panel");
    const video = document.getElementById("home-tutorial-video");
    panel.hidden = !panel.hidden;
    document
      .getElementById("home-tutorial")
      .setAttribute("aria-expanded", String(!panel.hidden));
    if (!panel.hidden) {
      panel.scrollIntoView({ behavior: "smooth", block: "center" });
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  });
document
  .getElementById("home-race")
  .addEventListener("click", () => revealSection("race"));
document
  .getElementById("home-cards")
  .addEventListener("click", () => showWorkshop("PD"));
function wireHomeToggle(toggleId, panelId, showLabel, hideLabel) {
  const toggle = document.getElementById(toggleId);
  toggle.addEventListener("click", () => {
    const panel = document.getElementById(panelId);
    panel.hidden = !panel.hidden;
    toggle.textContent = panel.hidden ? showLabel : hideLabel;
    toggle.setAttribute("aria-expanded", String(!panel.hidden));
  });
}
wireHomeToggle(
  "home-help-toggle",
  "home-help",
  TEXT.V1.BTN_HOW_TO_PLAY,
  TEXT.V1.BTN_HOW_TO_PLAY_HIDE,
);
wireHomeToggle(
  "home-menu-toggle",
  "home-menu",
  TEXT.V1.BTN_MORE,
  TEXT.V1.BTN_MORE_HIDE,
);
for (const [buttonId, sectionId] of [
  ["menu-learn", "learn"],
  ["menu-quiz", "quiz"],
  ["menu-assistant", "assistant"],
]) {
  document.getElementById(buttonId).addEventListener("click", () => {
    document.getElementById("home-menu").hidden = true;
    const toggle = document.getElementById("home-menu-toggle");
    toggle.textContent = TEXT.V1.BTN_MORE;
    toggle.setAttribute("aria-expanded", "false");
    revealSection(sectionId);
  });
}
renderPicker();
renderCard();
renderQuiz();
renderRace();
renderWorkshop();
updateHomeCardsProgress();
initQa();
