// Regression tests (21 Dec 2026): Otari sign-in must use the api.otari.ai
// host (otari.ai answers wrong_host), and quiz answers must show a visible
// 答对了/答错了 banner, not just move the counter.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test, { after } from "node:test";
import { StubDocument } from "./stub_document.mjs";
import { StubOption } from "./stub_option.mjs";
import { OtariConnect } from "../runtime/otari-connect.js";

test("Otari authorize/token/issuer all use api.otari.ai", () => {
  assert.equal(
    OtariConnect.AUTHORIZE_URL,
    "https://api.otari.ai/api/v1/oauth/apps/authorize",
  );
  assert.equal(
    OtariConnect.TOKEN_URL,
    "https://api.otari.ai/api/v1/oauth/apps/token",
  );
  assert.equal(OtariConnect.ISSUER, "https://api.otari.ai");
});

globalThis.document = StubDocument.fromHtml(
  await readFile(new URL("../index.html", import.meta.url), "utf8"),
  "http://localhost:8080/",
);
globalThis.Option = StubOption;
const { App } = await import("../script.js?v=20261221h");

after(() => {
  App.page.stopRaceTimer();
  App.page.stopWorkshopTimer();
});

test("quiz shows 答对了/答错了 banner with the correct answer", () => {
  App.page.startQuiz();
  const feedback = document.getElementById("quiz-feedback");
  assert.equal(feedback.hidden, true);

  // Answer Q1 wrong on purpose via a letter, learn the correct answer
  // from the receipt, then check the banner names it.
  const first = App.page.submitAnswer("A");
  assert.equal(first.ok, true);
  if (first.correct) {
    assert.equal(feedback.textContent, "答对了！");
    assert.match(feedback.className, /is-correct/);
  } else {
    assert.equal(
      feedback.textContent,
      `答错了，正确答案是 ${first.correctAnswer}。`,
    );
    assert.match(feedback.className, /is-wrong/);
  }
  assert.equal(feedback.hidden, false);

  // Banner stays visible alongside the next question until answered.
  const second = App.page.submitAnswer("B");
  assert.equal(second.ok, true);
  assert.equal(feedback.hidden, false);
  assert.match(feedback.textContent, /答对了|答错了/);
});
