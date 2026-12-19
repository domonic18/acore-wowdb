import { MCP_TOOL_NAMES } from '@acore-wowdb/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import * as lootService from '../services/loot.service.js';
import type { McpToolContext } from './context.js';
import { MCP_TOOL_BY_NAME, MCP_TOOL_DEFINITIONS } from './tools.js';

vi.mock('../services/loot.service.js', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, getLootTable: vi.fn() };
});

// 令牌 allowed-tools 经 shared 的 MCP_TOOL_NAMES 枚举校验，运行时白名单却是本地注册表：
// 两份名单任一漂移都会让令牌能授权不存在的工具、或新工具无法被单独授权
describe('MCP_TOOL_NAMES ↔ MCP_TOOL_DEFINITIONS 注册表契约', () => {
  it('当注册工具时应无重名', () => {
    const names = MCP_TOOL_DEFINITIONS.map((definition) => definition.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('当遍历契约工具名时应都已在注册表中定义', () => {
    const registered = new Set(MCP_TOOL_DEFINITIONS.map((definition) => definition.name));
    expect(MCP_TOOL_NAMES.filter((name) => !registered.has(name))).toEqual([]);
  });

  it('当遍历注册表时应都已在契约工具名中登记', () => {
    const contracted = new Set<string>(MCP_TOOL_NAMES);
    expect(
      MCP_TOOL_DEFINITIONS.map((definition) => definition.name).filter(
        (name) => !contracted.has(name),
      ),
    ).toEqual([]);
  });
});

const CONTEXT: McpToolContext = {
  tokenId: 1,
  tokenName: 'ci-bot',
  scope: 'read_public',
  clientIp: '127.0.0.1',
};

const LOOT_ROW = {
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
  conditionDesc: '需要击杀冰吼',
  difficultyTag: '25H',
};

describe('get_loot_table', () => {
  const tool = () => {
    const definition = MCP_TOOL_BY_NAME.get('get_loot_table');
    if (!definition) throw new Error('get_loot_table 未注册');
    return definition;
  };

  beforeEach(() => {
    vi.mocked(lootService.getLootTable).mockReset();
  });

  it('当 read_public 令牌查询时应输出紧凑掉落行、源实体 URL 与按页码推算的 hasMore', async () => {
    vi.mocked(lootService.getLootTable).mockResolvedValueOnce({
      source: { lootType: 'creature', sourceId: 31146, nameZh: '冰吼', nameEn: 'Icehowl' },
      total: 45,
      page: 1,
      pageSize: 30,
      items: [LOOT_ROW],
    });

    const result = await tool().execute({ lootType: 'creature', sourceId: 31146 }, CONTEXT);

    expect(lootService.getLootTable).toHaveBeenCalledWith(
      'creature',
      31146,
      { difficultyTag: undefined, minQuality: undefined, minChance: undefined },
      { page: 1, pageSize: 30 },
    );
    expect(result.resultCount).toBe(1);
    expect(result.output).toMatchObject({
      source: {
        lootType: 'creature',
        sourceId: 31146,
        nameZh: '冰吼',
        nameEn: 'Icehowl',
        url: expect.stringContaining('/npc/31146'),
      },
      total: 45,
      page: 1,
      pageSize: 30,
      hasMore: true,
    });
    const items = (result.output as { items: Record<string, unknown>[] }).items;
    expect(items[0]).toMatchObject({
      itemId: 50730,
      difficulty: '25H',
      url: expect.stringContaining('/item/50730'),
    });
    expect(items[0]).not.toHaveProperty('lootMode');
    expect(items[0]).not.toHaveProperty('referenceChain');
    expect(items[0]).not.toHaveProperty('conditionDesc');
  });

  it('当 read_full 令牌查询时应额外输出 lootMode / referenceChain / conditionDesc', async () => {
    vi.mocked(lootService.getLootTable).mockResolvedValueOnce({
      source: { lootType: 'creature', sourceId: 31146, nameZh: '冰吼', nameEn: 'Icehowl' },
      total: 15,
      page: 2,
      pageSize: 10,
      items: [{ ...LOOT_ROW, difficultyTag: '' }],
    });

    const result = await tool().execute(
      {
        lootType: 'creature',
        sourceId: 31146,
        difficulty: '25H',
        minQuality: 4,
        page: 2,
        pageSize: 10,
      },
      { ...CONTEXT, scope: 'read_full' },
    );

    expect(lootService.getLootTable).toHaveBeenCalledWith(
      'creature',
      31146,
      { difficultyTag: '25H', minQuality: 4, minChance: undefined },
      { page: 2, pageSize: 10 },
    );
    expect(result.output).toMatchObject({ total: 15, page: 2, pageSize: 10, hasMore: false });
    const items = (result.output as { items: Record<string, unknown>[] }).items;
    expect(items[0]).toMatchObject({
      difficulty: null,
      lootMode: 1,
      referenceChain: 'creature:31146',
      conditionDesc: '需要击杀冰吼',
    });
  });
});
