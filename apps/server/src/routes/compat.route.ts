import { entityDetailSegment, entityListPath, type EntityType } from '@acore-wowdb/shared';
import { Router, type IRouter } from 'express';

/**
 * AoWoW 兼容链接：`/?item=49623`、`/?npc=2784`、`/?search=…`、`/?items=2` 等（acore-ranking 等兄弟站点
 * 与外部攻略仍在使用）→ 服务端 301/302 到语义化路径。只处理 GET/HEAD 的根路径；
 * 参数非法（非正整数、重复参数）时放行到 SPA 首页，不做猜测性跳转。
 * 新实体上线时在 ENTITY_PARAMS / LIST_PARAMS 逐条追加（已覆盖全部 13 种实体类型；坐骑没有 AoWoW 参数）。
 */
export const compatRouter: IRouter = Router();

/** AoWoW 参数名 → 实体类型；目标路径由 shared 的 ENTITY_PATH_SEGMENTS 生成，这里不再各写一份路由段 */
const ENTITY_PARAMS: Readonly<Record<string, EntityType>> = {
  item: 'item',
  npc: 'npc',
  object: 'object',
  zone: 'zone',
  quest: 'quest',
  spell: 'spell',
  itemset: 'item_set',
  achievement: 'achievement',
  faction: 'faction',
  skill: 'skill',
  event: 'event',
  title: 'title',
  currency: 'currency',
};

/** AoWoW 列表参数名 → 实体类型；目标路径由 shared 的 ENTITY_LIST_SEGMENTS 生成，这里不再各写一份路由段 */
const LIST_PARAMS: Readonly<Record<string, EntityType>> = {
  items: 'item',
  npcs: 'npc',
  objects: 'object',
  zones: 'zone',
  quests: 'quest',
  spells: 'spell',
  itemsets: 'item_set',
  achievements: 'achievement',
  factions: 'faction',
  skills: 'skill',
  events: 'event',
  titles: 'title',
  currencies: 'currency',
};

/** 唯一接受分类过滤的列表参数：`?items=2` → `/items?class=2`，其余列表参数的值一律忽略 */
const LIST_CLASS_FILTER_PARAM = 'items';

const POSITIVE_ID_RE = /^[1-9]\d*$/;
/** 物品大类 0–16（与 shared ITEM_CLASS_NAMES_ZH 对齐），超出即视为无效 */
const ITEM_CLASS_RE = /^(0|[1-9]|1[0-6])$/;
/** 重定向时透传给 SPA 的参数（iframe 嵌入协议与语言切换） */
const PASSTHROUGH_PARAMS = ['embed', 'locale'] as const;

function singleString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function appendPassthrough(target: string, query: Record<string, unknown>): string {
  const passthrough = new URLSearchParams();
  for (const key of PASSTHROUGH_PARAMS) {
    const value = singleString(query[key]);
    if (value !== null) passthrough.set(key, value);
  }
  const serialized = passthrough.toString();
  if (serialized === '') return target;
  return `${target}${target.includes('?') ? '&' : '?'}${serialized}`;
}

compatRouter.get('/', (req, res, next) => {
  const query = req.query as Record<string, unknown>;
  let target: string | null = null;
  let permanent = true;

  for (const [param, entityType] of Object.entries(ENTITY_PARAMS)) {
    const raw = singleString(query[param]);
    if (raw !== null && POSITIVE_ID_RE.test(raw)) {
      target = `${entityDetailSegment(entityType)}/${raw}`;
      break;
    }
  }

  if (target === null) {
    for (const [param, entityType] of Object.entries(LIST_PARAMS)) {
      if (!(param in query)) continue;
      const raw = singleString(query[param]);
      const classFilter =
        param === LIST_CLASS_FILTER_PARAM && raw !== null && ITEM_CLASS_RE.test(raw);
      target = classFilter
        ? `${entityListPath(entityType)}?class=${raw}`
        : entityListPath(entityType);
      break;
    }
  }

  if (target === null) {
    const keyword = singleString(query.search)?.trim();
    if (keyword) {
      target = `/search?${new URLSearchParams({ q: keyword.slice(0, 50) })}`;
      permanent = false;
    }
  }

  if (target === null) {
    next();
    return;
  }
  res.redirect(permanent ? 301 : 302, appendPassthrough(target, query));
});
