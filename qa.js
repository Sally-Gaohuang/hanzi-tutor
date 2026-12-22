// 汉字问答 UI: 2700 pre-written Q&As (qa-bank.json, loaded lazily).
// Category chips (10类) + family filter + keyword search; single-char
// search shows popular questions first with 查看全部100; list renders
// 20 at a time so the page never dumps 2700 DOM nodes.
import { QA_CATEGORIES, QA_FAMILIES, QA_CHARS, loadQaBank, searchQa }
  from "./qa-data.js?v=20261222j";

const PAGE = 20;
let bank = null;
let activeCategory = "全部";
let activeFamily = "全部家族";
let openId = null;
let shown = PAGE;
let showAllForChar = false;

function chips(box, items, active, onPick) {
  box.replaceChildren();
  for (const item of items) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "qa-chip" + (item === active ? " qa-chip-active" : "");
    chip.textContent = item.replace(/^[A-J]\s+/, "");
    chip.setAttribute("aria-pressed", String(item === active));
    chip.addEventListener("click", () => onPick(item));
    box.appendChild(chip);
  }
}

function renderQa() {
  const catBox = document.getElementById("qa-categories");
  const famBox = document.getElementById("qa-families");
  const listBox = document.getElementById("qa-list");
  const countBox = document.getElementById("qa-count");
  const moreBtn = document.getElementById("qa-more");
  const input = document.getElementById("qa-search");
  if (!catBox || !listBox) return;
  chips(catBox, QA_CATEGORIES, activeCategory, (c) => {
    activeCategory = c; shown = PAGE; showAllForChar = false; renderQa();
  });
  if (famBox) chips(famBox, QA_FAMILIES, activeFamily, (f) => {
    activeFamily = f; shown = PAGE; showAllForChar = false; renderQa();
  });
  if (!bank) {
    if (countBox) countBox.textContent = "正在打开问答题库…";
    return;
  }
  const keyword = input ? input.value.trim() : "";
  let results = searchQa(bank, keyword, activeCategory, activeFamily);
  const singleChar = keyword.length === 1 && QA_CHARS.includes(keyword)
    && activeCategory === "全部" && activeFamily === "全部家族";
  let popularOnly = false;
  if (singleChar && showAllForChar) {
    // “全部100” means this character's own 100 — not other entries that
    // merely mention it in keywords/answers (请 used to show 183).
    results = results.filter((e) => e.char === keyword);
  }
  if (singleChar && !showAllForChar) {
    const popular = results.filter((e) => e.char === keyword && e.popular);
    if (popular.length) { results = popular; popularOnly = true; }
  }
  if (countBox) {
    countBox.textContent = !results.length
      ? "没有找到。换一个字或词试试，比如：跑、pao、意思、组词。"
      : popularOnly
        ? `「${keyword}」热门问题 ${results.length} 个，点问题看答案。`
        : singleChar && showAllForChar
          ? `「${keyword}」全部 ${results.length} 个问题，点问题看答案。`
          : `找到 ${results.length} 个问题，点问题看答案。`;
  }
  listBox.replaceChildren();
  for (const entry of results.slice(0, shown)) {
    const card = document.createElement("div");
    card.className = "qa-card";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "qa-question";
    const expanded = openId === entry.id;
    button.setAttribute("aria-expanded", String(expanded));
    const label = document.createElement("span");
    label.textContent = entry.question;
    const arrow = document.createElement("span");
    arrow.className = "qa-arrow";
    arrow.textContent = expanded ? "▾" : "▸";
    button.appendChild(label);
    button.appendChild(arrow);
    button.addEventListener("click", () => {
      openId = expanded ? null : entry.id;
      renderQa();
    });
    card.appendChild(button);
    const hints = document.createElement("p");
    hints.className = "qa-hints";
    hints.textContent = `${entry.category.replace(/^[A-J]\s+/, "")} · ${entry.family}家族`;
    card.appendChild(hints);
    if (expanded) {
      const answer = document.createElement("p");
      answer.className = "qa-answer";
      answer.textContent = entry.answer;
      card.appendChild(answer);
    }
    listBox.appendChild(card);
  }
  if (moreBtn) {
    if (popularOnly) {
      moreBtn.hidden = false;
      moreBtn.textContent = `查看「${keyword}」全部100个问题`;
      moreBtn.onclick = () => { showAllForChar = true; shown = PAGE; renderQa(); };
    } else if (results.length > shown) {
      moreBtn.hidden = false;
      moreBtn.textContent = `看更多（还有 ${results.length - shown} 个）`;
      moreBtn.onclick = () => { shown += PAGE; renderQa(); };
    } else {
      moreBtn.hidden = true;
    }
  }
}

export function initQa() {
  const input = document.getElementById("qa-search");
  if (!input || input.dataset.qaWired) return;
  input.dataset.qaWired = "1";
  input.addEventListener("input", () => {
    shown = PAGE; showAllForChar = false; renderQa();
  });
  renderQa();
  loadQaBank().then((entries) => { bank = entries; renderQa(); })
    .catch(() => {
      const countBox = document.getElementById("qa-count");
      if (countBox) countBox.textContent = "题库打开失败，请刷新页面再试。";
    });
}

export { loadQaBank, searchQa };
