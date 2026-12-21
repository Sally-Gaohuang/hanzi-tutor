// GPT repair assignment "Hanzi Tutor AI 助教稳定性修复" (21 Dec 2026):
// status must not claim ready from a saved login alone, errors must be
// distinguished in plain Chinese, a re-login path must always exist,
// temporary network failures retry (chat only, never game actions), and
// 10 consecutive Q&A must work against a stub provider.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { AssistantMount } from "../site.js";
import { LlmClient, isRetryableFailure } from "../runtime/llm.js";

const FORBIDDEN = /API key|Otari|OpenRouter|钥匙|LLM|HTTP \d/i;

test("errors are distinguished, plain, and actionable", () => {
  const cases = [
    ['LLM HTTP 401: {"detail":"Invalid API key"}', "auth"],
    ["LLM HTTP 429: rate limit exceeded", "quota"],
    ['LLM HTTP 402: {"error":{"code":"insufficient_funds"}}', "balance"],
    ["TypeError: Failed to fetch", "network"],
    ["LLM HTTP 503: Service Unavailable", "server"],
    ["LLM HTTP 500: internal server error", "server"],
    ["something odd happened", "unknown"],
  ];
  const messages = new Set();
  for (const [raw, kind] of cases) {
    const got = AssistantMount.classifyError(raw);
    assert.equal(got.kind, kind, raw);
    assert.ok(!FORBIDDEN.test(got.message), got.message);
    messages.add(got.message);
  }
  // Auth/quota/network/server must not collapse into one message.
  assert.equal(messages.size, cases.length - 1); // two server cases share
  assert.match(AssistantMount.classifyError("HTTP 401").message, /重新登录/);
});

test("status words: top line and badge agree; ready only when verified", () => {
  const w = AssistantMount.STATUS_WORDS;
  assert.match(w["saved-unverified"].top, /待确认|确认连通/);
  assert.ok(!/准备好了/.test(w["saved-unverified"].top));
  assert.ok(!/可以开始问了/.test(w["saved-unverified"].badge));
  assert.match(w["verified"].badge, /可以开始问了/);
  assert.match(w["auth-failed"].top, /重新登录/);
  for (const words of Object.values(w)) {
    assert.ok(!FORBIDDEN.test(words.top + words.badge));
  }
});

test("connection state transitions: saved -> verified / auth-failed", () => {
  // No DOM in Node: renderConnectionStatus must be a safe no-op-ish path
  // via querySelector absence is not available, so stub minimal document.
  globalThis.document = { querySelector: () => null };
  AssistantMount.setConnectionState("saved-unverified");
  assert.equal(AssistantMount.needsKey, false);
  AssistantMount.setConnectionState("verified");
  assert.equal(AssistantMount.connectionState, "verified");
  AssistantMount.setConnectionState("auth-failed");
  assert.equal(AssistantMount.needsKey, true); // login card must return
  delete globalThis.document;
});

test("watchConnection: success verifies, auth error un-verifies", () => {
  globalThis.document = { querySelector: () => null };
  const trace = new EventTarget();
  AssistantMount.setConnectionState("saved-unverified");
  AssistantMount.watchConnection(trace);
  const fire = (detail) =>
    trace.dispatchEvent(new CustomEvent("event", { detail }));
  fire({ kind: "model_call", phase: "end", status: "ok", mock: false });
  assert.equal(AssistantMount.connectionState, "verified");
  fire({ kind: "model_call", phase: "end", status: "error", error: "LLM HTTP 401: Invalid API key" });
  assert.equal(AssistantMount.connectionState, "auth-failed");
  // Disconnect recovery: re-login (saved) then success verifies again.
  AssistantMount.setConnectionState("saved-unverified");
  fire({ kind: "model_call", phase: "end", status: "ok", mock: false });
  assert.equal(AssistantMount.connectionState, "verified");
  delete globalThis.document;
});

function sseResponse(text) {
  const body = `data: ${JSON.stringify({
    model: "stub-model",
    choices: [{ delta: { content: text }, finish_reason: "stop" }],
  })}\n\ndata: [DONE]\n\n`;
  return {
    ok: true,
    status: 200,
    headers: { get: () => null },
    body: new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(body));
        controller.close();
      },
    }),
    text: async () => body,
  };
}

function client() {
  return new LlmClient({ baseUrl: "https://provider.example/v1", apiKey: "visitor-own-key" });
}

test("10 consecutive Q&A against stub provider", async () => {
  let calls = 0;
  globalThis.fetch = async () => sseResponse(`回答${++calls}`);
  const llm = client();
  for (let i = 1; i <= 10; i++) {
    const r = await llm.chat({
      model: "stub-model",
      messages: [{ role: "user", content: `问题${i}` }],
    });
    assert.equal(r.content, `回答${i}`);
  }
  assert.equal(calls, 10);
});

test("temporary network failure retries, then succeeds", async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    if (calls < 3) throw new TypeError("Failed to fetch");
    return sseResponse("连上了");
  };
  const r = await client().chat({ model: "stub-model", messages: [] });
  assert.equal(r.content, "连上了");
  assert.equal(calls, 3);
});

test("auth and quota failures never retry", async () => {
  for (const status of [401, 429]) {
    let calls = 0;
    globalThis.fetch = async () => {
      calls++;
      return { ok: false, status, headers: { get: () => null }, text: async () => "nope" };
    };
    await assert.rejects(
      client().chat({ model: "stub-model", messages: [] }),
      new RegExp(`HTTP ${status}`),
    );
    assert.equal(calls, 1);
  }
  assert.equal(isRetryableFailure(new Error("LLM HTTP 503: x")), true);
  assert.equal(isRetryableFailure(new Error("LLM HTTP 401: x")), false);
});

test("no retry after answer text already streamed (no double actions)", async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    let pulled = false;
    const body = new ReadableStream({
      pull(controller) {
        if (!pulled) {
          pulled = true;
          controller.enqueue(new TextEncoder().encode(
            `data: ${JSON.stringify({ choices: [{ delta: { content: "半" } }] })}\n\n`,
          ));
        } else {
          controller.error(new TypeError("Failed to fetch"));
        }
      },
    });
    return { ok: true, status: 200, headers: { get: () => null }, body, text: async () => "" };
  };
  let streamed = "";
  await assert.rejects(client().chat({
    model: "stub-model",
    messages: [],
    onContentDelta: (t) => { streamed += t; },
  }));
  assert.equal(streamed, "半");
  assert.equal(calls, 1);
});

test("site keeps permanent re-login, init retry, raw errors to console", async () => {
  const site = await readFile(new URL("../site.js", import.meta.url), "utf8");
  assert.match(site, /assistant-relogin/);
  assert.match(site, /重新登录/);
  assert.match(site, /assistant-init-retry/);
  assert.match(site, /重新加载老师/);
  assert.match(site, /console\.error\("AI error \(raw\)/);
  assert.match(site, /saved-unverified/);
  // BYOK: no hard-coded key anywhere in the assistant layer.
  assert.ok(!/sk-[A-Za-z0-9]{16,}/.test(site));
  const llm = await readFile(new URL("../runtime/llm.js", import.meta.url), "utf8");
  assert.ok(!/sk-[A-Za-z0-9]{16,}/.test(llm));
});
