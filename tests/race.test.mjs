// Checks for the radical-race game: the decomposition table, the tray safety
// rule, the game flow in race.js, the three agent actions, and the page's own
// race buttons. Run: node --test "hanzi-tutor-site/tests/*.test.mjs"
// These tests use the real page code with the stub document, and a scripted
// model for the agent actions. They do not call an LLM provider.
//
// The page's race timer is a setInterval. Every test that starts a race either
// finishes it (which stops the timer) or calls App.page.stopRaceTimer() in the
// after() hook below, so the test process can exit.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test, { after } from "node:test";
import { ActionRegistry } from "../runtime/actions.js";
import { AgentNetwork } from "../runtime/kernel.js";
import { buildToolTable, dispatchToolCall, runAgent } from "../runtime/runner.js";
import { TraceBus } from "../runtime/trace.js";
import { StubDocument } from "./stub_document.mjs";
import { StubElement } from "./stub_element.mjs";
import { StubOption } from "./stub_option.mjs";
import { ScriptedModel } from "./scripted_model.mjs";
import { RACE_COMPONENTS, EXCLUDED_SINGLE_COMPONENT, componentsFor, raceIds, allRaceComponents } from "../race-components.js";
import { RaceGame, RACE_ROUNDS, ROUND_SECONDS, buildTray, isTraySafe } from "../race.js";
import { CHARACTER_BANK, characterById } from "../bank.js";

const NETWORK_NAME = "hanzi_laoshi";
const BASE = "http://localhost:8080";

// Page scripts touch the DOM when they load, so give them a stand-in first.
globalThis.document = StubDocument.fromHtml(await readFile(new URL("../index.html", import.meta.url), "utf8"), `${BASE}/`);
globalThis.Option = StubOption;
const { registerActions } = await import("../site-actions.js");
const { App } = await import("../script.js");

after(() => {
  App.page.stopRaceTimer();
});

/**
 * A deterministic clock and random source for the logic tests.
 */
function fakeClock(startMs = 1_000_000) {
  let now = startMs;
  return {
    now: () => now,
    advance: (ms) => { now += ms; },
  };
}

function fakeRng(seed = 42) {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

/**
 * Count the occurrences of each item in a list.
 */
function countsOf(list) {
  const counts = new Map();
  for (const item of list) {
    counts.set(item, (counts.get(item) || 0) + 1);
  }
  return counts;
}

test("decomposition table: 22 race characters, all in the bank, no two share a component set", () => {
  // The brief said 21; the bank minus the 9 single-component characters is 22.
  assert.equal(RACE_COMPONENTS.length, 22);
  assert.equal(raceIds().length, 22);
  for (const entry of RACE_COMPONENTS) {
    assert.ok(characterById(entry.id), `${entry.id} is not in the 31-character bank.`);
    assert.ok(entry.components.length >= 2, `${entry.id} has fewer than 2 components.`);
    for (const component of entry.components) {
      // One grapheme each: a surrogate pair (𠂇) counts as length 2 in JS.
      assert.ok(component.length >= 1 && component.length <= 2, `${entry.id} has a bad component ${component}.`);
    }
    assert.ok(!EXCLUDED_SINGLE_COMPONENT.includes(entry.id), `${entry.id} is listed as excluded.`);
  }
  // No two characters share the same component multiset, so a tray can only
  // ever complete its own target.
  const seen = new Map();
  for (const entry of RACE_COMPONENTS) {
    const key = [...countsOf(entry.components)].sort().map(([c, n]) => `${c}x${n}`).join(",");
    assert.ok(!seen.has(key), `${entry.id} shares its components with ${seen.get(key)}.`);
    seen.set(key, entry.id);
  }
  // Every excluded character is in the bank and has no table entry.
  assert.equal(EXCLUDED_SINGLE_COMPONENT.length, 9);
  for (const id of EXCLUDED_SINGLE_COMPONENT) {
    assert.ok(characterById(id), `${id} is not in the bank.`);
    assert.equal(componentsFor(id), null);
  }
  // The flagged splits are marked for Sally's review.
  const flagged = RACE_COMPONENTS.filter((entry) => entry.review);
  assert.deepEqual(flagged.map((entry) => entry.id).sort(), ["乐", "友", "学", "平", "生"]);
});

test("tray safety: 200 random trays, no other character can be completed", () => {
  for (let seed = 1; seed <= 200; seed++) {
    const rng = fakeRng(seed);
    for (const targetId of raceIds()) {
      const tray = buildTray(targetId, rng);
      const target = componentsFor(targetId);
      // The tray holds the true components plus 2–3 distractors.
      assert.ok(tray.length >= target.length + 2 && tray.length <= target.length + 3, `${targetId} tray has ${tray.length} tiles for ${target.length} components.`);
      assert.ok(isTraySafe(tray, targetId), `${targetId} tray ${tray.join("")} can complete another character.`);
      // The target's own components are all on the tray, duplicates kept.
      const trayCounts = countsOf(tray);
      for (const [component, count] of countsOf(target)) {
        assert.ok((trayCounts.get(component) || 0) >= count, `${targetId} tray is missing ${component}.`);
      }
    }
  }
  // 朋 needs two 月 tiles on the tray.
  const pengTray = buildTray("朋", fakeRng(7));
  assert.equal(countsOf(pengTray).get("月"), 2);
  // A tray that would complete another character is refused: 女 + 子 on a
  // 明 tray would let the player build 好.
  assert.equal(isTraySafe(["日", "月", "女", "子"], "明"), false);
  assert.equal(isTraySafe(["日", "月", "立", "木"], "明"), true);
});

test("race flow: correct and wrong rounds, timeout, finish and share text", () => {
  const clock = fakeClock();
  const game = new RaceGame({ now: clock.now, rng: fakeRng(11) });
  const started = game.start();
  assert.equal(started.ok, true);
  assert.equal(started.race.active, true);
  assert.equal(started.race.total, RACE_ROUNDS);
  // The public round view never shows the glyph.
  const round1 = started.race.current;
  assert.equal(round1.round, 1);
  assert.equal("char" in round1, false, "The round view leaks the target character.");
  assert.ok(round1.tray.length >= round1.componentCount + 2);
  assert.equal(round1.timeLimitSeconds, ROUND_SECONDS);

  // Round 1: answer correctly after 5 seconds — 100 + 25 x 2 = 150 points.
  const target1 = game.race.rounds[0].charId;
  clock.advance(5000);
  const right = game.submit(componentsFor(target1));
  assert.equal(right.ok, true);
  assert.equal(right.correct, true);
  assert.equal(right.points, 150);
  assert.equal(right.revealed.char, target1);
  assert.equal(right.nextRound.round, 2);

  // Round 2: answer in the wrong order — 0 points, the right order shown.
  const target2 = game.race.rounds[1].charId;
  const wrong = game.submit([...componentsFor(target2)].reverse());
  assert.equal(wrong.ok, true);
  assert.equal(wrong.correct, false);
  assert.equal(wrong.points, 0);
  assert.deepEqual(wrong.correctOrder, componentsFor(target2));

  // Round 3: let the time run out — 0 points, timed out.
  const expired = game.expire();
  assert.equal(expired.ok, true);
  assert.equal(expired.correct, false);
  assert.equal(expired.timedOut, true);
  assert.equal(expired.points, 0);

  // Round 4: a wrong component count is refused and changes nothing.
  const before = game.publicRace();
  const refused = game.submit(["日"]);
  assert.equal(refused.ok, false);
  assert.match(refused.reason, /needs \d+ components/);
  assert.deepEqual(game.publicRace(), before);

  // Round 4 then 5: answer both correctly at once, quickly.
  for (let i = 0; i < 2; i++) {
    const target = game.race.rounds[game.race.index].charId;
    const result = game.submit(componentsFor(target));
    assert.equal(result.ok, true);
    assert.equal(result.correct, true);
  }
  const view = game.publicRace();
  assert.equal(view.finished, true);
  assert.equal(view.answered, 5);
  assert.equal(view.correct, 3);
  assert.equal(view.score, 150 + 160 + 160);
  // The share text follows the agreed format.
  const share = game.shareText();
  assert.match(share, /^拼字竞速：5题对3题，用时\d+分\d+秒！你也来试试：https:\/\/sally-gaohuang\.github\.io\/hanzi-tutor\/$/);
  // After the race ends, answering is refused again.
  const late = game.submit(["日", "月"]);
  assert.equal(late.ok, false);
  assert.match(late.reason, /no race in progress/);
});

test("race score: no race yet, then the running score", () => {
  const game = new RaceGame({ now: fakeClock().now, rng: fakeRng(3) });
  const idle = game.getScore();
  assert.equal(idle.active, false);
  assert.match(idle.message, /No race in progress/);
  game.start();
  const target = game.race.rounds[0].charId;
  game.submit(componentsFor(target));
  const score = game.getScore();
  assert.equal(score.active, true);
  assert.equal(score.answered, 1);
  assert.equal(score.correct, 1);
  assert.equal(score.finished, false);
});

/**
 * Build the runner context the engine would pass to runAgent, mirroring
 * agentified.test.mjs.
 */
async function loadNetwork() {
  const config = JSON.parse(await readFile(new URL(`../${NETWORK_NAME}.network.json`, import.meta.url), "utf8"));
  const manifest = JSON.parse(await readFile(new URL("../agent-manifest.json", import.meta.url), "utf8"));
  return { config, manifest, network: new AgentNetwork(config, NETWORK_NAME) };
}

async function registry() {
  const reg = new ActionRegistry();
  await registerActions({ register: reg.register.bind(reg, { base: BASE, network: NETWORK_NAME }) });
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

test("agent actions: start_race, submit_assembly and show_race_score run as tools", async () => {
  const loaded = await loadNetwork();
  const reg = await registry();
  const ctx = context(loaded, reg, new ScriptedModel([]));
  const startEntry = await tool(loaded, ctx, "start_race");
  const submitEntry = await tool(loaded, ctx, "submit_assembly");
  const scoreEntry = await tool(loaded, ctx, "show_race_score");
  assert.ok(startEntry, "website_start_race is not offered to the front agent.");
  assert.ok(submitEntry, "website_submit_assembly is not offered to the front agent.");
  assert.ok(scoreEntry, "website_show_race_score is not offered to the front agent.");

  const started = await dispatchToolCall(ctx, startEntry, {}, null, []);
  assert.equal(started.status, "succeeded");
  assert.equal(started.result.ok, true);
  assert.equal(started.result.race.active, true);
  assert.equal(started.result.race.total, 5);
  const round = started.result.race.current;
  assert.ok(round.pinyin && round.meaning_en);
  assert.ok(round.tray.length >= round.componentCount + 2);
  assert.equal("char" in round, false, "start_race leaks the target character.");

  // A wrong-length assembly is refused and changes nothing.
  const refused = await dispatchToolCall(ctx, submitEntry, { components: ["日"] }, null, []);
  assert.equal(refused.status, "succeeded");
  assert.equal(refused.result.ok, false);
  assert.match(refused.result.reason, /needs \d+ components/);

  // Answer the round correctly through the tool: the state never names the
  // target, so find it from the clue — the one race character whose pinyin
  // and meaning match.
  const state = App.page.getState();
  const clue = state.race.current;
  const candidates = raceIds().filter((id) => {
    const entry = characterById(id);
    return entry.pinyin === clue.pinyin && entry.meaning_en === clue.meaning_en;
  });
  assert.equal(candidates.length, 1, "The clue must name exactly one race character.");
  const answer = await dispatchToolCall(ctx, submitEntry, { components: componentsFor(candidates[0]) }, null, []);
  assert.equal(answer.status, "succeeded");
  assert.equal(answer.result.ok, true);
  assert.equal(answer.result.correct, true);
  assert.ok(answer.result.points >= 100);
  assert.equal(answer.result.revealed.char, candidates[0]);

  const score = await dispatchToolCall(ctx, scoreEntry, {}, null, []);
  assert.equal(score.status, "succeeded");
  assert.equal(score.result.ok, true);
  assert.equal(score.result.answered, 1);
  assert.equal(score.result.correct, 1);
  App.page.stopRaceTimer();
});

test("agent front: the race tools fit the model-call budget", async (t) => {
  const loaded = await loadNetwork();
  const reg = await registry();
  const model = new ScriptedModel([
    { tool: "website_start_race", arguments: {} },
    { text: "Race started." },
  ]);
  const ctx = context(loaded, reg, model);
  const result = await runAgent(ctx, ctx.frontMan, "Play the radical race game.", null, []);
  assert.ok(model.toolNames(0).includes("website_start_race"));
  assert.equal(model.toolResults(1)[0].status, "succeeded");
  assert.match(result.text, /Race started/);
  const sent = model.calls[0];
  const prompt = sent.messages[0].content.length;
  const tools = JSON.stringify(sent.tools).length;
  t.diagnostic(`Each model call sends ${prompt} characters of system prompt and ${tools} of tool definitions.`);
  assert.ok(prompt + tools <= 16000, `Each model call sends ${prompt + tools} characters, more than 16000.`);
  App.page.stopRaceTimer();
});

test("page buttons: start a race, tap the tiles in order, see the reveal", async () => {
  const reg = await registry();
  // race-start replaces any race in progress, so this test needs no setup.
  document.getElementById("race-start").dispatch("click");
  const state = App.page.getState();
  assert.equal(state.race.active, true);
  assert.equal(state.race.current.round, 1);
  assert.match(document.getElementById("race-status").textContent, /Round 1 of 5/);
  const tray = document.getElementById("race-tray");
  const tiles = tray.querySelectorAll("button");
  assert.ok(tiles.length >= state.race.current.componentCount + 2);
  // Tap the tiles in the right order, found from the tray's own buttons.
  const clue = state.race.current;
  const candidates = raceIds().filter((id) => {
    const entry = characterById(id);
    return entry.pinyin === clue.pinyin && entry.meaning_en === clue.meaning_en;
  });
  assert.equal(candidates.length, 1);
  // The clue never shows the glyph: the glyph is the answer.
  assert.ok(!document.getElementById("race-clue").textContent.includes(candidates[0]));
  const order = componentsFor(candidates[0]);
  const used = new Set();
  for (const component of order) {
    const tile = tiles.find((button) => button.textContent === component && !used.has(button));
    assert.ok(tile, `The tray has no tile for ${component}.`);
    used.add(tile);
    tile.dispatch("click");
  }
  // The last tap auto-checks: the reveal shows the character and the points.
  assert.equal(document.getElementById("race-reveal-char").textContent, candidates[0]);
  assert.match(document.getElementById("race-reveal-result").textContent, /Correct!/);
  assert.equal(App.page.getState().race.answered, 1);
  assert.equal(App.page.getState().race.correct, 1);
  // The next-round button moves to round 2 with a fresh tray.
  document.getElementById("race-next").dispatch("click");
  const next = App.page.getState();
  assert.equal(next.race.current.round, 2);
  assert.equal(document.getElementById("race-reveal").hidden, true);
  App.page.stopRaceTimer();
});

test("page state: the race view and the Possible Hanzi funnel link are present", async () => {
  const state = App.page.getState();
  assert.equal(state.pageFacts.possibleHanziUrl, "https://www.possiblehanzi.com");
  assert.ok(state.pageFacts.offers.includes("radical-race game"));
  assert.ok(state.pageFacts.raceNote.includes("Draft decompositions"));
  const page = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.ok(page.includes("https://www.possiblehanzi.com"), "index.html has no Possible Hanzi funnel link.");
  assert.ok(page.includes("想系统学汉字？看看"), "index.html has no funnel line.");
  assert.ok(page.includes("DRAFT — decompositions need Sally's review") || page.includes("Draft decompositions"), "The race section does not label the splits as a draft.");
});
