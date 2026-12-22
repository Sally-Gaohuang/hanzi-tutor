import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { WorkshopGame, starsFor, POINTS } from "../workshop.js";
import TEXT from "../workshop-text.js";
import {
  familyLearnChars,
  familyWheelChars,
  workshopCharById,
  allWorkshopChars,
} from "../workshop-data.js";

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    _map: map,
  };
}

function newGame(seed = 1) {
  let nowMs = 1_000_000;
  const game = new WorkshopGame({
    storage: memoryStorage(),
    now: () => nowMs,
    rng: seeded(seed),
  });
  game._advance = (ms) => {
    nowMs += ms;
  };
  return game;
}

function currentQuestion(game) {
  return game.session.questions[game.session.index];
}

function correctOption(game) {
  const q = currentQuestion(game);
  return q.options[q.correctIndex];
}

function wrongOption(game) {
  const q = currentQuestion(game);
  return q.options[(q.correctIndex + 1) % q.options.length];
}

/** Answer every question of the current level correctly on the first try. */
function passLevel(game, stage, familyId, difficulty) {
  const start = game.startLevel(stage, familyId, difficulty);
  assert.equal(start.ok, true, JSON.stringify(start));
  let result;
  while (!game.session.finished) {
    if (stage === 2) {
      const valid = game.session.ring.find((radical) =>
        familyLearnChars(familyId).some((member) => member.radical === radical) &&
          !(game.session.usedRadicals || []).includes(radical),
      ) ||
        game.session.ring.find(
          (radical) => radical !== (game.session.usedRadicals || []).at(-1),
        );
      const spin = game.spin(valid);
      assert.equal(spin.ok, true, JSON.stringify(spin));
    }
    result = game.answer(correctOption(game));
  }
  return result;
}

function passStage1Easy(game) {
  for (const familyId of ["包", "青", "尧", "巴", "马"]) {
    passLevel(game, 1, familyId, "easy");
  }
}

describe("stars and scoring", () => {
  it("starsFor maps 5/4/3/2 correct to 3/2/1/0 stars", () => {
    assert.equal(starsFor(5), 3);
    assert.equal(starsFor(4), 2);
    assert.equal(starsFor(3), 1);
    assert.equal(starsFor(2), 0);
    assert.equal(starsFor(0), 0);
  });

  it("first correct scores +10", () => {
    const game = newGame();
    game.startLevel(1, "包", "easy");
    const result = game.answer(correctOption(game));
    assert.equal(result.ok, true);
    assert.equal(result.correct, true);
    assert.equal(game.state.totalScore, POINTS.first);
  });

  it("wrong then retry-correct scores +5 and the question still counts", () => {
    const game = newGame();
    game.startLevel(1, "包", "easy");
    const wrong = game.answer(wrongOption(game));
    assert.equal(wrong.correct, false);
    assert.equal(wrong.retry, true);
    assert.equal(game.state.totalScore, 0);
    const retry = game.answer(correctOption(game));
    assert.equal(retry.correct, true);
    assert.equal(game.state.totalScore, POINTS.retry);
    assert.equal(currentQuestion(game).char !== undefined, true);
  });

  it("three first-correct answers in a row award +30 and the streak keeps counting", () => {
    const game = newGame();
    game.startLevel(1, "包", "easy");
    game.answer(correctOption(game));
    game.answer(correctOption(game));
    assert.equal(game.state.currentStreak, 2);
    game.answer(correctOption(game));
    assert.equal(game.state.totalScore, 3 * POINTS.first + POINTS.streak3);
    // Not reset to 0: 连续答对 must still show the run.
    assert.equal(game.state.currentStreak, 3);
    game.answer(correctOption(game));
    assert.equal(game.state.currentStreak, 4);
  });

  it("a wrong answer resets the streak, so no +30 is awarded", () => {
    const game = newGame();
    game.startLevel(1, "包", "easy");
    game.answer(correctOption(game));
    game.answer(correctOption(game));
    game.answer(wrongOption(game));
    assert.equal(game.state.currentStreak, 0);
    game.answer(correctOption(game));
    assert.equal(game.state.totalScore, 2 * POINTS.first + POINTS.retry);
  });

  it("a perfect easy level scores 150: 50 base + 30 streak + 50 clear + 20 star", () => {
    const game = newGame();
    const finish = passLevel(game, 1, "包", "easy");
    assert.equal(finish.finished, true);
    assert.equal(finish.stars, 3);
    assert.equal(finish.passed, true);
    assert.deepEqual(finish.scoreBreakdown, {
      base: 50,
      retry: 0,
      clear: 50,
      star3: 20,
      streak: 30,
      total: 150,
    });
    assert.equal(game.state.totalScore, 150);
  });

  it("4/5 correct is 2 stars and still passes; 2/5 fails with no clear bonus", () => {
    const game = newGame();
    game.startLevel(1, "包", "easy");
    game.answer(correctOption(game));
    game.answer(correctOption(game));
    game.answer(correctOption(game));
    game.answer(correctOption(game));
    const fail = game.skipQuestion();
    assert.equal(fail.finished, true);
    assert.equal(fail.stars, 2);
    assert.equal(fail.passed, true);
    assert.equal(fail.scoreBreakdown.clear, 50);
    assert.equal(fail.scoreBreakdown.star3, 0);

    const game2 = newGame(2);
    game2.startLevel(1, "包", "easy");
    game2.answer(correctOption(game2));
    game2.answer(correctOption(game2));
    game2.skipQuestion();
    game2.skipQuestion();
    const fail2 = game2.skipQuestion();
    assert.equal(fail2.stars, 0);
    assert.equal(fail2.passed, false);
    assert.equal(fail2.scoreBreakdown.clear, 0);
    assert.equal(game2.state.stage1["包"].easy.completed, false);
    assert.equal(game2.state.totalScore, 2 * POINTS.first);
  });
});

describe("unlock progression", () => {
  it("families and difficulties unlock in order", () => {
    const game = newGame();
    assert.equal(game.startLevel(1, "青", "easy").ok, false);
    assert.equal(game.startLevel(1, "包", "normal").ok, false);
    assert.equal(game.startLevel(2, "包", "easy").ok, false);
    assert.equal(game.startLevel(1, "包", "easy").ok, true);
    passLevel(game, 1, "包", "easy");
    assert.equal(game.startLevel(1, "青", "easy").ok, true);
    assert.equal(game.startLevel(1, "包", "normal").ok, true);
    assert.equal(game.startLevel(1, "包", "hard").ok, false);
  });

  it("Stage 2 opens only when all five Stage-1 easy levels pass", () => {
    const game = newGame();
    passLevel(game, 1, "包", "easy");
    passLevel(game, 1, "青", "easy");
    assert.equal(game.state.stage2Unlocked, false);
    passStage1Easy(game);
    assert.equal(game.state.stage2Unlocked, true);
    assert.equal(game.startLevel(2, "包", "easy").ok, true);
    // Stage-2 families are not locked again in sequence: 青 opens
    // straight away, without passing 包 on the wheel first.
    for (const familyId of ["包", "青", "尧", "巴", "马"]) {
      assert.equal(game.familyUnlocked(2, familyId), true, familyId);
    }
    assert.equal(game.startLevel(2, "青", "easy").ok, true);
  });

  it("Stage 3 opens only when all five Stage-2 normal levels pass", () => {
    const game = newGame();
    passStage1Easy(game);
    assert.equal(game.startChallenge().ok, false);
    for (const familyId of ["包", "青", "尧", "巴", "马"]) {
      passLevel(game, 2, familyId, "easy");
      passLevel(game, 2, familyId, "normal");
    }
    assert.equal(game.state.stage3Unlocked, true);
    assert.equal(game.startChallenge().ok, true);
  });

  it("the badge needs Stage-2 hard at 3 stars for all five families", () => {
    const game = newGame();
    passStage1Easy(game);
    for (const familyId of ["包", "青", "尧", "巴", "马"]) {
      passLevel(game, 2, familyId, "easy");
      passLevel(game, 2, familyId, "normal");
    }
    assert.equal(game.state.badgeCraftMaster, false);
    for (const familyId of ["包", "青", "尧", "巴", "马"]) {
      passLevel(game, 2, familyId, "hard");
    }
    assert.equal(game.state.badgeCraftMaster, true);
  });

  it("a rule card is earned only when a family's three Stage-1 levels are complete", () => {
    const game = newGame();
    passLevel(game, 1, "包", "easy");
    passLevel(game, 1, "包", "normal");
    assert.deepEqual(game.state.ruleCards, []);
    const finish = passLevel(game, 1, "包", "hard");
    assert.equal(finish.ruleCardEarned, "包");
    assert.deepEqual(game.state.ruleCards, ["包"]);
    assert.equal(game.ruleCards()[0].text, TEXT.PC.RULE_CARD_TEXT);
  });

  it("passing a family's easy level unlocks its radicals; all five easy levels complete the gallery", () => {
    const game = newGame();
    passLevel(game, 1, "包", "easy");
    for (const radical of ["氵", "扌", "足", "火", "衤"]) {
      assert.equal(
        game.state.unlockedRadicals.includes(radical),
        true,
        radical,
      );
    }
    assert.equal(game.state.unlockedRadicals.includes("木"), false);
    passStage1Easy(game);
    assert.equal(game.state.unlockedRadicals.length, 15);
    for (const radical of ["木", "钅", "贝"]) {
      assert.equal(
        game.state.unlockedRadicals.includes(radical),
        true,
        radical,
      );
    }
    assert.equal(game.gallery().filter((entry) => entry.unlocked).length, 15);
  });
});

describe("Stage 1 questions", () => {
  it("a level has 5 questions; options count follows the difficulty", () => {
    const game = newGame();
    game.startLevel(1, "包", "easy");
    // (Hard is locked until easy passes, so check easy first, then pass it.)
    assert.equal(game.session.questions.length, 5);
    assert.equal(game.currentQuestionView().options.length, 3);
    assert.match(game.currentQuestionView().hint, /形旁/);
    passLevel(game, 1, "包", "easy");
    game.startLevel(1, "包", "normal");
    assert.equal(game.currentQuestionView().options.length, 3);
    passLevel(game, 1, "包", "normal");
    game.startLevel(1, "包", "hard");
    assert.equal(game.currentQuestionView().options.length, 4);
    assert.equal(game.currentQuestionView().showPinyin, false);
  });

  it("尧 has only 4 learn characters, so a 5-question level repeats one", () => {
    const game = newGame();
    passLevel(game, 1, "包", "easy");
    passLevel(game, 1, "青", "easy");
    game.startLevel(1, "尧", "easy");
    const chars = game.session.questions.map((q) => q.char);
    assert.equal(chars.length, 5);
    assert.equal(new Set(chars).size, 4);
    assert.equal(familyLearnChars("尧").length, 4);
  });

  it("a timeout counts the question wrong and adds it to the wrong book, but the question stays open for a retry", () => {
    const game = newGame();
    passLevel(game, 1, "包", "easy");
    game.startLevel(1, "包", "normal");
    game.currentQuestionView();
    game._advance(31_000);
    assert.equal(game.secondsLeft(), 0);
    const expired = game.expireQuestion();
    assert.equal(expired.timedOut, true);
    assert.equal(expired.retry, true);
    assert.equal(game.session.index, 0);
    assert.equal(game.state.wrongBook.length, 1);
    assert.equal(game.state.currentStreak, 0);
  });

  it("a correct answer after a timeout scores +5, like a retry", () => {
    const game = newGame();
    passLevel(game, 1, "包", "easy");
    game.startLevel(1, "包", "normal");
    game.currentQuestionView();
    game._advance(31_000);
    game.expireQuestion();
    const answered = game.answer(correctOption(game));
    assert.equal(answered.correct, true);
    assert.equal(game.state.totalScore, 150 + POINTS.retry);
  });

  it("skipping after a timeout moves on without points", () => {
    const game = newGame();
    passLevel(game, 1, "包", "easy");
    game.startLevel(1, "包", "normal");
    game.currentQuestionView();
    game._advance(31_000);
    game.expireQuestion();
    const skipped = game.skipQuestion();
    assert.equal(skipped.skipped, true);
    assert.equal(game.session.index, 1);
    assert.equal(game.state.totalScore, 150);
  });

  it("easy has no timer, normal has 30 s, hard has 20 s", () => {
    const game = newGame();
    game.startLevel(1, "包", "easy");
    game.currentQuestionView();
    assert.equal(game.secondsLeft(), null);
    passLevel(game, 1, "包", "easy");
    game.startLevel(1, "包", "normal");
    game.currentQuestionView();
    assert.ok(Math.abs(game.secondsLeft() - 30) < 1);
    passLevel(game, 1, "包", "normal");
    game.startLevel(1, "包", "hard");
    game.currentQuestionView();
    assert.ok(Math.abs(game.secondsLeft() - 20) < 1);
  });
});

describe("Stage 2 wheel", () => {
  it("the ring holds only the family's own radicals", () => {
    const game = newGame();
    passStage1Easy(game);
    game.startLevel(2, "包", "easy");
    const ring = game.session.ring;
    assert.deepEqual(
      [...ring].sort(),
      ["氵", "扌", "足", "火", "衤"].sort(),
    );
    // No other family's radical — and never the long 骂 label.
    assert.equal(ring.includes("口（两个口）"), false);
    assert.equal(ring.includes("爪"), false);
    for (const familyId of ["青", "尧", "巴", "马"]) {
      game.startLevel(2, familyId, "easy");
      const expected = [
        ...new Set(
          familyWheelChars(familyId).map((member) => member.radical),
        ),
      ];
      assert.deepEqual([...game.session.ring].sort(), expected.sort());
      assert.equal(game.session.ring.includes("口（两个口）"), false);
    }
  });

  it("spinning to a valid radical forms the character and opens its question", () => {
    const game = newGame();
    passStage1Easy(game);
    game.startLevel(2, "包", "easy");
    const spin = game.spin("氵");
    assert.equal(spin.ok, true);
    assert.equal(spin.char, "泡");
    assert.equal(spin.question.char, "泡");
    assert.equal(game.session.questions.length, 1);
  });

  it("spinning to a radical not on the wheel fails and consumes nothing", () => {
    const game = newGame();
    passStage1Easy(game);
    game.startLevel(2, "包", "easy");
    const spin = game.spin("口（两个口）");
    assert.equal(spin.ok, false);
    assert.equal(game.session.questions.length, 0);
    assert.equal(game.session.index, 0);
  });

  it("骂 never appears on the wheel", () => {
    const game = newGame();
    assert.equal(
      familyLearnChars("马").some((m) => m.id === "骂"),
      false,
    );
    passStage1Easy(game);
    const formed = [];
    game.startLevel(2, "马", "easy");
    while (!game.session.finished) {
      const valid = game.session.ring.find((radical) =>
        familyLearnChars("马").some((member) => member.radical === radical) &&
          !(game.session.usedRadicals || []).includes(radical),
      ) ||
        game.session.ring.find(
          (radical) => radical !== (game.session.usedRadicals || []).at(-1),
        );
      const spin = game.spin(valid);
      formed.push(spin.char);
      game.answer(correctOption(game));
    }
    assert.equal(formed.includes("骂"), false);
  });

  it("刨 never appears on the 马 wheel (its phonetic is 包, not 马)", () => {
    const game = newGame();
    passStage1Easy(game);
    // Stage 1 still teaches 刨 in the 马 family.
    assert.equal(familyLearnChars("马").some((m) => m.id === "刨"), true);
    assert.deepEqual(
      familyWheelChars("马").map((m) => m.id).sort(),
      ["吗", "妈", "码", "蚂", "玛"].sort(),
    );
    game.startLevel(2, "马", "easy");
    assert.deepEqual(
      [...game.session.ring].sort(),
      ["口", "女", "石", "虫", "王"].sort(),
    );
    assert.equal(game.session.ring.includes("刂"), false);
    assert.equal(game.spin("刂").ok, false);
    const formed = [];
    while (!game.session.finished) {
      const valid = game.session.ring.find(
        (radical) => !(game.session.usedRadicals || []).includes(radical),
      );
      formed.push(game.spin(valid).char);
      game.answer(correctOption(game));
    }
    assert.deepEqual(formed.sort(), ["吗", "妈", "码", "蚂", "玛"].sort());
  });

  it("the same radical cannot be spun twice in one level, and counts run to 5", () => {
    const game = newGame();
    passStage1Easy(game);
    game.startLevel(2, "包", "easy");
    const first = game.spin("扌");
    assert.equal(first.ok, true);
    assert.equal(first.char, "抱");
    assert.equal(first.question.total, 5);
    const answered = game.answer(correctOption(game));
    assert.equal(answered.answered, 1);
    assert.equal(answered.total, 5);
    assert.equal(game.publicLevel().answered, 1);
    assert.equal(game.publicLevel().correct, 1);
    assert.equal(game.publicLevel().totalQuestions, 5);
    // 抱 again is refused; a fresh radical works.
    const again = game.spin("扌");
    assert.equal(again.ok, false);
    assert.match(again.reason, /已经转过了/);
    assert.equal(game.spin("氵").ok, true);
  });

  it("a wheel level passes the same way and unlocks the next difficulty", () => {
    const game = newGame();
    passStage1Easy(game);
    const finish = passLevel(game, 2, "包", "easy");
    assert.equal(finish.finished, true);
    assert.equal(finish.stars, 3);
    assert.equal(game.state.stage2["包"].easy.completed, true);
    assert.equal(game.startLevel(2, "包", "normal").ok, true);
  });
});

describe("Stage 3 workshop", () => {
  function challengeWithChar(charId, seedStart = 1) {
    for (let seed = seedStart; seed < seedStart + 60; seed++) {
      const game = newGame(seed);
      game.state.stage3Unlocked = true;
      game.startChallenge();
      const index = game.session.questions.findIndex((q) => q.char === charId);
      if (index >= 0) {
        return { game, index };
      }
    }
    throw new Error(`no challenge with ${charId} in 60 seeds`);
  }

  function buildTiles(game, radicals, phonetic) {
    const tray = game.session.tray;
    const used = new Set();
    const placed = new Set(game.session.buildRadicalIndices);
    for (const radical of radicals) {
      const i = tray.radicals.findIndex(
        (tile, at) => tile.value === radical && !used.has(at) && !placed.has(at),
      );
      assert.ok(i >= 0, `no free ${radical} tile`);
      used.add(i);
      const added = game.addBuildTile("radical", i);
      assert.equal(added.ok, true, JSON.stringify(added));
    }
    const p = tray.phonetics.findIndex((tile) => tile.value === phonetic);
    assert.ok(p >= 0);
    const added = game.addBuildTile("phonetic", p);
    assert.equal(added.ok, true, JSON.stringify(added));
  }

  function moveQuestionToFront(game, index) {
    const [question] = game.session.questions.splice(index, 1);
    game.session.questions.unshift(question);
    game.session.index = 0;
  }

  it("the challenge is locked until Stage 3 unlocks, and has 10 questions in 120 s", () => {
    const game = newGame();
    assert.equal(game.startChallenge().ok, false);
    game.state.stage3Unlocked = true;
    const start = game.startChallenge();
    assert.equal(start.ok, true);
    assert.equal(game.session.questions.length, 10);
    assert.ok(game.challengeSecondsLeft() > 119);
  });

  it("the tray holds the radicals the targets need plus 2 distractors", () => {
    const game = newGame();
    game.state.stage3Unlocked = true;
    game.startChallenge();
    const needed = game.session.questions.flatMap((q) =>
      q.radicalComponents,
    );
    const trayValues = game.session.tray.radicals.map((tile) => tile.value);
    assert.equal(trayValues.length, needed.length + 2);
    for (const radical of needed) {
      assert.equal(
        trayValues.filter((v) => v === radical).length >=
          needed.filter((v) => v === radical).length,
        true,
      );
    }
    assert.equal(game.session.tray.phonetics.length, 5);
  });

  it("a correct build opens the meaning question and a correct answer scores +10", () => {
    const game = newGame();
    game.state.stage3Unlocked = true;
    game.startChallenge();
    const q = game.session.questions[0];
    buildTiles(game, q.radicalComponents, q.phonetic);
    const built = game.submitBuild();
    assert.equal(built.ok, true);
    assert.equal(built.built, true);
    assert.equal(built.char, q.char);
    assert.equal(built.options.length, 3);
    const meaning =
      game.session.meaningOptions[game.session.meaningCorrectIndex];
    const answered = game.answerChallengeMeaning(meaning);
    assert.equal(answered.correct, true);
    assert.equal(game.state.totalScore, POINTS.first);
    assert.equal(game.session.index, 1);
  });

  it("a wrong build fails with the toast, counts an attempt, and a later correct build scores +5", () => {
    const game = newGame();
    game.state.stage3Unlocked = true;
    game.startChallenge();
    const q = game.session.questions[0];
    const wrongRadical = game.session.tray.radicals.find(
      (tile) => !q.radicalComponents.includes(tile.value),
    ).value;
    buildTiles(game, [wrongRadical], q.phonetic);
    const failed = game.submitBuild();
    assert.equal(failed.ok, false);
    assert.equal(failed.reason, TEXT.P9.TOAST_DRAG_WRONG);
    assert.equal(q.attempts, 1);
    // Re-drag the right radicals (remove the wrong tile first).
    const tray = game.session.tray;
    const wrongIndex = tray.radicals.findIndex(
      (tile) => tile.value === wrongRadical,
    );
    game.removeBuildTile("radical", wrongIndex);
    buildTiles(game, q.radicalComponents, q.phonetic);
    const built = game.submitBuild();
    assert.equal(built.ok, true);
    const meaning =
      game.session.meaningOptions[game.session.meaningCorrectIndex];
    const answered = game.answerChallengeMeaning(meaning);
    assert.equal(answered.correct, true);
    assert.equal(game.state.totalScore, POINTS.retry);
  });

  it("骂 needs 口 dragged twice: one 口 fails, two 口 build it", () => {
    const { game, index } = challengeWithChar("骂");
    moveQuestionToFront(game, index);
    const trayValues = game.session.tray.radicals.map((tile) => tile.value);
    assert.ok(trayValues.filter((v) => v === "口").length >= 2);
    buildTiles(game, ["口"], "马");
    assert.equal(game.submitBuild().ok, false);
    buildTiles(game, ["口"], "马");
    const built = game.submitBuild();
    assert.equal(built.ok, true);
    assert.equal(built.char, "骂");
  });

  it("刨 builds with 包 + 刂 even though it is taught in the 马 family", () => {
    const { game, index } = challengeWithChar("刨");
    moveQuestionToFront(game, index);
    buildTiles(game, ["刂"], "包");
    const built = game.submitBuild();
    assert.equal(built.ok, true);
    assert.equal(built.char, "刨");
  });

  it("clearBuild empties the build area", () => {
    const game = newGame();
    game.state.stage3Unlocked = true;
    game.startChallenge();
    const q = game.session.questions[0];
    const tray = game.session.tray;
    const radicalIndex = tray.radicals.findIndex((tile) => q.radicalComponents.includes(tile.value));
    game.addBuildTile("radical", radicalIndex);
    assert.equal(game.session.buildRadicalIndices.length, 1);
    const cleared = game.clearBuild();
    assert.equal(cleared.ok, true);
    assert.deepEqual(cleared.build, { radicals: [], phonetic: null });
  });

  it("the challenge times out after 120 s and the unfinished question goes to the wrong book", () => {
    const game = newGame();
    game.state.stage3Unlocked = true;
    game.startChallenge();
    const first = game.session.questions[0].char;
    game._advance(121_000);
    assert.equal(game.challengeSecondsLeft(), 0);
    const finished = game.expireChallenge();
    assert.equal(finished.finished, true);
    assert.equal(finished.timedOut, true);
    assert.equal(
      game.state.wrongBook.some((entry) => entry.char === first),
      true,
    );
  });
});

describe("wrong book", () => {
  it("a wrong answer is collected once, even when the same question is missed twice", () => {
    const game = newGame();
    game.startLevel(1, "包", "easy");
    const char = currentQuestion(game).char;
    game.answer(wrongOption(game));
    game.answer(wrongOption(game));
    assert.equal(
      game.state.wrongBook.filter((entry) => entry.char === char).length,
      1,
    );
    game.answer(correctOption(game));
    assert.equal(game.state.wrongBook.length, 1);
    assert.equal(game.state.wrongBook[0].levelDifficulty, "easy");
  });

  it("a first-try correct re-challenge removes the entry", () => {
    const game = newGame();
    game.startLevel(1, "包", "easy");
    game.answer(wrongOption(game));
    game.answer(correctOption(game));
    assert.equal(game.state.wrongBook.length, 1);
    const start = game.startWrongBookItem(0);
    assert.equal(start.ok, true);
    const finish = game.answer(correctOption(game));
    assert.equal(finish.finished, true);
    assert.equal(finish.removedFromWrongBook, true);
    assert.equal(game.state.wrongBook.length, 0);
    assert.equal(finish.scoreBreakdown.clear, 0);
  });

  it("a retry-correct re-challenge keeps the entry for more practice", () => {
    const game = newGame();
    game.startLevel(1, "包", "easy");
    game.answer(wrongOption(game));
    game.answer(correctOption(game));
    game.startWrongBookItem(0);
    game.answer(wrongOption(game));
    const finish = game.answer(correctOption(game));
    assert.equal(finish.removedFromWrongBook, false);
    assert.equal(game.state.wrongBook.length, 1);
  });
});

describe("persistence and special cases", () => {
  it("progress round-trips through the exact pzmm_ keys; there is no pzmm_difficulty", () => {
    const storage = memoryStorage();
    const game = new WorkshopGame({
      storage,
      now: () => 1_000_000,
      rng: seeded(1),
    });
    passLevel(game, 1, "包", "easy");
    for (const key of [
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
    ]) {
      assert.equal(storage._map.has(key), true, key);
    }
    assert.equal(storage._map.has("pzmm_difficulty"), false);
    const resumed = new WorkshopGame({
      storage,
      now: () => 1_000_000,
      rng: seeded(1),
    });
    assert.equal(resumed.corrupt, false);
    assert.equal(resumed.state.totalScore, 150);
    assert.equal(resumed.state.stage1["包"].easy.completed, true);
    assert.equal(resumed.state.unlockedRadicals.includes("氵"), true);
  });

  it("corrupt saved data starts fresh and flags the save error", () => {
    const storage = memoryStorage();
    storage.setItem("pzmm_totalScore", "{not json");
    const game = new WorkshopGame({
      storage,
      now: () => 1_000_000,
      rng: seeded(1),
    });
    assert.equal(game.corrupt, true);
    assert.equal(game.state.totalScore, 0);
  });

  it("resetAll clears every pzmm_ key and the in-memory state", () => {
    const storage = memoryStorage();
    const game = new WorkshopGame({
      storage,
      now: () => 1_000_000,
      rng: seeded(1),
    });
    passLevel(game, 1, "包", "easy");
    game.resetAll();
    assert.equal(game.state.totalScore, 0);
    assert.equal(storage._map.size, 0);
  });

  it("the public state never leaks the correct answer", () => {
    const game = newGame();
    game.startLevel(1, "包", "easy");
    const dump = JSON.stringify(game.publicState());
    assert.equal(dump.includes("correctIndex"), false);
    const view = JSON.stringify(game.currentQuestionView());
    assert.equal(view.includes("correctIndex"), false);
  });

  it("special cases: 绕 is winding/thread, 耙 is pá, 吧 is neutral tone, 刨 is 马-family, 骂 is 口口马", () => {
    assert.match(workshopCharById("绕").radicalMeaning, /丝|绕|缠/);
    assert.equal(workshopCharById("绕").radicalMeaning.includes("走"), false);
    assert.equal(workshopCharById("耙").pinyin, "pá");
    assert.equal(workshopCharById("吧").pinyin, "ba");
    assert.equal(
      familyLearnChars("马").some((m) => m.id === "刨" && m.radical === "刂"),
      true,
    );
    assert.equal(
      familyLearnChars("包").some((m) => m.id === "刨"),
      false,
    );
    assert.deepEqual(workshopCharById("骂").components, ["口", "口", "马"]);
    // 刨 assembles phonetic-first （包 left, 刂 right); the stage-3 build
    // still checks radical 刂 + phonetic 包 via radicalComponents.
    assert.deepEqual(workshopCharById("刨").components, ["包", "刂"]);
    assert.deepEqual(workshopCharById("刨").radicalComponents, ["刂"]);
    assert.equal(workshopCharById("刨").phonetic, "包");
    assert.equal(allWorkshopChars().length, 27);
  });

  it("refuses answers, spins and builds with no session running", () => {
    const game = newGame();
    assert.equal(game.answer("水").ok, false);
    assert.equal(game.spin("氵").ok, false);
    assert.equal(game.submitBuild().ok, false);
    assert.equal(game.answerChallengeMeaning("水").ok, false);
  });
});


describe("test-feedback optimisations", () => {
  it("unlock progress names the exact remaining families", () => {
    const game = newGame();
    passLevel(game, 1, "包", "easy");
    assert.deepEqual(game.unlockProgress(2).missing, ["青", "尧", "巴", "马"]);
    assert.match(game.unlockReason(3), /普通关全部过关/);
    assert.match(game.unlockReason(3), /只过简单关还不够/);
  });
  it("stage 3 prioritises uncollected cards so the last card is reachable", () => {
    const game = newGame();
    game.state.stage3Unlocked = true;
    game.state.charCards = allWorkshopChars().map((c) => c.id).filter((id) => id !== "骂");
    game.startChallenge();
    assert.equal(game.session.questions[0].char, "骂");
  });
});
