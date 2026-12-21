// 汉字问答 — prebuilt Q&A bank UI. No login, no live service: every answer
// is written in advance in qa-data.js. Students pick a category or search a
// keyword, then tap a question to see its answer.
import { QA_BANK, QA_CATEGORIES, searchQa } from "./qa-data.js?v=20261221j";

let activeCategory = "全部";
let openQuestion = null;

/** Render category chips, the question list and the result count. */
function renderQa() {
  const chipsBox = document.getElementById("qa-categories");
  const listBox = document.getElementById("qa-list");
  const countBox = document.getElementById("qa-count");
  const input = document.getElementById("qa-search");
  if (!chipsBox || !listBox) return;
  chipsBox.replaceChildren();
  for (const category of QA_CATEGORIES) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "qa-chip" + (category === activeCategory ? " qa-chip-active" : "");
    chip.textContent = category;
    chip.setAttribute("aria-pressed", String(category === activeCategory));
    chip.addEventListener("click", () => {
      activeCategory = category;
      renderQa();
    });
    chipsBox.appendChild(chip);
  }
  const results = searchQa(input ? input.value : "", activeCategory);
  if (countBox) {
    countBox.textContent = results.length
      ? `找到 ${results.length} 个问题，点问题看答案。`
      : "没有找到。换一个字或词试试，比如：包、水、成语。";
  }
  listBox.replaceChildren();
  for (const entry of results) {
    const card = document.createElement("div");
    card.className = "qa-card";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "qa-question";
    const expanded = openQuestion === entry.question;
    button.setAttribute("aria-expanded", String(expanded));
    const label = document.createElement("span");
    label.textContent = entry.question;
    const arrow = document.createElement("span");
    arrow.className = "qa-arrow";
    arrow.textContent = expanded ? "▾" : "▸";
    button.appendChild(label);
    button.appendChild(arrow);
    button.addEventListener("click", () => {
      openQuestion = expanded ? null : entry.question;
      renderQa();
    });
    card.appendChild(button);
    const hints = document.createElement("p");
    hints.className = "qa-hints";
    hints.textContent = `${entry.category} · 关键词：${entry.keywords.slice(0, 5).join("、")}`;
    card.appendChild(hints);
    if (expanded) {
      const answer = document.createElement("p");
      answer.className = "qa-answer";
      answer.textContent = entry.answer;
      card.appendChild(answer);
    }
    listBox.appendChild(card);
  }
}

/** Wire the search box and first render. Safe when the section is absent. */
export function initQa() {
  const input = document.getElementById("qa-search");
  if (!input || input.dataset.qaWired) return;
  input.dataset.qaWired = "1";
  input.addEventListener("input", renderQa);
  renderQa();
}

export { QA_BANK, searchQa };
