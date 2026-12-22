// Mounts the assistant inside the existing page. Load it with:
//   <script type="module" src="site.js?v=20261222j"></script>
// The page needs the mount markup from assistant-section.html.
// This site has no irreversible action, so DIALOGS is empty and review() sends every
// action to the runtime's own dialog, including partner calls.

/**
 * Boots the browser runtime in the page's assistant section.
 *
 * It points the runtime at this folder, so the manifest, network and actions load from
 * the same place as the page.
 */
export class AssistantMount {
  /**
   * The first chat message once the visitor has a key: what the assistant can do here.
   */
  static GREETING = "你好！我是汉字老师。我可以带你认 27 个形声字（拼音、意思、组词），陪你玩偏旁密码闯关和拼字竞速，出小测验考你，还能帮你查成语。点上面的问题，或者直接打字问我。";

  /**
   * The confirmation dialog's words for each irreversible action. Name each button after
   * what it does, so that "Cancel" never has two meanings. With no irreversible action,
   * leave this empty.
   */
  static DIALOGS = {};

  /**
   * Boot the runtime and report the result in the status line.
   *
   * :return: The runtime engine, or null when boot failed.
   */
  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      // Load the runtime here, so a missing or broken runtime is reported too.
      const { boot } = await import("./runtime/index.js?v=20261222j");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js?v=20261222j", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;
      // Without a key the chat cannot answer yet. This is the same test as the
      // runtime's "API key required" badge in runtime/ui.js.
      const needsKey = !booted.engine.mockLLM
        && (!booted.engine.byokKey || booted.engine.byokKey === "demo");
      AssistantMount.needsKey = needsKey;
      // A saved login is not proof the service works (it may have expired).
      // Stay neutral until the first successful answer verifies it.
      AssistantMount.setConnectionState(needsKey ? "needs-login" : "saved-unverified");
      AssistantMount.watchConnection(booted.trace);
      AssistantMount.plainWords();
      AssistantMount.renderConnectionStatus();
      AssistantMount.wireChips();
      if (!needsKey) {
        AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      // The page must keep working without the assistant.
      status.textContent = "老师暂时来不了，你可以先自己玩游戏。";
      console.error("Assistant startup failed", error);
      AssistantMount.showInitRetry();
      return null;
    }
  }

  /**
   * Replace the runtime's general first chat message with GREETING. "New chat" keeps the
   * first message, so the greeting stays for the whole visit.
   */
  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = AssistantMount.GREETING;
    }
  }

  /**
   * Turn a raw provider/runtime error into plain Chinese a student understands.
   * Students never see HTTP codes, JSON, or words like LLM / API key.
   *
   * :param raw: The error text the runtime produced.
   * :return: The friendly message to show instead.
   */
  static friendlyError(raw) {
    return AssistantMount.classifyError(raw).message;
  }

  /**
   * Sort a raw error into a kind a student can act on, with its own plain
   * message. Auth, quota, network and server failures must not all read
   * "还差一步：连上 AI" — each needs a different next step.
   *
   * :param raw: The error text the runtime produced.
   * :return: {kind, message} — kind is auth/quota/network/server/setup/ok/unknown.
   */
  static classifyError(raw) {
    const t = String(raw || "");
    if (/connected to (otari|openrouter)/i.test(t)) {
      return { kind: "ok", message: "连上了！现在可以直接打字问汉字老师了。" };
    }
    if (/401|403|invalid api key|incorrect api key|unauthorized|authentication|invalid.*key|key.*invalid|sign-in (failed|was not finished)|access_denied/i.test(t)) {
      return { kind: "auth", message: "登录过期了。点「重新登录」，登录一次就能继续问。" };
    }
    if (/402|insufficient_funds|insufficient funds|payment required|no balance|balance is (zero|empty)|out of (credit|funds)/i.test(t)) {
      return { kind: "balance", message: "这个账号没有余额了，所以老师暂时答不了。游戏本身免费，照常玩；想问老师，账号里需要有余额。" };
    }
    if (/429|rate.?limit|too many requests|quota|insufficient.*(credit|balance|quota)/i.test(t)) {
      return { kind: "quota", message: "问得太快了，或者今天的免费次数用完了。等一会儿再试。" };
    }
    if (/failed to fetch|network|timeout|timed out|abort|couldn.t connect|connection|offline|dns|LLM_NETWORK_ERROR/i.test(t)) {
      return { kind: "network", message: "网络连不上。检查网络后，再问一次。" };
    }
    if (/HTTP 5\d\d|internal server error|bad gateway|service unavailable|overloaded/i.test(t)) {
      return { kind: "server", message: "AI 那边暂时忙不过来。等一分钟，再问一次。" };
    }
    if (/needs a model|model name|not published by this upstream|api key is ready|model is ready/i.test(t)) {
      return { kind: "setup", message: "还差一步设置。点「重新登录」连一次，就能继续问。" };
    }
    if (/to start,|api key required|add an ai provider|sign-in|sign in|not finished/i.test(t)) {
      return { kind: "setup", message: "先连上 AI：点下面的登录按钮，登录一次就能问了。" };
    }
    return { kind: "unknown", message: "出了点小问题。再问一次；还不行就点「重新登录」。" };
  }

  // One source of truth for connection status: the top status line and the
  // chat badge always say the same thing, and "ready" is claimed only after
  // a real answer came back (verified), never from a saved login alone.
  static STATUS_WORDS = {
    "needs-login": { top: "还差一步：连上 AI 就能开始问", badge: "还差一步：连上 AI" },
    "saved-unverified": { top: "登录已保存，问第一题确认连通", badge: "已登录，待确认" },
    "verified": { top: "老师准备好了，可以开始问了", badge: "可以开始问了" },
    "auth-failed": { top: "登录过期了，重新登录一次", badge: "登录过期了" },
    "unavailable": { top: "AI 暂时连不上，等一会儿再问", badge: "暂时连不上" },
    "no-balance": { top: "这个账号没有余额了，老师暂时答不了", badge: "账号没有余额" },
  };

  static connectionState = "needs-login";

  static setConnectionState(state) {
    AssistantMount.connectionState = state;
    AssistantMount.needsKey = state === "needs-login" || state === "auth-failed";
    AssistantMount.renderConnectionStatus();
  }

  static renderConnectionStatus() {
    const words = AssistantMount.STATUS_WORDS[AssistantMount.connectionState]
      || AssistantMount.STATUS_WORDS["needs-login"];
    const status = document.querySelector("#assistant-status");
    if (status && status.textContent !== words.top) status.textContent = words.top;
    const badge = document.querySelector("#agent-app .ns-llmbadge");
    if (badge) {
      if (badge.textContent !== words.badge) badge.textContent = words.badge;
      badge.removeAttribute("title");
    }
    // The login card comes back whenever login is needed again; it is never
    // hidden for good just because a login was saved once.
    const setup = document.querySelector(".assistant-setup");
    if (setup) {
      if (AssistantMount.needsKey) setup.removeAttribute("hidden");
      else setup.setAttribute("hidden", "");
    }
  }

  /**
   * Follow real model calls: first success verifies the connection, a
   * failure names its kind and brings the login card back when needed.
   * Raw errors go to the console for troubleshooting, never to students.
   */
  static watchConnection(trace) {
    if (!trace?.addEventListener) return;
    trace.addEventListener("event", (e) => {
      const ev = e.detail;
      if (!ev || ev.kind !== "model_call" || ev.phase !== "end") return;
      if (ev.status === "error") {
        console.error("AI connection error (raw):", ev.error);
        const { kind } = AssistantMount.classifyError(ev.error);
        if (kind === "balance") {
          AssistantMount.setConnectionState("no-balance");
        } else if (kind === "auth" || kind === "setup") {
          AssistantMount.setConnectionState("auth-failed");
        } else if (AssistantMount.connectionState !== "verified") {
          AssistantMount.setConnectionState("unavailable");
        }
        // Even after a verified session, surface the failure kind in status
        // without claiming the login is gone.
        if (kind !== "auth" && kind !== "setup" && kind !== "balance"
            && AssistantMount.connectionState === "verified") {
          const status = document.querySelector("#assistant-status");
          if (status) status.textContent = AssistantMount.classifyError(ev.error).message;
        }
      } else if (!ev.mock) {
        AssistantMount.setConnectionState("verified");
      }
    });
  }

  /**
   * AI failed to load at all: offer a reload instead of a dead panel.
   */
  static showInitRetry() {
    const status = document.querySelector("#assistant-status");
    if (!status || document.querySelector(".assistant-init-retry")) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "assistant-init-retry";
    button.textContent = "重新加载老师";
    button.addEventListener("click", () => window.location.reload());
    status.after(button);
  }

  /**
   * Rewrite the runtime's English, technical labels in plain Chinese a student
   * understands at a glance. Only words change; every control keeps working.
   */
  static plainWords() {
    const app = document.querySelector("#agent-app");
    if (!app) return;
    // Login-only connection: the runtime settings stay behind the scenes.
    // Only the two login buttons show; if neither can run here (framed page),
    // fall back to the paste path so the assistant is never a dead end.
    const hideSettings = () => {
      app.querySelectorAll(".ns-settings > summary, .ns-in-use, .ns-settings-body > label, .ns-key-help, .ns-openrouter-key, .ns-otari-key, #ns-apply, .ns-or, .ns-settings-advanced, #ns-profile-hint, #ns-connect-openrouter, .ns-start-actions + .ns-hint").forEach((el) => {
        el.style.setProperty("display", "none", "important");
        el.setAttribute("aria-hidden", "true");
      });
    };
    hideSettings();
    if (typeof MutationObserver !== "undefined") {
      new MutationObserver(hideSettings).observe(app, { childList: true, subtree: true });
    }
    let sweeps = 0;
    const sweepTimer = setInterval(() => { hideSettings(); if (++sweeps > 30) clearInterval(sweepTimer); }, 1000);
    app.querySelector(".ns-settings")?.setAttribute("open", "");
    AssistantMount.renderConnectionStatus();
    // Permanent way back in: a small 「重新登录」that is always visible in
    // the panel, even after a successful login hides the login card.
    if (!document.querySelector(".assistant-relogin")) {
      const relogin = document.createElement("button");
      relogin.type = "button";
      relogin.className = "assistant-relogin";
      relogin.textContent = "重新登录";
      relogin.title = "连不上时，重新登录一次";
      relogin.addEventListener("click", () => {
        const setup = document.querySelector(".assistant-setup");
        setup?.removeAttribute("hidden");
        const login = document.querySelector("#ns-connect-otari");
        if (login) login.click();
        else setup?.scrollIntoView({ behavior: "smooth" });
      });
      const actionsLine = document.querySelector(".assistant-actions-line");
      if (actionsLine) actionsLine.after(relogin);
      else app.append(relogin);
    }
    // Framed page (embedded on possiblehanzi.com): the runtime renders no
    // login button at all there, because sign-in needs its own tab. Offer one
    // tap out to this page in a new tab, where Google sign-in works, so
    // "登录一次" never sits above nothing to tap.
    if (AssistantMount.needsKey && window.top !== window.self
        && !document.querySelector(".assistant-open-own-tab")) {
      const setup = document.querySelector(".assistant-setup");
      if (setup) {
        const link = document.createElement("a");
        link.className = "assistant-open-own-tab";
        link.href = window.location.href.split("#")[0];
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "打开游戏，用 Google 账号登录";
        const privacy = setup.querySelector(".assistant-privacy");
        if (privacy) privacy.before(link);
        else setup.append(link);
      }
    }
    const setText = (selector, text) => {
      const el = app.querySelector(selector);
      if (el) el.textContent = text;
      return el;
    };
    // Chat header: teacher name and a friendly status badge.
    setText(".ns-title", "汉字老师");
    AssistantMount.renderConnectionStatus();
    // First message before a key is connected: welcome, not instructions in English.
    if (AssistantMount.needsKey) {
      const first = app.querySelector("#ns-msgs .ns-msg.bot");
      if (first) {
        first.textContent = "你好！我是汉字老师。我可以带你认 27 个形声字（拼音、意思、组词），陪你玩偏旁密码闯关和拼字竞速，出小测验考你，还能帮你查成语。\n\n第一次用，先在下面「连上 AI」（一分钟就好），然后点上面的问题，或者直接打字问我。";
      }
    }
    // Chat input and buttons.
    const input = app.querySelector("#ns-input");
    if (input) {
      input.placeholder = "打字问汉字老师…";
      input.setAttribute("aria-label", "打字问汉字老师");
      // The official conformance check looks for this marker to find the input.
      input.setAttribute("data-agent-check", "input");
      // While answering, the runtime swaps in an English placeholder; keep it plain.
      if (typeof MutationObserver !== "undefined") {
        new MutationObserver(() => {
          const plain = /agents work|Type a request/i.test(input.placeholder)
            ? (input.placeholder.includes("guidance") ? "老师在想，你可以再补充一句…" : "打字问汉字老师…")
            : null;
          if (plain && input.placeholder !== plain) input.placeholder = plain;
        }).observe(input, { attributes: true, attributeFilter: ["placeholder"] });
      }
    }
    const send = setText("#ns-send", "发送");
    if (send) send.title = "发送问题";
    const newChat = setText("#ns-newchat", "新对话");
    if (newChat) newChat.title = "开始新对话";
    // While the teacher is answering, the runtime renames Send to "Update".
    if (send && typeof MutationObserver !== "undefined") {
      new MutationObserver(() => {
        if (send.textContent === "Update") send.textContent = "补充一句";
        else if (send.textContent === "Send") send.textContent = "发送";
      }).observe(send, { childList: true, characterData: true, subtree: true });
    }
    // Key setup form.
    const labelText = (control, text) => {
      const label = control?.closest("label");
      if (!label) return;
      const span = label.querySelector("span");
      if (span) span.textContent = text;
      else if (label.firstChild) label.firstChild.textContent = `${text} `;
    };
    labelText(app.querySelector("#ns-profile"), "");
    const profileSelect = app.querySelector("#ns-profile");
    const relabelProfile = () => {
      profileSelect?.querySelectorAll("option").forEach((option) => {
        if (option.value === "") option.textContent = "";
      });
    };
    relabelProfile();
    if (profileSelect && typeof MutationObserver !== "undefined") {
      new MutationObserver(relabelProfile).observe(profileSelect, { childList: true });
    }
    app.querySelectorAll(".ns-or").forEach((or) => { or.textContent = "或者"; });
    // "14 website actions connected" line inside the chat.
    app.querySelectorAll("details, summary, div, p").forEach((el) => {
      if (el.children.length === 0 && /website actions connected/.test(el.textContent)) {
        el.textContent = el.textContent.replace(/\d+ website actions connected/, "老师能直接帮你开游戏、出题、批改");
      }
    });
    labelText(app.querySelector("#ns-key"), "登录");
    const keyInput = app.querySelector("#ns-key");
    if (keyInput) keyInput.placeholder = "";
    setText("#ns-apply", "");
    setText("#ns-connect-otari", "用 Google 账号登录");
    setText("#ns-connect-openrouter", "");
    // The "no key yet" help box.
    const help = app.querySelector(".ns-key-help");
    if (help) {
      const strong = help.querySelector("strong");
      if (strong) strong.textContent = "还没有登录？";
      const paragraphs = help.querySelectorAll("p");
      if (paragraphs[0]) paragraphs[0].textContent = "登录一次就能问。";
      if (paragraphs[1]) paragraphs[1].textContent = "点下面的按钮登录。";
      const helpLink = help.querySelector(":scope > a");
      if (helpLink) helpLink.textContent = "";
      help.querySelectorAll(".ns-key-providers small").forEach((small) => {
        small.textContent = small.textContent.includes("Free") ? "有免费额度" : "可能需要付费";
      });
      const hint = help.querySelector(".ns-hint");
      if (hint) hint.textContent = "免费额度有次数限制，不同地区可能不一样。有些服务需要付费。";
    }
    // One-click connect explanations under the buttons.
    app.querySelectorAll(".ns-start-actions + .ns-hint, .ns-settings-body > .ns-hint").forEach((hint) => {
      if (hint.textContent.startsWith("Connect with Otari")) {
        hint.textContent = "点开后用 Google（或邮箱）登录，点同意就好。";
      } else if (hint.textContent.startsWith("Connect with OpenRouter")) {
        hint.textContent = "登录后点同意就好。";
      }
    });
    // Manage-key links.
    const manage = (selector, text, hintText) => {
      const box = app.querySelector(selector);
      if (!box) return;
      const link = box.querySelector("a");
      if (link) link.textContent = text;
      const hint = box.querySelector(".ns-hint");
      if (hint) hint.textContent = hintText;
    };
    manage(".ns-openrouter-key", "管理登录 ↗", "可以取消登录。");
    manage(".ns-otari-key", "管理登录 ↗", "可以取消登录。");
    // Advanced settings: students can ignore these.
    setText(".ns-settings-advanced > summary", "");
    labelText(app.querySelector("#ns-profile-name"), "");
    const profileName = app.querySelector("#ns-profile-name");
    if (profileName) profileName.placeholder = "";
    labelText(app.querySelector("#ns-model"), "");
    const model = app.querySelector("#ns-model");
    if (model) model.placeholder = "";
    labelText(app.querySelector("#ns-router"), "");
    const router = app.querySelector("#ns-router");
    if (router) router.placeholder = "不用填";
    setText("#ns-save-profile", "");
    setText("#ns-delete-profile", "");
    // Hints the runtime rewrites as the visitor types: keep them in plain words too.
    const plainHint = (el) => {
      if (!el || !el.textContent) return;
      const t = el.textContent;
      if (/API key is required/.test(t)) el.textContent = "还没有登录。点上面的按钮登录一次。";
      else if (/^Saved setup/.test(t)) el.textContent = "保存好了。";
      else if (/Saved setups are kept/.test(t)) el.textContent = "登录只存在这个浏览器里。";
      else if (/To start,/.test(t)) el.textContent = "先连上 AI：点上面的登录按钮，登录一次就能问了。";
      else if (/MOCK|mock|router|Provider URL|passes your key|sends your key/.test(t)) el.textContent = "登录只存在你的浏览器里。";
      else if (/Deleted setup/.test(t)) el.textContent = "删掉了。";
      else if (/Connected to|sign-in|not published|needs a model|is ready\. Select/.test(t)) el.textContent = AssistantMount.friendlyError(t);
    };
    ["#ns-profile-hint", "#ns-router-hint"].forEach((selector) => {
      const el = app.querySelector(selector);
      if (!el) return;
      plainHint(el);
      if (typeof MutationObserver !== "undefined") {
        new MutationObserver(() => plainHint(el)).observe(el, { childList: true, characterData: true, subtree: true });
      }
    });
    // The status badge and chat bubbles change while chatting: the runtime writes
    // raw technical errors there ("LLM ERROR — not verified", HTTP codes, JSON).
    // Rewrite every such change into plain words before a student reads it.
    const plainBadge = () => {
      // Badge always mirrors the one connection state, whatever the
      // runtime writes there.
      AssistantMount.renderConnectionStatus();
    };
    plainBadge();
    const badgeEl = app.querySelector(".ns-llmbadge");
    if (badgeEl && typeof MutationObserver !== "undefined") {
      new MutationObserver(plainBadge).observe(badgeEl, { childList: true, characterData: true, subtree: true, attributes: true });
    }
    const technical = /^\s*⚠|LLM (ERROR|ROUTING)|HTTP \d|not verified|business outcome unverified|\{"detail"|sign-in (failed|was not finished)|Connected to (Otari|OpenRouter)/i;
    const plainBubbles = () => {
      app.querySelectorAll("#ns-msgs .ns-msg.bot").forEach((bubble) => {
        if (bubble.classList.contains("ns-turn-status")) return;
        const t = bubble.textContent;
        if (technical.test(t) && !bubble.dataset.plain) {
          bubble.dataset.plain = "1";
          console.error("AI error (raw):", t);
          bubble.textContent = AssistantMount.friendlyError(t);
        }
      });
    };
    plainBubbles();
    const msgs = app.querySelector("#ns-msgs");
    if (msgs && typeof MutationObserver !== "undefined") {
      new MutationObserver(plainBubbles).observe(msgs, { childList: true, characterData: true, subtree: true });
    }
  }

  /**
   * Example questions above the chat: one tap asks. Before AI is connected, a tap
   * fills the question in and points to the connect card instead of sending.
   */
  static wireChips() {
    document.querySelectorAll(".assistant-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const input = document.querySelector("#ns-input");
        if (!input) return;
        input.value = chip.textContent.trim();
        input.dispatchEvent(new Event("input", { bubbles: true }));
        if (AssistantMount.needsKey) {
          document.querySelector(".assistant-setup")?.scrollIntoView({ behavior: "smooth" });
          const status = document.querySelector("#assistant-status");
          if (status) status.textContent = "先连上 AI，问题已经帮你填好了";
        } else {
          document.querySelector("#ns-send")?.click();
        }
      });
    });
  }

  /**
   * Ask the visitor to confirm actions before they run. One of this page's actions listed
   * in DIALOGS gets this page's dialog. Anything else, such as a partner site's action,
   * gets the runtime's own dialog.
   *
   * :param items: The actions waiting for confirmation, each with action, origin, effect
   *   and arguments.
   * :return: True when the visitor confirms.
   * :raises Error: The site's reason, when its own check refuses the action, or when a
   *   chat form bundles one of this page's DIALOGS actions with other actions.
   */
  static async review(items) {
    let confirmed = false;
    const pageOrigin = new URL(document.URL).origin;
    // This page's dialog shows one action with its details and runs the site's own check.
    // A chat form that bundles such an action with others would skip both, so nothing
    // runs.
    if (items.length > 1) {
      for (const item of items) {
        if (item.origin === pageOrigin && Object.hasOwn(AssistantMount.DIALOGS, item.action)) {
          throw new Error(`Nothing ran. "${AssistantMount.DIALOGS[item.action].confirm}" needs its own confirmation, so ask the assistant to do that on its own.`);
        }
      }
    }
    // A partner's action can have the same name as one of this page's. It gets the
    // runtime's dialog, which names the partner's origin, and this page's check never runs.
    const own = items.length === 1 && items[0].origin === pageOrigin;
    if (own && Object.hasOwn(AssistantMount.DIALOGS, items[0].action)) {
      const content = AssistantMount.dialogContent(items[0]);
      if (content.refusal) {
        // A dialog would offer a button that cannot work. The runtime runs nothing
        // and gives the agent this reason as an "Error from tool" message.
        throw new Error(content.refusal);
      }
      confirmed = await new Promise(AssistantMount.openDialog.bind(null, content));
    } else {
      confirmed = await AssistantMount.defaultReview(items);
    }
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  /**
   * Ask the visitor, with the runtime's consent card, whether to contact a partner site.
   * Focus the card while it waits, then put focus back in the chat.
   *
   * :param info: What the card shows, such as the partner's label and host and the request.
   * :return: The card's answer, unchanged: "allow", "always" or "decline". The runtime
   *   allows the call when this returns nothing.
   */
  static async consent(info) {
    // defaultConsent() adds the card at once. The card has no role, and the stylesheet
    // hides the status line while it waits, so name the card and focus its title.
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    // Answering the card removes its buttons, so focus may fall to the page body.
    AssistantMount.keepFocusInChat();
    return decision;
  }

  /**
   * Name the newest consent card after its title, for screen readers. Move focus to that
   * title when focus is in the chat or on the page body, not from the page's own form.
   */
  static focusConsentCard() {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (!title) {
      return;
    }
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    // A visitor typing in the page's own form keeps focus, and their keystrokes.
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) {
      return;
    }
    // tabIndex -1 lets the title take focus. Enter cannot activate a title, so a stray
    // Enter answers nothing.
    title.tabIndex = -1;
    title.focus();
  }

  /**
   * Work out what the dialog says for one action: its words from DIALOGS, the readable
   * details and the exact call. This is plain data, so tests can check it.
   *
   * :param item: An action waiting for confirmation, with action, origin, effect and
   *   arguments.
   * :return: The title, sentence, button labels, details, exact call text and the
   *   site's refusal, if any.
   */
  static dialogContent(item) {
    let details = {};
    try {
      details = AssistantMount.reviewDetails(item.action, item.arguments) || {};
    } catch (error) {
      // The dialog then opens the exact call, and the visitor decides.
      console.error("Could not add details to the confirmation dialog", error);
    }
    return {
      ...AssistantMount.DIALOGS[item.action],
      details: details,
      refusal: details.refusal,
      exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
    };
  }

  /**
   * Give the readable details of one irreversible action, from the page's own read-only
   * operations, so no rule is copied here. This site has no irreversible action, so
   * there are no details to give.
   *
   * :param action: The action name.
   * :param args: The action's arguments.
   * :return: Details by label, {refusal: reason}, or {} when the action has none.
   */
  static reviewDetails(action, args) {
    return {};
  }

  /**
   * Open the confirmation dialog: a question, a plain sentence, the readable details,
   * the exact call under "Technical details", and two buttons.
   *
   * :param content: What the dialog says, from dialogContent().
   * :param resolve: Receives true when the visitor confirms, and false otherwise.
   */
  static openDialog(content, resolve) {
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    dialog.setAttribute("aria-labelledby", "assistant-review-title");
    const heading = document.createElement("h2");
    heading.id = "assistant-review-title";
    heading.textContent = content.title;
    // Start on the heading, which Enter cannot activate, so a stray Enter confirms nothing.
    heading.tabIndex = -1;
    heading.autofocus = true;
    const sentence = document.createElement("p");
    sentence.textContent = content.sentence;
    dialog.append(heading, sentence);
    const exact = document.createElement("details");
    const exactLabel = document.createElement("summary");
    exactLabel.textContent = "Technical details";
    const exactText = document.createElement("pre");
    exactText.textContent = content.exact;
    exact.append(exactLabel, exactText);
    const entries = Object.entries(content.details);
    if (entries.length) {
      const list = document.createElement("dl");
      for (const [label, value] of entries) {
        const term = document.createElement("dt");
        term.textContent = label;
        const description = document.createElement("dd");
        description.textContent = String(value);
        list.append(term, description);
      }
      dialog.append(list);
    } else {
      // Without readable details, open the exact call, so the visitor still sees it.
      exact.open = true;
    }
    const confirmButton = document.createElement("button");
    confirmButton.textContent = content.confirm;
    confirmButton.addEventListener("click", dialog.close.bind(dialog, "confirm"));
    const declineButton = document.createElement("button");
    declineButton.className = "assistant-decline";
    declineButton.textContent = content.decline;
    declineButton.addEventListener("click", dialog.close.bind(dialog, "decline"));
    // Escape also closes the dialog, without "confirm".
    dialog.addEventListener("close", AssistantMount.finishDialog.bind(null, dialog, resolve));
    dialog.append(exact, confirmButton, declineButton);
    document.body.append(dialog);
    dialog.showModal();
  }

  /**
   * Remove the closed dialog and report the visitor's choice.
   *
   * :param dialog: The dialog that just closed.
   * :param resolve: Receives true when the visitor pressed the confirm button.
   */
  static finishDialog(dialog, resolve) {
    dialog.remove();
    resolve(dialog.returnValue === "confirm");
  }

  /**
   * Put focus back in the chat input when a dialog or the consent card left it on the
   * page body. A chat form disables its controls when it is sent, so focus can fall to
   * the body, and the next Tab would start at the top of the page.
   */
  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#ns-input")?.focus();
    }
  }
}

// Boot only in a browser. Node tests import this file to check the dialog's words.
if (typeof window !== "undefined") {
  await AssistantMount.start();
}
