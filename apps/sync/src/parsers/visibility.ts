import { CU_FLAGS } from '@acore-wowdb/shared';

/** 测试项 / 占位数据命名特征（对标 AoWoW cuFlags 软隐藏口径；`Monster -` 为 562 把占位武器） */
const PLACEHOLDER_PATTERNS: readonly RegExp[] = [
  /\[\s*PH\s*\]/i,
  /\[\s*DND\s*\]/i,
  /<UNUSED>/i,
  /<NYI>/i,
  /zzOLD/i,
  /\bTEST\b/i,
  /\bMonster\s*-/i,
  /占位/,
  /触发器/,
];

export interface VisibilityInput {
  name: string;
  subName?: string | null;
  /** 是否存在任何获取来源（掉落 / 任务 / 商人 / 制造 / 事件 …） */
  hasSource: boolean;
}

export type VisibilityReason = 'placeholder' | 'unavailable' | 'placeholder+unavailable';

export interface VisibilityResult {
  cuFlags: number;
  /** 判定原因，仅用于审计与排查；正常数据为 null */
  reason: VisibilityReason | null;
}

/**
 * 纯函数：全量入库不物理删除，靠 cu_flags 软标记保证列表与搜索结果干净。
 * 零数据库 / 文件 I/O，可直接做确定性单测。
 */
export function classifyVisibility(input: VisibilityInput): VisibilityResult {
  const text = `${input.name} ${input.subName ?? ''}`;
  const placeholder = PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(text));
  const unavailable = !input.hasSource;

  let cuFlags = 0;
  if (placeholder) cuFlags |= CU_FLAGS.EXCLUDE_FOR_LISTVIEW;
  if (unavailable) cuFlags |= CU_FLAGS.UNAVAILABLE;

  const reason: VisibilityReason | null =
    placeholder && unavailable
      ? 'placeholder+unavailable'
      : placeholder
        ? 'placeholder'
        : unavailable
          ? 'unavailable'
          : null;

  return { cuFlags, reason };
}

export interface CreatureVisibilityInput {
  name: string;
  subName?: string | null;
  /** 是否存在任何获取来源（有刷新点 || lootid > 0 || pickpocketloot > 0 || skinloot > 0） */
  hasSource: boolean;
  /** flags_extra & CREATURE_FLAG_EXTRA_TRIGGER：玩家不可见的触发器生物 */
  isTrigger: boolean;
}

export type CreatureVisibilityReason = 'trigger' | 'placeholder' | 'unavailable';

export interface CreatureVisibilityResult {
  cuFlags: number;
  /** 判定原因，可叠加；正常数据为空数组 */
  reasons: readonly CreatureVisibilityReason[];
}

/**
 * 纯函数：NPC 的 cu_flags 判定。触发器生物（1,744 个模板）对玩家不可见，
 * 必须与占位命名一起排除出列表与搜索；ID 直达仍可见，故只打软标记。
 */
export function classifyCreatureVisibility(
  input: CreatureVisibilityInput,
): CreatureVisibilityResult {
  const text = `${input.name} ${input.subName ?? ''}`;
  const placeholder = PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(text));

  let cuFlags = 0;
  const reasons: CreatureVisibilityReason[] = [];
  if (input.isTrigger) {
    cuFlags |= CU_FLAGS.EXCLUDE_FOR_LISTVIEW;
    reasons.push('trigger');
  }
  if (placeholder) {
    cuFlags |= CU_FLAGS.EXCLUDE_FOR_LISTVIEW;
    reasons.push('placeholder');
  }
  if (!input.hasSource) {
    cuFlags |= CU_FLAGS.UNAVAILABLE;
    reasons.push('unavailable');
  }

  return { cuFlags, reasons };
}
