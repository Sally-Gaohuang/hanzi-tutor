// Radical-race decompositions for Hanzi Tutor.
// DRAFT — decompositions need Sally's review before the site goes live.
// The bank is a draft too; these splits are teaching decompositions (how the parts
// look and are named when teaching the character), not a claim about etymology.
//
// COUNT NOTE: the race pool below has 22 characters, not 21. The bank has 31
// characters; 9 are single-component and excluded (书 水 山 日 月 人 大 小 心),
// which leaves 22. Flagged for Sally together with the splits below.
//
// REVIEW FLAGS (do not silently ship these):
// - 生 = 牛 + 一: a teaching mnemonic. Component-exact would be 丿 + 一 + 土
//   (牛 ends in a hook stroke, 生 uses a straight vertical). Needs Sally's call.
// - 乐 = 丿 + 幺 + 木: a teaching split. The parts overlap in the glyph — the 木
//   is a reduced form (no top strokes) — so this is not a stroke-exact split.
// - 平 = 干 + 丷: a teaching split. 丷 ends in a dot, but 平 ends in a vertical
//   stroke, and the stroke order differs.
// - 友 = 𠂇 + 又: 𠂇 (U+20083, CJK Extension B) may not render in every phone
//   font. Check it shows on Sally's phone before the site goes live.
// - 学 = ⺍ + 子: ⺍ (U+2E8D) is a component form, not a character of its own.
//   Same font check as 𠂇.
// Everything else in the table follows standard radical analysis.

export const RACE_COMPONENTS = [
  { id: "明", components: ["日", "月"], review: null },
  { id: "好", components: ["女", "子"], review: null },
  { id: "爱", components: ["爫", "冖", "心", "夊"], review: null },
  { id: "家", components: ["宀", "豕"], review: null },
  { id: "天", components: ["一", "大"], review: null },
  { id: "地", components: ["土", "也"], review: null },
  { id: "生", components: ["牛", "一"], review: "teaching mnemonic; component-exact would be 丿 + 一 + 土" },
  { id: "高", components: ["亠", "口", "冋"], review: null },
  { id: "新", components: ["立", "木", "斤"], review: null },
  { id: "老", components: ["耂", "匕"], review: null },
  { id: "朋", components: ["月", "月"], review: null },
  { id: "友", components: ["𠂇", "又"], review: "𠂇 (U+20083) may not render in every phone font" },
  { id: "想", components: ["木", "目", "心"], review: null },
  { id: "看", components: ["手", "目"], review: null },
  { id: "听", components: ["口", "斤"], review: null },
  { id: "说", components: ["讠", "兑"], review: null },
  { id: "读", components: ["讠", "卖"], review: null },
  { id: "写", components: ["冖", "与"], review: null },
  { id: "乐", components: ["丿", "幺", "木"], review: "teaching split; parts overlap in the glyph (reduced 木)" },
  { id: "平", components: ["干", "丷"], review: "teaching split; 丷 ends in a dot, 平 ends in a vertical stroke" },
  { id: "安", components: ["宀", "女"], review: null },
  { id: "学", components: ["⺍", "子"], review: "⺍ (U+2E8D) is a component form, not a character; font check needed" },
];

// Single-component bank characters, excluded from the race because they cannot
// be split. They may still appear as components of other characters.
export const EXCLUDED_SINGLE_COMPONENT = ["书", "水", "山", "日", "月", "人", "大", "小", "心"];

export function componentsFor(id) {
  const entry = RACE_COMPONENTS.find((item) => item.id === id);
  return entry ? [...entry.components] : null;
}

export function raceIds() {
  return RACE_COMPONENTS.map((entry) => entry.id);
}

export function allRaceComponents() {
  return [...new Set(RACE_COMPONENTS.flatMap((entry) => entry.components))];
}
