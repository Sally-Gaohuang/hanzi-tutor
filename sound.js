// Sound for 《偏旁密码 · 形声字工坊》: gentle answer-feedback tones
// synthesized with the Web Audio API, Sally's chosen cheerful recorded
// encouragement voice for big moments, Doubao-generated guofeng background
// music (menu/gameplay loops plus a victory jingle), and tap-to-listen
// reading through the browser's speechSynthesis.
//
// Everything here is defensive: no AudioContext, no speechSynthesis, no
// Chinese voice, muted, private-mode storage — every path fails silently
// and returns false instead of throwing. Sounds only ever play from a user
// gesture (an answer tap, a speaker-button tap), which is what browser
// autoplay policies require.
//
// Dependencies are injectable so the logic is testable headless; the
// exported `sound` singleton resolves browser globals lazily at call time,
// so importing this module touches nothing.

export const SOUND_STORAGE_KEY = "pzmm_soundEnabled";
export const SOUND_EVENTS = ["correct", "streak", "wrong", "fanfare"];
// Sally chose voice sample 2 ("cheerful") for encouragement moments:
// quiz correct answers, streaks, perfect finishes and big unlocks.
export const ENCOURAGEMENT_SRC = new URL(
  "./assets/encouragement-cheerful.mp3?v=20261223a",
  import.meta.url,
).href;
// Doubao samples Sally asked for on 2026-12-22: 字间雅韵 (calm menu loop),
// 字间风吟 (gameplay loop) and 得胜小乐 (victory jingle). Licensing note:
// generated samples do not by themselves prove commercial-use rights; confirm
// Doubao's current output terms before commercial release.
export const MUSIC_SOURCES = {
  menu: new URL("./assets/bgm-menu-doubao.mp3?v=20261223a", import.meta.url).href,
  gameplay: new URL("./assets/bgm-gameplay-doubao.mp3?v=20261223a", import.meta.url).href,
  victory: new URL("./assets/victory-doubao.mp3?v=20261223a", import.meta.url).href,
};
export const MUSIC_MODES = ["menu", "gameplay"];

// Note recipes: [frequency Hz, start offset s, decay s, peak gain].
// Warm and quiet on purpose — a learning product for children, not an
// arcade cabinet. The ding is a sine fundamental with soft harmonics
// (added in scheduleDing); the wrong tone is one low, gentle note.
const RECIPES = {
  // 答对 / 解锁字卡：清脆温润的一声“叮”。
  correct: [[880, 0, 0.5, 0.2]],
  // 连击：稍微上扬的短叮咚。
  streak: [
    [880, 0, 0.45, 0.2],
    [1174.66, 0.13, 0.55, 0.22],
  ],
  // 答错：低沉轻轻一声，不刺耳、不吓人。
  wrong: [[196, 0, 0.35, 0.14]],
  // 三星 / 解锁新家族：一小段上扬的五声音阶，2 秒内结束。
  fanfare: [
    [523.25, 0, 0.5, 0.18],
    [659.25, 0.16, 0.5, 0.19],
    [783.99, 0.32, 0.5, 0.2],
    [1046.5, 0.48, 0.9, 0.22],
  ],
};

function safeLocalStorage() {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

function defaultCreateAudioContext() {
  const Ctor =
    typeof globalThis !== "undefined"
      ? globalThis.AudioContext || globalThis.webkitAudioContext
      : undefined;
  return typeof Ctor === "function" ? new Ctor() : null;
}

export function createSoundPlayer(deps = {}) {
  const storage =
    deps.storage !== undefined ? deps.storage : safeLocalStorage();
  const createAudioContext =
    deps.createAudioContext || defaultCreateAudioContext;
  const createAudio =
    deps.createAudio ||
    ((src) =>
      typeof globalThis !== "undefined" &&
      typeof globalThis.Audio === "function"
        ? new globalThis.Audio(src)
        : null);
  let context = null;
  let encouragementAudio = null;
  let victoryAudio = null;
  const musicAudio = { menu: null, gameplay: null };
  let desiredMusicMode = "menu";
  let musicStarted = false;

  let enabled = true;
  try {
    const saved = storage ? storage.getItem(SOUND_STORAGE_KEY) : null;
    if (saved === "0") {
      enabled = false;
    }
  } catch {
    // Storage unreadable (private mode etc.): stay with the default, on.
  }

  function speech() {
    return deps.speechSynthesis !== undefined
      ? deps.speechSynthesis
      : typeof globalThis !== "undefined"
        ? globalThis.speechSynthesis
        : undefined;
  }

  function stopSpeaking() {
    try {
      const synth = speech();
      if (synth && typeof synth.cancel === "function") {
        synth.cancel();
      }
    } catch {
      // Nothing to stop; silence is fine.
    }
  }

  // audio.play() is async: if the user mutes while it is still pending,
  // pause() can be overtaken when playback actually starts. Re-check on
  // resolution and silence immediately if muted in the meantime.
  function guardPlay(audio, played) {
    if (played && typeof played.then === "function") {
      played.then(() => {
        if (!enabled) {
          try { audio.muted = true; } catch {}
          try { audio.pause(); } catch {}
        }
      }).catch(() => {});
    }
    return played;
  }

  function setEnabled(value) {
    enabled = Boolean(value);
    try {
      if (storage) {
        storage.setItem(SOUND_STORAGE_KEY, enabled ? "1" : "0");
      }
    } catch {
      // The choice still applies for this visit even if it cannot persist.
    }
    if (!enabled) {
      stopSpeaking();
      // Mute is absolute: flag every element muted AND pause it, each in
      // its own try so one bad element cannot stop the others silencing.
      for (const audio of [encouragementAudio, victoryAudio, ...Object.values(musicAudio)]) {
        if (!audio) continue;
        try { audio.muted = true; } catch {}
        try { audio.pause(); } catch {}
      }
      try { if (context && context.suspend) context.suspend(); } catch {}
    } else {
      for (const audio of [encouragementAudio, victoryAudio, ...Object.values(musicAudio)]) {
        if (audio) { try { audio.muted = false; } catch {} }
      }
      if (musicStarted) playMusic(desiredMusicMode);
    }

    return enabled;
  }

  function ensureContext() {
    if (!context) {
      context = createAudioContext();
    }
    if (context && context.state === "suspended" && context.resume) {
      // Called from a tap handler, so the resume is allowed to succeed.
      const resumed = context.resume();
      if (resumed && typeof resumed.catch === "function") {
        resumed.catch(() => {});
      }
    }
    return context;
  }

  // One bell-like note: sine fundamental plus two soft harmonics, fast
  // attack (no click), exponential decay.
  function scheduleDing(ctx, frequency, startAt, decay, peak) {
    const harmonics = [
      [1, 1],
      [2, 0.35],
      [3, 0.12],
    ];
    for (const [multiple, share] of harmonics) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(frequency * multiple, startAt);
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.exponentialRampToValueAtTime(
        Math.max(peak * share, 0.0002),
        startAt + 0.008,
      );
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + decay);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startAt);
      osc.stop(startAt + decay + 0.05);
    }
  }

  // The wrong-answer tone: one low note gliding gently down, no harmonics
  // above a whisper, so it reads as "try again", never as a buzzer.
  function scheduleWrong(ctx, frequency, startAt, decay, peak) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(frequency, startAt);
    osc.frequency.exponentialRampToValueAtTime(
      frequency * 0.94,
      startAt + decay,
    );
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(peak, startAt + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + decay);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startAt);
    osc.stop(startAt + decay + 0.05);
  }

  function play(event) {
    if (!enabled || !RECIPES[event]) {
      return false;
    }
    try {
      const ctx = ensureContext();
      if (!ctx) {
        return false;
      }
      const now = ctx.currentTime;
      for (const [frequency, offset, decay, peak] of RECIPES[event]) {
        if (event === "wrong") {
          scheduleWrong(ctx, frequency, now + offset, decay, peak);
        } else {
          scheduleDing(ctx, frequency, now + offset, decay, peak);
        }
      }
      return true;
    } catch {
      return false;
    }
  }

  // 点读朗读 / 答题语音： user-triggered only. Reads the given text in
  // the requested language (Mandarin by default, slightly slow and
  // clear; English for the quiz's gentle "Uh oh"). Fails silently when
  // muted, unsupported, or the device has no matching voice — callers
  // fall back to the synthesized tones when this returns false.
  function speak(text, options = {}) {
    if (!enabled || !text) {
      return false;
    }
    const lang = options.lang || "zh-CN";
    const prefix = lang.slice(0, 2).toLowerCase();
    try {
      const synth = speech();
      if (!synth || typeof synth.speak !== "function") {
        return false;
      }
      const createUtterance =
        deps.createUtterance ||
        ((value) => new globalThis.SpeechSynthesisUtterance(value));
      if (
        !deps.createUtterance &&
        typeof globalThis.SpeechSynthesisUtterance !== "function"
      ) {
        return false;
      }
      const voices =
        typeof synth.getVoices === "function" ? synth.getVoices() : [];
      const matching = (voices || []).filter(
        (voice) =>
          voice && voice.lang && voice.lang.toLowerCase().startsWith(prefix),
      );
      if (voices && voices.length > 0 && matching.length === 0) {
        // Voices are loaded and none speaks the language: stay silent
        // rather than read with a wrong-language voice. (An empty list
        // just means voices have not loaded yet; lang below lets the
        // browser choose.)
        return false;
      }
      const voice =
        matching.find((item) => item.lang.toLowerCase() === lang.toLowerCase()) ||
        matching[0] ||
        null;
      stopSpeaking();
      const utterance = createUtterance(text);
      utterance.lang = lang;
      utterance.rate = options.rate || 0.85;
      utterance.pitch = options.pitch || 1;
      if (voice) {
        utterance.voice = voice;
      }
      synth.speak(utterance);
      return true;
    } catch {
      return false;
    }
  }

  function ensureMusicAudio(mode) {
    if (!musicAudio[mode]) {
      musicAudio[mode] = createAudio(MUSIC_SOURCES[mode]);
      if (musicAudio[mode]) {
        musicAudio[mode].loop = true;
        musicAudio[mode].preload = "auto";
        musicAudio[mode].volume = mode === "menu" ? 0.26 : 0.3;
      }
    }
    return musicAudio[mode];
  }

  // Background music starts only after a user gesture (see script.js).
  // Switching modes pauses the other loop; each loop keeps its place.
  function playMusic(mode = desiredMusicMode) {
    if (!MUSIC_MODES.includes(mode)) return false;
    desiredMusicMode = mode;
    if (!enabled) return false;
    try {
      const audio = ensureMusicAudio(mode);
      if (!audio) return false;
      for (const [otherMode, other] of Object.entries(musicAudio)) {
        if (other && otherMode !== mode) other.pause();
      }
      audio.muted = !enabled;
      guardPlay(audio, audio.play());
      musicStarted = true;
      return true;
    } catch {
      return false;
    }
  }

  function stopMusic() {
    musicStarted = false;
    try {
      for (const audio of Object.values(musicAudio)) {
        if (audio) audio.pause();
      }
    } catch {}
  }

  // 得胜小乐 victory jingle: one-shot, BGM ducks underneath while it plays.
  function victory() {
    if (!enabled) return false;
    try {
      if (!victoryAudio) {
        victoryAudio = createAudio(MUSIC_SOURCES.victory);
        if (victoryAudio) {
          victoryAudio.preload = "auto";
          victoryAudio.volume = 0.72;
        }
      }
      if (!victoryAudio) return false;
      const current = musicAudio[desiredMusicMode];
      const restoreVolume = current ? current.volume : null;
      if (current && restoreVolume !== null) current.volume = Math.min(restoreVolume, 0.08);
      victoryAudio.pause();
      victoryAudio.currentTime = 0;
      victoryAudio.onended = () => {
        if (current && restoreVolume !== null) current.volume = restoreVolume;
      };
      victoryAudio.muted = !enabled;
      const played = guardPlay(victoryAudio, victoryAudio.play());
      if (played && typeof played.catch === "function") {
        played.catch(() => {
          if (current && restoreVolume !== null) current.volume = restoreVolume;
        });
      }
      return true;
    } catch {
      return false;
    }
  }

  // Cheerful recorded encouragement (voice sample 2). Reused element,
  // restarted from the beginning so rapid wins never overlap. Returns
  // false when muted/unsupported so callers can fall back to tones.
  function encourage() {
    if (!enabled) return false;
    try {
      stopSpeaking();
      if (!encouragementAudio) {
        encouragementAudio = createAudio(ENCOURAGEMENT_SRC);
      }
      if (!encouragementAudio) return false;
      encouragementAudio.pause();
      encouragementAudio.currentTime = 0;
      encouragementAudio.muted = !enabled;
      guardPlay(encouragementAudio, encouragementAudio.play());
      return true;
    } catch {
      return false;
    }
  }

  return {
    isEnabled: () => enabled,
    setEnabled,
    toggle: () => setEnabled(!enabled),
    play,
    playMusic,
    stopMusic,
    musicMode: () => desiredMusicMode,
    victory,
    encourage,
    speak,
    stopSpeaking,
  };
}

// The page's player. Browser globals are resolved lazily inside, so this
// is safe to import anywhere, including headless tests.
export const sound = createSoundPlayer();
