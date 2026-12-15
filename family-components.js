// 形声字 family data for the Radical Race family mode.
// DRAFT — these 12 characters are NEW content: they are NOT in the 31-character
// bank, and Sally has not reviewed them yet. Do not present as verified.
// The splits are teaching decompositions (how the parts look and are named when
// teaching the character), not a claim about etymology.
//
// Each family shares one phonetic component: every member is the phonetic plus
// one radical (骂 takes two 口 tiles). Clues give pinyin + English meaning only:
// a Chinese meaning could contain the answer character, so it is never a clue.
// There is no Chinese meaning in this file; the reveal shows the English
// meaning on its own for family members.
//
// REVIEW FLAGS (do not silently ship these):
// - 刨 has a second reading bào ("to peel; to scrape"), besides páo ("to plane
//   wood; to dig"). The family reading here is páo. Sally to confirm the clue.
// - 刨 = 包 + 刂: the phonetic 包 is on the LEFT and the radical 刂
//   (立刀旁) on the right — the one member whose assembly order is not
//   radical-first. Sally spotted this playing on 15 Dec 2026.
// - 骂 = 口 + 口 + 马: the two 口 tiles are a teaching split (the top is the
//   combined form 吅). Same duplicate-tile handling as 朋 = 月 + 月.
// Everything else follows standard radical analysis.
export const FAMILIES = [
  {
    id: "包",
    phonetic: "包",
    pinyin: "bāo",
    label: "包字家族",
    members: [
      { id: "炮", pinyin: "pào", meaning_en: "firecracker; cannon", components: ["火", "包"] },
      { id: "跑", pinyin: "pǎo", meaning_en: "to run", components: ["足", "包"] },
      { id: "抱", pinyin: "bào", meaning_en: "to hug; to hold", components: ["扌", "包"] },
      { id: "泡", pinyin: "pào", meaning_en: "bubble; to soak", components: ["氵", "包"] },
      { id: "刨", pinyin: "páo", meaning_en: "to plane (wood); to dig", components: ["包", "刂"] },
      { id: "袍", pinyin: "páo", meaning_en: "robe; gown", components: ["衤", "包"] },
    ],
  },
  {
    id: "马",
    phonetic: "马",
    pinyin: "mǎ",
    label: "马字家族",
    members: [
      { id: "吗", pinyin: "ma", meaning_en: "question particle", components: ["口", "马"] },
      { id: "妈", pinyin: "mā", meaning_en: "mother", components: ["女", "马"] },
      { id: "骂", pinyin: "mà", meaning_en: "to scold", components: ["口", "口", "马"] },
      { id: "码", pinyin: "mǎ", meaning_en: "number; code", components: ["石", "马"] },
      { id: "蚂", pinyin: "mǎ", meaning_en: "ant", components: ["虫", "马"] },
      { id: "玛", pinyin: "mǎ", meaning_en: "agate (as in 玛瑙)", components: ["王", "马"] },
    ],
  },
];

export function familyById(id) {
  return FAMILIES.find((family) => family.id === id) || null;
}

export function familyIds() {
  return FAMILIES.map((family) => family.id);
}

export function familyMember(familyId, charId) {
  const family = familyById(familyId);
  if (!family) {
    return null;
  }
  return family.members.find((member) => member.id === charId) || null;
}

export function familyMemberIds(familyId) {
  const family = familyById(familyId);
  return family ? family.members.map((member) => member.id) : [];
}

export function allFamilyMembers() {
  return FAMILIES.flatMap((family) =>
    family.members.map((member) => ({ ...member, familyId: family.id })),
  );
}
