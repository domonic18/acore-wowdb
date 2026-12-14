export const LOOT_MAX_DEPTH = 8;

const MAX_REFERENCE_CHAIN_LENGTH = 128;

/** 纯函数入参：与 creature_loot_template / reference_loot_template 字段对应 */
export interface LootEntryInput {
  readonly item: number;
  readonly reference: number;
  readonly chance: number;
  readonly questRequired: boolean;
  readonly lootMode: number;
  readonly groupId: number;
  readonly minCount: number;
  readonly maxCount: number;
}

export interface ExpandedLootItem {
  readonly itemId: number;
  /** 百分比 [0, 100]，保留 4 位小数（匹配 DECIMAL(7,4)） */
  readonly dropChance: number;
  readonly minCount: number;
  readonly maxCount: number;
  readonly lootMode: number;
  /** 本轮统一留空串；后续接入 MapDifficulty.dbc 后填充 10N/25H 等标签 */
  readonly difficultyTag: string;
  readonly isQuestRequired: boolean;
  /** 引用路径 `ref1>ref2`，直接掉落为 null */
  readonly referenceChain: string | null;
}

/** 内部计算用概率节点（probability ∈ [0, 1]） */
interface LootLeaf {
  readonly itemId: number;
  readonly probability: number;
  readonly minCount: number;
  readonly maxCount: number;
  readonly lootMode: number;
  readonly questRequired: boolean;
  readonly chain: readonly number[];
  readonly dominantProb: number;
}

interface BranchResult {
  readonly leaves: readonly LootLeaf[];
  /** 若本次展开命中环或深度截断，则结果依赖调用栈上下文，不可写入全局记忆化缓存 */
  readonly contextDependent: boolean;
}

export interface LootExpander {
  expand(entries: readonly LootEntryInput[]): ExpandedLootItem[];
}

function clamp01(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function roundChancePct(probability: number): number {
  const pct = clamp01(probability) * 100;
  return Math.round(pct * 10000) / 10000;
}

function formatChain(chain: readonly number[]): string | null {
  if (chain.length === 0) return null;
  const joined = chain.join('>');
  return joined.length <= MAX_REFERENCE_CHAIN_LENGTH
    ? joined
    : joined.slice(0, MAX_REFERENCE_CHAIN_LENGTH);
}

/** 同一互斥组内多条分支产出同一物品时互斥相加；跨组/独立条目按 1 - Π(1 - p) 合并 */
function mergeLeaves(leaves: readonly LootLeaf[], mode: 'exclusive' | 'independent'): LootLeaf[] {
  const byKey = new Map<string, LootLeaf>();

  for (const leaf of leaves) {
    if (leaf.probability <= 0) continue;
    const key = `${leaf.itemId}:${leaf.lootMode}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, leaf);
      continue;
    }

    const mergedProb =
      mode === 'exclusive'
        ? clamp01(existing.probability + leaf.probability)
        : clamp01(1 - (1 - existing.probability) * (1 - leaf.probability));

    const keepNewChain = leaf.dominantProb > existing.dominantProb;
    byKey.set(key, {
      itemId: existing.itemId,
      probability: mergedProb,
      minCount: Math.min(existing.minCount, leaf.minCount),
      maxCount: Math.max(existing.maxCount, leaf.maxCount),
      lootMode: existing.lootMode,
      questRequired: existing.questRequired && leaf.questRequired,
      chain: keepNewChain ? leaf.chain : existing.chain,
      dominantProb: Math.max(existing.dominantProb, leaf.dominantProb),
    });
  }

  return Array.from(byKey.values());
}

/**
 * 解析互斥组（GroupId > 0）的有效概率：
 * 按 AzerothCore LootGroup::Roll，显式概率先依次瓜分 [0, 100)，剩余概率由 Chance=0 均分。
 */
function resolveGroupProbabilities(
  groupEntries: readonly LootEntryInput[],
): Array<{ readonly entry: LootEntryInput; readonly prob: number }> {
  let explicitSum = 0;
  const explicit: Array<{ readonly entry: LootEntryInput; readonly prob: number }> = [];
  const equalChanced: LootEntryInput[] = [];

  for (const entry of groupEntries) {
    if (entry.chance > 0) {
      const remaining = Math.max(0, 100 - explicitSum);
      const effectivePct = Math.min(entry.chance, remaining);
      explicitSum += effectivePct;
      if (effectivePct > 0) {
        explicit.push({ entry, prob: clamp01(effectivePct / 100) });
      }
    } else {
      equalChanced.push(entry);
    }
  }

  if (equalChanced.length === 0) return explicit;

  const remainingPct = Math.max(0, 100 - explicitSum);
  if (remainingPct <= 0) return explicit;

  const eachProb = clamp01(remainingPct / equalChanced.length / 100);
  if (eachProb <= 0) return explicit;

  for (const entry of equalChanced) {
    explicit.push({ entry, prob: eachProb });
  }
  return explicit;
}

/**
 * 构建带记忆化的掉落展开器（纯内存、无 I/O）。
 * 全量同步对数千个生物共用同一张 reference_loot_template 时，复用单个实例可避免重复递归。
 */
export function createLootExpander(
  referenceMap: ReadonlyMap<number, readonly LootEntryInput[]>,
): LootExpander {
  const refMemo = new Map<string, readonly LootLeaf[]>();

  function expandEntry(
    entry: LootEntryInput,
    entryProb: number,
    effectiveLootMode: number,
    depth: number,
    visited: Set<number>,
  ): BranchResult {
    if (entryProb <= 0 || effectiveLootMode === 0) {
      return { leaves: [], contextDependent: false };
    }

    if (entry.reference > 0) {
      const refId = entry.reference;
      if (depth >= LOOT_MAX_DEPTH || visited.has(refId)) {
        return { leaves: [], contextDependent: true };
      }

      const refEntries = referenceMap.get(refId);
      if (!refEntries || refEntries.length === 0) {
        return { leaves: [], contextDependent: false };
      }

      const cacheKey = `${refId}:${effectiveLootMode}`;
      let childLeaves = refMemo.get(cacheKey);
      let contextDependent = false;

      if (!childLeaves) {
        visited.add(refId);
        const childResult = expandTemplate(refEntries, effectiveLootMode, depth + 1, visited);
        visited.delete(refId);
        childLeaves = childResult.leaves;
        contextDependent = childResult.contextDependent;
        if (!contextDependent) {
          refMemo.set(cacheKey, childLeaves);
        }
      }

      const repeatCount = Math.max(1, entry.minCount);
      const scaled: LootLeaf[] = [];
      for (const leaf of childLeaves) {
        const atLeastOnce = 1 - Math.pow(1 - leaf.probability, repeatCount);
        const combined = clamp01(entryProb * atLeastOnce);
        if (combined <= 0) continue;
        scaled.push({
          itemId: leaf.itemId,
          probability: combined,
          minCount: leaf.minCount,
          maxCount: leaf.maxCount,
          lootMode: leaf.lootMode,
          questRequired: entry.questRequired || leaf.questRequired,
          chain: [refId, ...leaf.chain],
          dominantProb: combined,
        });
      }

      return { leaves: scaled, contextDependent };
    }

    if (entry.item <= 0) {
      return { leaves: [], contextDependent: false };
    }

    const leaf: LootLeaf = {
      itemId: entry.item,
      probability: entryProb,
      minCount: Math.max(1, entry.minCount),
      maxCount: Math.max(Math.max(1, entry.minCount), entry.maxCount),
      lootMode: effectiveLootMode,
      questRequired: entry.questRequired,
      chain: [],
      dominantProb: entryProb,
    };
    return { leaves: [leaf], contextDependent: false };
  }

  function expandTemplate(
    entries: readonly LootEntryInput[],
    inheritedLootMode: number | null,
    depth: number,
    visited: Set<number>,
  ): BranchResult {
    let contextDependent = false;
    const independentLeaves: LootLeaf[] = [];
    const groups = new Map<string, { lootMode: number; entries: LootEntryInput[] }>();

    for (const entry of entries) {
      if (entry.lootMode === 0) continue;
      // reference 内部默认 LootMode=1 继承外层模式；显式特殊模式保留自身位掩码
      const effectiveLootMode =
        inheritedLootMode !== null && entry.lootMode === 1 ? inheritedLootMode : entry.lootMode;

      if (entry.groupId === 0) {
        const prob = clamp01(entry.chance / 100);
        const result = expandEntry(entry, prob, effectiveLootMode, depth, visited);
        contextDependent = contextDependent || result.contextDependent;
        independentLeaves.push(...result.leaves);
      } else {
        const key = `${entry.groupId}:${effectiveLootMode}`;
        const bucket = groups.get(key);
        if (bucket) {
          bucket.entries.push(entry);
        } else {
          groups.set(key, { lootMode: effectiveLootMode, entries: [entry] });
        }
      }
    }

    for (const group of groups.values()) {
      const resolved = resolveGroupProbabilities(group.entries);
      const groupLeaves: LootLeaf[] = [];
      for (const { entry, prob } of resolved) {
        const result = expandEntry(entry, prob, group.lootMode, depth, visited);
        contextDependent = contextDependent || result.contextDependent;
        groupLeaves.push(...result.leaves);
      }
      // 组内条目互斥，先按互斥求和再与其他组独立合并
      independentLeaves.push(...mergeLeaves(groupLeaves, 'exclusive'));
    }

    return {
      leaves: mergeLeaves(independentLeaves, 'independent'),
      contextDependent,
    };
  }

  return {
    expand(entries: readonly LootEntryInput[]): ExpandedLootItem[] {
      const { leaves } = expandTemplate(entries, null, 0, new Set<number>());
      const output: ExpandedLootItem[] = [];
      for (const leaf of leaves) {
        const dropChance = roundChancePct(leaf.probability);
        if (dropChance <= 0) continue;
        output.push({
          itemId: leaf.itemId,
          dropChance,
          minCount: leaf.minCount,
          maxCount: leaf.maxCount,
          lootMode: leaf.lootMode,
          difficultyTag: '',
          isQuestRequired: leaf.questRequired,
          referenceChain: formatChain(leaf.chain),
        });
      }
      output.sort((a, b) => b.dropChance - a.dropChance || a.itemId - b.itemId);
      return output;
    },
  };
}

export function expandLootTemplate(
  entries: readonly LootEntryInput[],
  referenceMap: ReadonlyMap<number, readonly LootEntryInput[]>,
): ExpandedLootItem[] {
  return createLootExpander(referenceMap).expand(entries);
}
