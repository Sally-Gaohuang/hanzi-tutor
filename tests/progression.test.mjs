// Regression tests (21 Dec 2026):
// 1. index.html and site-actions.js must reference script.js by the EXACT
//    same URL (including ?v=). Different URLs execute script.js twice, so
//    every toggle handler fires twice per click （怎么玩/更多功能/声音开关
//    appear dead) and progression handlers fight each other (stuck at 包）.
// 2. Passing 包 easy unlocks 青， and existing charCards survive (migration).
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import { WorkshopGame } from "../workshop.js";

test("script.js is referenced by one identical URL everywhere", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const actions = await readFile(
    new URL("../site-actions.js", import.meta.url),
    "utf8",
  );
  const pageSrc = html.match(/src="(script\.js[^"]*)"/)?.[1];
  const importSrc = actions.match(/from "\.\/(script\.js[^"]*)"/)?.[1];
  assert.ok(pageSrc, "index.html loads script.js");
  assert.equal(
    importSrc,
    pageSrc,
    `site-actions imports ${importSrc} but page loads ${pageSrc}: ` +
      "script.js would execute twice",
  );
});

// 3. EVERY module reference must carry the same ?v= version. Browsers cache
//    ES modules by URL: versioning only index.html left runtime/*.js cached,
//    so Sally's Chrome kept the old otari.ai host after the api.otari.ai fix.
test("all module references carry one identical ?v= version", async () => {
  const root = new URL("../", import.meta.url);
  const versions = new Map();
  const refRe =
    /(?:from\s*|import\s*\(\s*|import\s+|src="|href=")["']?(\.{0,2}\/?[A-Za-z0-9_./-]+\.(?:js|mjs|css))(\?v=([A-Za-z0-9]+))?["']/g;
  async function walk(dirUrl, rel) {
    for (const entry of await readdir(dirUrl, { withFileTypes: true })) {
      // tools/ is Node-only build scripts, never loaded by the browser.
      if (entry.name === "tests" || entry.name === "generated" || entry.name === "tools") continue;
      const childRel = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        await walk(new URL(`${entry.name}/`, dirUrl), childRel);
      } else if (/\.(js|mjs|html)$/.test(entry.name)) {
        const text = await readFile(new URL(entry.name, dirUrl), "utf8");
        for (const m of text.matchAll(refRe)) {
          assert.ok(
            m[3],
            `${childRel} references ${m[1]} without ?v= (browser may cache it)`,
          );
          if (!versions.has(m[3])) versions.set(m[3], childRel);
        }
      }
    }
  }
  await walk(root, "");
  assert.equal(
    versions.size,
    1,
    `mixed module versions: ${[...versions].map(([v, f]) => `${v} (${f})`).join(", ")}`,
  );
});

test("passing 包 easy unlocks 青 and keeps existing char cards", () => {
  const cards = Array.from({ length: 26 }, (_, i) => `字${i}`);
  const map = new Map([["pzmm_charCards", JSON.stringify(cards)]]);
  const storage = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
  let s = 42;
  const rng = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const game = new WorkshopGame({ storage, rng });
  assert.equal(game.familyUnlocked(1, "青"), false);
  assert.equal(game.startLevel(1, "包", "easy").ok, true);
  let result;
  for (let i = 0; i < 5; i++) {
    const q = game.session.questions[game.session.index];
    result = game.answer(q.options[q.correctIndex]);
  }
  assert.equal(result.passed, true);
  assert.equal(game.familyUnlocked(1, "青"), true);
  assert.equal(game.levelUnlocked(1, "青", "easy"), true);
  const saved = JSON.parse(map.get("pzmm_charCards"));
  for (const card of cards) assert.ok(saved.includes(card), `lost ${card}`);
});
