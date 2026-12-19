import { type Locale } from '../constants/locale.js';
import {
  CREATURE_RANK_NAMES_EN,
  CREATURE_RANK_NAMES_ZH,
  NPC_FLAG_LABELS_EN,
  NPC_FLAG_LABELS_ZH,
  NPC_VENDOR_MASK,
  UNIT_CLASS_NAMES_EN,
  UNIT_CLASS_NAMES_ZH,
} from '../constants/game.js';

export function getCreatureRankName(rankType: number, locale: Locale): string {
  return (locale === 'en-US' ? CREATURE_RANK_NAMES_EN : CREATURE_RANK_NAMES_ZH)[rankType] ?? '';
}

export function getUnitClassName(unitClass: number, locale: Locale): string {
  return (locale === 'en-US' ? UNIT_CLASS_NAMES_EN : UNIT_CLASS_NAMES_ZH)[unitClass] ?? '';
}

/** 商人位由多个子位组成，折叠为单个标签后按最低子位（0x80）参与升序排列，避免标签堆叠 */
const VENDOR_LABEL: Readonly<Record<Locale, string>> = { 'zh-CN': '商人', 'en-US': 'Vendor' };

function buildNpcFlagLabelEntries(
  labels: Readonly<Record<number, string>>,
  vendor: string,
): ReadonlyArray<readonly [number, string]> {
  const entries: [number, string][] = Object.entries(labels).map(([bit, label]) => [
    Number(bit),
    label,
  ]);
  entries.push([0x00000080, vendor]);
  return entries.sort(([a], [b]) => a - b);
}

const NPC_FLAG_LABEL_ENTRIES: Readonly<Record<Locale, ReadonlyArray<readonly [number, string]>>> = {
  'zh-CN': buildNpcFlagLabelEntries(NPC_FLAG_LABELS_ZH, VENDOR_LABEL['zh-CN']),
  'en-US': buildNpcFlagLabelEntries(NPC_FLAG_LABELS_EN, VENDOR_LABEL['en-US']),
};

/** 职能标签按位值升序输出；商人位（任一子位）折叠为单个商人标签 */
export function getNpcFlagLabels(npcFlags: number, locale: Locale): string[] {
  if (!Number.isInteger(npcFlags) || npcFlags <= 0) return [];
  const labels: string[] = [];
  for (const [mask, label] of NPC_FLAG_LABEL_ENTRIES[locale]) {
    const hit =
      mask === 0x00000080 ? (npcFlags & NPC_VENDOR_MASK) !== 0 : (npcFlags & mask) === mask;
    if (hit) labels.push(label);
  }
  return labels;
}
