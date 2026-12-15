# Hanzi Tutor — 偏旁密码 · 形声字工坊

A free browser game that teaches the password inside Chinese characters:
most characters are phono-semantic compounds （形声字） — the radical （形旁）
hints at the meaning, the phonetic component （声旁） hints at the sound.
泡 = 氵（water) + 包 (bāo). Crack the system, and unknown characters stop
being walls.

Built for the Devpost **Open Agentic Web Challenge** (Cognizant AI Lab,
Minimum Viable Specification for a Worldwide Agentic Web, MVP Profile 0.3).
No login, no server, no build step — static files, progress saved in the
browser. Live: https://sally-gaohuang.github.io/hanzi-tutor/

## Play

The homepage has three buttons:

- **开始闯关 (Start the quest)** — 偏旁密码 · 形声字工坊： three stages
  (① 偏旁档案馆 Radical Archive → ② 声旁转盘 Sound Wheel → ③ 造字工坊
  Character Workshop), five sound families （包、青、尧、巴、马）, 27
  characters, 15 radicals, easy → normal → hard. Correct answers pop up a
  collectible character card and file it into your collection. Streaks,
  badges, stars, a wrong-answer book, and a share-image generator on the
  results screen.
- **拼字竞速 (Radical Race)** — build 5 characters from their parts in
  30 seconds, including 包 / 马 family challenges.
- **我的字卡集 (My Card Collection)** — browse unlocked character cards,
  progress out of 27.

Behind the game is an AI tutor agent: ask it to teach a character, quiz
you, or start a game, and it drives the page through schema-validated site
actions. Ask for an idiom and — after you approve on a consent card — it
calls a second agentic website, the Idiom Library
(https://sally-gaohuang.github.io/hanzi-tutor/idiom-library/), and brings
the answer back. Teaching content comes from a small character bank checked
by hand by a working Chinese tutor, so the agent cannot invent pinyin.

## Run it locally

Any static file server works:

```sh
python3 -m http.server 8080
# open http://localhost:8080/
```

The Idiom Library peer site lives in `idiom-library/` in the deployed
bundle; serve it alongside if you want the peer call to resolve locally.

## Agentic Web artifacts

- `agent-manifest.json` — public index: network, front agent, definition
  file, allowed peers, peer policy, router metadata.
- `hanzi_laoshi.network.json` — resolved data-only network definition
  (Neuro SAN HOCON data model). Source of truth: `hanzi_laoshi.hocon`.
  Agents: `hanzi_laoshi` (front), `character_explainer`, `quiz_master`.
- `runtime/` — the spec's reference nsDeploy browser runtime, unchanged.
- `site-actions.js` — 14 schema-validated actions the agent can call on
  the page (`show_character`, `start_quiz`, `submit_answer`, `show_score`,
  `start_race`, `start_workshop_level`, `spin_wheel`,
  `submit_workshop_build`, …).
- `links.json` — peer binding: `idiom_library` on the second site.
  `allowed_peers` is a closed list; contact requires visitor consent.
- `bridge/` — shares public page facts (`get_tutor_state`) with other sites.

## Keys (BYOK only)

The game needs no key. The AI tutor uses bring-your-own-key inference:
a visitor enters their own provider key in the chat settings (default
router: hosted Otari, `https://api.otari.ai/api/v1`). The key stays in the
visitor's browser, is sent only to the router, and never reaches the peer
site. No key ships with the site; there is no publisher-funded proxy.

## Tests

```sh
node --test "tests/*.test.mjs"   # 100 tests, no LLM calls
```

## Notes

- The 27-character game bank was hand-checked by the author (a Chinese
  tutor in Singapore). The separate 31-character card bank and 41-idiom
  list on the main page are labelled draft on the site.
- Progress (scores, streaks, card collection) is stored in `localStorage`
  under the `pzmm_` prefix. Nothing leaves the browser.
