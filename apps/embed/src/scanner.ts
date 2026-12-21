import type { TooltipEntityType } from '@acore-wowdb/shared';

import type { LinkRef } from './types.js';

/** 站内语义路径段 → Tooltip 实体类型（item-set 为站内路由，itemset 为接口类型）；与 shared ENTITY_PATH_SEGMENTS 的一致性由 path-segments.test.ts 守卫 */
export const PATH_SEGMENTS: Record<string, TooltipEntityType> = {
  item: 'item',
  spell: 'spell',
  quest: 'quest',
  achievement: 'achievement',
  itemset: 'itemset',
  'item-set': 'itemset',
  npc: 'npc',
  object: 'object',
};

const DATA_TYPES: readonly TooltipEntityType[] = [
  'item',
  'spell',
  'quest',
  'achievement',
  'itemset',
  'npc',
  'object',
];

function isEntityType(name: string): name is TooltipEntityType {
  return (DATA_TYPES as readonly string[]).includes(name);
}

/** 从 power.js 的 script src 推导本服站点根地址；无法解析时返回空串（仅处理显式 data-wowdb） */
export function deriveBaseUrl(scriptSrc: string | null): string {
  if (!scriptSrc) return '';
  try {
    return new URL(scriptSrc).origin;
  } catch {
    return '';
  }
}

function parseDataAttr(anchor: HTMLAnchorElement, raw: string): LinkRef | null {
  const entries = [...new URLSearchParams(raw).entries()];
  const index = entries.findIndex(([name, value]) => isEntityType(name) && /^\d+$/.test(value));
  if (index < 0) return null;

  const [type, id] = entries[index]!;
  const rest = new URLSearchParams(entries.filter((_, i) => i !== index));
  return {
    anchor,
    type: type as TooltipEntityType,
    id: Number(id),
    key: `${type}:${id}`,
    query: rest.toString(),
  };
}

/** 链接级显式退出值：宿主对自绘 UI 的本服链接声明「不接入 SDK」（无 Tooltip、不图标化、不着色） */
const OPT_OUT = 'off';

/**
 * 解析单个链接：本服语义路径优先走 href，显式 data-wowdb 可携带动态参数并覆盖 href。
 * data-wowdb 一旦出现即为权威：值为 off 时显式退出，其余解析不出的值同样不回退 href
 * （防把写错的键猜成别的实体）；退出锚定在字面量上，不依赖「非法值恰好被拒」。
 */
export function parseLink(anchor: HTMLAnchorElement, baseUrl: string): LinkRef | null {
  const data = anchor.getAttribute('data-wowdb');
  if (data === OPT_OUT) return null;
  if (data !== null) return parseDataAttr(anchor, data);

  const href = anchor.getAttribute('href');
  if (!href || baseUrl === '') return null;

  let url: URL;
  try {
    url = new URL(href, baseUrl);
  } catch {
    return null;
  }
  if (url.origin !== baseUrl) return null;

  const match = /^\/([a-z-]+)\/(\d+)\/?$/.exec(url.pathname);
  if (!match) return null;

  const type = PATH_SEGMENTS[match[1]!];
  if (!type) return null;

  const id = Number(match[2]);
  return { anchor, type, id, key: `${type}:${id}`, query: url.search.replace(/^\?/, '') };
}

/** 给已识别链接打标，供事件委托与批量增强复用（幂等） */
export function markLink(ref: LinkRef): void {
  ref.anchor.setAttribute('data-wowdb-key', ref.key);
  if (ref.query) ref.anchor.setAttribute('data-wowdb-query', ref.query);
}

export function scanLinks(root: ParentNode, baseUrl: string): LinkRef[] {
  const refs: LinkRef[] = [];
  for (const anchor of root.querySelectorAll<HTMLAnchorElement>('a')) {
    const ref = parseLink(anchor, baseUrl);
    if (ref) refs.push(ref);
  }
  return refs;
}

/** 节流监听 SPA 异步插入的节点；返回断开函数 */
export function observeMutations(target: Node, onChange: () => void, throttleMs = 250): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const observer = new MutationObserver((records) => {
    if (timer !== undefined) return;
    if (!records.some((record) => record.addedNodes.length > 0)) return;
    timer = setTimeout(() => {
      timer = undefined;
      onChange();
    }, throttleMs);
  });

  observer.observe(target, { childList: true, subtree: true });

  return () => {
    observer.disconnect();
    if (timer !== undefined) clearTimeout(timer);
  };
}
