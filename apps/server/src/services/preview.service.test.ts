import { beforeEach, describe, expect, it, vi } from 'vitest';

const findPreviews = vi.fn();

vi.mock('../repositories/preview.repo.js', () => ({
  findPreviews: (...args: unknown[]) => findPreviews(...args),
}));
vi.mock('./cache.service.js', () => ({
  getOrSetCached: (_key: string, loader: () => Promise<unknown>) => loader(),
}));

import { getEntityPreviews } from './preview.service.js';

beforeEach(() => {
  findPreviews.mockReset();
});

describe('getEntityPreviews', () => {
  it('当实体 ID 非正时应直接返回空数组且不查库', async () => {
    await expect(getEntityPreviews('item', 0)).resolves.toEqual([]);
    expect(findPreviews).not.toHaveBeenCalled();
  });

  it('当缓存 loader 返回 null 时应回落为空数组', async () => {
    findPreviews.mockResolvedValue(null);
    await expect(getEntityPreviews('npc', 1)).resolves.toEqual([]);
  });

  it('当仓储返回预览图时应原样返回', async () => {
    const rows = [{ key: 'npc/aaaaaaaaaaaaaaaaaaaa.png', mediaType: 'image/png', label: '戈隆' }];
    findPreviews.mockResolvedValue(rows);
    await expect(getEntityPreviews('spell', 80000)).resolves.toBe(rows);
    expect(findPreviews).toHaveBeenCalledWith('spell', 80000);
  });
});
