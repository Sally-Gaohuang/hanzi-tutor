// 《偏旁密码 · 形声字工坊》 game logic — no DOM access, so tests and the
// action bridge can use it too. The page (script.js) renders this state; the
// agent actions call it through App.page.
//
// Three stages, one difficulty ladder each (Sally, 2 Dec 2026: difficulty
// climbs level by level, never a free choice):
// Stage 1 偏旁档案馆 — learn a family's characters, 5 questions per level.
// Stage 2 声旁转盘 — spin the outer ring to a radical, form the character,
// then answer what the radical means. 骂 never appears here: it needs
// two 口 and one spin can only land on one radical.
// Stage 3 造字工坊 — 120 seconds, 10 questions: drag radical(s) + phonetic
// to build the shown character, then answer what the radical means.
// 骂 needs 口 dragged twice (two 口 tiles, like 朋 needs two 月 in the
// race game). 刨 is taught in the 马 family in Stage 1 although its
// phonetic is 包, so it never appears on the 马 wheel (centre 马 + 刂
// cannot form 刨); Stage 3 builds it correctly as 包 + 刂.
//
// Scoring (global, across all stages): first correct +10, retry correct +5,
// level clear +50, 3 stars +20, three first-correct answers in a row +30
// (the streak then restarts). Stars: 5/5 = 3, 4/5 = 2, 3/5 = 1, 0-2 = fail.
// Pass means at least 1 star. A question answered correctly on retry still
// counts toward the stars: it earned points, so it counts as answered.
//
// Unlocks: families run 包 → 青 → 尧 → 巴 → 马. A family's next level opens
// when the previous level is passed; the next family opens when this family's
// easy level is passed. Stage 2 opens when Stage 1's five easy levels are
// passed; Stage 3 opens when Stage 2's five normal levels are passed. The
// badge needs Stage 2's five hard levels at 3 stars. A family's
// rule card is earned when its three Stage-1 levels are all complete.
// Passing a family's easy level unlocks the collectible radicals its
// characters use (包: 氵扌足火衤; 青 adds 讠日忄虫; 尧 adds 纟; 巴 adds 口;
// 马 adds 刂). 木, 钅 and 贝 belong to no character, so they unlock with the
// Stage-1 completion bonus, when all five easy levels are passed — otherwise
// the gallery could never complete.
import TEXT from "./workshop-text.js?v=20261222i";
import {
  FAMILIES,
  FAMILY_ORDER,
  RADICALS,
  familyById,
  familyLearnChars,
  familyWheelChars,
  allWorkshopChars,
  workshopCharById,
  allRadicalMeanings,
  collectibleRadicalsForFamily,
} from "./workshop-data.js?v=20261222i";

export const DIFFICULTIES = ["easy", "normal", "hard"];
export const DIFFICULTY_CONFIG = {
  easy: { seconds: null, options: 3 },
  normal: { seconds: 30, options: 3 },
  hard: { seconds: 20, options: 4 },
};
export const LEVEL_QUESTIONS = 5;
export const CHALLENGE_QUESTIONS = 10;
export const CHALLENGE_SECONDS = 120;
export const POINTS = {
  first: 10,
  retry: 5,
  clear: 50,
  star3: 20,
  streak3: 30,
};
export const STAGE1_FAMILIES = FAMILY_ORDER;
export const STAGE2_FAMILIES = FAMILY_ORDER;

export const STORAGE_KEYS = [
  "pzmm_totalScore",
  "pzmm_currentStreak",
  "pzmm_unlockedRadicals",
  "pzmm_stage1FamilyProgress",
  "pzmm_stage2FamilyProgress",
  "pzmm_stage2Unlocked",
  "pzmm_stage3Unlocked",
  "pzmm_badgeCraftMaster",
  "pzmm_ruleCards",
  "pzmm_wrongBook",
  "pzmm_visitedFamilyNotice",
  "pzmm_hasSave",
  "pzmm_lastPage",
  // V1 (2026-12-15): collected character cards （我的字卡集）, char ids in
  // collection order. Same pzmm_ prefix, so existing progress is untouched.
  "pzmm_charCards",
];

const KEY_TO_FIELD = {
  pzmm_totalScore: "totalScore",
  pzmm_currentStreak: "currentStreak",
  pzmm_unlockedRadicals: "unlockedRadicals",
  pzmm_stage1FamilyProgress: "stage1",
  pzmm_stage2FamilyProgress: "stage2",
  pzmm_stage2Unlocked: "stage2Unlocked",
  pzmm_stage3Unlocked: "stage3Unlocked",
  pzmm_badgeCraftMaster: "badgeCraftMaster",
  pzmm_ruleCards: "ruleCards",
  pzmm_wrongBook: "wrongBook",
  pzmm_visitedFamilyNotice: "visitedFamilyNotice",
  pzmm_hasSave: "hasSave",
  pzmm_lastPage: "lastPage",
  pzmm_charCards: "charCards",
};

function emptyLevelProgress() {
  return {
    easy: { star: 0, completed: false },
    normal: { star: 0, completed: false },
    hard: { star: 0, completed: false },
  };
}

function emptyFamilyProgress() {
  const progress = {};
  for (const familyId of FAMILY_ORDER) {
    progress[familyId] = emptyLevelProgress();
  }
  return progress;
}

export function defaultState() {
  return {
    totalScore: 0,
    currentStreak: 0,
    unlockedRadicals: [],
    stage1: emptyFamilyProgress(),
    stage2: emptyFamilyProgress(),
    stage2Unlocked: false,
    stage3Unlocked: false,
    badgeCraftMaster: false,
    ruleCards: [],
    wrongBook: [],
    visitedFamilyNotice: Object.fromEntries(
      FAMILY_ORDER.map((familyId) => [familyId, false]),
    ),
    hasSave: false,
    lastPage: "",
    charCards: [],
  };
}

function shuffle(values, rng) {
  const copy = [...values];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function countsOf(list) {
  const counts = new Map();
  for (const item of list) {
    counts.set(item, (counts.get(item) || 0) + 1);
  }
  return counts;
}

function isMultisetSubset(small, big) {
  const bigCounts = countsOf(big);
  for (const [item, count] of countsOf(small)) {
    if ((bigCounts.get(item) || 0) < count) {
      return false;
    }
  }
  return true;
}

function isMultisetEqual(a, b) {
  return a.length === b.length && isMultisetSubset(a, b);
}

export function starsFor(correctCount) {
  if (correctCount >= 5) return 3;
  if (correctCount === 4) return 2;
  if (correctCount === 3) return 1;
  return 0;
}

function difficultyLabel(difficulty) {
  return difficulty === "easy"
    ? TEXT.GLOBAL.DIFF_BADGE_EASY
    : difficulty === "normal"
      ? TEXT.GLOBAL.DIFF_BADGE_NORMAL
      : TEXT.GLOBAL.DIFF_BADGE_HARD;
}

function levelName(difficulty) {
  return difficulty === "easy"
    ? TEXT.P3.LEVEL_EASY_NAME
    : difficulty === "normal"
      ? TEXT.P3.LEVEL_NORMAL_NAME
      : TEXT.P3.LEVEL_HARD_NAME;
}

/**
 * One workshop game: progress, scoring, unlocks and the current session.
 * Pure logic; the page renders it and the agent actions call it through
 * App.page. Storage is a localStorage-like object ({getItem, setItem,
 * removeItem}) or null for memory only (tests). now/rng are injectable.
 */
export class WorkshopGame {
  constructor({
    storage = null,
    now = () => Date.now(),
    rng = Math.random,
  } = {}) {
    this.storage = storage;
    this.now = now;
    this.rng = rng;
    this.state = defaultState();
    this.corrupt = false;
    this.session = null;
    this.load();
  }

  // ---- persistence -------------------------------------------------------

  load() {
    if (!this.storage) {
      return;
    }
    try {
      let found = false;
      for (const key of STORAGE_KEYS) {
        const raw = this.storage.getItem(key);
        if (raw === null || raw === undefined) {
          continue;
        }
        found = true;
        this.state[KEY_TO_FIELD[key]] = JSON.parse(raw);
      }
      if (found) {
        this.state = { ...defaultState(), ...this.state };
      }
    } catch (error) {
      this.corrupt = true;
      this.state = defaultState();
    }
  }

  save() {
    if (!this.storage) {
      return;
    }
    try {
      const state = this.state;
      const values = {
        pzmm_totalScore: state.totalScore,
        pzmm_currentStreak: state.currentStreak,
        pzmm_unlockedRadicals: state.unlockedRadicals,
        pzmm_stage1FamilyProgress: state.stage1,
        pzmm_stage2FamilyProgress: state.stage2,
        pzmm_stage2Unlocked: state.stage2Unlocked,
        pzmm_stage3Unlocked: state.stage3Unlocked,
        pzmm_badgeCraftMaster: state.badgeCraftMaster,
        pzmm_ruleCards: state.ruleCards,
        pzmm_wrongBook: state.wrongBook,
        pzmm_visitedFamilyNotice: state.visitedFamilyNotice,
        pzmm_hasSave: state.hasSave,
        pzmm_lastPage: state.lastPage,
        pzmm_charCards: state.charCards,
      };
      for (const [key, value] of Object.entries(values)) {
        this.storage.setItem(key, JSON.stringify(value));
      }
    } catch (error) {
      // Progress is a nice-to-have; the game works without storing it.
    }
  }

  resetAll() {
    if (this.storage) {
      try {
        for (const key of STORAGE_KEYS) {
          this.storage.removeItem(key);
        }
      } catch (error) {
        // Keep going: the in-memory state is reset below either way.
      }
    }
    this.state = defaultState();
    this.corrupt = false;
    this.session = null;
    return { ok: true };
  }

  setLastPage(page) {
    this.state.lastPage = page;
    if (page) {
      this.state.hasSave = true;
    }
    this.save();
  }

  markFamilyNoticeSeen(familyId) {
    if (familyById(familyId)) {
      this.state.visitedFamilyNotice[familyId] = true;
      this.save();
    }
  }

  // ---- unlocks -----------------------------------------------------------

  familyUnlocked(stage, familyId) {
    const index = FAMILY_ORDER.indexOf(familyId);
    if (index < 0) {
      return false;
    }
    if (stage === 2) {
      // Stage 2 itself only opens after every Stage-1 easy level passes,
      // so do not lock its families again one by one: 青 (and the rest)
      // must be reachable without first replaying 包 on the wheel.
      return this.state.stage2Unlocked;
    }
    if (index === 0) {
      return true;
    }
    return this.state.stage1[FAMILY_ORDER[index - 1]].easy.completed;
  }

  levelUnlocked(stage, familyId, difficulty) {
    if (!this.familyUnlocked(stage, familyId)) {
      return false;
    }
    const order = DIFFICULTIES.indexOf(difficulty);
    if (order < 0) {
      return false;
    }
    if (order === 0) {
      return true;
    }
    const progress = stage === 1 ? this.state.stage1 : this.state.stage2;
    return progress[familyId][DIFFICULTIES[order - 1]].completed;
  }

  /** Exact next unlock requirement, so locked cards can say what remains. */
  unlockProgress(stage) {
    if (stage === 2) {
      const missing = FAMILY_ORDER.filter(
        (familyId) => !this.state.stage1[familyId].easy.completed,
      );
      return {
        stage, unlocked: this.state.stage2Unlocked,
        requirement: "阶段一 5 个家族简单关全部过关",
        done: FAMILY_ORDER.length - missing.length,
        total: FAMILY_ORDER.length, missing,
      };
    }
    if (stage === 3) {
      const missing = FAMILY_ORDER.filter(
        (familyId) => !this.state.stage2[familyId].normal.completed,
      );
      return {
        stage, unlocked: this.state.stage3Unlocked,
        requirement: "阶段二 5 个家族普通关全部过关（只过简单关还不够）",
        done: FAMILY_ORDER.length - missing.length,
        total: FAMILY_ORDER.length, missing,
      };
    }
    return { stage, unlocked: true, requirement: "", done: 0, total: 0, missing: [] };
  }

  unlockReason(stage) {
    const p = this.unlockProgress(stage);
    if (p.unlocked) return "";
    return `解锁条件：${p.requirement}。现在完成 ${p.done} / ${p.total}，还差：${p.missing.join("、")} 家族。`;
  }

  stageUnlocked(stage) {
    if (stage === 1) {
      return true;
    }
    if (stage === 2) {
      return this.state.stage2Unlocked;
    }
    return this.state.stage3Unlocked;
  }

  // ---- public views ------------------------------------------------------

  publicProgress() {
    const progress = (stageState) => {
      const out = {};
      for (const familyId of FAMILY_ORDER) {
        out[familyId] = {
          easy: { ...stageState[familyId].easy },
          normal: { ...stageState[familyId].normal },
          hard: { ...stageState[familyId].hard },
        };
      }
      return out;
    };
    return {
      totalScore: this.state.totalScore,
      currentStreak: this.state.currentStreak,
      badgeCraftMaster: this.state.badgeCraftMaster,
      stage2Unlocked: this.state.stage2Unlocked,
      stage3Unlocked: this.state.stage3Unlocked,
      stage2Unlock: this.unlockProgress(2),
      stage3Unlock: this.unlockProgress(3),
      unlockedRadicals: [...this.state.unlockedRadicals],
      unlockedRadicalCount: this.state.unlockedRadicals.length,
      radicalTotal: RADICALS.length,
      ruleCards: [...this.state.ruleCards],
      wrongBookCount: this.state.wrongBook.length,
      charCards: [...this.state.charCards],
      charCardCount: this.state.charCards.length,
      charCardTotal: allWorkshopChars().length,
      hasSave: this.state.hasSave,
      lastPage: this.state.lastPage,
      stage1: progress(this.state.stage1),
      stage2: progress(this.state.stage2),
      visitedFamilyNotice: { ...this.state.visitedFamilyNotice },
    };
  }

  getScore() {
    const view = this.publicProgress();
    return {
      ok: true,
      totalScore: view.totalScore,
      currentStreak: view.currentStreak,
      badgeCraftMaster: view.badgeCraftMaster,
      stage2Unlocked: view.stage2Unlocked,
      stage3Unlocked: view.stage3Unlocked,
      unlockedRadicals: view.unlockedRadicals,
      ruleCards: view.ruleCards,
      wrongBookCount: view.wrongBookCount,
      stage1: view.stage1,
      stage2: view.stage2,
    };
  }

  gallery() {
    const unlocked = new Set(this.state.unlockedRadicals);
    return RADICALS.map((entry) => ({
      ...entry,
      unlocked: unlocked.has(entry.radical),
    }));
  }

  ruleCards() {
    return FAMILY_ORDER.filter((familyId) =>
      this.state.ruleCards.includes(familyId),
    ).map((familyId) => ({
      family: familyId,
      text: TEXT.PC.RULE_CARD_TEXT,
    }));
  }

  /**
   * Collect a character card （我的字卡集）: answering a character correctly
   * in any stage saves its card. Returns true when the card is new.
   */
  collectCard(charId) {
    if (!workshopCharById(charId) || this.state.charCards.includes(charId)) {
      return false;
    }
    this.state.charCards.push(charId);
    return true;
  }

  /** Collection progress, for result screens and the share image. */
  collectionProgress() {
    return {
      collected: this.state.charCards.length,
      total: allWorkshopChars().length,
    };
  }

  /**
   * The whole card collection: every bank character with whether its card
   * has been collected yet, in bank order.
   */
  cardCollection() {
    const collected = new Set(this.state.charCards);
    const cards = allWorkshopChars().map((entry) => ({
      ...entry,
      collected: collected.has(entry.id),
    }));
    return {
      total: cards.length,
      collectedCount: this.state.charCards.length,
      cards,
    };
  }

  wrongBook() {
    return this.state.wrongBook.map((entry, index) => ({ ...entry, index }));
  }

  // ---- questions ---------------------------------------------------------

  makeQuestion(char, difficulty) {
    const nOptions = DIFFICULTY_CONFIG[difficulty].options;
    const correct = char.radicalMeaning;
    const others = shuffle(
      allRadicalMeanings().filter((meaning) => meaning !== correct),
      this.rng,
    );
    const options = shuffle(
      [correct, ...others.slice(0, nOptions - 1)],
      this.rng,
    );
    return {
      char: char.id,
      pinyin: char.pinyin,
      radical: char.radical,
      radicalMeaning: correct,
      example: char.example,
      options,
      correctIndex: options.indexOf(correct),
      attempts: 0,
      resolved: false,
      correct: false,
      timedOut: false,
      skipped: false,
      startedAt: null,
    };
  }

  buildLevelQuestions(familyId, difficulty, wheel = false) {
    const pool = wheel ? familyWheelChars(familyId) : familyLearnChars(familyId);
    const shuffled = shuffle([...pool], this.rng);
    const picked = [];
    // 尧 has only 4 learn characters for a 5-question level: the shuffled
    // list wraps, so one character appears twice with fresh distractors.
    while (picked.length < LEVEL_QUESTIONS) {
      picked.push(shuffled[picked.length % shuffled.length]);
    }
    return picked.map((char) => this.makeQuestion(char, difficulty));
  }

  questionView(question, stage, familyId, difficulty) {
    const config = DIFFICULTY_CONFIG[difficulty];
    const view = {
      stage,
      family: familyId,
      difficulty,
      difficultyLabel: difficultyLabel(difficulty),
      levelName: levelName(difficulty),
      char: question.char,
      pinyin: question.pinyin,
      options: [...question.options],
      attempts: question.attempts,
    };
    if (difficulty === "easy") {
      view.hint = `形旁${question.radical}，${question.radicalMeaning}`;
    } else if (difficulty === "normal") {
      view.hint = null;
    } else {
      view.hint = null;
      view.showPinyin = false;
    }
    if (config.seconds !== null) {
      view.timeLimitSeconds = config.seconds;
    }
    return view;
  }

  currentQuestionView() {
    const session = this.session;
    if (!session || session.finished) {
      return null;
    }
    if (session.kind === "challenge") {
      return this.challengeQuestionView();
    }
    const question = session.questions[session.index];
    if (!question) {
      return null;
    }
    if (question.startedAt === null) {
      question.startedAt = this.now();
    }
    const view = this.questionView(
      question,
      session.stage,
      session.familyId,
      session.difficulty,
    );
    view.question = session.index + 1;
    // Wheel questions are created one spin at a time, so the level total
    // is totalQuestions (5), not however many have been spun so far.
    view.total = session.totalQuestions;
    view.score = this.state.totalScore;
    view.streak = this.state.currentStreak;
    if (session.kind === "wheel") {
      view.wheel = {
        phonetic: session.familyId,
        ring: [...session.ring],
        spunChar: session.spunChar,
      };
    }
    return view;
  }

  resolvedCount(session) {
    return session.questions.filter((question) => question.resolved).length;
  }

  secondsLeft(nowMs = this.now()) {
    const session = this.session;
    if (!session || session.finished) {
      return null;
    }
    if (session.kind === "challenge") {
      return Math.max(
        0,
        CHALLENGE_SECONDS - (nowMs - session.startedAt) / 1000,
      );
    }
    const question = session.questions[session.index];
    if (!question) {
      return null;
    }
    const config = DIFFICULTY_CONFIG[session.difficulty];
    if (config.seconds === null) {
      return null;
    }
    if (question.startedAt === null) {
      question.startedAt = nowMs;
    }
    return Math.max(0, config.seconds - (nowMs - question.startedAt) / 1000);
  }

  // ---- Stage 1 / Stage 2 levels ------------------------------------------

  startLevel(stage, familyId, difficulty) {
    if (stage !== 1 && stage !== 2) {
      return {
        ok: false,
        reason:
          "Stage must be 1 (archive) or 2 (wheel). Stage 3 is the workshop challenge.",
        field: "stage",
      };
    }
    if (!familyById(familyId)) {
      return {
        ok: false,
        reason: `There is no family “${familyId}”. Try ${FAMILY_ORDER.join(", ")}.`,
        field: "family",
      };
    }
    if (!DIFFICULTIES.includes(difficulty)) {
      return {
        ok: false,
        reason: "Difficulty must be easy, normal or hard.",
        field: "difficulty",
      };
    }
    if (!this.stageUnlocked(stage)) {
      return {
        ok: false,
        reason: this.unlockReason(stage),
        field: "stage",
      };
    }
    if (!this.levelUnlocked(stage, familyId, difficulty)) {
      return {
        ok: false,
        reason: !this.familyUnlocked(stage, familyId)
          ? stage === 2 ? this.unlockReason(2)
            : `先过${FAMILY_ORDER[FAMILY_ORDER.indexOf(familyId)-1]}家族简单关，才能打开${familyId}家族。`
          : `先过${familyId}家族${difficulty === "normal" ? "简单" : "普通"}关，才能打开这一关。`,
        field: "difficulty",
      };
    }
    const kind = stage === 1 ? "level" : "wheel";
    const questions = this.buildLevelQuestions(familyId, difficulty, kind === "wheel");
    this.session = {
      kind,
      stage,
      familyId,
      difficulty,
      questions: kind === "wheel" ? [] : questions,
      totalQuestions: LEVEL_QUESTIONS,
      index: 0,
      firstCorrect: 0,
      retryCorrect: 0,
      streakBonus: 0,
      points: 0,
      finished: false,
      spunChar: null,
      ring: kind === "wheel" ? this.buildWheelRing(familyId) : null,
      usedRadicals: [],
      // V1: cards newly collected this session, and the best run of
      // consecutive first-try correct answers (for the share image).
      unlockedCards: [],
      streakRun: 0,
      bestStreak: 0,
      lastCard: null,
    };
    if (kind === "wheel") {
      // A wheel level starts on the spin: no question is live until the
      // player spins to a radical that forms a character.
      this.session.spunQuestions = questions;
    }
    this.state.hasSave = true;
    this.save();
    return { ok: true, level: this.publicLevel() };
  }

  buildWheelRing(familyId) {
    // Only this family's own radicals belong on its wheel. Random
    // distractors from other families (notably the long “口（两个口）”
    // label, which belongs to 骂 in Stage 3 only) overflowed the disc
    // and taught the wrong pairing, so they are no longer added.
    const valid = [
      ...new Set(familyWheelChars(familyId).map((member) => member.radical)),
    ];
    return shuffle([...valid], this.rng);
  }

  /**
   * Spin the wheel to a radical. A radical that forms a character of this
   * family opens its meaning question; any other radical only shows the
   * fail toast and consumes nothing.
   */
  spin(radical) {
    const session = this.session;
    if (!session || session.kind !== "wheel" || session.finished) {
      return {
        ok: false,
        reason:
          "There is no wheel level in progress. Start a Stage 2 level first.",
        field: "radical",
      };
    }
    if (typeof radical !== "string" || !session.ring.includes(radical)) {
      return {
        ok: false,
        reason:
          "That radical is not on the wheel. Spin to one of the radicals shown.",
        field: "radical",
      };
    }
    const formed = familyWheelChars(session.familyId).find(
      (member) => member.radical === radical,
    );
    if (!formed) {
      return { ok: false, reason: TEXT.P7.TOAST_SPIN_FAIL, field: "radical" };
    }
    // No repeats within a level: each radical forms its character once.
    // 尧 has only 4 radicals for 5 questions, so once all have been used
    // the ring refills — except the one just used, to avoid an immediate
    // repeat of the same character.
    session.usedRadicals = session.usedRadicals || [];
    if (session.usedRadicals.length >= session.ring.length) {
      const last = session.usedRadicals[session.usedRadicals.length - 1];
      session.usedRadicals = last ? [last] : [];
    }
    if (session.usedRadicals.includes(radical)) {
      return {
        ok: false,
        reason: "这个偏旁已经转过了，换一个偏旁试试！",
        field: "radical",
      };
    }
    session.usedRadicals.push(radical);
    const question = session.spunQuestions[session.questions.length];
    question.char = formed.id;
    question.pinyin = formed.pinyin;
    question.radical = formed.radical;
    question.radicalMeaning = formed.radicalMeaning;
    question.example = formed.example;
    // Rebuild the options for the formed character (the pre-built question
    // was a placeholder from the same family pool).
    const rebuilt = this.makeQuestion(formed, session.difficulty);
    question.options = rebuilt.options;
    question.correctIndex = rebuilt.correctIndex;
    session.questions.push(question);
    session.spunChar = formed.id;
    const view = this.currentQuestionView();
    return {
      ok: true,
      spun: true,
      char: formed.id,
      pinyin: formed.pinyin,
      question: view,
    };
  }

  publicLevel() {
    const session = this.session;
    if (!session) {
      return { active: false };
    }
    return {
      active: true,
      kind: session.kind,
      stage: session.stage,
      family: session.familyId,
      difficulty: session.difficulty,
      difficultyLabel: difficultyLabel(session.difficulty),
      levelName: levelName(session.difficulty),
      index: session.index,
      answered: session.questions.filter((q) => q.resolved).length,
      totalQuestions: session.totalQuestions,
      correct: session.firstCorrect + session.retryCorrect,
      usedRadicals: session.usedRadicals ? [...session.usedRadicals] : [],
      score: this.state.totalScore,
      finished: session.finished,
      current: this.currentQuestionView(),
      ring: session.ring ? [...session.ring] : null,
    };
  }

  /**
   * Answer the current meaning question. `choice` is the option text, or a
   * 1-based option number. A wrong answer keeps the question open for a
   * retry (retry correct scores +5); skipping moves on without points.
   */
  /**
   * Bookkeeping for a correct answer (V1): collect the character card and
   * track the session's best first-try streak. Returns the card outcome
   * {char, isNew} for the page's card popup.
   */
  noteCorrect(session, question, firstTry) {
    const isNew = this.collectCard(question.char);
    if (isNew) {
      session.unlockedCards.push(question.char);
    }
    session.lastCard = { char: question.char, isNew };
    if (firstTry) {
      session.streakRun += 1;
      session.bestStreak = Math.max(session.bestStreak, session.streakRun);
    } else {
      session.streakRun = 0;
    }
    return session.lastCard;
  }

  /** A miss (wrong, skipped or timed out) breaks the first-try run. */
  noteMiss(session) {
    session.streakRun = 0;
  }

  answer(choice) {
    const session = this.session;
    if (!session || session.finished || session.kind === "challenge") {
      return {
        ok: false,
        reason:
          "There is no question to answer right now. Start a level first.",
        field: "answer",
      };
    }
    const question = session.questions[session.index];
    if (!question) {
      return {
        ok: false,
        reason: "Spin the wheel first: no character is formed yet.",
        field: "answer",
      };
    }
    const chosenIndex = this.resolveOption(choice, question);
    if (chosenIndex < 0) {
      return {
        ok: false,
        reason: "That is not one of the options shown. Choose one of them.",
        field: "answer",
      };
    }
    question.attempts += 1;
    if (chosenIndex === question.correctIndex) {
      const firstTry = question.attempts === 1 && !question.timedOut;
      question.resolved = true;
      question.correct = true;
      if (firstTry) {
        session.firstCorrect += 1;
        this.awardFirstCorrect(session);
      } else {
        session.retryCorrect += 1;
        this.state.totalScore += POINTS.retry;
        session.points += POINTS.retry;
        this.state.currentStreak = 0;
      }
      this.noteCorrect(session, question, firstTry);
      return this.advanceAfterAnswer(session, question, true);
    }
    // Wrong: the question stays open for a retry; the wrong answer is
    // recorded in the wrong book once.
    this.state.currentStreak = 0;
    this.noteMiss(session);
    this.addWrongBook(session, question);
    this.save();
    return {
      ok: true,
      correct: false,
      correctAnswer: question.options[question.correctIndex],
      chosen: question.options[chosenIndex],
      retry: true,
      score: this.state.totalScore,
    };
  }

  awardFirstCorrect(session) {
    this.state.totalScore += POINTS.first;
    session.points += POINTS.first;
    this.state.currentStreak += 1;
    // Bonus every third first-try correct in a row. The streak itself
    // keeps counting (it is shown as 连续答对） — resetting it to 0 at
    // the bonus made a correct run look broken.
    if (this.state.currentStreak % 3 === 0) {
      this.state.totalScore += POINTS.streak3;
      session.points += POINTS.streak3;
      session.streakBonus += POINTS.streak3;
      session.streakAwarded = true;
    } else {
      session.streakAwarded = false;
    }
  }

  advanceAfterAnswer(session, question, wasCorrect) {
    session.index += 1;
    session.spunChar = null;
    if (this.resolvedCount(session) >= session.totalQuestions) {
      return this.finishLevel(session);
    }
    this.save();
    return {
      ok: true,
      correct: wasCorrect,
      points: wasCorrect
        ? question.attempts === 1 && !question.timedOut
          ? POINTS.first
          : POINTS.retry
        : 0,
      streakAwarded: session.streakAwarded === true,
      score: this.state.totalScore,
      answered: session.index,
      total: session.totalQuestions,
      nextQuestion: this.currentQuestionView(),
      finished: false,
      // V1: the card just collected, for the popup; null when skipped.
      card: wasCorrect ? session.lastCard : null,
      collection: this.collectionProgress(),
    };
  }

  skipQuestion() {
    const session = this.session;
    if (!session || session.finished || session.kind === "challenge") {
      return {
        ok: false,
        reason: "There is no question to skip right now.",
        field: "answer",
      };
    }
    const question = session.questions[session.index];
    if (!question) {
      return {
        ok: false,
        reason: "Spin the wheel first: no character is formed yet.",
        field: "answer",
      };
    }
    question.resolved = true;
    question.correct = false;
    question.skipped = true;
    this.state.currentStreak = 0;
    this.noteMiss(session);
    this.addWrongBook(session, question);
    session.index += 1;
    session.spunChar = null;
    if (this.resolvedCount(session) >= session.totalQuestions) {
      return this.finishLevel(session);
    }
    this.save();
    return {
      ok: true,
      skipped: true,
      score: this.state.totalScore,
      answered: session.index,
      total: session.totalQuestions,
      nextQuestion: this.currentQuestionView(),
      finished: false,
      card: null,
      collection: this.collectionProgress(),
    };
  }

  expireQuestion(nowMs = this.now()) {
    const session = this.session;
    if (!session || session.finished || session.kind === "challenge") {
      return {
        ok: false,
        reason: "There is no question running right now.",
        field: "answer",
      };
    }
    const question = session.questions[session.index];
    if (!question) {
      return {
        ok: false,
        reason: "Spin the wheel first: no character is formed yet.",
        field: "answer",
      };
    }
    // Timeout counts the question as wrong and puts it in the wrong book,
    // but the question stays open: the player may retry it (a correct retry
    // scores +5) or skip it. The timer restarts for the retry.
    question.timedOut = true;
    question.startedAt = null;
    this.state.currentStreak = 0;
    this.noteMiss(session);
    this.addWrongBook(session, question);
    this.save();
    return {
      ok: true,
      timedOut: true,
      char: question.char,
      score: this.state.totalScore,
      retry: true,
    };
  }

  addWrongBook(session, question) {
    const entry = {
      char: question.char,
      pinyin: question.pinyin,
      radical: question.radical,
      radicalMeaning: question.radicalMeaning,
      family: session.familyId,
      stage: session.stage,
      levelDifficulty: session.difficulty,
    };
    const exists = this.state.wrongBook.some(
      (item) =>
        item.char === entry.char &&
        item.stage === entry.stage &&
        item.levelDifficulty === entry.levelDifficulty,
    );
    if (!exists) {
      this.state.wrongBook.push(entry);
    }
  }

  finishLevel(session) {
    session.finished = true;
    const correctCount = session.firstCorrect + session.retryCorrect;
    if (session.kind === "wrongbook") {
      // Re-challenging a wrong-book entry is practice, not a level: no clear
      // or star bonus, no unlocks. A first-try correct answer means the
      // character is mastered and the entry is removed; a retry-correct
      // answer keeps it in the book for more practice.
      const mastered = correctCount === 1 && session.firstCorrect === 1;
      if (mastered && Number.isInteger(session.wrongBookIndex)) {
        this.state.wrongBook.splice(session.wrongBookIndex, 1);
      }
      this.state.hasSave = true;
      this.save();
      return {
        ok: true,
        correct: true,
        finished: true,
        kind: "wrongbook",
        correctCount,
        total: session.questions.length,
        removedFromWrongBook: mastered,
        scoreBreakdown: {
          base: session.firstCorrect * POINTS.first,
          retry: session.retryCorrect * POINTS.retry,
          clear: 0,
          star3: 0,
          streak: session.streakBonus,
          total: session.points,
        },
        score: this.state.totalScore,
        unlockedCards: [...session.unlockedCards],
        bestStreak: session.bestStreak,
        collection: this.collectionProgress(),
        card: session.lastCard,
      };
    }
    const stars = starsFor(correctCount);
    const passed = stars >= 1;
    let clearBonus = 0;
    let starBonus = 0;
    if (passed) {
      clearBonus = POINTS.clear;
      this.state.totalScore += clearBonus;
      session.points += clearBonus;
      if (stars === 3) {
        starBonus = POINTS.star3;
        this.state.totalScore += starBonus;
        session.points += starBonus;
      }
    }
    const progress =
      session.stage === 1 ? this.state.stage1 : this.state.stage2;
    const slot = progress[session.familyId][session.difficulty];
    if (passed) {
      slot.completed = true;
      slot.star = Math.max(slot.star, stars);
    }
    const unlocks = [];
    if (passed) {
      unlocks.push(...this.applyPassUnlocks(session));
    }
    this.state.hasSave = true;
    this.save();
    const view = {
      ok: true,
      correct: true,
      finished: true,
      stage: session.stage,
      family: session.familyId,
      difficulty: session.difficulty,
      difficultyLabel: difficultyLabel(session.difficulty),
      levelName: levelName(session.difficulty),
      correctCount,
      total: session.totalQuestions,
      stars,
      passed,
      scoreBreakdown: {
        base: session.firstCorrect * POINTS.first,
        retry: session.retryCorrect * POINTS.retry,
        clear: clearBonus,
        star3: starBonus,
        streak: session.streakBonus,
        total: session.points,
      },
      score: this.state.totalScore,
      ruleCardEarned: unlocks.includes("ruleCard") ? session.familyId : null,
      badgeEarned: unlocks.includes("badge"),
      stage2Unlocked: this.state.stage2Unlocked,
      stage3Unlocked: this.state.stage3Unlocked,
      nextLevel: this.nextLevelAfter(session),
      unlockedCards: [...session.unlockedCards],
      bestStreak: session.bestStreak,
      collection: this.collectionProgress(),
      card: session.lastCard,
    };
    return view;
  }

  nextLevelAfter(session) {
    const order = DIFFICULTIES.indexOf(session.difficulty);
    if (order < DIFFICULTIES.length - 1) {
      return {
        stage: session.stage,
        family: session.familyId,
        difficulty: DIFFICULTIES[order + 1],
      };
    }
    const familyIndex = FAMILY_ORDER.indexOf(session.familyId);
    if (familyIndex < FAMILY_ORDER.length - 1) {
      return {
        stage: session.stage,
        family: FAMILY_ORDER[familyIndex + 1],
        difficulty: "easy",
      };
    }
    return null;
  }

  applyPassUnlocks(session) {
    const unlocks = [];
    const progress =
      session.stage === 1 ? this.state.stage1 : this.state.stage2;
    if (session.stage === 1) {
      if (session.difficulty === "easy") {
        // Unlock this family's collectible radicals.
        for (const radical of collectibleRadicalsForFamily(session.familyId)) {
          if (!this.state.unlockedRadicals.includes(radical)) {
            this.state.unlockedRadicals.push(radical);
          }
        }
        // All five easy levels passed: Stage 2 opens, and the radicals no
        // character uses (木, 钅, 贝) unlock so the gallery can complete.
        if (
          FAMILY_ORDER.every((familyId) => progress[familyId].easy.completed)
        ) {
          this.state.stage2Unlocked = true;
          for (const entry of RADICALS) {
            if (!this.state.unlockedRadicals.includes(entry.radical)) {
              this.state.unlockedRadicals.push(entry.radical);
            }
          }
        }
      }
      // A family's rule card needs all three of its Stage-1 levels complete,
      // so it is earned on the third pass, whichever difficulty that is.
      const family = progress[session.familyId];
      if (
        family.easy.completed &&
        family.normal.completed &&
        family.hard.completed &&
        !this.state.ruleCards.includes(session.familyId)
      ) {
        this.state.ruleCards.push(session.familyId);
        unlocks.push("ruleCard");
      }
    }
    if (session.stage === 2 && session.difficulty === "normal") {
      if (
        FAMILY_ORDER.every((familyId) => progress[familyId].normal.completed)
      ) {
        this.state.stage3Unlocked = true;
      }
    }
    if (session.stage === 2 && session.difficulty === "hard") {
      if (
        FAMILY_ORDER.every(
          (familyId) =>
            progress[familyId].hard.completed &&
            progress[familyId].hard.star === 3,
        )
      ) {
        if (!this.state.badgeCraftMaster) {
          this.state.badgeCraftMaster = true;
          unlocks.push("badge");
        }
      }
    }
    return unlocks;
  }

  // ---- Stage 3: 造字工坊 ---------------------------------------------------

  startChallenge() {
    if (!this.state.stage3Unlocked) {
      return { ok: false, reason: this.unlockReason(3), field: "stage" };
    }
    const collected = new Set(this.state.charCards);
    const missingFirst = shuffle(
      allWorkshopChars().filter((c) => !collected.has(c.id)), this.rng);
    const rest = shuffle(
      allWorkshopChars().filter((c) => collected.has(c.id)), this.rng);
    const pool = [...missingFirst, ...rest].slice(0, CHALLENGE_QUESTIONS);
    const questions = pool.map((char) => ({
      char: char.id,
      pinyin: char.pinyin,
      radical: char.radical,
      radicalMeaning: char.radicalMeaning,
      example: char.example,
      phonetic: char.phonetic,
      components: [...char.components],
      radicalComponents: [...char.radicalComponents],
      attempts: 0,
      resolved: false,
      correct: false,
      built: false,
    }));
    this.session = {
      kind: "challenge",
      stage: 3,
      familyId: null,
      difficulty: null,
      questions,
      index: 0,
      firstCorrect: 0,
      retryCorrect: 0,
      streakBonus: 0,
      points: 0,
      finished: false,
      startedAt: this.now(),
      tray: this.buildChallengeTray(questions),
      buildRadicalIndices: [],
      buildPhoneticIndex: null,
      awaitingMeaning: null,
      meaningOptions: null,
      meaningCorrectIndex: -1,
      unlockedCards: [],
      streakRun: 0,
      bestStreak: 0,
      lastCard: null,
    };
    this.state.hasSave = true;
    this.save();
    return { ok: true, challenge: this.publicChallenge() };
  }

  buildChallengeTray(questions) {
    // Radical tray: the radicals the 10 targets need (two 口 tiles when 骂
    // is a target) plus 2 distractor radicals from other characters.
    const needed = [];
    for (const question of questions) {
      const radicals = question.radicalComponents;
      needed.push(...radicals);
    }
    const used = new Set(needed);
    const allRadicals = [
      ...new Set(
        allWorkshopChars().flatMap((entry) => entry.radicalComponents),
      ),
    ];
    const distractors = shuffle(
      allRadicals.filter((radical) => !used.has(radical)),
      this.rng,
    ).slice(0, 2);
    const radicalTiles = shuffle([...needed, ...distractors], this.rng).map(
      (radical) => ({ type: "radical", value: radical }),
    );
    const phoneticTiles = shuffle(FAMILY_ORDER, this.rng).map((phonetic) => ({
      type: "phonetic",
      value: phonetic,
    }));
    return { radicals: radicalTiles, phonetics: phoneticTiles };
  }

  publicChallenge() {
    const session = this.session;
    if (!session || session.kind !== "challenge") {
      return { active: false };
    }
    return {
      active: true,
      kind: "challenge",
      stage: 3,
      index: session.index,
      answered: session.questions.filter((q) => q.resolved).length,
      correct: session.firstCorrect + session.retryCorrect,
      score: this.state.totalScore,
      finished: session.finished,
      secondsLeft: this.challengeSecondsLeft(),
      current: this.challengeQuestionView(),
      tray: session.tray,
      build: {
        radicals: session.buildRadicalIndices.map(
          (i) => session.tray.radicals[i].value,
        ),
        phonetic:
          session.buildPhoneticIndex === null
            ? null
            : session.tray.phonetics[session.buildPhoneticIndex].value,
      },
    };
  }

  challengeSecondsLeft(nowMs = this.now()) {
    const session = this.session;
    if (!session || session.kind !== "challenge" || session.finished) {
      return null;
    }
    return Math.max(0, CHALLENGE_SECONDS - (nowMs - session.startedAt) / 1000);
  }

  challengeQuestionView() {
    const session = this.session;
    if (!session || session.kind !== "challenge" || session.finished) {
      return null;
    }
    const question = session.questions[session.index];
    if (!question) {
      return null;
    }
    const view = {
      stage: 3,
      question: session.index + 1,
      total: session.questions.length,
      char: question.char,
      pinyin: question.pinyin,
      score: this.state.totalScore,
      streak: this.state.currentStreak,
      built: question.built,
      awaitingMeaning: session.awaitingMeaning !== null,
    };
    if (session.awaitingMeaning !== null) {
      view.options = [...session.meaningOptions];
    }
    return view;
  }

  addBuildTile(tileType, trayIndex) {
    const session = this.session;
    if (!session || session.kind !== "challenge" || session.finished) {
      return {
        ok: false,
        reason: "There is no workshop challenge in progress. Start one first.",
        field: "tile",
      };
    }
    if (session.awaitingMeaning !== null) {
      return {
        ok: false,
        reason:
          "The character is already built. Answer what its radical means first.",
        field: "tile",
      };
    }
    if (tileType === "radical") {
      const tile = session.tray.radicals[trayIndex];
      if (!tile) {
        return {
          ok: false,
          reason: "There is no such radical tile on the tray.",
          field: "tile",
        };
      }
      if (session.buildRadicalIndices.includes(trayIndex)) {
        return {
          ok: false,
          reason: "That tile is already in the build area.",
          field: "tile",
        };
      }
      session.buildRadicalIndices.push(trayIndex);
    } else if (tileType === "phonetic") {
      const tile = session.tray.phonetics[trayIndex];
      if (!tile) {
        return {
          ok: false,
          reason: "There is no such phonetic tile on the tray.",
          field: "tile",
        };
      }
      session.buildPhoneticIndex = trayIndex;
    } else {
      return {
        ok: false,
        reason: "A tile is either a radical or a phonetic.",
        field: "tile",
      };
    }
    return { ok: true, build: this.publicChallenge().build };
  }

  /** Empty the build area: every placed tile goes back to the tray. */
  clearBuild() {
    const session = this.session;
    if (!session || session.kind !== "challenge" || session.finished) {
      return { ok: false, reason: "There is no workshop challenge in progress.", field: "build" };
    }
    if (session.awaitingMeaning !== null) {
      return { ok: false, reason: "The character is already built. Answer what its radical means first.", field: "build" };
    }
    session.buildRadicalIndices = [];
    session.buildPhoneticIndex = null;
    return { ok: true, build: this.publicChallenge().build };
  }

  removeBuildTile(tileType, trayIndex) {
    const session = this.session;
    if (!session || session.kind !== "challenge" || session.finished) {
      return {
        ok: false,
        reason: "There is no workshop challenge in progress.",
        field: "tile",
      };
    }
    if (session.awaitingMeaning !== null) {
      return {
        ok: false,
        reason:
          "The character is already built. Answer what its radical means first.",
        field: "tile",
      };
    }
    if (tileType === "radical") {
      const at = session.buildRadicalIndices.indexOf(trayIndex);
      if (at < 0) {
        return {
          ok: false,
          reason: "That tile is not in the build area.",
          field: "tile",
        };
      }
      session.buildRadicalIndices.splice(at, 1);
    } else if (tileType === "phonetic") {
      if (session.buildPhoneticIndex !== trayIndex) {
        return {
          ok: false,
          reason: "That tile is not in the build area.",
          field: "tile",
        };
      }
      session.buildPhoneticIndex = null;
    } else {
      return {
        ok: false,
        reason: "A tile is either a radical or a phonetic.",
        field: "tile",
      };
    }
    return { ok: true, build: this.publicChallenge().build };
  }

  /**
   * Submit the dragged build: the radical tiles (in any order) plus one
   * phonetic must match the target character exactly. 骂 needs two 口 tiles;
   * 刨 needs 包 + 刂 (its phonetic is 包 even though it is taught in the 马
   * family). A wrong build only shows the toast and counts as an attempt:
   * the player re-drags, and a later correct answer scores +5.
   */
  submitBuild() {
    const session = this.session;
    if (!session || session.kind !== "challenge" || session.finished) {
      return {
        ok: false,
        reason: "There is no workshop challenge in progress. Start one first.",
        field: "build",
      };
    }
    if (session.awaitingMeaning !== null) {
      return {
        ok: false,
        reason:
          "The character is already built. Answer what its radical means first.",
        field: "build",
      };
    }
    const question = session.questions[session.index];
    if (!question) {
      return {
        ok: false,
        reason: "There is no question to build.",
        field: "build",
      };
    }
    if (session.buildPhoneticIndex === null) {
      return {
        ok: false,
        reason:
          "Pick a phonetic tile too: every character needs one radical side and one sound side.",
        field: "build",
      };
    }
    const radicals = session.buildRadicalIndices.map(
      (i) => session.tray.radicals[i].value,
    );
    const phonetic = session.tray.phonetics[session.buildPhoneticIndex].value;
    const expectedRadicals = question.radicalComponents;
    const expectedPhonetic = question.phonetic;
    if (
      !isMultisetEqual(radicals, expectedRadicals) ||
      phonetic !== expectedPhonetic
    ) {
      question.attempts += 1;
      return {
        ok: false,
        reason: TEXT.P9.TOAST_DRAG_WRONG,
        field: "build",
        built: false,
      };
    }
    question.built = true;
    const correct = question.radicalMeaning;
    const others = shuffle(
      allRadicalMeanings().filter((meaning) => meaning !== correct),
      this.rng,
    );
    session.meaningOptions = shuffle(
      [correct, ...others.slice(0, 2)],
      this.rng,
    );
    session.meaningCorrectIndex = session.meaningOptions.indexOf(correct);
    session.awaitingMeaning = question.char;
    return {
      ok: true,
      built: true,
      char: question.char,
      pinyin: question.pinyin,
      options: [...session.meaningOptions],
    };
  }

  answerChallengeMeaning(choice) {
    const session = this.session;
    if (!session || session.kind !== "challenge" || session.finished) {
      return {
        ok: false,
        reason: "There is no workshop challenge in progress. Start one first.",
        field: "answer",
      };
    }
    if (session.awaitingMeaning === null) {
      return {
        ok: false,
        reason:
          "Build the character first: drag its radical and phonetic into the build area.",
        field: "answer",
      };
    }
    const question = session.questions[session.index];
    const chosenIndex = this.resolveOption(choice, {
      options: session.meaningOptions,
      correctIndex: session.meaningCorrectIndex,
    });
    if (chosenIndex < 0) {
      return {
        ok: false,
        reason: "That is not one of the options shown. Choose one of them.",
        field: "answer",
      };
    }
    question.attempts += 1;
    if (chosenIndex === session.meaningCorrectIndex) {
      const firstTry = question.attempts === 1;
      question.resolved = true;
      question.correct = true;
      if (firstTry) {
        session.firstCorrect += 1;
        this.awardFirstCorrect(session);
      } else {
        session.retryCorrect += 1;
        this.state.totalScore += POINTS.retry;
        session.points += POINTS.retry;
        this.state.currentStreak = 0;
      }
      const card = this.noteCorrect(session, question, firstTry);
      session.awaitingMeaning = null;
      session.meaningOptions = null;
      session.meaningCorrectIndex = -1;
      session.buildRadicalIndices = [];
      session.buildPhoneticIndex = null;
      session.index += 1;
      if (session.index >= session.questions.length) {
        return this.finishChallenge(session);
      }
      this.save();
      return {
        ok: true,
        correct: true,
        score: this.state.totalScore,
        answered: session.index,
        total: session.questions.length,
        nextQuestion: this.challengeQuestionView(),
        finished: false,
        card,
        collection: this.collectionProgress(),
      };
    }
    // Wrong meaning: the built character stays built; retry the question.
    this.state.currentStreak = 0;
    this.noteMiss(session);
    this.addWrongBook(
      {
        familyId: this.familyOfChar(question.char),
        stage: 3,
        difficulty: "normal",
      },
      {
        char: question.char,
        pinyin: question.pinyin,
        radical: question.radical,
        radicalMeaning: question.radicalMeaning,
      },
    );
    this.save();
    return {
      ok: true,
      correct: false,
      correctAnswer: session.meaningOptions[session.meaningCorrectIndex],
      chosen: session.meaningOptions[chosenIndex],
      retry: true,
      score: this.state.totalScore,
    };
  }

  familyOfChar(charId) {
    for (const family of FAMILIES) {
      if (family.members.some((member) => member.id === charId)) {
        return family.id;
      }
    }
    return null;
  }

  expireChallenge(nowMs = this.now()) {
    const session = this.session;
    if (!session || session.kind !== "challenge" || session.finished) {
      return {
        ok: false,
        reason: "There is no workshop challenge in progress.",
        field: "challenge",
      };
    }
    const question = session.questions[session.index];
    if (question && !question.resolved) {
      question.resolved = true;
      question.correct = false;
      this.addWrongBook(
        {
          familyId: this.familyOfChar(question.char),
          stage: 3,
          difficulty: "normal",
        },
        {
          char: question.char,
          pinyin: question.pinyin,
          radical: question.radical,
          radicalMeaning: question.radicalMeaning,
        },
      );
    }
    return this.finishChallenge(session, true);
  }

  finishChallenge(session, timedOut = false) {
    session.finished = true;
    const correctCount = session.firstCorrect + session.retryCorrect;
    this.state.hasSave = true;
    this.save();
    return {
      ok: true,
      correct: true,
      finished: true,
      stage: 3,
      correctCount,
      total: session.questions.length,
      attempted: session.questions.filter((q) => q.resolved).length,
      completedAll: session.questions.every((q) => q.resolved) && !timedOut,
      timedOut,
      scoreBreakdown: {
        base: session.firstCorrect * POINTS.first,
        retry: session.retryCorrect * POINTS.retry,
        streak: session.streakBonus,
        total: session.points,
      },
      score: this.state.totalScore,
      unlockedCards: [...session.unlockedCards],
      bestStreak: session.bestStreak,
      collection: this.collectionProgress(),
      card: session.lastCard,
    };
  }

  // ---- wrong book ----------------------------------------------------------

  clearWrongBook() {
    this.state.wrongBook = [];
    this.save();
    return { ok: true };
  }

  removeWrongBookItem(index) {
    if (
      !Number.isInteger(index) ||
      index < 0 ||
      index >= this.state.wrongBook.length
    ) {
      return {
        ok: false,
        reason: "There is no wrong-book entry with that number.",
        field: "index",
      };
    }
    this.state.wrongBook.splice(index, 1);
    this.save();
    return { ok: true };
  }

  /**
   * Re-challenge one wrong-book entry: a single meaning question for that
   * character, at the difficulty it was recorded with. A first-try correct
   * answer removes the entry.
   */
  startWrongBookItem(index) {
    const entry = this.state.wrongBook[index];
    if (!entry) {
      return {
        ok: false,
        reason: "There is no wrong-book entry with that number.",
        field: "index",
      };
    }
    const char = workshopCharById(entry.char);
    if (!char) {
      return {
        ok: false,
        reason: `There is no character “${entry.char}” in the workshop bank.`,
        field: "index",
      };
    }
    const question = this.makeQuestion(char, entry.levelDifficulty || "easy");
    this.session = {
      kind: "wrongbook",
      stage: entry.stage,
      familyId: entry.family,
      difficulty: entry.levelDifficulty || "easy",
      questions: [question],
      totalQuestions: 1,
      index: 0,
      firstCorrect: 0,
      retryCorrect: 0,
      streakBonus: 0,
      points: 0,
      finished: false,
      spunChar: null,
      ring: null,
      wrongBookIndex: index,
      unlockedCards: [],
      streakRun: 0,
      bestStreak: 0,
      lastCard: null,
    };
    return {
      ok: true,
      level: this.publicLevel(),
      question: this.currentQuestionView(),
    };
  }

  // ---- helpers -------------------------------------------------------------

  resolveOption(choice, question) {
    if (typeof choice === "number") {
      const index = Math.trunc(choice) - 1;
      return index >= 0 && index < question.options.length ? index : -1;
    }
    if (typeof choice === "string") {
      const given = choice.trim();
      if (/^[1-9]$/.test(given)) {
        const index = Number(given) - 1;
        return index < question.options.length ? index : -1;
      }
      return question.options.findIndex((option) => option === given);
    }
    return -1;
  }

  /**
   * The whole workshop state as the page and the agent see it. The current
   * question never carries its correct answer.
   */
  publicState() {
    return {
      ...this.publicProgress(),
      corrupt: this.corrupt,
      session: this.session ? this.publicSession() : null,
    };
  }

  publicSession() {
    const session = this.session;
    if (!session) {
      return null;
    }
    if (session.kind === "challenge") {
      return this.publicChallenge();
    }
    return this.publicLevel();
  }
}
