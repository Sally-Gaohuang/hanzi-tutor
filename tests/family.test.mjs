// Checks for the radical-race family mode: the family data, the tray safety
// rule against the union of race and family characters, the family game flow
// in race.js, the start_family_race agent action, and the page's own family
// buttons. Run: node --test "hanzi-tutor-site/tests/*.test.mjs"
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
import { FAMILIES, familyById, familyIds, familyMember, familyMemberIds, allFamilyMembers } from "../family-components.js";
import { RACE_COMPONENTS, componentsFor, raceIds } from "../race-components.js";
import { RaceGame, RACE_ROUNDS, ROUND_SECONDS, buildTray, isTraySafe, familyPool } from "../race.js";
import { characterById } from "../bank.js";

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

test("family data: 2 families of 6, all new content, 骂 takes two 口", () => {
  assert.equal(FAMILIES.length, 2);
  assert.deepEqual(familyIds(), ["包", "马"]);
  const all = allFamilyMembers();
  assert.equal(all.length, 12);
  for (const family of FAMILIES) {
    assert.equal(family.members.length, 6);
    assert.equal(family.phonetic, family.id);
    assert.ok(family.label.endsWith("字家族"));
    // Every member includes the family phonetic (not always last: 刨
    // assembles 包 + 刂, phonetic on the left).
    for (const member of family.members) {
      assert.ok(member.components.includes(family.phonetic), `${member.id} does not include ${family.phonetic}.`);
      assert.ok(member.components.length >= 2, `${member.id} has fewer than 2 components.`);
      assert.ok(member.pinyin && member.meaning_en, `${member.id} has no clue.`);
      // One grapheme each.
      for (const component of member.components) {
        assert.ok(component.length === 1, `${member.id} has a bad component ${component}.`);
      }
      // New content: no family member is in the 31-character bank.
      assert.equal(characterById(member.id), null, `${member.id} is already in the bank.`);
      // The clue (pinyin + English meaning) names exactly one member.
      const matches = family.members.filter(
        (other) => other.pinyin === member.pinyin && other.meaning_en === member.meaning_en,
      );
      assert.equal(matches.length, 1, `${member.id} shares its clue with another member.`);
    }
    // No two members share the same component multiset.
    const seen = new Map();
    for (const member of family.members) {
      const key = [...countsOf(member.components)].sort().map(([c, n]) => `${c}x${n}`).join(",");
      assert.ok(!seen.has(key), `${member.id} shares its components with ${seen.get(key)}.`);
      seen.set(key, member.id);
    }
  }
  // 骂 takes two 口 tiles.
  assert.deepEqual(familyMember("马", "骂").components, ["口", "口", "马"]);
  // Assembly order is visual (left-to-right / top-to-bottom), audited for
  // every member: 刨 is the one phonetic-first character (包 left, 刂 right).
  const expectedOrder = {
    "炮": ["火", "包"], "跑": ["足", "包"], "抱": ["扌", "包"],
    "泡": ["氵", "包"], "刨": ["包", "刂"], "袍": ["衤", "包"],
    "吗": ["口", "马"], "妈": ["女", "马"], "骂": ["口", "口", "马"],
    "码": ["石", "马"], "蚂": ["虫", "马"], "玛": ["王", "马"],
  };
  for (const member of all) {
    assert.deepEqual(member.components, expectedOrder[member.id], `${member.id} assembly order is wrong.`);
  }
  assert.deepEqual(familyMemberIds("马"), ["吗", "妈", "骂", "码", "蚂", "玛"]);
  assert.deepEqual(familyMemberIds("包"), ["炮", "跑", "抱", "泡", "刨", "袍"]);
  assert.equal(familyById("水"), null);
  assert.equal(familyMember("包", "吗"), null);
});

test("family tray safety: 200 random trays, no same-count character can be completed", () => {
  // A family tray must complete nothing but its own target that could be
  // submitted instead of it: only a character with the same number of parts
  // can be submitted, because the game checks only at the target's part
  // count. So 吗 (2 parts) may sit inside a 骂 tray (3 parts) — it can never
  // be submitted — but 想 (3 parts) may not.
  const allEntries = [
    ...RACE_COMPONENTS,
    ...allFamilyMembers().map((member) => ({ id: member.id, components: member.components })),
  ];
  function unionSafe(tray, targetId, targetLength) {
    for (const entry of allEntries) {
      if (entry.id === targetId) {
        continue;
      }
      if (entry.components.length !== targetLength) {
        continue;
      }
      const trayCounts = countsOf(tray);
      let completes = true;
      for (const [component, count] of countsOf(entry.components)) {
        if ((trayCounts.get(component) || 0) < count) {
          completes = false;
          break;
        }
      }
      if (completes) {
        return false;
      }
    }
    return true;
  }
  for (let seed = 1; seed <= 200; seed++) {
    const rng = fakeRng(seed);
    for (const familyId of familyIds()) {
      const pool = familyPool(familyId);
      for (const targetId of familyMemberIds(familyId)) {
        const tray = buildTray(targetId, rng, pool);
        const target = familyMember(familyId, targetId).components;
        // The tray holds the true components plus 2–3 distractors.
        assert.ok(tray.length >= target.length + 2 && tray.length <= target.length + 3, `${targetId} tray has ${tray.length} tiles for ${target.length} components.`);
        assert.ok(isTraySafe(tray, targetId, pool), `${targetId} tray ${tray.join("")} can complete another character.`);
        assert.ok(unionSafe(tray, targetId, target.length), `${targetId} tray ${tray.join("")} completes another character in the union check.`);
        // The target's own components are all on the tray, duplicates kept.
        const trayCounts = countsOf(tray);
        for (const [component, count] of countsOf(target)) {
          assert.ok((trayCounts.get(component) || 0) >= count, `${targetId} tray is missing ${component}.`);
        }
      }
    }
  }
  // 骂 needs two 口 tiles on the tray.
  const maTray = buildTray("骂", fakeRng(7), familyPool("马"));
  assert.equal(countsOf(maTray).get("口"), 2);
  // A tray that would complete another character is refused: 火 + 包 + 足
  // would let the player build 跑 while the target is 炮.
  const baoPool = familyPool("包");
  assert.equal(isTraySafe(["火", "包", "足"], "炮", baoPool), false);
  assert.equal(isTraySafe(["火", "包", "日", "木"], "炮", baoPool), true);
  // A race character must not be completable either: 日 + 月 on a 炮 tray
  // would complete 明.
  assert.equal(isTraySafe(["火", "包", "日", "月"], "炮", baoPool), false);
  // 骂 always holds 口 and 马, which complete 吗 — but 吗 has 2 parts and 骂
  // has 3, so it can never be submitted: the tray is safe. A 3-part race
  // character on the same tray is not: 木 + 目 + 心 would complete 想.
  const maPool = familyPool("马");
  assert.equal(isTraySafe(["口", "口", "马"], "骂", maPool), true);
  assert.equal(isTraySafe(["口", "口", "马", "木", "目", "心"], "骂", maPool), false);
});

test("family flow: 5 rounds from one family, finish and family share text", () => {
  const clock = fakeClock();
  const game = new RaceGame({ now: clock.now, rng: fakeRng(11) });
  const started = game.startFamily("包");
  assert.equal(started.ok, true);
  assert.equal(started.race.active, true);
  assert.equal(started.race.total, RACE_ROUNDS);
  assert.deepEqual(started.race.family, { id: "包", label: "包字家族" });
  // All 5 rounds come from the 包 family, no repeats.
  const picked = game.race.rounds.map((round) => round.charId);
  assert.equal(new Set(picked).size, 5);
  for (const id of picked) {
    assert.ok(familyMemberIds("包").includes(id), `${id} is not in the 包 family.`);
  }
  // The public round view never shows the glyph, and names the family.
  const round1 = started.race.current;
  assert.equal(round1.round, 1);
  assert.equal("char" in round1, false, "The round view leaks the target character.");
  assert.deepEqual(round1.family, { id: "包", label: "包字家族" });
  assert.ok(round1.tray.length >= round1.componentCount + 2);
  assert.equal(round1.timeLimitSeconds, ROUND_SECONDS);

  // Round 1: answer correctly after 5 seconds — 100 + 25 x 2 = 150 points.
  const target1 = game.race.rounds[0].charId;
  clock.advance(5000);
  const right = game.submit(familyMember("包", target1).components);
  assert.equal(right.ok, true);
  assert.equal(right.correct, true);
  assert.equal(right.points, 150);
  assert.equal(right.revealed.char, target1);
  // The reveal shows the English meaning only for family members.
  assert.equal(right.revealed.meaning_cn, null);
  assert.equal(right.nextRound.round, 2);

  // Round 2: answer in the wrong order — 0 points, the right order shown.
  const target2 = game.race.rounds[1].charId;
  const wrong = game.submit([...familyMember("包", target2).components].reverse());
  assert.equal(wrong.ok, true);
  assert.equal(wrong.correct, false);
  assert.equal(wrong.points, 0);
  assert.deepEqual(wrong.correctOrder, familyMember("包", target2).components);

  // Round 3: let the time run out — 0 points, timed out.
  const expired = game.expire();
  assert.equal(expired.ok, true);
  assert.equal(expired.correct, false);
  assert.equal(expired.timedOut, true);

  // Rounds 4 and 5: answer both correctly, quickly.
  for (let i = 0; i < 2; i++) {
    const target = game.race.rounds[game.race.index].charId;
    const result = game.submit(familyMember("包", target).components);
    assert.equal(result.ok, true);
    assert.equal(result.correct, true);
  }
  const view = game.publicRace();
  assert.equal(view.finished, true);
  assert.equal(view.answered, 5);
  assert.equal(view.correct, 3);
  assert.equal(view.score, 150 + 160 + 160);
  assert.deepEqual(view.family, { id: "包", label: "包字家族" });
  // The share text names the family.
  const share = game.shareText();
  assert.match(share, /^拼字竞速·包字家族：5题对3题，用时\d+分\d+秒！你也来试试：https:\/\/sally-gaohuang\.github\.io\/hanzi-tutor\/$/);
  // After the race ends, answering is refused again.
  const late = game.submit(["火", "包"]);
  assert.equal(late.ok, false);
  assert.match(late.reason, /no race in progress/);
});

test("family start: unknown family refused, 马 family works, mixed race still works", () => {
  const game = new RaceGame({ now: fakeClock().now, rng: fakeRng(5) });
  const bad = game.startFamily("水");
  assert.equal(bad.ok, false);
  assert.match(bad.reason, /no family/);
  assert.equal(bad.field, "family");
  assert.equal(game.publicRace().active, false);

  const ma = game.startFamily("马");
  assert.equal(ma.ok, true);
  assert.deepEqual(ma.race.family, { id: "马", label: "马字家族" });
  const picked = game.race.rounds.map((round) => round.charId);
  assert.equal(new Set(picked).size, 5);
  for (const id of picked) {
    assert.ok(familyMemberIds("马").includes(id));
  }

  // A mixed race after a family race replaces it entirely.
  const mixed = game.start();
  assert.equal(mixed.ok, true);
  assert.equal(mixed.race.family, null);
  for (const id of game.race.rounds.map((round) => round.charId)) {
    assert.ok(raceIds().includes(id));
  }
  // The mixed pool is the default for the tray helpers.
  assert.equal(isTraySafe(["日", "月", "女", "子"], "明"), false);
  assert.equal(isTraySafe(["日", "月", "立", "木"], "明"), true);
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

test("agent action: start_family_race runs as a tool, submit and score follow it", async () => {
  const loaded = await loadNetwork();
  const reg = await registry();
  const ctx = context(loaded, reg, new ScriptedModel([]));
  const startEntry = await tool(loaded, ctx, "start_family_race");
  const submitEntry = await tool(loaded, ctx, "submit_assembly");
  const scoreEntry = await tool(loaded, ctx, "show_race_score");
  assert.ok(startEntry, "website_start_family_race is not offered to the front agent.");
  assert.ok(submitEntry, "website_submit_assembly is not offered to the front agent.");
  assert.ok(scoreEntry, "website_show_race_score is not offered to the front agent.");

  // An unknown family never reaches the page: the tool schema rejects it
  // before execute runs.
  await assert.rejects(
    dispatchToolCall(ctx, startEntry, { family: "水" }, null, []),
    /Invalid arguments\.family\./,
  );
  // The page itself refuses it the same way, with {ok: false}.
  const refused = App.page.startFamilyRace("水");
  assert.equal(refused.ok, false);
  assert.match(refused.reason, /no family/);
  assert.equal(refused.field, "family");

  const started = await dispatchToolCall(ctx, startEntry, { family: "马" }, null, []);
  assert.equal(started.status, "succeeded");
  assert.equal(started.result.ok, true);
  assert.equal(started.result.race.active, true);
  assert.equal(started.result.race.total, 5);
  assert.deepEqual(started.result.race.family, { id: "马", label: "马字家族" });
  const round = started.result.race.current;
  assert.ok(round.pinyin && round.meaning_en);
  assert.ok(round.tray.length >= round.componentCount + 2);
  assert.equal("char" in round, false, "start_family_race leaks the target character.");

  // Answer the round correctly through the tool: the state never names the
  // target, so find it from the clue — the one 马 member whose pinyin and
  // meaning match.
  const state = App.page.getState();
  const clue = state.race.current;
  const candidates = familyMemberIds("马").filter((id) => {
    const entry = familyMember("马", id);
    return entry.pinyin === clue.pinyin && entry.meaning_en === clue.meaning_en;
  });
  assert.equal(candidates.length, 1, "The clue must name exactly one family member.");
  const answer = await dispatchToolCall(ctx, submitEntry, { components: familyMember("马", candidates[0]).components }, null, []);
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

test("agent front: the family tool fits the model-call budget", async (t) => {
  const loaded = await loadNetwork();
  const reg = await registry();
  const model = new ScriptedModel([
    { tool: "website_start_family_race", arguments: { family: "包" } },
    { text: "Family race started." },
  ]);
  const ctx = context(loaded, reg, model);
  const result = await runAgent(ctx, ctx.frontMan, "Play the 包 family race.", null, []);
  assert.ok(model.toolNames(0).includes("website_start_family_race"));
  assert.equal(model.toolResults(1)[0].status, "succeeded");
  assert.match(result.text, /Family race started/);
  const sent = model.calls[0];
  const prompt = sent.messages[0].content.length;
  const tools = JSON.stringify(sent.tools).length;
  t.diagnostic(`Each model call sends ${prompt} characters of system prompt and ${tools} of tool definitions.`);
  assert.ok(prompt + tools <= 16000, `Each model call sends ${prompt + tools} characters, more than 16000.`);
  App.page.stopRaceTimer();
});

test("page buttons: a family button starts a family race, tiles reveal the answer", async () => {
  const reg = await registry();
  // The family button replaces any race in progress, so this test needs no setup.
  document.getElementById("race-family-包").dispatch("click");
  const state = App.page.getState();
  assert.equal(state.race.active, true);
  assert.deepEqual(state.race.family, { id: "包", label: "包字家族" });
  assert.equal(state.race.current.round, 1);
  assert.match(document.getElementById("race-status").textContent, /包字家族/);
  const tray = document.getElementById("race-tray");
  const tiles = tray.querySelectorAll("button");
  assert.ok(tiles.length >= state.race.current.componentCount + 2);
  // Tap the tiles in the right order, found from the tray's own buttons.
  const clue = state.race.current;
  const candidates = familyMemberIds("包").filter((id) => {
    const entry = familyMember("包", id);
    return entry.pinyin === clue.pinyin && entry.meaning_en === clue.meaning_en;
  });
  assert.equal(candidates.length, 1);
  // The clue never shows the glyph: the glyph is the answer.
  assert.ok(!document.getElementById("race-clue").textContent.includes(candidates[0]));
  const order = familyMember("包", candidates[0]).components;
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

test("page state: the family picker and the draft family note are present", async () => {
  const state = App.page.getState();
  assert.ok(state.pageFacts.offers.includes("family mode"));
  assert.ok(state.pageFacts.familyNote.includes("Draft family data"));
  const page = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.ok(page.includes('id="race-family-包"'), "index.html has no 包 family button.");
  assert.ok(page.includes('id="race-family-马"'), "index.html has no 马 family button.");
  assert.ok(page.includes("Sally has not verified them yet"), "The family section does not label the 12 new characters as a draft.");
});
