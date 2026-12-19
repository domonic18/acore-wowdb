import type { NpcDrop, PaginationQuery } from '@acore-wowdb/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppError } from '../errors/app-error.js';
import * as lootRepo from '../repositories/loot.repo.js';
import * as cacheService from './cache.service.js';
import * as itemService from './item.service.js';
import { LOOT_SOURCE_ENTITY, getLootTable } from './loot.service.js';
import * as npcService from './npc.service.js';
import * as objectService from './object.service.js';
import * as spellService from './spell.service.js';
import * as zoneService from './zone.service.js';

vi.mock('../repositories/loot.repo.js', () => ({ findLootTableRows: vi.fn() }));
vi.mock('./cache.service.js', () => ({ getOrSetCached: vi.fn() }));
vi.mock('./npc.service.js', () => ({ getNpcDetail: vi.fn() }));
vi.mock('./object.service.js', () => ({ getObjectDetail: vi.fn() }));
vi.mock('./item.service.js', () => ({ getItemDetail: vi.fn() }));
vi.mock('./spell.service.js', () => ({ getSpellDetail: vi.fn() }));
vi.mock('./zone.service.js', () => ({ getZoneDetail: vi.fn() }));

const PAGINATION: PaginationQuery = { page: 1, pageSize: 20 };
const DROP: NpcDrop & { readonly difficultyTag: string } = {
  itemId: 50730,
  nameZh: '影之哀伤',
  icon: 'inv_axe_113',
  quality: 5,
  itemLevel: 284,
  dropChance: 1,
  minCount: 1,
  maxCount: 1,
  lootMode: 1,
  isQuestRequired: true,
  referenceChain: 'creature:31146',
  conditionDesc: null,
  difficultyTag: '25H',
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(cacheService.getOrSetCached).mockImplementation(async (_segment, fetcher) => fetcher());
  vi.mocked(lootRepo.findLootTableRows).mockResolvedValue({
    total: 1,
    page: 1,
    pageSize: 20,
    items: [DROP],
  });
});

describe('LOOT_SOURCE_ENTITY', () => {
  it.each([
    ['creature', 'npc'],
    ['gameobject', 'object'],
    ['item', 'item'],
    ['spell', 'spell'],
    ['fishing', 'zone'],
  ] as const)('当 loot_type 为 %s 时应映射到 %s 详情页', (lootType, entityType) => {
    expect(LOOT_SOURCE_ENTITY[lootType]).toBe(entityType);
  });

  it.each(['disenchant', 'skinning', 'pickpocketing', 'prospecting', 'milling', 'mail'] as const)(
    '当 loot_type 为 %s 时应没有对应详情页',
    (lootType) => {
      expect(LOOT_SOURCE_ENTITY[lootType]).toBeUndefined();
    },
  );
});

describe('getLootTable', () => {
  it('当源为生物时应取 NPC 名称并以 loot-table 段缓存、原样返回分页掉落', async () => {
    vi.mocked(npcService.getNpcDetail).mockResolvedValue({
      nameZh: '冰吼',
      nameEn: 'Icehowl',
    } as never);

    const result = await getLootTable('creature', 31146, {}, PAGINATION);

    expect(npcService.getNpcDetail).toHaveBeenCalledWith(31146);
    expect(lootRepo.findLootTableRows).toHaveBeenCalledWith('creature', 31146, {}, PAGINATION);
    expect(cacheService.getOrSetCached).toHaveBeenCalledWith(
      'loot-table:creature:31146:*:*:*:1:20',
      expect.any(Function),
    );
    expect(result).toEqual({
      source: { lootType: 'creature', sourceId: 31146, nameZh: '冰吼', nameEn: 'Icehowl' },
      total: 1,
      page: 1,
      pageSize: 20,
      items: [DROP],
    });
  });

  it.each([
    ['gameobject', '物体', objectService.getObjectDetail],
    ['item', '物品', itemService.getItemDetail],
    ['spell', '法术', spellService.getSpellDetail],
    ['fishing', '区域', zoneService.getZoneDetail],
  ] as const)('当 loot_type 为 %s 时应经%s详情服务解析名称', async (lootType, _label, detail) => {
    vi.mocked(detail).mockResolvedValue({ nameZh: '名称', nameEn: 'Name' } as never);

    const result = await getLootTable(lootType, 42, {}, PAGINATION);

    expect(detail).toHaveBeenCalledWith(42);
    expect(result.source).toEqual({ lootType, sourceId: 42, nameZh: '名称', nameEn: 'Name' });
  });

  it('当钓鱼区域不存在时应留空名称而不抛错', async () => {
    vi.mocked(zoneService.getZoneDetail).mockRejectedValue(AppError.notFound('区域不存在'));

    const result = await getLootTable('fishing', 999999, {}, PAGINATION);

    expect(result.source).toEqual({
      lootType: 'fishing',
      sourceId: 999999,
      nameZh: '',
      nameEn: '',
    });
  });

  it('当区域详情抛出非 NOT_FOUND 错误时应原样抛出', async () => {
    vi.mocked(zoneService.getZoneDetail).mockRejectedValue(AppError.serviceUnavailable());

    await expect(getLootTable('fishing', 42, {}, PAGINATION)).rejects.toMatchObject({
      code: 'SERVICE_UNAVAILABLE',
    });
  });

  it('当 loot_type 没有对应详情页时应留空名称且不查任何详情', async () => {
    const result = await getLootTable('disenchant', 61, {}, PAGINATION);

    expect(result.source).toEqual({ lootType: 'disenchant', sourceId: 61, nameZh: '', nameEn: '' });
    expect(npcService.getNpcDetail).not.toHaveBeenCalled();
    expect(objectService.getObjectDetail).not.toHaveBeenCalled();
    expect(itemService.getItemDetail).not.toHaveBeenCalled();
    expect(spellService.getSpellDetail).not.toHaveBeenCalled();
    expect(zoneService.getZoneDetail).not.toHaveBeenCalled();
  });

  it('当过滤器带值时应把难度 / 最低品质 / 最低掉率拼入缓存段', async () => {
    await getLootTable(
      'creature',
      31146,
      { difficultyTag: '25H', minQuality: 4, minChance: 1 },
      PAGINATION,
    );

    expect(cacheService.getOrSetCached).toHaveBeenCalledWith(
      'loot-table:creature:31146:25H:4:1:1:20',
      expect.any(Function),
    );
  });

  it('当缓存层返回 null 时应返回空信封', async () => {
    vi.mocked(cacheService.getOrSetCached).mockResolvedValueOnce(null);

    const result = await getLootTable('creature', 31146, {}, PAGINATION);

    expect(result).toEqual({
      source: { lootType: 'creature', sourceId: 31146, nameZh: '', nameEn: '' },
      total: 0,
      page: 1,
      pageSize: 20,
      items: [],
    });
    expect(lootRepo.findLootTableRows).not.toHaveBeenCalled();
  });
});
