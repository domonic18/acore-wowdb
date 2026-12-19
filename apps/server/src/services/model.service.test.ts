import { beforeEach, describe, expect, it, vi } from 'vitest';

const findModel = vi.fn();

vi.mock('../repositories/model.repo.js', () => ({
  findModel: (...args: unknown[]) => findModel(...args),
}));
vi.mock('./cache.service.js', () => ({
  getOrSetCached: (_key: string, loader: () => Promise<unknown>) => loader(),
}));

import { getEntityModel } from './model.service.js';

beforeEach(() => {
  findModel.mockReset();
});

describe('getEntityModel', () => {
  it.each([
    ['item', 0],
    ['item', null],
    ['creature', -1],
  ])('当 %s 的 displayId 为 %s 时应直接返回 null 且不查库', async (kind, displayId) => {
    await expect(getEntityModel(kind as 'item' | 'creature', displayId)).resolves.toBeNull();
    expect(findModel).not.toHaveBeenCalled();
  });

  it('当仓储返回模型时应原样返回', async () => {
    const model = { m2Key: 'creature/bear/bear', skinKey: 'creature/bear/bear00', textures: [] };
    findModel.mockResolvedValue(model);
    await expect(getEntityModel('creature', 200)).resolves.toBe(model);
    expect(findModel).toHaveBeenCalledWith('creature', 200);
  });

  it('当仓储未命中时应返回 null', async () => {
    findModel.mockResolvedValue(null);
    await expect(getEntityModel('item', 100)).resolves.toBeNull();
  });
});
