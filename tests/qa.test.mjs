// 汉字问答 2700 bank: counts, quality, search, no-login wording.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { QA_CATEGORIES, QA_FAMILIES, searchQa } from "../qa-data.js";
import { CHAR_META } from "../qa-meta.js";

const bank = JSON.parse(
  await readFile(new URL("../qa-bank.json", import.meta.url), "utf8")).entries;

test("qa bank: 2700 = 27 chars × 100, unique ids, no placeholders", () => {
  assert.equal(bank.length, 2700);
  assert.equal(new Set(bank.map((e) => e.id)).size, 2700);
  for (const m of CHAR_META) {
    assert.equal(bank.filter((e) => e.char === m.char).length, 100, m.char);
  }
  for (const cat of QA_CATEGORIES.slice(1)) {
    assert.equal(bank.filter((e) => e.category === cat).length, 270, cat);
  }
  for (const e of bank) {
    assert.ok(e.question && e.answer && e.keywords.length, e.id);
    assert.ok(!/\{[^}]+\}|undefined|NaN/.test(e.question + e.answer), e.id);
  }
});

test("qa bank: metadata matches verified game pinyin", async () => {
  const { allWorkshopChars } = await import("../workshop-data.js");
  const game = new Map(allWorkshopChars().map((c) => [c.char, c.pinyin]));
  assert.equal(CHAR_META.length, 27);
  for (const m of CHAR_META) assert.equal(m.pinyin, game.get(m.char), m.char);
});

test("qa search: char, pinyin, english, intent, category, family", () => {
  const pao = searchQa(bank, "跑");
  assert.ok(pao.length >= 100 && pao[0].char === "跑" && pao[0].popular);
  assert.ok(searchQa(bank, "pao").some((e) => e.char === "跑"));
  assert.ok(searchQa(bank, "run").some((e) => e.char === "跑"));
  const zuci = searchQa(bank, "跑 组词");
  assert.ok(zuci.length > 0 && zuci[0].char === "跑");
  assert.ok(zuci.some((e) => e.category === "E 组词搭配" && e.char === "跑"));
  assert.ok(searchQa(bank, "笔画").length > 0);
  assert.equal(searchQa(bank, "", "A 拼音读音").length, 270);
  assert.ok(searchQa(bank, "", "全部", "马").every((e) => e.family === "马"));
  assert.equal(searchQa(bank, "").length, 2700);
});

test("qa panel: no login or technical wording student-facing", async () => {
  const page = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const section = /<section id="assistant"[\s\S]*?<\/section>/.exec(page)[0];
  assert.match(section, /汉字问答/);
  assert.match(section, /2700/);
  assert.match(section, /data-agent-check="input"/);
  assert.match(section, /qa-families/);
  assert.match(section, /qa-more/);
  for (const banned of ["AI 助教", "Otari", "OpenRouter", "API", "钥匙", "Google 账号登录"]) {
    assert.ok(!section.includes(banned), banned);
    assert.ok(!bank.some((e) => (e.question + e.answer).includes(banned)), banned);
  }
  assert.ok(QA_FAMILIES.length === 6);
});

test("qa bank: GPT re-audit classes validated over all 2700", () => {
  for (const m of CHAR_META) {
    assert.ok(m.sentences[0].includes(m.words[0].w), `${m.char} sentence0`);
    const w1 = m.words[1] || m.words[0];
    assert.ok(m.sentences[1].includes(w1.w), `${m.char} sentence1`);
    assert.ok(m.radicalStrokes > 0, `${m.char} radicalStrokes`);
    for (const w of m.words) {
      const plain = w.p.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s/g, "");
      assert.ok(plain.includes(m.plain), `${m.char} ${w.w} ${w.p} vs ${m.pinyin}`);
    }
  }
  for (const e of bank) {
    const d = /用「(.+?)」(?:造句|说一句话)。/.exec(e.question) || /把「(.+?)」放进/.exec(e.question);
    if (d) assert.ok(e.answer.includes(d[1]), `${e.id} designated word`);
    assert.ok(!e.answer.includes("各占一半"), e.id);
    if (e.id.endsWith("-H5")) assert.match(e.answer, /有 \d+ 画/, e.id);
    if (["吧", "吗"].includes(e.char)) assert.ok(!/想画面|正好对得上/.test(e.answer), e.id);
    if (e.char === "刨" && /刨子|páozi/.test(e.question + e.answer)) {
      assert.match(e.answer, /bào/, e.id);
    }
  }
  const byId = new Map(bank.map((e) => [e.id, e]));
  assert.match(byId.get("刨-D1").answer, /刨土|挖土/);
  assert.ok(byId.get("炮-F1").answer.includes("大炮"));
  assert.match(byId.get("睛-H5").answer, /目.*5 画/);
  assert.ok(byId.get("妈-F8").answer.includes("姑妈"));
});

test("qa bank: GPT R2 must-fix classes validated bank-wide", () => {
  const byId = new Map(bank.map((e) => [e.id, e]));
  for (const e of bank) {
    assert.ok(!/偏旁定意思|偏旁决定意思|接近就对了|要有谁|中心词|爪字头|管意思|管读音|意思全变|正好对得上/
      .test(e.question + e.answer), `${e.id} absolute phrasing`);
    if (e.id.endsWith("-C3")) {
      assert.match(e.answer, /不同|都相同/, e.id);
      assert.match(e.answer, /记准实际读音/, e.id);
    }
    if (e.id.endsWith("-D8")) {
      const m = CHAR_META.find((x) => x.char === e.char);
      if (!m.particle) assert.ok(e.answer.includes(m.sense.slice(0, 6)), `${e.id} word-context sense`);
    }
    if (e.id.endsWith("-G4")) {
      const m = CHAR_META.find((x) => x.char === e.char);
      if (m.g4) assert.ok(e.answer.includes(m.words[0].w), `${e.id} polyphonic tied to word`);
    }
    if (["吧", "吗"].includes(e.char) && e.category.startsWith("E")) {
      assert.ok(!/组什么|组一个词|放在词的/.test(e.question), `${e.id} particle template`);
    }
  }
  // F7 prompts vary by example type, not one uniform template
  const f7 = bank.filter((e) => e.id.endsWith("-F7"));
  assert.ok(new Set(f7.map((e) => e.question.replace(/「.+?」/g, "X"))).size >= 4, "F7 variety");
  assert.match(byId.get("泡-D8").answer, /blister/);
  assert.ok(!/bubble/.test(byId.get("泡-D8").answer), "泡-D8 no spliced bubble sense (R3)");
  assert.match(byId.get("耙-G4").answer, /耙子.*pá|pá.*耙子/);
  assert.match(byId.get("吗-E5").answer, /句尾/);
  assert.match(byId.get("吧-E6").answer, /句尾/);
  assert.equal(CHAR_META.find((m) => m.char === "爬").radicalName, "爪");
  for (const id of ["爬-B9", "爬-G10", "爬-H2"]) assert.ok(!byId.get(id).answer.includes("爪字头"), id);
  assert.match(byId.get("饶-D10").answer, /不相等|不能把偏旁/);
  assert.match(byId.get("码-D10").answer, /不相等|号码/);
  // R3 final must-fix + template sweeps
  assert.match(byId.get("泡-F7").answer, /我手上的水泡很小/);
  assert.match(byId.get("码-F7").answer, /码头边的船很大/);
  assert.ok(!/手脚着地/.test(byId.get("爬-F4").answer), "爬-F4 no crawl sense");
  assert.match(byId.get("爬-F4").answer, /登山/);
  for (const e of bank) {
    assert.ok(!/原是|石砌|古代|古时|古人|最初/.test(e.answer), `${e.id} unverified etymology`);
    if (e.id.endsWith("-F4")) assert.ok(!/另一个意思|要看上下文分开记/.test(e.answer), `${e.id} F4 spliced senses`);
    if (e.id.endsWith("-F7") && /描写句/.test(e.question)) assert.match(e.answer, /怎么样/, e.id);
  }
});


test("qa exact-char all-100 filter is exactly 100 (请 is not 183)", async () => {
  const exact = searchQa(bank, "请").filter((e) => e.char === "请");
  assert.equal(exact.length, 100);
  const ui = await readFile(new URL("../qa.js", import.meta.url), "utf8");
  assert.match(ui, /results\.filter\(\(e\) => e\.char === keyword\)/);
});
