// Checks for the V1 homepage (three big buttons, folded help/menu), the
// correct-answer character card, the 我的字卡集 collection page and the
// share-image button. Real page code with the stub document; no LLM calls.
// Run: node --test "hanzi-tutor-site/tests/*.test.mjs"
//
// The tests play in order: each builds on the progress the previous one
// earned, like the workshop-page tests do.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test, { after } from "node:test";
import { StubDocument } from "./stub_document.mjs";
import { StubOption } from "./stub_option.mjs";
import TEXT from "../workshop-text.js";
import { workshopCharById } from "../workshop-data.js";

const BASE = "http://localhost:8080";

globalThis.document = StubDocument.fromHtml(
  await readFile(new URL("../index.html", import.meta.url), "utf8"),
  `${BASE}/`,
);
globalThis.Option = StubOption;
const { App, shareImageData } = await import("../script.js?v=20261221e");

after(() => {
  App.page.stopRaceTimer();
  App.page.stopWorkshopTimer();
});

function walkText(root) {
  const parts = [];
  const walk = (node) => {
    if (node.textContent) {
      parts.push(node.textContent);
    }
    for (const child of node.children || []) {
      walk(child);
    }
  };
  walk(root);
  return parts.join(" ");
}

function viewText() {
  return walkText(document.getElementById("workshop-view"));
}

function modalText() {
  return walkText(document.getElementById("workshop-modal"));
}

function clickButtonIn(rootId, label) {
  const buttons = document.getElementById(rootId).querySelectorAll("button");
  const button = buttons.find((item) => item.textContent === label);
  assert.ok(button, `No button labelled "${label}" in #${rootId}.`);
  button.dispatch("click");
}

function wsState() {
  return App.page.getWorkshopState().workshop;
}

test("homepage: three big buttons, one guiding line, everything else folded", async () => {
  const page = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.ok(page.includes(TEXT.V1.HOME_GUIDE), "No guiding line on the homepage.");
  for (const id of ["home-start", "home-race", "home-cards"]) {
    assert.equal(document.getElementById(id).hidden, false, `#${id} hidden.`);
  }
  // The stub does not parse button children from HTML, so check the labels
  // in the page text itself.
  for (const label of [
    TEXT.V1.HOME_BTN_START,
    TEXT.V1.HOME_BTN_RACE,
    TEXT.V1.HOME_BTN_CARDS,
  ]) {
    assert.ok(page.includes(label), `Homepage button "${label}" missing.`);
  }
  assert.equal(
    document.getElementById("home-cards-progress").textContent,
    "已收集 0 / 27",
  );
  // The game and the secondary features start folded away.
  for (const id of ["workshop", "race", "learn", "quiz", "assistant"]) {
    assert.equal(document.getElementById(id).hidden, true, `#${id} not folded.`);
  }
  assert.equal(document.getElementById("home-help").hidden, true);
  assert.equal(document.getElementById("home-menu").hidden, true);
});

test("homepage: 怎么玩 and 更多功能 unfold help and the secondary features", () => {
  const helpToggle = document.getElementById("home-help-toggle");
  helpToggle.dispatch("click");
  assert.equal(document.getElementById("home-help").hidden, false);
  assert.equal(helpToggle.getAttribute("aria-expanded"), "true");
  helpToggle.dispatch("click");
  assert.equal(document.getElementById("home-help").hidden, true);

  const menuToggle = document.getElementById("home-menu-toggle");
  menuToggle.dispatch("click");
  assert.equal(document.getElementById("home-menu").hidden, false);
  document.getElementById("menu-learn").dispatch("click");
  assert.equal(document.getElementById("learn").hidden, false);
  assert.equal(document.getElementById("home-menu").hidden, true);
  menuToggle.dispatch("click");
  document.getElementById("menu-quiz").dispatch("click");
  assert.equal(document.getElementById("quiz").hidden, false);
  menuToggle.dispatch("click");
  document.getElementById("menu-assistant").dispatch("click");
  assert.equal(document.getElementById("assistant").hidden, false);
});

test("homepage: 拼字竞速 reveals the race, 开始闯关 reveals the workshop", () => {
  document.getElementById("home-race").dispatch("click");
  assert.equal(document.getElementById("race").hidden, false);
  document.getElementById("home-start").dispatch("click");
  assert.equal(document.getElementById("workshop").hidden, false);
  assert.match(viewText(), /阶段一 偏旁档案馆/);
  assert.match(
    document.getElementById("workshop-topinfo").textContent,
    /总分：0/,
  );
});

test("game: a correct answer pops the character card into the collection", () => {
  const start = App.page.startWorkshopLevel(1, "包", "easy");
  assert.equal(start.ok, true, JSON.stringify(start));
  const question = wsState().session.current;
  const entry = workshopCharById(question.char);
  const result = App.page.submitWorkshopAnswer(entry.radicalMeaning);
  assert.equal(result.correct, true);
  assert.deepEqual(result.card, { char: question.char, isNew: true });
  // The modal shows the card: glyph, pinyin, new-card badge, progress.
  assert.equal(document.getElementById("workshop-modal").hidden, false);
  const text = modalText();
  assert.match(text, /答对啦/);
  assert.ok(text.includes(question.char), "Card glyph missing from modal.");
  assert.ok(text.includes(entry.pinyin), "Card pinyin missing from modal.");
  assert.ok(text.includes(TEXT.V1.CARD_NEW_BADGE), "New-card badge missing.");
  assert.ok(text.includes("1 / 27"), "Collection progress missing.");
  clickButtonIn("workshop-modal", TEXT.P4.BTN_NEXT_QUESTION);
  assert.equal(document.getElementById("workshop-modal").hidden, true);
});

test("game: finishing the level shows unlocked cards and the share button", () => {
  let result;
  while (!wsState().session.finished) {
    const question = wsState().session.current;
    result = App.page.submitWorkshopAnswer(
      workshopCharById(question.char).radicalMeaning,
    );
    if (!result.finished) {
      clickButtonIn("workshop-modal", TEXT.P4.BTN_NEXT_QUESTION);
    }
  }
  assert.equal(result.finished, true);
  assert.equal(result.unlockedCards.length, 5);
  assert.equal(result.bestStreak, 5);
  const text = viewText();
  assert.match(text, /结算/);
  assert.ok(text.includes(TEXT.V1.SHARE_UNLOCKED), "Unlocked row missing.");
  for (const charId of result.unlockedCards) {
    assert.ok(text.includes(charId), `Unlocked tile ${charId} missing.`);
  }
  // The homepage button progress follows the collection.
  assert.equal(
    document.getElementById("home-cards-progress").textContent,
    "已收集 5 / 27",
  );
  // Share data carries what the image needs.
  const data = shareImageData(result);
  assert.equal(data.title, TEXT.V1.SHARE_TITLE);
  assert.deepEqual(data.unlocked, result.unlockedCards);
  assert.equal(data.bestStreak, 5);
  assert.deepEqual(data.collection, { collected: 5, total: 27 });
  assert.equal(data.stars, 3);
  assert.equal(data.score, result.scoreBreakdown.total);
  // The stub has no canvas, so the button falls back to the toast; in a
  // real browser it renders the PNG preview instead.
  clickButtonIn("workshop-view", TEXT.V1.BTN_SHARE_IMAGE);
  assert.equal(
    document.getElementById("workshop-toast").textContent,
    TEXT.V1.SHARE_FAILED,
  );
});

test("collection: 我的字卡集 lists collected and locked cards with progress", () => {
  document.getElementById("home-cards").dispatch("click");
  assert.equal(document.getElementById("workshop").hidden, false);
  const text = viewText();
  assert.ok(text.includes(TEXT.V1.COLLECTION_TITLE));
  assert.ok(text.includes("已收集 5 / 27 张字卡"));
  const tiles = document
    .getElementById("workshop-view")
    .querySelectorAll("div")
    .filter(
      (item) =>
        item.className === "char-card-tile collected" ||
        item.className === "char-card-tile locked",
    );
  assert.equal(tiles.length, 27);
  assert.equal(
    tiles.filter((item) => item.className === "char-card-tile collected")
      .length,
    5,
  );
  assert.equal(
    tiles.filter((item) => item.className === "char-card-tile locked").length,
    22,
  );
  // The workshop nav reaches the same page.
  document.getElementById("workshop-nav-home").dispatch("click");
  assert.match(viewText(), /阶段一 偏旁档案馆/);
  document.getElementById("workshop-nav-cards").dispatch("click");
  assert.ok(viewText().includes(TEXT.V1.COLLECTION_TITLE));
});
