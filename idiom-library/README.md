# Idiom Library

A single public page that lists 20 Chinese idioms (pinyin, meaning, example), filterable
by character — with an agent network visitors can chat with. The peer site Hanzi Tutor
calls, built for the Devpost Open Agentic Web Challenge, MVP Profile 0.3 (Cognizant AI Lab).

## Run it

```sh
# From the challenge folder:
node ../spec-repo/skills/agentify-website/scripts/serve_site.mjs . --port 8081
# Then open http://localhost:8081/
```

Hanzi Tutor (the site that calls this one) runs on port 8080:

```sh
node ../spec-repo/skills/agentify-website/scripts/serve_site.mjs ../hanzi-tutor-site --port 8080
```

## Files

- `index.html`, `styles.css` — the page.
- `idiom-bank.js` — the 41-idiom bank, copied verbatim from `../idiom-bank-draft.json`.
  **DRAFT ONLY: Sally has not verified every entry yet.** The page says so.
- `bank.js` — the 31-character list the idioms filter by, copied from
  `../hanzi-tutor-site/bank.js`. Every one of the 31 characters has at least one idiom in this bank
  yet; finding idioms for one returns an empty list, not a refusal.
- `script.js` — the page module (`App.page`): idiom list and character filter.
- `site-actions.js` — the agent's tools: `get_idiom_state` (read), `find_idioms` (read).
- `site.js` — mounts the assistant; no irreversible action, so no confirmation dialog.
- `idiom_library.hocon` — the network source of truth; build with:
  `node ../spec-repo/skills/agentify-website/scripts/build_network.mjs idiom_library.hocon --manifest agent-manifest.json`
- `idiom_library.network.json`, `agent-manifest.json`, `agent-mcp.json`, `.well-known/`
  — built by that script. Do not edit by hand.
- `bridge/` — shares `get_idiom_state` and `find_idioms` with every site (public page
  facts only).
- `runtime/` — the skill's browser runtime, copied unchanged.
- `tests/` — `node --test tests/*.test.mjs` (10 tests, no LLM calls).
- `links.json` — no partners.

## Network

- `idiom_librarian` (front agent, the only agent) — lists idioms and finds the ones
  that use a character.

## Keys

BYOK only. A visitor types their own provider key in the chat settings; it stays in
their browser. The default router is hosted Otari (`https://api.otari.ai/api/v1`).
No key is shipped with the site, and the site asks for no passwords or payment details.

## Before hosting

- Set the public network URL: the site URL plus `/idiom_library`. Hanzi Tutor must
  then point at it (see its README) and be rebuilt.
