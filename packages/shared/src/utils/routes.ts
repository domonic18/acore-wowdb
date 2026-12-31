import { ENTITY_LIST_SEGMENTS, ENTITY_PATH_SEGMENTS, type EntityType } from '../constants/game.js';

/**
 * 站内路由路径拼接（纯函数，不依赖 zod）：web 链接、兼容重定向、MCP / Tooltip 的 URL 都从这里拼。
 */

/** 详情页路由前缀（/item）；兼容重定向要把原始 id 串原样透传时用它拼接 */
export function entityDetailSegment(entityType: EntityType): string {
  return `/${ENTITY_PATH_SEGMENTS[entityType]}`;
}

/** 站内详情页路径（/item/49623）：web 链接、兼容重定向、MCP / Tooltip 的 URL 都只从这里拼 */
export function entityDetailPath(entityType: EntityType, id: number): string {
  return `${entityDetailSegment(entityType)}/${id}`;
}

/** 站内列表页路径（/items）：兼容重定向与流量归类从这里取段 */
export function entityListPath(entityType: EntityType): string {
  return `/${ENTITY_LIST_SEGMENTS[entityType]}`;
}

/** 生成站内详情页绝对 URL */
export function buildEntityUrl(baseUrl: string, entityType: EntityType, id: number): string {
  return `${baseUrl.replace(/\/+$/, '')}${entityDetailPath(entityType, id)}`;
}
