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
  /** 运营方弃用（item_template.Flags & ITEM_FLAG_DEPRECATED）：列表与搜索隐藏，ID 直达详情标注 */
  deprecated?: boolean;
}

export type VisibilityReason = 'placeholder' | 'unavailable' | 'server-disabled';

export interface VisibilityResult {
  cuFlags: number;
  /** 判定原因，可叠加；仅用于审计与排查，正常数据为空数组 */
  reasons: readonly VisibilityReason[];
}

/**
 * 纯函数：全量入库不物理删除，靠 cu_flags 软标记保证列表与搜索结果干净。
 * 弃用物同时打 EXCLUDE_FOR_LISTVIEW 与 SERVER_DISABLED：列表 / 联想屏蔽，详情页据后者标注「已禁用」。
 * 零数据库 / 文件 I/O，可直接做确定性单测。
 */
export function classifyVisibility(input: VisibilityInput): VisibilityResult {
  const text = `${input.name} ${input.subName ?? ''}`;
  const placeholder = PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(text));
  const unavailable = !input.hasSource;

  let cuFlags = 0;
  const reasons: VisibilityReason[] = [];
  if (placeholder) {
    cuFlags |= CU_FLAGS.EXCLUDE_FOR_LISTVIEW;
    reasons.push('placeholder');
  }
  if (unavailable) {
    cuFlags |= CU_FLAGS.UNAVAILABLE;
    reasons.push('unavailable');
  }
  if (input.deprecated === true) {
    cuFlags |= CU_FLAGS.SERVER_DISABLED | CU_FLAGS.EXCLUDE_FOR_LISTVIEW;
    reasons.push('server-disabled');
  }

  return { cuFlags, reasons };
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

/**
 * 值得进列表与搜索的物体类型（SharedDefines.h GameObjectTypes）：2 任务给予者 / 3 箱子 /
 * 10 交互物件 / 23 集合石 / 25 钓鱼池 / 33 可破坏建筑。门 / 按钮 / 陷阱 / 摄像机等是场景机制，
 * 玩家不会按名查找，全部从列表隐藏（ID 直达仍可见）。
 */
export const LISTED_OBJECT_TYPES: ReadonlySet<number> = new Set([2, 3, 10, 23, 25, 33]);

export interface ObjectVisibilityInput {
  name: string;
  /** gameobject_template.type */
  type: number;
  /** 是否有刷新点或掉落 */
  hasSource: boolean;
}

export type ObjectVisibilityReason = 'type' | 'placeholder' | 'unavailable';

export interface ObjectVisibilityResult {
  cuFlags: number;
  /** 判定原因，可叠加；正常数据为空数组 */
  reasons: readonly ObjectVisibilityReason[];
}

/** 纯函数：物体的 cu_flags 判定，口径同 NPC（占位命名 / 无来源软标记，不物理删除）。 */
export function classifyObjectVisibility(input: ObjectVisibilityInput): ObjectVisibilityResult {
  const placeholder =
    input.name.trim() === '' || PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(input.name));

  let cuFlags = 0;
  const reasons: ObjectVisibilityReason[] = [];
  if (!LISTED_OBJECT_TYPES.has(input.type)) {
    cuFlags |= CU_FLAGS.EXCLUDE_FOR_LISTVIEW;
    reasons.push('type');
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
