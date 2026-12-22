// Checks for game sound: synthesized feedback tones (Web Audio), tap-to-
// listen character reading (speechSynthesis), the global 声音 toggle, and
// the race finish screen's 生成分享图 button. Fakes stand in for the audio
// hardware; no real sound is made.
// Run: node --test "hanzi-tutor-site/tests/*.test.mjs"
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test, { after } from "node:test";
import { StubDocument } from "./stub_document.mjs";
import { StubOption } from "./stub_option.mjs";
import TEXT from "../workshop-text.js";
import { workshopCharById } from "../workshop-data.js";
import {
  createSoundPlayer,
  SOUND_STORAGE_KEY,
} from "../sound.js";

// --- fakes -----------------------------------------------------------------

class FakeParam {
  constructor(value) {
    this.value = value;
    this.initialValue = undefined;
  }
  setValueAtTime(value) {
    if (this.initialValue === undefined) {
      this.initialValue = value;
    }
    this.value = value;
  }
  exponentialRampToValueAtTime(value) {
    this.value = value;
  }
}

class FakeOscillator {
  constructor() {
    this.type = "";
    this.frequency = new FakeParam(0);
    this.startedAt = null;
    this.stoppedAt = null;
  }
  connect() {}
  start(at) {
    this.startedAt = at;
  }
  stop(at) {
    this.stoppedAt = at;
  }
}

class FakeGain {
  constructor() {
    this.gain = new FakeParam(1);
  }
  connect() {}
}

const audioContexts = [];
class FakeAudioContext {
  constructor() {
    this.currentTime = 0;
    this.state = "running";
    this.destination = {};
    this.oscillators = [];
    this.resumeCalls = 0;
    audioContexts.push(this);
  }
  createOscillator() {
    const osc = new FakeOscillator();
    this.oscillators.push(osc);
    return osc;
  }
  createGain() {
    return new FakeGain();
  }
  resume() {
    this.resumeCalls += 1;
    this.state = "running";
    return Promise.resolve();
  }
}

// The fundamental of each scheduled note: the lowest starting frequency
// at each distinct start time (harmonics start together, higher; the
// wrong tone glides down, so the starting frequency is the one to read).
function noteFundamentals(ctx) {
  const byStart = new Map();
  for (const osc of ctx.oscillators) {
    const at = osc.startedAt;
    const frequency =
      osc.frequency.initialValue !== undefined
        ? osc.frequency.initialValue
        : osc.frequency.value;
    if (!byStart.has(at) || frequency < byStart.get(at)) {
      byStart.set(at, frequency);
    }
  }
  return [...byStart.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, frequency]) => frequency);
}

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    _map: map,
  };
}

function fakeSpeech(voices) {
  return {
    voices,
    spoken: [],
    cancelCalls: 0,
    getVoices() {
      return this.voices;
    },
    cancel() {
      this.cancelCalls += 1;
    },
    speak(utterance) {
      this.spoken.push(utterance);
    },
  };
}

class FakeUtterance {
  constructor(text) {
    this.text = text;
  }
}

// --- unit: toggle + persistence --------------------------------------------

test("sound: on by default, toggle persists under the pzmm_ key", () => {
  const storage = memoryStorage();
  const player = createSoundPlayer({ storage });
  assert.equal(player.isEnabled(), true);
  assert.equal(player.toggle(), false);
  assert.equal(storage.getItem(SOUND_STORAGE_KEY), "0");
  assert.equal(SOUND_STORAGE_KEY, "pzmm_soundEnabled");
  // A fresh player (next visit) reads the saved choice.
  const revisited = createSoundPlayer({ storage });
  assert.equal(revisited.isEnabled(), false);
  assert.equal(revisited.setEnabled(true), true);
  assert.equal(storage.getItem(SOUND_STORAGE_KEY), "1");
});

test("sound: muted play/speak are silent no-ops, no context created", () => {
  let created = 0;
  const synth = fakeSpeech([{ lang: "zh-CN" }]);
  const player = createSoundPlayer({
    storage: memoryStorage(),
    createAudioContext: () => {
      created += 1;
      return new FakeAudioContext();
    },
    speechSynthesis: synth,
    createUtterance: (text) => new FakeUtterance(text),
  });
  player.setEnabled(false);
  assert.equal(player.play("correct"), false);
  assert.equal(player.speak("泡，水泡"), false);
  assert.equal(created, 0);
  assert.equal(synth.spoken.length, 0);
});

test("sound: missing Web Audio / speech fails silently, never throws", () => {
  const player = createSoundPlayer({
    storage: null,
    createAudioContext: () => null,
    speechSynthesis: undefined,
    createUtterance: undefined,
  });
  assert.equal(player.play("correct"), false);
  assert.equal(player.play("fanfare"), false);
  assert.equal(player.play("no-such-event"), false);
  assert.equal(player.speak("泡"), false);
  assert.equal(player.speak(""), false);
  player.stopSpeaking();
});

// --- unit: tone selection ----------------------------------------------------

test("sound: each event schedules its own gentle recipe", () => {
  const contexts = [];
  const player = createSoundPlayer({
    storage: memoryStorage(),
    createAudioContext: () => {
      const ctx = new FakeAudioContext();
      contexts.push(ctx);
      return ctx;
    },
  });
  const fundamentalsFor = (event) => {
    // The context is created lazily on first play.
    const before = contexts[0] ? contexts[0].oscillators.length : 0;
    assert.equal(player.play(event), true);
    const fresh = { oscillators: contexts[0].oscillators.slice(before) };
    return noteFundamentals(fresh);
  };

  // Correct: one warm ding.
  assert.deepEqual(fundamentalsFor("correct"), [880]);
  // Streak: two notes, rising.
  const streak = fundamentalsFor("streak");
  assert.equal(streak.length, 2);
  assert.ok(streak[1] > streak[0], "streak should rise");
  // Wrong: one low note, well below the ding.
  const wrong = fundamentalsFor("wrong");
  assert.equal(wrong.length, 1);
  assert.ok(wrong[0] < 300, `wrong tone too high: ${wrong[0]}`);
  // Fanfare: four rising notes, all done within two seconds.
  const ctx = contexts[0];
  const before = ctx.oscillators.length;
  assert.equal(player.play("fanfare"), true);
  const fanfareOsc = ctx.oscillators.slice(before);
  const fanfare = noteFundamentals({ oscillators: fanfareOsc });
  assert.equal(fanfare.length, 4);
  for (let i = 1; i < fanfare.length; i += 1) {
    assert.ok(fanfare[i] > fanfare[i - 1], "fanfare should keep rising");
  }
  const lastStop = Math.max(...fanfareOsc.map((osc) => osc.stoppedAt));
  assert.ok(lastStop < 2, `fanfare runs long: ${lastStop}s`);
  // One context is reused, not one per sound.
  assert.equal(contexts.length, 1);
});

test("sound: a suspended context is resumed on play (autoplay policy)", () => {
  const ctx = new FakeAudioContext();
  ctx.state = "suspended";
  const player = createSoundPlayer({
    storage: memoryStorage(),
    createAudioContext: () => ctx,
  });
  assert.equal(player.play("correct"), true);
  assert.equal(ctx.resumeCalls, 1);
});

// --- unit: voice reading -----------------------------------------------------

test("sound: speak reads Mandarin slowly, cancelling what came before", () => {
  const synth = fakeSpeech([
    { lang: "en-US", name: "English" },
    { lang: "zh-TW", name: "Taiwan" },
    { lang: "zh-CN", name: "Mandarin" },
  ]);
  const player = createSoundPlayer({
    storage: memoryStorage(),
    speechSynthesis: synth,
    createUtterance: (text) => new FakeUtterance(text),
  });
  assert.equal(player.speak("泡，水泡"), true);
  assert.equal(synth.cancelCalls, 1);
  assert.equal(synth.spoken.length, 1);
  const utterance = synth.spoken[0];
  assert.equal(utterance.text, "泡，水泡");
  assert.equal(utterance.lang, "zh-CN");
  assert.equal(utterance.rate, 0.85);
  assert.equal(utterance.voice.name, "Mandarin");
  // Turning sound off stops any reading in progress.
  player.setEnabled(false);
  assert.equal(synth.cancelCalls, 2);
});

test("sound: no Chinese voice on the device means silent, not English", () => {
  const synth = fakeSpeech([{ lang: "en-US" }, { lang: "ja-JP" }]);
  const player = createSoundPlayer({
    storage: memoryStorage(),
    speechSynthesis: synth,
    createUtterance: (text) => new FakeUtterance(text),
  });
  assert.equal(player.speak("泡，水泡"), false);
  assert.equal(synth.spoken.length, 0);
  // Voices not loaded yet (empty list): speak with lang set and let the
  // browser pick, rather than refusing outright.
  synth.voices = [];
  assert.equal(player.speak("泡，水泡"), true);
  assert.equal(synth.spoken[0].lang, "zh-CN");
  assert.equal(synth.spoken[0].voice, undefined);
});

// --- integration: page wiring ------------------------------------------------

globalThis.document = StubDocument.fromHtml(
  await readFile(new URL("../index.html", import.meta.url), "utf8"),
  "http://localhost:8080/",
);
globalThis.Option = StubOption;
globalThis.AudioContext = FakeAudioContext;
const pageSynth = fakeSpeech([{ lang: "zh-CN", name: "Mandarin" }]);
globalThis.speechSynthesis = pageSynth;
globalThis.SpeechSynthesisUtterance = FakeUtterance;
const { App, raceShareImageData } = await import("../script.js?v=20261222k");

after(() => {
  App.page.stopRaceTimer();
  App.page.stopWorkshopTimer();
});

function wsState() {
  return App.page.getWorkshopState().workshop;
}

function allOscillators() {
  return audioContexts.flatMap((ctx) => ctx.oscillators);
}

function fundamentalsSince(count) {
  return noteFundamentals({ oscillators: allOscillators().slice(count) });
}

test("page: sound toggle on homepage, workshop nav and race, kept in sync", () => {
  const ids = ["home-sound-toggle", "workshop-nav-sound", "race-sound-toggle"];
  for (const id of ids) {
    assert.equal(
      document.getElementById(id).textContent,
      TEXT.V1.SOUND_ON,
      `#${id} should start on.`,
    );
  }
  document.getElementById("home-sound-toggle").dispatch("click");
  for (const id of ids) {
    assert.equal(document.getElementById(id).textContent, TEXT.V1.SOUND_OFF);
    assert.equal(document.getElementById(id).getAttribute("aria-pressed"), "false");
  }
  document.getElementById("race-sound-toggle").dispatch("click");
  for (const id of ids) {
    assert.equal(document.getElementById(id).textContent, TEXT.V1.SOUND_ON);
  }
});

test("page: wrong answer plays the low tone, correct plays the ding", () => {
  const start = App.page.startWorkshopLevel(1, "包", "easy");
  assert.equal(start.ok, true, JSON.stringify(start));
  const question = wsState().session.current;
  const entry = workshopCharById(question.char);
  const wrongOption = question.options.find(
    (option) => option !== entry.radicalMeaning,
  );
  let before = allOscillators().length;
  const wrong = App.page.submitWorkshopAnswer(wrongOption);
  assert.equal(wrong.correct, false);
  assert.deepEqual(fundamentalsSince(before), [196]);

  before = allOscillators().length;
  const correct = App.page.submitWorkshopAnswer(entry.radicalMeaning);
  assert.equal(correct.correct, true);
  assert.deepEqual(fundamentalsSince(before), [880]);

  // The card popup carries a 听一听 button that reads char + example word.
  const buttons = document
    .getElementById("workshop-modal")
    .querySelectorAll("button");
  const listen = buttons.find(
    (button) => button.textContent === TEXT.V1.BTN_LISTEN,
  );
  assert.ok(listen, "No listen button on the character card popup.");
  listen.dispatch("click");
  assert.equal(pageSynth.spoken.length, 1);
  assert.equal(pageSynth.spoken[0].text, `${entry.char}，${entry.example}`);
  assert.equal(pageSynth.spoken[0].lang, "zh-CN");
});

test("page: collected cards in 我的字卡集 have a listen button", () => {
  document.getElementById("home-cards").dispatch("click");
  const buttons = document
    .getElementById("workshop-view")
    .querySelectorAll("button")
    .filter((button) => button.textContent === TEXT.V1.BTN_LISTEN);
  assert.equal(buttons.length, 1, "One collected card, one listen button.");
  buttons[0].dispatch("click");
  assert.equal(pageSynth.spoken.length, 2);
});

test("page: muted answers make no sound at all", () => {
  document.getElementById("home-sound-toggle").dispatch("click");
  const before = allOscillators().length;
  const question = wsState().session.current;
  const entry = workshopCharById(question.char);
  const result = App.page.submitWorkshopAnswer(entry.radicalMeaning);
  assert.equal(result.correct, true);
  assert.equal(allOscillators().length, before);
  document.getElementById("home-sound-toggle").dispatch("click");
});

test("race: finish screen has 生成分享图 with adapted share data", async () => {
  App.page.startRace();
  assert.equal(raceShareImageData(), null, "No share data before finishing.");
  let result;
  for (let round = 0; round < 5; round += 1) {
    result = App.page.expireRaceRound();
    assert.equal(result.ok, true, JSON.stringify(result));
  }
  assert.equal(result.finished, true);
  assert.equal(document.getElementById("race-share").hidden, false);
  // The stub does not parse button text from HTML; check the label in the
  // page source, as the homepage tests do.
  const page = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.ok(
    page.includes(`id="race-share-image"`) &&
      page.includes(TEXT.V1.BTN_SHARE_IMAGE),
    "Race share-image button missing from the page.",
  );
  const button = document.getElementById("race-share-image");
  const data = raceShareImageData();
  assert.equal(data.title, TEXT.V1.SHARE_TITLE);
  assert.equal(data.correctCount, 0);
  assert.equal(data.total, 5);
  assert.equal(data.score, 0);
  assert.deepEqual(data.unlocked, []);
  assert.equal(data.bestStreak, 0);
  assert.equal(data.stars, null);
  assert.equal(data.collection.total, 27);
  // The stub has no canvas, so tapping shows the fallback message inline
  // instead of crashing; a real browser renders the PNG preview.
  button.dispatch("click");
  const preview = document.getElementById("race-share-preview");
  assert.equal(preview.hidden, false);
  assert.ok(
    preview.children.some(
      (child) => child.textContent === TEXT.V1.SHARE_FAILED,
    ),
    "Share fallback message missing.",
  );
});

test("sound: encourage plays cheerful sample2, restarts, respects mute", async () => {
  const { ENCOURAGEMENT_SRC } = await import("../sound.js");
  assert.match(ENCOURAGEMENT_SRC, /encouragement-cheerful\.mp3/);
  const asset = await readFile(new URL("../assets/encouragement-cheerful.mp3", import.meta.url));
  assert.ok(asset.length > 100000, "sample2 asset present");
  const made = [];
  const player = createSoundPlayer({
    storage: memoryStorage(),
    createAudio: (src) => {
      const audio = { src, currentTime: 9, plays: 0, pauses: 0,
        play() { this.plays += 1; return Promise.resolve(); },
        pause() { this.pauses += 1; } };
      made.push(audio);
      return audio;
    },
  });
  assert.equal(player.encourage(), true);
  assert.equal(player.encourage(), true);
  assert.equal(made.length, 1, "one reused audio element");
  assert.equal(made[0].plays, 2);
  assert.equal(made[0].currentTime, 0, "restarted from beginning");
  player.setEnabled(false);
  assert.equal(player.encourage(), false, "muted encouragement is silent");
});

test("sound: Doubao BGM loops switch, victory ducks, mute stops all", async () => {
  const { MUSIC_SOURCES } = await import("../sound.js");
  assert.match(MUSIC_SOURCES.menu, /bgm-menu-doubao\.mp3/);
  assert.match(MUSIC_SOURCES.gameplay, /bgm-gameplay-doubao\.mp3/);
  assert.match(MUSIC_SOURCES.victory, /victory-doubao\.mp3/);
  for (const name of ["bgm-menu-doubao.mp3", "bgm-gameplay-doubao.mp3", "victory-doubao.mp3"]) {
    const asset = await readFile(new URL(`../assets/${name}`, import.meta.url));
    assert.ok(asset.length > 100000, `${name} present`);
  }
  const made = [];
  const player = createSoundPlayer({
    storage: memoryStorage(),
    createAudio: (src) => {
      const audio = { src, currentTime: 4, volume: 1, loop: false, plays: 0, pauses: 0,
        play() { this.plays += 1; return Promise.resolve(); },
        pause() { this.pauses += 1; } };
      made.push(audio);
      return audio;
    },
  });
  assert.equal(player.playMusic("menu"), true);
  assert.equal(player.playMusic("gameplay"), true);
  assert.equal(made.length, 2);
  assert.ok(made.every((audio) => audio.loop), "both BGM tracks loop");
  assert.ok(made[0].pauses >= 1, "menu pauses when gameplay starts");
  assert.equal(player.musicMode(), "gameplay");
  assert.equal(player.victory(), true);
  assert.equal(made.length, 3);
  assert.equal(made[1].volume, 0.08, "gameplay BGM ducks under victory");
  made[2].onended();
  assert.equal(made[1].volume, 0.3, "BGM volume restored after victory");
  player.setEnabled(false);
  assert.equal(player.playMusic("menu"), false);
  assert.equal(player.victory(), false);
  const pauses = made.map((audio) => audio.pauses);
  player.setEnabled(true);
  assert.equal(made[0].plays, 2, "unmute resumes latest desired menu BGM");
  assert.ok(made.every((audio, i) => audio.pauses >= pauses[i]));
});

test("sound: mute during pending play() still silences BGM (async race)", async () => {
  const made = [];
  let resolvePlay;
  const player = createSoundPlayer({
    storage: memoryStorage(),
    createAudio: (src) => {
      const audio = { src, volume: 1, loop: false, muted: false, plays: 0, pauses: 0,
        play() { this.plays += 1; return new Promise((r) => { resolvePlay = r; }); },
        pause() { this.pauses += 1; } };
      made.push(audio);
      return audio;
    },
  });
  player.playMusic("menu");
  player.setEnabled(false); // mute before play() resolves
  assert.equal(made[0].muted, true, "element flagged muted");
  const pausesAtMute = made[0].pauses;
  resolvePlay();
  await new Promise((r) => setTimeout(r, 0));
  assert.ok(made[0].pauses > pausesAtMute, "paused again when playback actually started");
  assert.equal(player.playMusic("gameplay"), false, "no BGM restart while muted");
  player.setEnabled(true);
  assert.equal(made[0].muted, false, "unmute clears muted flag");
});
