import type { BoardEncounter, Encounter } from "@/types/er-live";
import type { CaseOps } from "@/types/er-ops";

const TITLES = /^(นาย|นางสาว|นาง|น\.ส\.|ด\.ช\.|ด\.ญ\.|เด็กชาย|เด็กหญิง|พระ|Mr\.?|Mrs\.?|Ms\.?)\s*/i;

const segmenter = new Intl.Segmenter("th", { granularity: "grapheme" });

function maskWord(word: string): string {
  // Graphemes, so a Thai vowel or tone mark is never split from its consonant.
  const letters = Array.from(segmenter.segment(word), (s) => s.segment);
  return `${letters.slice(0, 2).join("")}***`;
}

/** The TV is visible to anyone walking past, so names never reach the browser in full. */
export function maskName(name: string | null): string {
  if (!name?.trim()) return "ไม่ทราบชื่อ";
  const words = name.trim().replace(TITLES, "").split(/\s+/).filter(Boolean);
  if (words.length === 0) return "ไม่ทราบชื่อ";
  const [first, ...rest] = words;
  const last = rest.at(-1);
  return last ? `${maskWord(first)} ${Array.from(segmenter.segment(last))[0].segment}.` : maskWord(first);
}

export function toBoardEncounter(
  encounter: Encounter,
  ops: CaseOps,
  reportedLeft: BoardEncounter["reportedLeft"] = null
): BoardEncounter {
  const { name, hn, ...clinical } = encounter;
  return { ...clinical, displayName: maskName(name), hnTail: hn ? hn.slice(-4) : null, ops, reportedLeft };
}
