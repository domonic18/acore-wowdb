import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { QuestDetailPage } from '../src/features/quests/pages/QuestDetailPage';
import { LocaleProvider } from '../src/lib/i18n';

function renderDetail(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <LocaleProvider>
          <Routes>
            <Route path="/quest/:id" element={<QuestDetailPage />} />
          </Routes>
        </LocaleProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const EMPTY_TEXT = {
  objectives: '',
  details: '',
  offerReward: '',
  requestItems: '',
  completed: '',
  areaDescription: '',
};

const SAMPLE_QUEST = {
  id: 2744,
  titleZh: '消失的行动',
  titleEn: 'The Vanishing',
  zoneOrSort: 51,
  zoneId: 51,
  zoneNameZh: '尘泥沼泽',
  zoneNameEn: 'Dustwallow Marsh',
  sortNameZh: '',
  questLevel: 40,
  minLevel: 35,
  questType: 81,
  typeNameZh: '地下城',
  side: 3,
  isDaily: false,
  isWeekly: false,
  isRepeatable: true,
  exclusiveGroup: 0,
  rewardXp: 2300,
  rewardMoney: 19000,
  rewardItemCount: 1,
  choiceItemCount: 1,
  excluded: false,
  serverDisabled: false,
  detail: {
    method: 1,
    levelDynamic: false,
    questFlags: 0x8 | 0x40,
    specialFlags: 0x1,
    rewardNextQuest: 0,
    poiContinent: -1,
    poiX: 0,
    poiY: 0,
    factionCounterpartId: 2747,
    sortNameZh: '',
    sortNameEn: '',
    typeNameZh: '地下城',
    typeNameEn: 'Dungeon',
    text: {
      zh: {
        ...EMPTY_TEXT,
        objectives: '消灭$B野猪，然后回到$N那里。',
        details: '年轻的$C，你的$R同胞正等待着你。',
      },
      en: {
        ...EMPTY_TEXT,
        objectives: 'Slay the boars, then return to $N.',
        details: '',
      },
    },
    objectives: [],
    requirements: {
      maxLevel: 0,
      allowableClasses: 1 | 32,
      allowableRaces: 1 | 8,
      requiredSkillId: 0,
      requiredSkillPoints: 0,
      requiredMinRepFaction: 0,
      requiredMinRepValue: 0,
      requiredMaxRepFaction: 0,
      requiredMaxRepValue: 0,
      requiredPlayerKills: 5,
      timeAllowedSec: 0,
      suggestedPlayers: 5,
      sourceSpellId: 0,
      startItem: { id: 8001, count: 1 },
      requiredMoney: 0,
      repObjectives: [{ factionId: 72, value: 3000 }],
    },
    rewards: {
      moneyBase: 19000,
      moneyDifficulty: 0,
      moneyAtQuestLevel: 19000,
      moneyMin: 19000,
      moneyMax: 19000,
      moneyMaxLevel: 170400,
      displaySpellId: 0,
      spellCastId: 0,
      honorKills: 0,
      honorAddition: 0,
      titleId: 0,
      bonusTalents: 0,
      arenaPoints: 0,
    },
    repRewards: [
      { factionId: 72, factionNameZh: '塞纳里奥远征队', value: 250, valueId: 5, override: 0 },
      { factionId: 21, factionNameZh: '奥格瑞玛', value: -75, valueId: -3, override: 0 },
    ],
    itemDrops: [],
    rewardItems: [],
    choiceItems: [],
    poi: [],
  },
  objectives: [
    {
      type: 'npc',
      id: 236,
      count: 3,
      textZh: '幼年血牙野猪',
      textEn: 'Bloodtusk Scrapper',
      ref: {
        entityType: 'npc',
        id: 236,
        nameZh: '幼年血牙野猪',
        nameEn: 'Bloodtusk Scrapper',
        subNameZh: '',
        minLevel: 36,
        maxLevel: 37,
        rankType: 0,
      },
    },
    {
      type: 'item',
      id: 8001,
      count: 1,
      textZh: '',
      textEn: '',
      ref: {
        entityType: 'item',
        id: 8001,
        nameZh: '血牙獠牙',
        nameEn: '',
        quality: 1,
        icon: 'inv_misc_bone_06',
      },
    },
    {
      type: 'object',
      id: 1731,
      count: 1,
      textZh: '',
      textEn: '',
      ref: { entityType: 'object', id: 1731, nameZh: '牢狱大门', nameEn: '', objectType: 0 },
    },
    { type: 'player', id: 0, count: 5, textZh: '', textEn: '', ref: null },
    { type: 'npc', id: 999999, count: 1, textZh: '', textEn: '', ref: null },
  ],
  rewardItems: [
    {
      entityType: 'item',
      id: 3581,
      nameZh: '典狱官之刃',
      nameEn: "Warden's Blade",
      quality: 3,
      icon: 'inv_sword_35',
      count: 1,
    },
  ],
  choiceItems: [
    {
      entityType: 'item',
      id: 3582,
      nameZh: '典狱官法杖',
      nameEn: '',
      quality: 3,
      icon: 'staff_35',
      count: 2,
    },
  ],
  series: {
    prev: [
      {
        id: 2743,
        titleZh: '失落的护送队',
        titleEn: '',
        questLevel: 37,
        minLevel: 35,
        side: 3,
        isDaily: false,
        isRepeatable: false,
        requirement: 'rewarded',
      },
    ],
    next: [
      {
        id: 2746,
        titleZh: '塔中的秘密',
        titleEn: '',
        questLevel: 41,
        minLevel: 37,
        side: 3,
        isDaily: false,
        isRepeatable: false,
        requirement: 'breadcrumb',
      },
    ],
  },
  counterpart: {
    id: 2747,
    titleZh: '部落的行动',
    titleEn: '',
    questLevel: 40,
    minLevel: 35,
    side: 2,
    isDaily: false,
    isRepeatable: false,
  },
  providedBy: [
    {
      entityType: 'npc',
      id: 4321,
      nameZh: '警长巴斯比',
      nameEn: 'Sheriff Bartsby',
      subNameZh: '',
      minLevel: 35,
      maxLevel: 36,
      rankType: 0,
    },
  ],
  providedItem: {
    entityType: 'item',
    id: 8001,
    nameZh: '血牙獠牙',
    nameEn: '',
    quality: 1,
    icon: 'inv_misc_bone_06',
  },
  turnedInBy: [
    {
      entityType: 'npc',
      id: 4321,
      nameZh: '警长巴斯比',
      nameEn: 'Sheriff Bartsby',
      subNameZh: '',
      minLevel: 35,
      maxLevel: 36,
      rankType: 0,
    },
  ],
};

function jsonResponse(body: unknown): Response {
  return { ok: true, status: 200, json: async () => body } as unknown as Response;
}

function notFound(): Response {
  return { ok: false, status: 404, json: async () => ({}) } as unknown as Response;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('QuestDetailPage', () => {
  it('当任务存在时应渲染基础信息、系列、目标、任务文本、奖励与发布者', async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        const href = String(url);
        urls.push(href);
        if (href.endsWith('/api/v1/quests/2744')) return jsonResponse(SAMPLE_QUEST);
        if (href.includes('/api/v1/tooltip/quest/2744')) {
          return jsonResponse({
            key: 'quest:2744',
            entityType: 'quest',
            id: 2744,
            nameZh: '消失的行动',
            quality: -1,
            lines: [{ text: '等级 40', color: '#ffffff' }],
          });
        }
        return notFound();
      }),
    );

    renderDetail('/quest/2744');

    expect(await screen.findByRole('heading', { level: 1, name: '消失的行动' })).toBeTruthy();
    expect(document.title).toBe('消失的行动 - 任务 - WLK 数据库 · WotLK DB');
    expect(screen.getByRole('link', { name: 'Wowhead' }).getAttribute('href')).toBe(
      'https://www.wowhead.com/wotlk/quest=2744',
    );
    expect(screen.getByText('The Vanishing')).toBeTruthy();
    expect(screen.getByText('游戏内浮窗预览')).toBeTruthy();
    expect(await screen.findByText('等级 40')).toBeTruthy();

    // 徽章：questFlags 的可分享 / 可团队完成 + specialFlags 的可重复
    expect(screen.getByText('可分享')).toBeTruthy();
    expect(screen.getByText('可团队完成')).toBeTruthy();
    expect(screen.getByText('可重复')).toBeTruthy();
    expect(screen.queryByText('内部 / 不可接')).toBeNull();

    // 基础信息（面包屑与事实表各出现一次 #2744）
    expect(screen.getAllByText('#2744')).toHaveLength(2);
    expect(screen.getByText('1金90银')).toBeTruthy();
    expect(screen.getByText('2,300')).toBeTruthy();
    expect(screen.getByText('#72 ≥ 3000')).toBeTruthy();
    // 限定职业：每个职业一枚 chip（图标 + 名称）；限定种族仍为顿号分隔文本
    expect(screen.getByText('战士')).toBeTruthy();
    expect(screen.getByText('死亡骑士')).toBeTruthy();
    expect(screen.queryByText('战士、死亡骑士')).toBeNull();
    expect(screen.getByText('人类、暗夜精灵')).toBeTruthy();
    expect(screen.getByRole('link', { name: /尘泥沼泽/ }).getAttribute('href')).toBe('/zone/51');
    // 任务提供物品（事实表）与物品目标是同一件物品
    expect(
      screen.getAllByRole('link', { name: /血牙獠牙/ }).map((el) => el.getAttribute('href')),
    ).toEqual(['/item/8001', '/item/8001']);

    // 系列：前置 / 后续带关联口径，对立阵营对应任务
    expect(screen.getByRole('link', { name: /失落的护送队/ }).getAttribute('href')).toBe(
      '/quest/2743',
    );
    expect(screen.getByText('须已完成')).toBeTruthy();
    expect(screen.getByRole('link', { name: /塔中的秘密/ }).getAttribute('href')).toBe(
      '/quest/2746',
    );
    expect(screen.getByText('引导任务')).toBeTruthy();
    expect(screen.getByRole('link', { name: /部落的行动/ }).getAttribute('href')).toBe(
      '/quest/2747',
    );

    // 目标：NPC / 物品 / 物体链接、击杀玩家、派生库无记录的目标
    const objectives = screen.getByRole('heading', { name: '任务目标' }).parentElement;
    if (objectives === null) throw new Error('任务目标区未渲染');
    expect(
      within(objectives)
        .getByRole('link', { name: /幼年血牙野猪/ })
        .getAttribute('href'),
    ).toBe('/npc/236');
    expect(within(objectives).getAllByText('×3')).toHaveLength(1);
    expect(
      within(objectives)
        .getByRole('link', { name: /血牙獠牙/ })
        .getAttribute('href'),
    ).toBe('/item/8001');
    expect(
      within(objectives)
        .getByRole('link', { name: /牢狱大门/ })
        .getAttribute('href'),
    ).toBe('/object/1731');
    expect(within(objectives).getByText('击杀对立阵营玩家')).toBeTruthy();
    expect(within(objectives).getByText('实体 #999999（派生库无记录）')).toBeTruthy();

    // 任务文本：$B 换行、$N / $C / $R 折叠为通用词，空白段落不渲染
    expect(
      screen.getByText(
        (_, element) =>
          element !== null &&
          element.tagName === 'P' &&
          element.textContent === '消灭\n野猪，然后回到你那里。',
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(
        (_, element) =>
          element !== null &&
          element.tagName === 'P' &&
          element.textContent === '年轻的你的职业，你的你的种族同胞正等待着你。',
      ),
    ).toBeTruthy();
    expect(screen.getByRole('heading', { name: '描述' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: '进度' })).toBeNull();

    // 奖励：固定 / 可选 + 声望增减
    expect(screen.getByRole('heading', { name: '固定奖励' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /典狱官之刃/ }).getAttribute('href')).toBe(
      '/item/3581',
    );
    expect(screen.getByRole('heading', { name: '可选奖励（任选其一）' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /典狱官法杖/ }).getAttribute('href')).toBe(
      '/item/3582',
    );
    expect(screen.getByText('×2')).toBeTruthy();
    // 声望增减：名称与数值分属两个 span，按列表项 textContent 断言
    const repLine = (text: string) => (_content: unknown, element: unknown) =>
      element instanceof HTMLElement && element.tagName === 'LI' && element.textContent === text;
    expect(screen.getByText(repLine('塞纳里奥远征队 +250'))).toBeTruthy();
    expect(screen.getByText(repLine('奥格瑞玛 -75'))).toBeTruthy();

    // 发布者 / 交付者
    expect(screen.getByRole('heading', { name: '任务发布者' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: '任务交付者' })).toBeTruthy();
    expect(screen.getAllByRole('link', { name: /警长巴斯比/ })).toHaveLength(2);

    expect(urls[0]).toContain('/api/v1/quests/2744');
  });

  it('当任务无系列与物品奖励时应隐藏系列区并显示无物品奖励', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        const href = String(url);
        if (href.endsWith('/api/v1/quests/2')) {
          return jsonResponse({
            ...SAMPLE_QUEST,
            id: 2,
            detail: {
              ...SAMPLE_QUEST.detail,
              factionCounterpartId: null,
              repRewards: [],
            },
            series: { prev: [], next: [] },
            counterpart: null,
            rewardItems: [],
            choiceItems: [],
            providedBy: [],
            turnedInBy: [],
            providedItem: null,
            objectives: [],
            excluded: true,
          });
        }
        return notFound();
      }),
    );

    renderDetail('/quest/2');

    expect(await screen.findByRole('heading', { level: 1, name: '消失的行动' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: '系列' })).toBeNull();
    expect(screen.getByText('无物品奖励。')).toBeTruthy();
    expect(screen.getByText('无显式目标（探索 / 事件完成）')).toBeTruthy();
    expect(screen.getByText('内部 / 不可接')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: '任务发布者' })).toBeNull();
  });

  it('当任务被运营禁用时应显示已禁用徽章且不重复显示内部徽章', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        if (String(url).endsWith('/api/v1/quests/3')) {
          return jsonResponse({
            ...SAMPLE_QUEST,
            id: 3,
            series: { prev: [], next: [] },
            counterpart: null,
            rewardItems: [],
            choiceItems: [],
            providedBy: [],
            turnedInBy: [],
            providedItem: null,
            objectives: [],
            excluded: true,
            serverDisabled: true,
          });
        }
        return notFound();
      }),
    );

    renderDetail('/quest/3');

    expect(await screen.findByRole('heading', { level: 1, name: '消失的行动' })).toBeTruthy();
    expect(screen.getByText('已禁用')).toBeTruthy();
    expect(screen.queryByText('内部 / 不可接')).toBeNull();
  });

  it('当界面语言为英文时应显示英文标签与英文任务文本', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        const href = String(url);
        if (href.endsWith('/api/v1/quests/2744')) return jsonResponse(SAMPLE_QUEST);
        return notFound();
      }),
    );

    renderDetail('/quest/2744?locale=0');

    expect(await screen.findByRole('heading', { level: 1, name: 'The Vanishing' })).toBeTruthy();
    expect(screen.getByText('消失的行动')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Quick Facts' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Prerequisite quests' })).toBeTruthy();
    expect(screen.getByText('Must be completed')).toBeTruthy();
    expect(screen.getByText('Warrior')).toBeTruthy();
    expect(screen.getByText('Death Knight')).toBeTruthy();
    expect(screen.queryByText('Warrior, Death Knight')).toBeNull();
    expect(screen.getByText('1g 90s')).toBeTruthy();
    expect(
      screen.getByText(
        (_, element) =>
          element !== null &&
          element.tagName === 'P' &&
          element.textContent === 'Slay the boars, then return to you.',
      ),
    ).toBeTruthy();
    // 英文描述为空时回落中文描述
    expect(
      screen.getByText(
        (_, element) =>
          element !== null &&
          element.tagName === 'P' &&
          element.textContent === '年轻的你的职业，你的你的种族同胞正等待着你。',
      ),
    ).toBeTruthy();
    // 英文界面站名只用 WotLK DB
    expect(document.title).toBe('The Vanishing - Quest - WotLK DB');
  });

  it('当任务带有已投影 POI 时应按区域渲染任务地点地图（未投影与无区域的点位忽略）', async () => {
    const questWithPoi = {
      ...SAMPLE_QUEST,
      detail: {
        ...SAMPLE_QUEST.detail,
        poi: [
          {
            objectiveIndex: 0,
            mapId: 0,
            worldMapAreaId: 2366,
            floor: 0,
            priority: 0,
            zoneId: 51,
            points: [
              { x: 100, y: 200, areaX: 12.5, areaY: 34.5 },
              { x: 0, y: 0, areaX: null, areaY: null },
            ],
          },
          {
            objectiveIndex: 1,
            mapId: 0,
            worldMapAreaId: 0,
            floor: 0,
            priority: 0,
            zoneId: null,
            points: [{ x: 1, y: 2, areaX: 50, areaY: 50 }],
          },
        ],
      },
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        const href = String(url);
        if (href.endsWith('/api/v1/quests/2744')) return jsonResponse(questWithPoi);
        return notFound();
      }),
    );

    renderDetail('/quest/2744');

    expect(await screen.findByRole('heading', { name: '任务地点' })).toBeTruthy();
    expect(screen.getByRole('link', { name: '#51' }).getAttribute('href')).toBe('/zone/51');
    expect(
      screen.getByText('地图资产未配置（VITE_ASSET_BASE_URL），地图文件：maps/51.png'),
    ).toBeTruthy();
  });

  it('当任务不存在返回 404 时应展示未找到提示', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => notFound()),
    );

    renderDetail('/quest/99999');

    expect(await screen.findByText('未找到任务 #99999。')).toBeTruthy();
    expect(screen.getByRole('link', { name: '← 返回任务列表' }).getAttribute('href')).toBe(
      '/quests',
    );
  });

  it('当任务详情接口异常时应展示加载失败提示', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) })),
    );

    renderDetail('/quest/2744');

    expect(await screen.findByText(/加载任务详情失败/)).toBeTruthy();
  });

  it('当 URL 中的任务 ID 非法时不发请求并提示无效 ID', () => {
    const fetchMock = vi.fn(async () => jsonResponse(SAMPLE_QUEST));
    vi.stubGlobal('fetch', fetchMock);

    renderDetail('/quest/abc');

    expect(screen.getByText('无效的任务 ID。')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
