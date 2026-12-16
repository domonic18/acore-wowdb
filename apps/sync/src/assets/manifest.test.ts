import { describe, expect, it } from 'vitest';

import {
  applyResults,
  emptyManifest,
  MANIFEST_VERSION,
  parseManifest,
  planUpload,
  serializeManifest,
  type Manifest,
} from './manifest.js';

const T0 = '2026-12-17T00:00:00.000Z';
const T1 = '2026-12-17T01:00:00.000Z';

function manifestWith(icons: string[], missing: string[] = []): Manifest {
  return { version: MANIFEST_VERSION, updatedAt: T0, icons, missing };
}

describe('parseManifest', () => {
  it('当 JSON 为合法 manifest 时应解析出全部字段', () => {
    const raw = JSON.stringify({ version: 1, updatedAt: T1, icons: ['b', 'a'], missing: ['x'] });
    expect(parseManifest(raw)).toEqual({
      version: 1,
      updatedAt: T1,
      icons: ['b', 'a'],
      missing: ['x'],
    });
  });

  it.each([
    ['非 JSON 文本', '{'],
    ['缺 missing 字段', JSON.stringify({ version: 1, updatedAt: T1, icons: [] })],
    ['version 为 2', JSON.stringify({ version: 2, updatedAt: T1, icons: [], missing: [] })],
    ['icons 含数字', JSON.stringify({ version: 1, updatedAt: T1, icons: [1], missing: [] })],
    ['数组而非对象', JSON.stringify([1, T1, [], []])],
  ])('当内容为%s时应抛出带文件名的错误', (_label, raw) => {
    expect(() => parseManifest(raw)).toThrow(/assets-manifest\.json/);
  });
});

describe('planUpload', () => {
  const names = ['a', 'b', 'c', 'd'];

  it.each([
    ['manifest 为空', emptyManifest(), { force: false }, ['a', 'b', 'c', 'd']],
    ['a 已传、b 缺失', manifestWith(['a'], ['b']), { force: false }, ['c', 'd']],
    ['force 且全部已传', manifestWith(names), { force: true }, ['a', 'b', 'c', 'd']],
    ['limit 小于待传数', manifestWith(['a'], ['b']), { force: false, limit: 1 }, ['c']],
    ['limit 大于待传数', manifestWith(['a'], ['b']), { force: false, limit: 10 }, ['c', 'd']],
    ['limit 为 0', emptyManifest(), { force: false, limit: 0 }, []],
  ] as const)('当 %s 时应计划 %j', (_label, manifest, options, expected) => {
    expect(planUpload(names, manifest, options)).toEqual(expected);
  });
});

describe('applyResults', () => {
  it('当并入本轮结果时应去重、排序并刷新 updatedAt', () => {
    const merged = applyResults(
      manifestWith(['c', 'a'], ['z']),
      { uploaded: ['b', 'a'], missing: ['y', 'z'] },
      T1,
    );
    expect(merged).toEqual({
      version: 1,
      updatedAt: T1,
      icons: ['a', 'b', 'c'],
      missing: ['y', 'z'],
    });
  });

  it('当本轮无结果时应保持原有内容仅刷新 updatedAt', () => {
    expect(applyResults(manifestWith(['a'], ['b']), { uploaded: [], missing: [] }, T1)).toEqual({
      version: 1,
      updatedAt: T1,
      icons: ['a'],
      missing: ['b'],
    });
  });
});

describe('serializeManifest', () => {
  it('当序列化后再解析时应得到相同内容', () => {
    const manifest = manifestWith(['b', 'a'], ['x']);
    expect(parseManifest(serializeManifest(manifest))).toEqual(manifest);
  });
});
