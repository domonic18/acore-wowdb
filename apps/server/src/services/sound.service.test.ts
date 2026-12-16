import { beforeEach, describe, expect, it, vi } from 'vitest';

const findSoundById = vi.fn();
const findEntitySounds = vi.fn();
const listSounds = vi.fn();

vi.mock('../repositories/sound.repo.js', () => ({
  findSoundById: (...args: unknown[]) => findSoundById(...args),
  findEntitySounds: (...args: unknown[]) => findEntitySounds(...args),
  listSounds: (...args: unknown[]) => listSounds(...args),
}));
vi.mock('./cache.service.js', () => ({
  getOrSetCached: (_key: string, loader: () => Promise<unknown>) => loader(),
}));

import { getEntitySounds, getSoundDetail } from './sound.service.js';

beforeEach(() => {
  findSoundById.mockReset();
  findEntitySounds.mockReset();
  listSounds.mockReset();
});

describe('getSoundDetail', () => {
  it('当仓储返回 null 时应抛 404', async () => {
    findSoundById.mockResolvedValue(null);
    await expect(getSoundDetail(999)).rejects.toMatchObject({
      status: 404,
      message: '声音 999 不存在',
    });
  });

  it('当仓储返回详情时应直接返回', async () => {
    const detail = { id: 133, name: 'Step' };
    findSoundById.mockResolvedValue(detail);
    await expect(getSoundDetail(133)).resolves.toBe(detail);
  });
});

describe('getEntitySounds', () => {
  it('当缓存 loader 返回 null 时应回落为空数组', async () => {
    findEntitySounds.mockResolvedValue(null);
    await expect(getEntitySounds('npc', 1)).resolves.toEqual([]);
  });

  it('当仓储返回关联声音时应原样返回', async () => {
    const rows = [{ soundId: 1 }];
    findEntitySounds.mockResolvedValue(rows);
    await expect(getEntitySounds('spell', 116)).resolves.toBe(rows);
  });
});
