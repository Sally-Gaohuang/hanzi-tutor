// Checks for the V1 character-card collection （我的字卡集） and the session
// streak/unlocked tracking behind the share image. Pure logic, no DOM.
// Run: node --test "hanzi-tutor-site/tests/*.test.mjs"
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { WorkshopGame } from "../workshop.js";
import {
  familyLearnChars,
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

function newGame(seed = 1, storage = memoryStorage()) {
  return new WorkshopGame({
    storage,
    now: () => 1_000_000,
    rng: seeded(seed),
  });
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

describe("character card collection", () => {
  it("a correct answer collects the card and reports it as new", () => {
    const game = newGame();
    game.startLevel(1, "包", "easy");
    const char = currentQuestion(game).char;
    const result = game.answer(correctOption(game));
    assert.equal(result.correct, true);
    assert.deepEqual(result.card, { char, isNew: true });
    assert.deepEqual(result.collection, {
      collected: 1,
      total: allWorkshopChars().length,
    });
    assert.deepEqual(game.state.charCards, [char]);
  });

  it("the collection total is the real bank size (27 characters)", () => {
    const game = newGame();
    assert.equal(allWorkshopChars().length, 27);
    assert.equal(game.collectionProgress().total, 27);
    const collection = game.cardCollection();
    assert.equal(collection.total, 27);
    assert.equal(collection.collectedCount, 0);
    assert.equal(collection.cards.length, 27);
    assert.ok(collection.cards.every((card) => !card.collected));
  });

  it("collecting the same character twice keeps one card, marked not new", () => {
    const game = newGame();
    const finish = passLevel(game, 1, "包", "easy");
    // The 包 easy level teaches 5 characters, all collected.
    assert.equal(game.state.charCards.length, 5);
    assert.equal(finish.unlockedCards.length, 5);
    // Replay: every answer is correct again, but no card is new.
    game.startLevel(1, "包", "easy");
    const again = game.answer(correctOption(game));
    assert.equal(again.card.isNew, false);
    assert.equal(game.state.charCards.length, 5);
    assert.deepEqual(game.session.unlockedCards, []);
  });

  it("a retry-correct answer still collects the card", () => {
    const game = newGame();
    game.startLevel(1, "包", "easy");
    const char = currentQuestion(game).char;
    const missed = game.answer(wrongOption(game));
    assert.equal(missed.correct, false);
    assert.deepEqual(game.state.charCards, []);
    const retried = game.answer(correctOption(game));
    assert.equal(retried.correct, true);
    assert.deepEqual(retried.card, { char, isNew: true });
    assert.deepEqual(game.state.charCards, [char]);
  });

  it("a skipped or wrong character is not collected", () => {
    const game = newGame();
    game.startLevel(1, "包", "easy");
    game.answer(wrongOption(game));
    const skipped = game.skipQuestion();
    assert.equal(skipped.card, null);
    assert.deepEqual(game.state.charCards, []);
  });

  it("cards persist under pzmm_charCards and survive a reload", () => {
    const storage = memoryStorage();
    const game = newGame(1, storage);
    passLevel(game, 1, "包", "easy");
    assert.equal(storage._map.has("pzmm_charCards"), true);
    const resumed = newGame(1, storage);
    assert.equal(resumed.corrupt, false);
    assert.equal(resumed.state.charCards.length, 5);
    assert.equal(resumed.collectionProgress().collected, 5);
    // Existing progress is untouched by the new key.
    assert.equal(resumed.state.totalScore, 150);
  });

  it("an old save without pzmm_charCards loads with an empty collection", () => {
    const storage = memoryStorage();
    const game = newGame(1, storage);
    passLevel(game, 1, "包", "easy");
    storage.removeItem("pzmm_charCards");
    const resumed = newGame(1, storage);
    assert.equal(resumed.corrupt, false);
    assert.deepEqual(resumed.state.charCards, []);
    assert.equal(resumed.state.totalScore, 150);
  });

  it("resetAll clears the collection with the rest of the progress", () => {
    const storage = memoryStorage();
    const game = newGame(1, storage);
    passLevel(game, 1, "包", "easy");
    game.resetAll();
    assert.deepEqual(game.state.charCards, []);
    assert.equal(storage._map.size, 0);
  });

  it("the wrong-book re-challenge collects its card too", () => {
    const game = newGame();
    game.startLevel(1, "包", "easy");
    const char = currentQuestion(game).char;
    game.answer(wrongOption(game));
    game.skipQuestion();
    while (!game.session.finished) {
      game.answer(correctOption(game));
    }
    assert.equal(game.state.charCards.includes(char), false);
    const start = game.startWrongBookItem(0);
    assert.equal(start.ok, true);
    const finish = game.answer(correctOption(game));
    assert.equal(finish.kind, "wrongbook");
    assert.deepEqual(finish.unlockedCards, [char]);
    assert.equal(game.state.charCards.includes(char), true);
  });

  it("the stage-3 challenge collects cards and reports them at the end", () => {
    const game = newGame();
    for (const familyId of ["包", "青", "尧", "巴", "马"]) {
      passLevel(game, 1, familyId, "easy");
    }
    for (const familyId of ["包", "青", "尧", "巴", "马"]) {
      passLevel(game, 2, familyId, "easy");
      passLevel(game, 2, familyId, "normal");
    }
    const collectedBefore = game.state.charCards.length;
    const start = game.startChallenge();
    assert.equal(start.ok, true, JSON.stringify(start));
    let result;
    while (!game.session.finished) {
      const question = currentQuestion(game);
      const target = workshopCharById(question.char);
      for (const radical of target.radicalComponents) {
        const index = game.session.tray.radicals.findIndex(
          (tile, at) =>
            tile.value === radical &&
            !game.session.buildRadicalIndices.includes(at),
        );
        assert.notEqual(index, -1);
        assert.equal(game.addBuildTile("radical", index).ok, true);
      }
      const phoneticIndex = game.session.tray.phonetics.findIndex(
        (tile) => tile.value === target.phonetic,
      );
      assert.equal(game.addBuildTile("phonetic", phoneticIndex).ok, true);
      assert.equal(game.submitBuild().ok, true);
      result = game.answerChallengeMeaning(target.radicalMeaning);
      assert.equal(result.correct, true, JSON.stringify(result));
      if (!result.finished) {
        assert.equal(result.card.char, question.char);
      }
    }
    assert.equal(result.finished, true);
    assert.equal(result.correctCount, 10);
    assert.equal(
      game.state.charCards.length,
      collectedBefore + result.unlockedCards.length,
    );
    assert.equal(result.collection.collected, game.state.charCards.length);
    assert.equal(result.collection.total, 27);
  });
});

describe("session streak tracking for the share image", () => {
  it("bestStreak counts consecutive first-try correct answers", () => {
    const game = newGame();
    game.startLevel(1, "包", "easy");
    game.answer(correctOption(game));
    game.answer(correctOption(game));
    game.answer(wrongOption(game)); // breaks the run
    game.answer(correctOption(game)); // retry: does not extend the run
    game.answer(correctOption(game));
    const finish = game.answer(correctOption(game));
    assert.equal(finish.finished, true);
    assert.equal(finish.bestStreak, 2);
  });

  it("a perfect level reports a best streak of 5 and 5 unlocked cards", () => {
    const game = newGame();
    const finish = passLevel(game, 1, "包", "easy");
    assert.equal(finish.bestStreak, 5);
    assert.equal(finish.unlockedCards.length, 5);
    assert.deepEqual(finish.collection, { collected: 5, total: 27 });
    assert.equal(finish.card.isNew, true);
  });

  it("public progress carries the collection for the page and the agent", () => {
    const game = newGame();
    passLevel(game, 1, "包", "easy");
    const progress = game.publicProgress();
    assert.equal(progress.charCardCount, 5);
    assert.equal(progress.charCardTotal, 27);
    assert.equal(progress.charCards.length, 5);
  });
});
