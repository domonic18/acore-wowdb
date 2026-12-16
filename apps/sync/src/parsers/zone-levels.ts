/**
 * 区域等级区间：按刷新点数加权，取 min_level 的 p20 与 max_level 的 p80。
 *
 * 直接 MIN / MAX 会被节日 / 守卫 / 事件 NPC 与小动物拉偏（艾尔文森林 1-83），而区域代表等级
 * 应反映「大多数刷新点」；加权分位数既保留低级区域混有高等级稀有精英的真实感，又抑制离群值。
 * 权重取刷新点数而非生物种数：一种刷满全图的杂兵比只刷一只的精英更能代表区域。
 */

export interface ZoneCreatureLevelRow {
  readonly zoneId: number;
  readonly minLevel: number;
  readonly maxLevel: number;
  readonly spawnCount: number;
}

export interface ZoneLevelRange {
  readonly minLevel: number;
  readonly maxLevel: number;
}

/** 分位数用整数分子 / 分母表示，避免 total × 0.2 的浮点误差导致临界样本归属漂移 */
const LOW_PERCENTILE = { numerator: 1, denominator: 5 } as const;
const HIGH_PERCENTILE = { numerator: 4, denominator: 5 } as const;

type WeightedLevel = readonly [level: number, weight: number];

interface LevelSamples {
  readonly min: WeightedLevel[];
  readonly max: WeightedLevel[];
}

/** 等级升序累加权重，累计权重首次达到 total × p 的等级即分位数 */
function weightedPercentile(
  samples: readonly WeightedLevel[],
  percentile: { readonly numerator: number; readonly denominator: number },
): number {
  const sorted = [...samples].sort((a, b) => a[0] - b[0]);
  const total = sorted.reduce((sum, [, weight]) => sum + weight, 0);
  let cumulative = 0;
  for (const [level, weight] of sorted) {
    cumulative += weight;
    if (cumulative * percentile.denominator >= total * percentile.numerator) return level;
  }
  return sorted[sorted.length - 1]?.[0] ?? 0;
}

/** 纯函数：零数据库 / 零文件 I/O。 */
export function computeZoneLevelRanges(
  rows: readonly ZoneCreatureLevelRow[],
): Map<number, ZoneLevelRange> {
  const byZone = new Map<number, LevelSamples>();
  for (const row of rows) {
    if (row.zoneId <= 0 || row.minLevel <= 0 || row.maxLevel <= 0 || row.spawnCount <= 0) continue;
    let samples = byZone.get(row.zoneId);
    if (!samples) {
      samples = { min: [], max: [] };
      byZone.set(row.zoneId, samples);
    }
    samples.min.push([row.minLevel, row.spawnCount]);
    samples.max.push([row.maxLevel, row.spawnCount]);
  }

  const ranges = new Map<number, ZoneLevelRange>();
  for (const [zoneId, samples] of byZone) {
    const minLevel = weightedPercentile(samples.min, LOW_PERCENTILE);
    const maxLevel = Math.max(minLevel, weightedPercentile(samples.max, HIGH_PERCENTILE));
    ranges.set(zoneId, { minLevel, maxLevel });
  }
  return ranges;
}
