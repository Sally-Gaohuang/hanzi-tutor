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
