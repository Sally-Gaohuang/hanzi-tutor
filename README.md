# Hanzi Tutor

A single public page that teaches 31 Chinese characters (pinyin, meaning, example
words) and runs a 5-question quiz — with an agent network visitors can chat with.
Built for the Devpost Open Agentic Web Challenge, MVP Profile 0.3 (Cognizant AI Lab).

## Run it

```sh
# From the challenge folder:
node ../spec-repo/skills/agentify-website/scripts/serve_site.mjs . --port 8080
# Then open http://localhost:8080/
```

The Idiom Library peer site must run at the same time, on port 8081:

```sh
node ../spec-repo/skills/agentify-website/scripts/serve_site.mjs ../idiom-library-site --port 8081
```

## Files

- `index.html`, `styles.css` — the page.
- `bank.js` — the 31-character bank, copied verbatim from `../character-bank-draft.json`.
  **DRAFT ONLY: Sally has not verified every entry yet.** The page says so.
- `script.js` — the page module (`App.page`): character card, picker, quiz.
- `site-actions.js` — the agent's tools: `get_tutor_state` (read), `show_character`
  (read), `start_quiz` (write), `submit_answer` (write), `show_score` (read).
- `site.js` — mounts the assistant; no irreversible action, so no confirmation dialog.
- `hanzi_laoshi.hocon` — the network source of truth; build with:
  `node ../spec-repo/skills/agentify-website/scripts/build_network.mjs hanzi_laoshi.hocon --manifest agent-manifest.json`
- `hanzi_laoshi.network.json`, `agent-manifest.json`, `agent-mcp.json`, `.well-known/`
  — built by that script. Do not edit by hand.
- `bridge/` — shares `get_tutor_state` with every site (public page facts only).
- `runtime/` — the skill's browser runtime, copied unchanged.
- `tests/` — `node --test tests/*.test.mjs` (13 tests, no LLM calls).
- `links.json` — the partner link: `idiom_library` at `https://sally-gaohuang.github.io/hanzi-tutor/idiom-library/idiom_library`.

## Network

- `hanzi_laoshi` (front agent) — answers, delegates, and asks the Idiom Library.
- `character_explainer` — explains one character from the bank.
- `quiz_master` — starts the quiz, marks answers, reports the score.
- Partner: `idiom_library` (Idiom Library, `https://sally-gaohuang.github.io/hanzi-tutor/idiom-library/idiom_library`).

## Keys

BYOK only. A visitor types their own provider key in the chat settings; it stays in
their browser. The default router is hosted Otari (`https://api.otari.ai/api/v1`).
No key is shipped with the site, and the site asks for no passwords or payment details.

## Before hosting

- The peer URLs are the public GitHub Pages URLs (`https://sally-gaohuang.github.io/hanzi-tutor/idiom-library/idiom_library` in `hanzi_laoshi.hocon` `tools` and `link_labels`, in `links.json`, in `agent-manifest.json` as `allowed_peers` `https://sally-gaohuang.github.io`, and the `https://sally-gaohuang.github.io/hanzi-tutor/idiom-library/` page link in `index.html` and `script.js` `IDIOM_LIBRARY_URL`). Rebuild and re-check after any URL change.
- Set the public network URL in `agent-manifest.json` (`agent_mcp.url` is not used for
  a static bundle; the network URL is the site URL plus `/hanzi_laoshi`).
