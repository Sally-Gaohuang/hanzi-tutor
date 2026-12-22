// Checks for the 偏旁密码 workshop game on the page: the workshop actions run
// as agent tools, the page's own buttons drive the same flow, and full levels
// play through to their results. Run: node --test "hanzi-tutor-site/tests/*.test.mjs"
// These tests use the real page code with the stub document. They do not call
// an LLM provider.
//
// The workshop timer is a setInterval. Every test that starts a timed level
// either finishes it (which stops the timer) or relies on the after() hook
// below, so the test process can exit. The tests play in order: each builds on
// the progress the previous one earned, like the family tests do.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test, { after } from "node:test";
import { ActionRegistry } from "../runtime/actions.js";
import { AgentNetwork } from "../runtime/kernel.js";
import { buildToolTable, dispatchToolCall } from "../runtime/runner.js";
import { TraceBus } from "../runtime/trace.js";
import { StubDocument } from "./stub_document.mjs";
import { StubOption } from "./stub_option.mjs";
import { ScriptedModel } from "./scripted_model.mjs";
import TEXT from "../workshop-text.js";
import { familyLearnChars, workshopCharById } from "../workshop-data.js";

const NETWORK_NAME = "hanzi_laoshi";
const BASE = "http://localhost:8080";

// Page scripts touch the DOM when they load, so give them a stand-in first.
globalThis.document = StubDocument.fromHtml(
  await readFile(new URL("../index.html", import.meta.url), "utf8"),
  `${BASE}/`,
);
globalThis.Option = StubOption;
const { registerActions } = await import("../site-actions.js");
const { App } = await import("../script.js?v=20261222j"); // same URL site-actions.js imports

after(() => {
  App.page.stopRaceTimer();
  App.page.stopWorkshopTimer();
});

async function loadNetwork() {
  const config = JSON.parse(
    await readFile(
      new URL(`../${NETWORK_NAME}.network.json`, import.meta.url),
      "utf8",
    ),
  );
  const manifest = JSON.parse(
    await readFile(new URL("../agent-manifest.json", import.meta.url), "utf8"),
  );
  return { config, manifest, network: new AgentNetwork(config, NETWORK_NAME) };
}

async function registry() {
  const reg = new ActionRegistry();
  await registerActions({
    register: reg.register.bind(reg, { base: BASE, network: NETWORK_NAME }),
  });
  return reg;
}

function context(loaded, reg, model) {
  return {
    network: loaded.network,
    manifest: loaded.manifest,
    actions: reg,
    baseOrigin: BASE,
    displayOrigin: new URL(BASE).host,
    trace: new TraceBus(),
    isTop: true,
    frontMan: loaded.network.findFrontMan(),
    history: [],
    llm: model,
    confirmWebsiteActions: async () => true,
  };
}

async function tool(loaded, ctx, name) {
  const spec = loaded.network.getAgentSpec(loaded.network.findFrontMan());
  const table = await buildToolTable(ctx, spec, [], null);
  return table.toolByName.get(`website_${name}`);
}

async function call(name, args) {
  const loaded = await loadNetwork();
  const reg = await registry();
  const ctx = context(loaded, reg, new ScriptedModel([]));
  const entry = await tool(loaded, ctx, name);
  assert.ok(entry, `website_${name} is not offered to the front agent.`);
  return dispatchToolCall(ctx, entry, args, null, []);
}

function wsState() {
  return App.page.getWorkshopState().workshop;
}

function viewText() {
  const parts = [];
  const walk = (node) => {
    if (node.textContent) {
      parts.push(node.textContent);
    }
    for (const child of node.children || []) {
      walk(child);
    }
  };
  walk(document.getElementById("workshop-view"));
  return parts.join(" ");
}

function clickViewButton(label) {
  const buttons = document
    .getElementById("workshop-view")
    .querySelectorAll("button");
  const button = buttons.find((item) => item.textContent === label);
  assert.ok(button, `No workshop button labelled "${label}".`);
  button.dispatch("click");
}

function clickModalButton(label) {
  const modal = document.getElementById("workshop-modal");
  assert.equal(modal.hidden, false, "No workshop modal is open.");
  const buttons = modal.querySelectorAll("button");
  const button = buttons.find((item) => item.textContent === label);
  assert.ok(button, `No modal button labelled "${label}".`);
  button.dispatch("click");
}

function modalText() {
  const parts = [];
  const walk = (node) => {
    if (node.textContent) {
      parts.push(node.textContent);
    }
    for (const child of node.children || []) {
      walk(child);
    }
  };
  walk(document.getElementById("workshop-modal"));
  return parts.join(" ");
}

function clickViewCard(className) {
  const cards = document
    .getElementById("workshop-view")
    .querySelectorAll("div");
  const card = cards.find((item) => item.className === className);
  assert.ok(card, `No workshop card with class "${className}".`);
  card.dispatch("click");
}

function clickEnabledViewButton(label) {
  const buttons = document
    .getElementById("workshop-view")
    .querySelectorAll("button");
  const button = buttons.find(
    (item) => item.textContent === label && !item.disabled,
  );
  assert.ok(button, `No enabled workshop button labelled "${label}".`);
  button.dispatch("click");
}

function wheelDisc() {
  const disc = document
    .getElementById("workshop-view")
    .querySelectorAll("div")
    .find((item) => item.className === "workshop-wheel-disc");
  assert.ok(disc, "No wheel disc on the page.");
  return disc;
}

function answerCurrentCorrectly() {
  const state = wsState();
  const question = state.session.current;
  assert.ok(question, "There is no current workshop question.");
  const result = App.page.submitWorkshopAnswer(
    workshopCharById(question.char).radicalMeaning,
  );
  assert.equal(result.ok, true, JSON.stringify(result));
  return result;
}

function playLevel(stage, familyId, difficulty) {
  const start = App.page.startWorkshopLevel(stage, familyId, difficulty);
  assert.equal(start.ok, true, JSON.stringify(start));
  let result;
  while (!wsState().session.finished) {
    if (stage === 2) {
      const state = wsState();
      const valid = state.session.ring.find((radical) =>
        familyLearnChars(familyId).some((member) => member.radical === radical) &&
          !(state.session.usedRadicals || []).includes(radical),
      ) ||
        state.session.ring.find(
          (radical) => radical !== (state.session.usedRadicals || []).at(-1),
        );
      const spin = App.page.spinWorkshopWheel(valid);
      assert.equal(spin.ok, true, JSON.stringify(spin));
    }
    result = answerCurrentCorrectly();
    if (!result.finished) {
      clickModalButton(TEXT.P4.BTN_NEXT_QUESTION);
    }
  }
  return result;
}

test("workshop header: the intro is hidden by default and the toggle reveals it", () => {
  const intro = document.getElementById("workshop-intro");
  const toggle = document.getElementById("workshop-intro-toggle");
  // The long intro paragraph starts hidden; the title, live status line and
  // nav buttons stay visible.
  assert.equal(intro.hidden, true);
  assert.equal(document.getElementById("workshop-title").hidden, false);
  assert.match(document.getElementById("workshop-topinfo").textContent, /总分：/);
  assert.equal(document.getElementById("workshop-nav-home").hidden, false);
  assert.equal(document.getElementById("workshop-nav-gallery").hidden, false);
  // Expand: the intro appears and the button offers to collapse it.
  toggle.dispatch("click");
  assert.equal(intro.hidden, false);
  assert.equal(toggle.textContent, TEXT.GLOBAL.BTN_INTRO_HIDE);
  assert.equal(toggle.getAttribute("aria-expanded"), "true");
  // Collapse again: back to the compact header.
  toggle.dispatch("click");
  assert.equal(intro.hidden, true);
  assert.equal(toggle.textContent, TEXT.GLOBAL.BTN_INTRO_SHOW);
  assert.equal(toggle.getAttribute("aria-expanded"), "false");
});

test("page buttons: P0 starts the game, the nav opens gallery, wrong book and rule cards", () => {
  clickViewButton(TEXT.P0.BTN_START);
  assert.match(viewText(), /阶段一 偏旁档案馆/);
  document.getElementById("workshop-nav-gallery").dispatch("click");
  assert.match(viewText(), /偏旁图鉴/);
  document.getElementById("workshop-nav-wrongbook").dispatch("click");
  assert.match(viewText(), /错题本是空的/);
  document.getElementById("workshop-nav-rulecards").dispatch("click");
  assert.match(viewText(), /规律卡收藏册/);
  document.getElementById("workshop-nav-home").dispatch("click");
  assert.match(viewText(), /阶段一 偏旁档案馆/);
});

test("page buttons: the archive lists radicals as rows with a wheel button", () => {
  clickViewCard("workshop-stage-card");
  assert.match(viewText(), /阶段一・偏旁档案馆/);
  assert.match(viewText(), /解锁偏旁密码/);
  assert.match(viewText(), /已解锁偏旁数量：0 \/ 15/);
  assert.match(viewText(), /已解锁 0 \/ 15/);
  const rows = document
    .getElementById("workshop-view")
    .querySelectorAll("div")
    .filter((item) => item.className === "workshop-radical-row locked");
  assert.equal(rows.length, 15);
  const bubbles = document
    .getElementById("workshop-view")
    .querySelectorAll("div")
    .filter((item) => item.className === "workshop-radical-bubble");
  assert.equal(bubbles.length, 15);
  assert.ok(bubbles.every((item) => item.hidden));
  // Stage 2 is still locked, so the wheel button shows the lock modal.
  clickViewButton("去转盘造字");
  assert.equal(document.getElementById("workshop-modal").hidden, false);
  assert.match(modalText(), /关卡未解锁/);
  clickModalButton(TEXT.GLOBAL.BTN_KNOW);
  clickViewButton(TEXT.P2.BTN_BACK_HOME);
  assert.match(viewText(), /阶段一 偏旁档案馆/);
});

test("agent actions: the workshop actions are offered and refuse locked levels", async () => {
  const state = await call("get_workshop_state", {});
  assert.equal(state.status, "succeeded");
  assert.equal(state.result.ok, true);
  assert.equal(state.result.workshop.totalScore, 0);
  assert.equal(state.result.workshop.stage2Unlocked, false);

  const locked = await call("start_workshop_level", {
    stage: 2,
    family: "包",
    difficulty: "easy",
  });
  assert.equal(locked.status, "succeeded");
  assert.equal(locked.result.ok, false);
  assert.match(locked.result.reason, /解锁条件：阶段一 5 个家族简单关全部过关/);

  // An unknown family never reaches the page: the tool schema rejects it.
  await assert.rejects(
    call("start_workshop_level", {
      stage: 1,
      family: "水",
      difficulty: "easy",
    }),
    /Invalid arguments\.family\./,
  );
  const refused = App.page.startWorkshopLevel(1, "水", "easy");
  assert.equal(refused.ok, false);
  assert.equal(refused.field, "family");
});

test("page flow: a full stage-1 easy level plays through to 3 stars", () => {
  const finish = playLevel(1, "包", "easy");
  assert.equal(finish.finished, true);
  assert.equal(finish.stars, 3);
  assert.equal(finish.passed, true);
  assert.equal(finish.scoreBreakdown.total, 150);
  const state = wsState();
  assert.equal(state.stage1["包"].easy.completed, true);
  assert.equal(state.unlockedRadicals.includes("氵"), true);
  assert.match(viewText(), /结算/);
  // Regression (21 Dec): passing 包 easy must visibly offer the next family,
  // or players feel stuck at 包 (下一关 alone goes to 包 normal).
  assert.match(viewText(), /青家族已解锁/);
  assert.match(viewText(), /去青家族/);
  assert.match(viewText(), /恭喜！本关拿到三星！/);
  assert.match(
    document.getElementById("workshop-topinfo").textContent,
    /总分：150/,
  );
});

test("page: the Bao family page shows the four-panel comic, other families do not", () => {
  // The Bao family page (P3) carries the four-panel comic as its learning
  // image; no other family page does.
  document.getElementById("workshop-nav-home").dispatch("click");
  clickViewCard("workshop-stage-card");
  const baoCard = document
    .getElementById("workshop-view")
    .querySelectorAll("div")
    .find((item) => item.className === "workshop-family-card");
  assert.ok(baoCard, "No unlocked workshop family card.");
  baoCard.dispatch("click");
  // First visit to the Bao family shows its notice; confirm it to stay on P3.
  clickModalButton(TEXT.P3.BTN_NOTICE_CONFIRM);
  const baoImages = document
    .getElementById("workshop-view")
    .querySelectorAll("img");
  assert.equal(baoImages.length, 1);
  assert.equal(baoImages[0].getAttribute("src"), "assets/comic-bao.webp");
  assert.match(baoImages[0].getAttribute("alt"), /包/);
  const figure = document
    .getElementById("workshop-view")
    .querySelectorAll("figure")
    .find((item) => item.className === "workshop-comic");
  assert.ok(figure, "No workshop comic figure on the Bao family page.");
  // The next family (Qing, unlocked by the Bao easy level) shows no comic.
  clickViewButton(TEXT.P3.BTN_BACK_FAMILY_OVERVIEW);
  const qingCard = document
    .getElementById("workshop-view")
    .querySelectorAll("div")
    .filter((item) => item.className === "workshop-family-card")
    .find((item) =>
      item.children.some(
        (child) => child.tag === "h3" && child.textContent.startsWith("青"),
      ),
    );
  assert.ok(qingCard, "No workshop family card for 青.");
  qingCard.dispatch("click");
  assert.equal(
    document.getElementById("workshop-view").querySelectorAll("img").length,
    0,
  );
  clickViewButton(TEXT.P3.BTN_BACK_FAMILY_OVERVIEW);
  clickViewButton(TEXT.P2.BTN_BACK_HOME);
  assert.match(viewText(), /阶段一 偏旁档案馆/);
});

test("agent flow: the wheel refuses an off-wheel spin, then plays a level", async () => {
  for (const familyId of ["青", "尧", "巴", "马"]) {
    playLevel(1, familyId, "easy");
  }
  assert.equal(wsState().stage2Unlocked, true);
  assert.equal(wsState().unlockedRadicals.length, 15);

  const started = await call("start_workshop_level", {
    stage: 2,
    family: "包",
    difficulty: "easy",
  });
  assert.equal(started.status, "succeeded");
  assert.equal(started.result.ok, true);

  const state = wsState();
  // The 包 wheel carries only 包 radicals — no 口（两个口）overflow label.
  assert.deepEqual(
    [...state.session.ring].sort(),
    ["氵", "扌", "足", "火", "衤"].sort(),
  );
  const failed = await call("spin_wheel", { radical: "爪" });
  assert.equal(failed.status, "succeeded");
  assert.equal(failed.result.ok, false);

  const spun = await call("spin_wheel", { radical: "氵" });
  assert.equal(spun.status, "succeeded");
  assert.equal(spun.result.ok, true);
  assert.equal(spun.result.char, "泡");

  let result = answerCurrentCorrectly();
  clickModalButton(TEXT.P4.BTN_NEXT_QUESTION);
  while (!wsState().session.finished) {
    const current = wsState();
    const valid = current.session.ring.find((radical) =>
      familyLearnChars("包").some((member) => member.radical === radical) &&
        !(current.session.usedRadicals || []).includes(radical),
    ) ||
      current.session.ring.find(
        (radical) => radical !== (current.session.usedRadicals || []).at(-1),
      );
    App.page.spinWorkshopWheel(valid);
    result = answerCurrentCorrectly();
    if (!result.finished) {
      clickModalButton(TEXT.P4.BTN_NEXT_QUESTION);
    }
  }
  assert.equal(result.stars, 3);
  assert.equal(wsState().stage2["包"].easy.completed, true);
  // Back from a wheel result lands on the Stage-2 page, and passing
  // 包 easy already counts as one completed family (not 0/5).
  clickViewButton(TEXT.P5.BTN_BACK_FAMILY);
  assert.match(viewText(), /已完成家族数量 1 \/5/);
});

test("page buttons: the wheel spins by tapping a segment, then select and confirm", () => {
  const start = App.page.startWorkshopLevel(2, "包", "normal");
  assert.equal(start.ok, true, JSON.stringify(start));
  const state = wsState();
  const valid = state.session.ring.find((radical) =>
    familyLearnChars("包").some((member) => member.radical === radical),
  );
  const segmentButtons = document
    .getElementById("workshop-view")
    .querySelectorAll("button")
    .filter((item) => state.session.ring.includes(item.textContent));
  assert.equal(segmentButtons.length, state.session.ring.length);
  assert.match(wheelDisc().style.background, /conic-gradient/);
  assert.equal(wheelDisc().style.transform, "rotate(0deg)");
  clickViewButton(valid);
  const question = wsState().session.current;
  assert.ok(question, "Spinning did not form a question.");
  // The spun segment turned to the top pointer.
  assert.notEqual(wheelDisc().style.transform, "rotate(0deg)");
  // The formed card shows the equation + pinyin, but the full info (word line,
  // radical-meaning line) only appears after the question is answered.
  const formed = workshopCharById(question.char);
  assert.match(viewText(), new RegExp(`\\+ 包 = ${question.char}`));
  assert.doesNotMatch(viewText(), new RegExp(`组词：${formed.example}`));
  assert.doesNotMatch(viewText(), /形旁：/);
  // Select the correct option, then confirm: selecting alone submits nothing.
  const correct = formed.radicalMeaning;
  const index = question.options.indexOf(correct);
  assert.notEqual(index, -1);
  const letters = ["A", "B", "C", "D"];
  clickViewButton(`${letters[index]}. ${correct}`);
  assert.equal(wsState().session.current.char, question.char);
  assert.equal(document.getElementById("workshop-modal").hidden, true);
  clickViewButton("确认");
  assert.equal(document.getElementById("workshop-modal").hidden, false);
  assert.match(modalText(), /答对/);
  clickModalButton(TEXT.P4.BTN_NEXT_QUESTION);
  // After the correct answer, the recap card shows the full info.
  assert.match(viewText(), new RegExp(`组词：${formed.example}`));
  App.page.stopWorkshopTimer();
});

test("agent flow: the workshop challenge builds, answers and finishes", async () => {
  for (const familyId of ["青", "尧", "巴", "马"]) {
    playLevel(2, familyId, "easy");
    playLevel(2, familyId, "normal");
  }
  playLevel(2, "包", "normal");
  assert.equal(wsState().stage3Unlocked, true);

  const started = await call("start_workshop_level", { stage: 3 });
  assert.equal(started.status, "succeeded");
  assert.equal(started.result.ok, true);
  assert.equal(wsState().session.current.total, 10);

  const before = wsState().totalScore;
  const first = wsState().session.current;
  const target = workshopCharById(first.char);
  const trayRadicals = wsState().session.tray.radicals.map(
    (tile) => tile.value,
  );
  const wrongRadical = trayRadicals.find(
    (radical) => !target.radicalComponents.includes(radical),
  );
  const failed = await call("submit_workshop_build", {
    radicals: [wrongRadical],
    phonetic: target.phonetic,
  });
  assert.equal(failed.status, "succeeded");
  assert.equal(failed.result.ok, false);
  assert.equal(failed.result.reason, TEXT.P9.TOAST_DRAG_WRONG);

  const built = await call("submit_workshop_build", {
    radicals: target.radicalComponents,
    phonetic: target.phonetic,
  });
  assert.equal(built.status, "succeeded");
  assert.equal(built.result.ok, true);
  assert.equal(built.result.char, target.id);

  const answered = await call("submit_workshop_answer", {
    answer: target.radicalMeaning,
  });
  assert.equal(answered.status, "succeeded");
  assert.equal(answered.result.ok, true);
  assert.equal(answered.result.correct, true);
  assert.equal(wsState().totalScore - before, 5);

  let result;
  while (!wsState().session.finished) {
    const current = wsState().session.current;
    const entry = workshopCharById(current.char);
    const ok = await call("submit_workshop_build", {
      radicals: entry.radicalComponents,
      phonetic: entry.phonetic,
    });
    assert.equal(ok.result.ok, true, JSON.stringify(ok.result));
    result = await call("submit_workshop_answer", {
      answer: entry.radicalMeaning,
    });
    assert.equal(result.result.correct, true, JSON.stringify(result.result));
  }
  assert.equal(result.result.correctCount, 10);
  assert.match(viewText(), /造字挑战完成/);
});

test("page buttons: the workshop builds by tapping the toolbox, then submits", () => {
  const start = App.page.startWorkshopLevel(3);
  assert.equal(start.ok, true, JSON.stringify(start));
  const question = wsState().session.current;
  const target = workshopCharById(question.char);
  assert.match(viewText(), /偏旁工具箱/);
  assert.match(viewText(), new RegExp(`造出 ${question.char}`));
  assert.match(viewText(), /提交答案/);
  assert.match(viewText(), /第 1 \/10 题/);
  // The big character is hidden until the build succeeds, and the word line
  // is not shown yet.
  assert.doesNotMatch(viewText(), new RegExp(`组词：${target.example}`));
  for (const radical of target.radicalComponents) {
    clickEnabledViewButton(radical);
  }
  clickEnabledViewButton(target.phonetic);
  clickViewButton("提交答案");
  assert.equal(wsState().session.current.built, true);
  assert.match(viewText(), new RegExp(`组词：${target.example}`));
  // The info line shows only the radical symbol: its meaning stays a question.
  assert.doesNotMatch(viewText(), new RegExp(`形旁：${target.radical}，`));
  const options = wsState().session.current.options;
  const correct = target.radicalMeaning;
  const index = options.indexOf(correct);
  assert.notEqual(index, -1);
  const letters = ["A", "B", "C", "D"];
  clickViewButton(`${letters[index]}. ${correct}`);
  assert.equal(wsState().session.answered, 1);
  App.page.stopWorkshopTimer();
});

test("wrong book: a wrong answer lands in the book and a first-try re-challenge removes it", () => {
  const start = App.page.startWorkshopLevel(1, "包", "normal");
  assert.equal(start.ok, true, JSON.stringify(start));
  const question = wsState().session.current;
  const wrong = question.options.find(
    (option) => option !== workshopCharById(question.char).radicalMeaning,
  );
  const missed = App.page.submitWorkshopAnswer(wrong);
  assert.equal(missed.ok, true);
  assert.equal(missed.correct, false);
  assert.equal(wsState().wrongBookCount, 1);
  assert.equal(document.getElementById("workshop-modal").hidden, false);
  clickModalButton(TEXT.P4.BTN_RETRY);
  let result = answerCurrentCorrectly();
  while (!wsState().session.finished) {
    if (!result.finished) {
      clickModalButton(TEXT.P4.BTN_NEXT_QUESTION);
    }
    result = answerCurrentCorrectly();
  }
  assert.equal(wsState().wrongBookCount, 1);

  document.getElementById("workshop-nav-wrongbook").dispatch("click");
  assert.match(viewText(), /错题本/);
  clickViewButton(TEXT.PB.BTN_RETRY_ITEM);
  const rechallenge = answerCurrentCorrectly();
  assert.equal(rechallenge.finished, true);
  assert.equal(rechallenge.removedFromWrongBook, true);
  assert.equal(wsState().wrongBookCount, 0);
  App.page.stopWorkshopTimer();
});
