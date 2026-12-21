import { beforeEach, describe, expect, it } from 'vitest';

import { deriveBaseUrl, markLink, parseLink, scanLinks } from './scanner.js';

const BASE = 'https://db.example.com';

function anchor(attrs: Record<string, string>): HTMLAnchorElement {
  const el = document.createElement('a');
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  el.textContent = 'link';
  document.body.append(el);
  return el;
}

beforeEach(() => {
  document.body.replaceChildren();
});

describe('deriveBaseUrl', () => {
  it('从 power.js 的 script src 推导站点 origin', () => {
    expect(deriveBaseUrl('https://db.example.com/embed/power.js')).toBe(BASE);
  });

  it('无法解析时返回空串', () => {
    expect(deriveBaseUrl(null)).toBe('');
    expect(deriveBaseUrl('not-a-url')).toBe('');
  });
});

describe('parseLink', () => {
  it.each([
    ['/item/49623', 'item', 49623],
    ['/spell/42995', 'spell', 42995],
    ['/quest/13188', 'quest', 13188],
    ['/npc/36597', 'npc', 36597],
    ['/object/181366', 'object', 181366],
    ['/achievement/1657', 'achievement', 1657],
    ['/item-set/51225', 'itemset', 51225],
  ])('识别本服语义路径 %s', (path, type, id) => {
    const ref = parseLink(anchor({ href: `${BASE}${path}` }), BASE);
    expect(ref).toMatchObject({ type, id, key: `${type}:${id}`, query: '' });
  });

  it('保留 href 上的动态参数', () => {
    const ref = parseLink(anchor({ href: `${BASE}/item/49623?ench=3789` }), BASE);
    expect(ref?.query).toBe('ench=3789');
  });

  it('忽略外站与无法识别的链接', () => {
    expect(parseLink(anchor({ href: 'https://www.wowhead.com/item=49623' }), BASE)).toBeNull();
    expect(parseLink(anchor({ href: `${BASE}/search?q=foo` }), BASE)).toBeNull();
    expect(parseLink(anchor({ href: `${BASE}/item/abc` }), BASE)).toBeNull();
    expect(parseLink(anchor({}), BASE)).toBeNull();
  });

  it('未推导 baseUrl 时不扫描普通 href，避免误认宿主自身链接', () => {
    expect(parseLink(anchor({ href: `${BASE}/item/49623` }), '')).toBeNull();
  });

  it('解析 data-wowdb 并保留动态参数', () => {
    const ref = parseLink(
      anchor({ href: `${BASE}/item/49623`, 'data-wowdb': 'item=49623&gems=40111:40111&ench=3789' }),
      BASE,
    );
    expect(ref).toMatchObject({ type: 'item', id: 49623, key: 'item:49623' });
    expect(ref?.query).toBe('gems=40111%3A40111&ench=3789');
  });

  it('拒绝非法的 data-wowdb', () => {
    expect(parseLink(anchor({ 'data-wowdb': 'item=abc' }), BASE)).toBeNull();
    expect(parseLink(anchor({ 'data-wowdb': 'foo=1' }), BASE)).toBeNull();
  });

  it('data-wowdb="off" 显式退出：即便 href 是本服实体路径也不识别（不回退 href）', () => {
    expect(parseLink(anchor({ href: `${BASE}/item/49623`, 'data-wowdb': 'off' }), BASE)).toBeNull();
  });
});

describe('scanLinks / markLink', () => {
  it('只收集可识别链接并幂等打标', () => {
    const good = anchor({ href: `${BASE}/item/49623` });
    const dynamic = anchor({ 'data-wowdb': 'spell=42995' });
    anchor({ href: 'https://example.com/item/1' });

    const refs = scanLinks(document.body, BASE);
    expect(refs).toHaveLength(2);

    for (const ref of refs) markLink(ref);
    expect(good.getAttribute('data-wowdb-key')).toBe('item:49623');
    expect(dynamic.getAttribute('data-wowdb-key')).toBe('spell:42995');
    expect(dynamic.hasAttribute('data-wowdb-query')).toBe(false);
    expect(scanLinks(document.body, BASE)).toHaveLength(2);
  });

  it('显式退出的链接不被收集、不打标，同级本服链接照常', () => {
    const good = anchor({ href: `${BASE}/item/49623` });
    const optedOut = anchor({ href: `${BASE}/spell/42995`, 'data-wowdb': 'off' });

    const refs = scanLinks(document.body, BASE);
    expect(refs.map((ref) => ref.anchor)).toEqual([good]);

    for (const ref of refs) markLink(ref);
    expect(optedOut.hasAttribute('data-wowdb-key')).toBe(false);
  });
});
