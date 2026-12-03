// Idiom Library page: 20 Chinese idioms, filterable by character.
// The assistant calls the same functions as the page's own buttons, through
// site-actions.js, so both follow one set of rules. Operations refuse bad input by
// returning {ok: false, reason, field} and change nothing; they throw only on
// unexpected failures. No operation moves focus.
import { IDIOM_BANK, idiomsForChar } from "./idiom-bank.js";
import { characterIds } from "./bank.js";

let filter = null;
let version = 0;

function shownIdioms() {
  return filter === null ? IDIOM_BANK : idiomsForChar(filter);
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function renderFilter() {
  const bar = document.getElementById("idiom-filter");
  bar.replaceChildren();
  const all = element("button", "All idioms", "filter-pick");
  all.type = "button";
  all.addEventListener("click", () => showAll());
  bar.append(all);
  for (const charId of characterIds()) {
    const button = element("button", charId, "filter-pick");
    button.type = "button";
    button.setAttribute("aria-label", `Idioms with ${charId}`);
    button.addEventListener("click", () => findIdioms(charId));
    bar.append(button);
  }
}

function renderList() {
  const list = document.getElementById("idiom-list");
  list.replaceChildren();
  const shown = shownIdioms();
  document.getElementById("idiom-count").textContent =
    filter === null
      ? `Showing all ${shown.length} idioms.`
      : shown.length === 0
        ? `No idioms with “${filter}” in this bank of 41.`
        : `Showing ${shown.length} idiom${shown.length === 1 ? "" : "s"} with “${filter}”.`;
  for (const entry of shown) {
    const item = element("li", undefined, "idiom");
    const head = element("div");
    head.append(element("strong", `${entry.idiom} `, "idiom-text"), element("span", entry.pinyin));
    item.append(
      head,
      element("p", `${entry.meaning_en} · ${entry.meaning_cn}`),
      element("p", entry.example, "idiom-example"),
    );
    list.append(item);
  }
}

export function getState() {
  return {
    bank: IDIOM_BANK.map((entry) => ({ ...entry, bank_chars: [...entry.bank_chars] })),
    filter,
    shown: shownIdioms().map((entry) => ({ ...entry, bank_chars: [...entry.bank_chars] })),
    version,
    pageFacts: {
      offers: "Lists 20 Chinese idioms (pinyin, meaning, example), filterable by the 31 characters of the Hanzi Tutor draft bank.",
      bankNote: "Draft bank of 41 idioms — Sally has not verified every entry yet.",
    },
  };
}

export function findIdioms(char) {
  if (typeof char !== "string" || !characterIds().includes(char)) {
    return { ok: false, reason: `“${char}” is not one of the 31 characters in the Hanzi Tutor draft bank.`, field: "char" };
  }
  filter = char;
  version++;
  renderList();
  const idioms = idiomsForChar(char);
  return { ok: true, char, count: idioms.length, idioms: idioms.map((entry) => ({ ...entry, bank_chars: [...entry.bank_chars] })), version };
}

export function showAll() {
  filter = null;
  version++;
  renderList();
  return { ok: true, count: IDIOM_BANK.length, idioms: IDIOM_BANK.map((entry) => ({ ...entry, bank_chars: [...entry.bank_chars] })), version };
}

export const App = {
  page: {
    getState,
    findIdioms,
    showAll,
    characterIds,
  },
};

renderFilter();
renderList();
