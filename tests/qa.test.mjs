// 汉字问答 prebuilt bank: counts, search, no-login wording.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { QA_BANK, QA_CATEGORIES, searchQa } from "../qa-data.js";

test("qa bank: 80-120 entries across all categories", () => {
  assert.ok(QA_BANK.length >= 80 && QA_BANK.length <= 120, QA_BANK.length);
  for (const cat of QA_CATEGORIES.slice(1)) {
    assert.ok(QA_BANK.some((e) => e.category === cat), cat);
  }
  for (const e of QA_BANK) {
    assert.ok(e.question && e.answer && e.keywords.length, JSON.stringify(e));
  }
});

test("qa search: keyword, pinyin, category", () => {
  assert.ok(searchQa("包").some((e) => e.question.includes("跑")));
  assert.ok(searchQa("bao").length > 0);
  assert.ok(searchQa("画蛇添足", "成语").length === 1);
  assert.equal(searchQa("画蛇添足", "偏旁意思").length, 0);
  assert.equal(searchQa("", "全部").length, QA_BANK.length);
});

test("qa panel: no login or technical wording student-facing", async () => {
  const page = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const section = /<section id="assistant"[\s\S]*?<\/section>/.exec(page)[0];
  assert.match(section, /汉字问答/);
  assert.match(section, /data-agent-check="input"/);
  for (const banned of ["AI 助教", "Otari", "OpenRouter", "API", "钥匙", "Google 账号登录"]) {
    assert.ok(!section.includes(banned), banned);
  }
  assert.ok(!page.includes('src="site.js'), "runtime mount no longer loaded");
});
