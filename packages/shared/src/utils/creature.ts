import {
  CREATURE_RANK_NAMES_ZH,
  NPC_FLAG_LABELS_ZH,
  NPC_VENDOR_MASK,
  UNIT_CLASS_NAMES_ZH,
} from '../constants/game.js';

export function getCreatureRankNameZh(rankType: number): string {
  return CREATURE_RANK_NAMES_ZH[rankType] ?? '';
}

export function getUnitClassNameZh(unitClass: number): string {
  return UNIT_CLASS_NAMES_ZH[unitClass] ?? '';
}

const NPC_FLAG_LABEL_ENTRIES = [
  ...Object.entries(NPC_FLAG_LABELS_ZH).map(([bit, label]) => [Number(bit), label] as const),
  // 商人位由多个子位组成，折叠后按最低子位（0x80）参与升序排列，避免标签堆叠
  [0x00000080, '商人'] as const,
].sort(([a], [b]) => a - b);

/** 职能标签按位值升序输出；商人位（任一子位）折叠为单个「商人」标签 */
export function getNpcFlagLabelsZh(npcFlags: number): string[] {
  if (!Number.isInteger(npcFlags) || npcFlags <= 0) return [];
  const labels: string[] = [];
  for (const [mask, label] of NPC_FLAG_LABEL_ENTRIES) {
    const hit =
      mask === 0x00000080 ? (npcFlags & NPC_VENDOR_MASK) !== 0 : (npcFlags & mask) === mask;
    if (hit) labels.push(label);
  }
  return labels;
}
