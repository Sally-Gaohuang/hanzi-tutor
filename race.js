// Radical Race game logic — no DOM access, so tests and the action bridge can use
// it too. The page (script.js) renders this state; the agent actions call it
// through App.page. A round never reveals the target glyph until it is answered:
// the public round view carries only the pinyin + meaning clue and the tray.
//
// One engine serves two modes through a pool: the mixed race (22 characters
// from the 31-character bank) and family mode (one 形声字 family at a time).
// A pool says which characters can appear, what their components are, what
// clue/reveal entry each one has, where distractor tiles come from, and which
// characters a tray must never complete. Family trays draw distractors from
// the mixed race's components, and the safety check covers the union of the
// race characters and the family members: in a family every member shares the
// phonetic, so a distractor from another member would complete that member.
import { RACE_COMPONENTS, componentsFor, raceIds, allRaceComponents } from "./race-components.js?v=20261222h";
import { familyById, familyMember } from "./family-components.js?v=20261222h";
import { characterById } from "./bank.js?v=20261222h";

export const RACE_ROUNDS = 5;
export const ROUND_SECONDS = 30;
export const RACE_BASE_POINTS = 100;
export const TIME_BONUS_PER_SECOND = 2;
export const RACE_SITE_URL = "https://sally-gaohuang.github.io/hanzi-tutor/";

/**
 * The mixed race pool: 22 characters from the 31-character bank.
 */
export const MIXED_POOL = {
  kind: "mixed",
  familyId: null,
  familyLabel: null,
  ids: raceIds(),
  componentsFor,
  entryFor: (id) => characterById(id),
  distractorComponents: () => allRaceComponents(),
  safetyEntries: RACE_COMPONENTS,
};

/**
 * A family pool: the 6 members of one 形声字 family. Distractors come from
 * the mixed race's components; the safety entries are the family members
 * plus the race characters, so no other character can be completed.
 *
 * :param familyId: The family, for example "包" or "马".
 * :return: The pool, or null when there is no such family.
 */
export function familyPool(familyId) {
  const family = familyById(familyId);
  if (!family) {
    return null;
  }
  return {
    kind: "family",
    familyId: family.id,
    familyLabel: family.label,
    ids: family.members.map((member) => member.id),
    componentsFor: (id) => {
      const member = familyMember(familyId, id);
      return member ? [...member.components] : null;
    },
    entryFor: (id) => {
      const member = familyMember(familyId, id);
      // Family members have no Chinese meaning in the data: the reveal shows
      // the English meaning on its own (meaning_cn null, handled by the page).
      return member ? { ...member, meaning_cn: null } : null;
    },
    distractorComponents: () => allRaceComponents(),
    safetyEntries: [
      ...RACE_COMPONENTS,
      ...family.members.map((member) => ({ id: member.id, components: member.components })),
    ],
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

/**
 * Check that no other character that could be submitted instead of the target
 * can be assembled from the tray: no other character's component multiset is a
 * subset of the tray. The game checks an assembly only when the tapped count
 * equals the target's component count, so only a character with the same
 * number of parts can ever be submitted — a shorter or longer one cannot.
 * The mixed pool forbids any completable character; family pools forbid only
 * same-count ones. That distinction matters for 骂: its tray always holds 口
 * and 马, which complete 吗 — but 吗 has 2 parts and 骂 has 3, so it can
 * never be submitted. The strict rule is unsatisfiable for 骂; the
 * same-count rule is the invariant that actually protects the round.
 *
 * :param tray: The tile components on the tray.
 * :param targetId: The round's target character, which the tray must complete.
 * :param pool: The pool whose characters the tray must not complete.
 * :return: True when the tray is safe.
 */
export function isTraySafe(tray, targetId, pool = MIXED_POOL) {
  const targetLength = pool.componentsFor(targetId).length;
  for (const entry of pool.safetyEntries) {
    if (entry.id === targetId) {
      continue;
    }
    if (pool.kind === "family" && entry.components.length !== targetLength) {
      continue;
    }
    if (isMultisetSubset(entry.components, tray)) {
      return false;
    }
  }
  return true;
}

/**
 * Build one round's tray: the target's true components (duplicates kept, so 朋
 * gets two 月 tiles and 骂 gets two 口 tiles) plus 2–3 distractor components
 * drawn from the pool's distractor set, chosen so the tray stays safe. When
 * no safe distractor is left the tray simply has fewer distractors; it is
 * never unsafe.
 *
 * :param targetId: The round's target character.
 * :param rng: A function returning a number in [0, 1).
 * :param pool: The pool the round belongs to.
 * :return: The shuffled tray tiles.
 */
export function buildTray(targetId, rng = Math.random, pool = MIXED_POOL) {
  const target = pool.componentsFor(targetId);
  const tray = [...target];
  const nDistractors = rng() < 0.5 ? 2 : 3;
  const candidates = shuffle(
    pool.distractorComponents().filter((component) => !target.includes(component)),
    rng,
  );
  for (const candidate of candidates) {
    if (tray.length >= target.length + nDistractors) {
      break;
    }
    const trial = [...tray, candidate];
    if (isTraySafe(trial, targetId, pool)) {
      tray.push(candidate);
    }
  }
  return shuffle(tray, rng);
}

function formatDuration(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.round(totalSeconds % 60);
  return `${minutes}分${seconds}秒`;
}

/**
 * One radical-race game: 5 rounds, 30 seconds a round, tap the components in
 * the right order. Pure logic; the page renders it and the agent actions call
 * it through App.page.
 */
export class RaceGame {
  /**
   * :param now: A function returning the current time in milliseconds, for tests.
   * :param rng: A function returning a number in [0, 1), for tests.
   */
  constructor({ now = () => Date.now(), rng = Math.random } = {}) {
    this.now = now;
    this.rng = rng;
    this.race = null;
  }

  /**
   * Start a new mixed race, replacing any race in progress. Picks 5 different
   * characters from the race pool and builds the first round's tray.
   *
   * :return: {ok, race} with the public race view, or {ok: false} never here.
   */
  start() {
    return this._start(MIXED_POOL);
  }

  /**
   * Start a new family race on one 形声字 family, replacing any race in
   * progress. Picks 5 of the family's 6 members and builds the first round's
   * tray. Same rules as the mixed race.
   *
   * :param familyId: The family, for example "包" or "马".
   * :return: {ok, race} with the public race view, or {ok: false, reason,
   *   field} when there is no such family.
   */
  startFamily(familyId) {
    const pool = familyPool(familyId);
    if (!pool) {
      return { ok: false, reason: `There is no family “${familyId}”. Try 包 or 马.`, field: "family" };
    }
    return this._start(pool);
  }

  /**
   * Start a game on one pool: pick 5 different characters from it and build
   * the first round's tray.
   *
   * :param pool: The mixed pool or one family pool.
   * :return: {ok, race} with the public race view.
   */
  _start(pool) {
    const picked = shuffle(pool.ids, this.rng).slice(0, RACE_ROUNDS);
    this.race = {
      pool,
      family: pool.familyId ? { id: pool.familyId, label: pool.familyLabel } : null,
      rounds: picked.map((charId) => ({
        charId,
        tray: buildTray(charId, this.rng, pool),
        startedAt: null,
      })),
      index: 0,
      answers: [],
      finished: false,
      startedAt: this.now(),
    };
    this.race.rounds[0].startedAt = this.now();
    return { ok: true, race: this.publicRace() };
  }

  /**
   * The current round's public view: clue and tray only, never the glyph. The
   * clue is the pinyin plus the English meaning: the Chinese meaning always
   * contains the character itself (for example 明亮 for 明), so showing it
   * would give the answer away. The round's 30-second clock starts when the
   * round is first shown here, so the time spent reading the previous round's
   * reveal does not count against it.
   *
   * :return: The round view, or null when no round is in progress.
   */
  currentRoundView() {
    if (!this.race || this.race.finished) {
      return null;
    }
    const round = this.race.rounds[this.race.index];
    if (round.startedAt === null) {
      round.startedAt = this.now();
    }
    const entry = this.race.pool.entryFor(round.charId);
    return {
      round: this.race.index + 1,
      total: RACE_ROUNDS,
      family: this.race.family,
      pinyin: entry.pinyin,
      meaning_en: entry.meaning_en,
      tray: [...round.tray],
      componentCount: this.race.pool.componentsFor(round.charId).length,
      timeLimitSeconds: ROUND_SECONDS,
    };
  }

  /**
   * Whole seconds left in the current round, or null when no round is in
   * progress. Reading the round starts its clock, as currentRoundView does.
   *
   * :param nowMs: The current time in milliseconds, for tests.
   * :return: The seconds left, or null.
   */
  secondsLeft(nowMs = this.now()) {
    if (!this.race || this.race.finished) {
      return null;
    }
    this.currentRoundView();
    const round = this.race.rounds[this.race.index];
    return Math.max(0, ROUND_SECONDS - (nowMs - round.startedAt) / 1000);
  }

  /**
   * The race as the page and the agent see it. The current round never carries
   * the glyph; answered rounds do, as the reveal.
   *
   * :return: The public race view.
   */
  publicRace() {
    if (!this.race) {
      return {
        active: false,
        total: RACE_ROUNDS,
        index: 0,
        answered: 0,
        correct: 0,
        score: 0,
        finished: false,
        family: null,
        current: null,
        results: [],
      };
    }
    return {
      active: true,
      total: RACE_ROUNDS,
      index: this.race.index,
      answered: this.race.answers.length,
      correct: this.race.answers.filter((answer) => answer.correct).length,
      score: this.race.answers.reduce((sum, answer) => sum + answer.points, 0),
      finished: this.race.finished,
      family: this.race.family,
      current: this.currentRoundView(),
      results: this.race.answers.map((answer) => ({ ...answer })),
    };
  }

  /**
   * Read the race score so far.
   *
   * :return: The score view.
   */
  getScore() {
    const view = this.publicRace();
    if (!view.active) {
      return {
        ok: true,
        active: false,
        message: "No race in progress yet.",
        answered: 0,
        correct: 0,
        score: 0,
        total: RACE_ROUNDS,
        finished: false,
        results: [],
      };
    }
    return {
      ok: true,
      active: true,
      answered: view.answered,
      correct: view.correct,
      score: view.score,
      total: RACE_ROUNDS,
      finished: view.finished,
      results: view.results,
    };
  }

  /**
   * Submit the component sequence for the current round. The sequence must use
   * tiles from the tray, in the correct assembly order, and be as long as the
   * target's component list. Correct earns 100 points plus a time bonus of 2
   * points per second left of the 30-second round. A round answered after the
   * limit counts as a timeout: 0 points.
   *
   * :param components: The tapped components, in order.
   * :param nowMs: The submit time in milliseconds, for tests.
   * :return: The marking, the reveal and the next round or the final score,
   *   or {ok: false, reason, field} when the race refuses it.
   */
  submit(components, nowMs = this.now()) {
    if (!this.race || this.race.finished) {
      return { ok: false, reason: "There is no race in progress. Start one first.", field: "components" };
    }
    const round = this.race.rounds[this.race.index];
    const expected = this.race.pool.componentsFor(round.charId);
    if (round.startedAt === null) {
      round.startedAt = nowMs;
    }
    if (!Array.isArray(components) || components.length === 0
      || components.some((component) => typeof component !== "string")) {
      return { ok: false, reason: `Give ${expected.length} components from the tray, in order.`, field: "components" };
    }
    if (components.length !== expected.length) {
      return { ok: false, reason: `This round needs ${expected.length} components, but ${components.length} were given.`, field: "components" };
    }
    if (!isMultisetSubset(components, round.tray)) {
      return { ok: false, reason: "Those components are not all in the tray. Use only the tiles shown.", field: "components" };
    }
    const elapsedSeconds = Math.max(0, (nowMs - round.startedAt) / 1000);
    const timedOut = elapsedSeconds > ROUND_SECONDS;
    const correct = !timedOut && components.every((component, i) => component === expected[i]);
    const points = correct
      ? RACE_BASE_POINTS + Math.max(0, Math.round(ROUND_SECONDS - elapsedSeconds)) * TIME_BONUS_PER_SECOND
      : 0;
    return this.recordAnswer({ correct, points, timedOut, seconds: Math.min(elapsedSeconds, ROUND_SECONDS), chosen: [...components] });
  }

  /**
   * Let the current round's time run out: 0 points, the right order shown.
   *
   * :param nowMs: The expiry time in milliseconds, for tests.
   * :return: The marking, the reveal and the next round or the final score,
   *   or {ok: false, reason} when no round is in progress.
   */
  expire(nowMs = this.now()) {
    if (!this.race || this.race.finished) {
      return { ok: false, reason: "There is no race in progress. Start one first.", field: "components" };
    }
    const round = this.race.rounds[this.race.index];
    return this.recordAnswer({
      correct: false,
      points: 0,
      timedOut: true,
      seconds: ROUND_SECONDS,
      chosen: [],
    });
  }

  /**
   * Record one round's answer, reveal the character and move to the next round
   * or finish the game.
   *
   * :param answer: The marking for the round.
   * :return: The marking, the reveal and the next round or the final score.
   */
  recordAnswer(answer) {
    const round = this.race.rounds[this.race.index];
    const entry = this.race.pool.entryFor(round.charId);
    const expected = this.race.pool.componentsFor(round.charId);
    this.race.answers.push({
      char: round.charId,
      correct: answer.correct,
      points: answer.points,
      timedOut: answer.timedOut,
      seconds: Math.round(answer.seconds),
      chosen: answer.chosen,
      correctOrder: [...expected],
    });
    this.race.index++;
    if (this.race.index >= RACE_ROUNDS) {
      this.race.finished = true;
    }
    // The next round's clock starts when it is first shown, in
    // currentRoundView, not here: the reveal-reading time does not count.
    const view = this.publicRace();
    return {
      ok: true,
      correct: answer.correct,
      timedOut: answer.timedOut,
      points: answer.points,
      correctOrder: [...expected],
      revealed: {
        char: round.charId,
        pinyin: entry.pinyin,
        meaning_en: entry.meaning_en,
        meaning_cn: entry.meaning_cn,
      },
      answered: view.answered,
      correctCount: view.correct,
      score: view.score,
      total: RACE_ROUNDS,
      finished: view.finished,
      nextRound: view.current,
      shareText: view.finished ? this.shareText() : null,
    };
  }

  /**
   * The share text for a finished game. A family game names its family.
   *
   * :return: The share text, or null when the game is not finished.
   */
  shareText() {
    if (!this.race || !this.race.finished) {
      return null;
    }
    const correct = this.race.answers.filter((answer) => answer.correct).length;
    const totalSeconds = this.race.answers.reduce((sum, answer) => sum + answer.seconds, 0);
    const gameName = this.race.family ? `拼字竞速·${this.race.family.label}` : "拼字竞速";
    return `${gameName}：${RACE_ROUNDS}题对${correct}题，用时${formatDuration(totalSeconds)}！你也来试试：${RACE_SITE_URL}`;
  }
}
