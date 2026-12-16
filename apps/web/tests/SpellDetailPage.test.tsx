import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SpellDetailPage } from '../src/features/spells/pages/SpellDetailPage';
import { LocaleProvider } from '../src/lib/i18n';

function renderDetail(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <LocaleProvider>
          <Routes>
            <Route path="/spell/:id" element={<SpellDetailPage />} />
          </Routes>
        </LocaleProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const BASE_EFFECT = {
  mechanic: 0,
  baseMin: 0,
  baseMax: 0,
  perLevel: 0,
  ticks: 0,
  radiusYards: 0,
  auraPeriodMs: 0,
  amplitude: 0,
  chainTargets: 0,
  itemId: 0,
  creatureId: 0,
  miscValue: 0,
  miscValueB: 0,
  triggerSpellId: 0,
  pointsPerCombo: 0,
  bonusCoefficient: 0,
};

const SAMPLE_SPELL = {
  id: 133,
  nameZh: '火球术',
  nameEn: 'Fireball',
  rankZh: '等级 1',
  icon: 'spell_fire_flamebolt',
  categoryType: 1,
  schoolMask: 4,
  mechanic: 0,
  dispelType: 0,
  spellLevel: 1,
  classMask: 128,
  skillLineId: 0,
  castTimeMs: 1500,
  cooldownMs: 0,
  durationMs: 0,
  isMount: false,
  trainingCost: 100,
  cuFlags: 0,
  descriptionRawZh: '向敌人投掷一枚火球，造成 $s1 点火焰伤害。',
  descriptionParsedZh: '向敌人投掷一枚火球，造成 24 点火焰伤害。',
  auraParsedZh: '',
  detail: {
    powerType: 0,
    powerCost: 30,
    powerCostPct: 0,
    powerCostPerLevel: 0,
    powerPerSecond: 0,
    range: { minHostile: 0, maxHostile: 35, maxFriend: 35, flags: 0, nameZh: '中远程' },
    attributes: [],
    gcdMs: 1500,
    gcdCategory: 0,
    recoveryTimeMs: 0,
    categoryRecoveryTimeMs: 0,
    baseLevel: 0,
    maxLevel: 80,
    maxTargets: 0,
    maxTargetLevel: 0,
    stackAmount: 0,
    procChance: 0,
    procCharges: 0,
    equippedItemClass: -1,
    equippedSubClassMask: 0,
    equippedInvTypeMask: 0,
    reagents: [],
    toolItemIds: [],
    passive: false,
    channeled: false,
    requiresAmmo: false,
    replacesAutoHit: false,
    hidesRange: false,
    hidesCooldown: false,
    talent: null,
    effects: [],
  },
  effects: [
    {
      ...BASE_EFFECT,
      index: 1,
      effect: 2,
      aura: 0,
      min: 24,
      max: 24,
      item: {
        id: 4457,
        nameZh: '烧烤野猪',
        nameEn: 'Baked Boar',
        icon: '',
        quality: 1,
      },
      creature: null,
      triggerSpell: null,
    },
    {
      ...BASE_EFFECT,
      index: 2,
      effect: 6,
      aura: 3,
      min: 10,
      max: 10,
      radiusYards: 10,
      ticks: 4,
      auraPeriodMs: 2000,
      chainTargets: 3,
      item: null,
      creature: { id: 30641, nameZh: '辛达苟萨', nameEn: 'Sindragosa' },
      triggerSpell: null,
    },
    {
      ...BASE_EFFECT,
      index: 3,
      effect: 6,
      aura: 0,
      min: 0,
      max: 0,
      item: null,
      creature: null,
      triggerSpell: {
        id: 12654,
        nameZh: '点燃',
        nameEn: 'Ignite',
        rankZh: '',
        icon: '',
        categoryType: 1,
        schoolMask: 4,
        spellLevel: 0,
      },
    },
  ],
  reagents: [
    {
      itemId: 17056,
      count: 1,
      nameZh: '轻羽毛',
      nameEn: '',
      icon: '',
      quality: 1,
    },
    {
      itemId: 17057,
      count: 2,
      nameZh: '丝绸',
      nameEn: '',
      icon: '',
      quality: 1,
    },
  ],
  sounds: [
    {
      soundId: 2,
      name: 'FireballCast',
      soundType: 1,
      activity: 'cast',
      source: '',
      files: [
        { slot: 1, path: 'Sound\\Spells\\FireballCast.wav', key: 'sound/spells/fireballcast' },
      ],
    },
  ],
};

const SPELL_REF = {
  id: 2001,
  nameZh: '大法师的睿智',
  nameEn: '',
  rankZh: '',
  icon: '',
  categoryType: 1,
  schoolMask: 64,
  spellLevel: 60,
};

const SAMPLE_RELATED = {
  triggeredByItems: [
    {
      id: 49623,
      nameZh: '影之哀伤',
      nameEn: 'Shadowmourne',
      icon: 'inv_axe_113',
      quality: 5,
      trigger: 1,
    },
  ],
  taughtByItems: [
    {
      id: 50818,
      nameZh: '无敌的缰绳',
      nameEn: '',
      icon: '',
      quality: 4,
      trigger: 5,
    },
  ],
  taughtBySpells: [SPELL_REF],
  teaches: [],
  triggers: [
    {
      id: 12654,
      nameZh: '点燃',
      nameEn: 'Ignite',
      rankZh: '',
      icon: '',
      categoryType: 1,
      schoolMask: 4,
      spellLevel: 0,
    },
  ],
  triggeredBy: [],
  castByNpcs: [
    {
      id: 30641,
      nameZh: '辛达苟萨',
      nameEn: 'Sindragosa',
      subNameZh: '冰霜女王',
      minLevel: 80,
      maxLevel: 83,
      rankType: 3,
    },
  ],
  taughtByTrainers: [
    {
      id: 30641,
      nameZh: '辛达苟萨',
      nameEn: 'Sindragosa',
      subNameZh: '冰霜女王',
      minLevel: 80,
      maxLevel: 83,
      rankType: 3,
      trainerType: 0,
      cost: 12345,
      reqSkillId: 0,
      reqSkillValue: 0,
      reqLevel: 10,
      reqAbilities: [],
    },
  ],
  talent: {
    talentId: 10,
    nameZh: '火焰强化',
    nameEn: 'Fire Empowerment',
    tabId: 1,
    tabNameZh: '火焰',
    tabNameEn: 'Fire',
    tier: 2,
    column: 1,
    maxRank: 3,
  },
};

const TOOLTIP = {
  key: 'spell:133',
  entityType: 'spell',
  id: 133,
  nameZh: '火球术',
  nameEn: 'Fireball',
  quality: -1,
  icon: '',
  lines: [{ text: '火球术等级 1', color: '#ffd100' }],
};

function jsonResponse(body: unknown): Response {
  return { ok: true, status: 200, json: async () => body } as unknown as Response;
}

function notFound(): Response {
  return { ok: false, status: 404, json: async () => ({}) } as unknown as Response;
}

function stubDetailFetch() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: URL) => {
      const href = String(url);
      if (href.includes('/api/v1/spells/133/related')) return jsonResponse(SAMPLE_RELATED);
      if (href.includes('/api/v1/tooltip/spell/133')) return jsonResponse(TOOLTIP);
      if (href.endsWith('/api/v1/spells/133')) return jsonResponse(SAMPLE_SPELL);
      return notFound();
    }),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('SpellDetailPage', () => {
  it('当法术存在时应渲染基础信息、法术详情、描述、效果、材料与关联', async () => {
    stubDetailFetch();

    renderDetail('/spell/133');

    expect(await screen.findByRole('heading', { name: '火球术' })).toBeTruthy();
    expect(document.title).toBe('火球术 - 法术 - 老克塔数据库 · LoktaDB');
    expect(screen.getByText('Fireball')).toBeTruthy();
    expect(screen.getAllByText('#133')).toHaveLength(2);
    expect(screen.getByText('职业技能')).toBeTruthy();
    expect(screen.getAllByText('火焰').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('法师')).toBeTruthy();
    expect(screen.getByText('1银')).toBeTruthy();

    expect(screen.getByText('1.5 秒施法时间')).toBeTruthy();
    expect(screen.getByText('30法力值')).toBeTruthy();
    expect(screen.getByText('35 码 (中远程)')).toBeTruthy();
    expect(screen.getByText('1.5 秒')).toBeTruthy();

    expect(screen.getByText('向敌人投掷一枚火球，造成 24 点火焰伤害。')).toBeTruthy();
    expect(await screen.findByText('火球术等级 1')).toBeTruthy();

    expect(screen.getByRole('heading', { name: '效果' })).toBeTruthy();
    expect(screen.getByText('效果 1')).toBeTruthy();
    expect(screen.getByText('类型伤害')).toBeTruthy();
    expect(screen.getByText('数值：24 - 24')).toBeTruthy();
    expect(screen.getByText('产出物品')).toBeTruthy();
    expect(screen.getByRole('link', { name: /烧烤野猪/ }).getAttribute('href')).toBe('/item/4457');

    expect(screen.getByText('效果 2')).toBeTruthy();
    expect(screen.getByText('应用光环 · Periodic Damage - Flat')).toBeTruthy();
    expect(
      screen.getByText('数值：10 - 10 · 半径 10 码 · 共 4 跳 · 每 2 秒 · 连锁 3 个目标'),
    ).toBeTruthy();
    expect(screen.getByText('召唤生物')).toBeTruthy();

    expect(screen.getByText('效果 3')).toBeTruthy();
    expect(screen.getByText('触发法术')).toBeTruthy();
    const igniteLinks = screen.getAllByRole('link', { name: /点燃/ });
    expect(igniteLinks.length).toBeGreaterThanOrEqual(1);
    for (const link of igniteLinks) {
      expect(link.getAttribute('href')).toBe('/spell/12654');
    }

    expect(screen.getByRole('heading', { name: '施法材料' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /轻羽毛/ }).getAttribute('href')).toBe('/item/17056');
    expect(screen.getByRole('link', { name: /丝绸/ }).getAttribute('href')).toBe('/item/17057');
    expect(screen.getByText('×2')).toBeTruthy();

    expect(screen.getByRole('heading', { name: '关联' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: '所属天赋' })).toBeTruthy();
    expect(screen.getByText('火焰强化')).toBeTruthy();
    expect(screen.getByText('Fire Empowerment')).toBeTruthy();
    expect(screen.getByText('第 2 层 · 第 1 列 · 3 阶')).toBeTruthy();

    expect(screen.getByRole('heading', { name: '由物品触发' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /影之哀伤/ }).getAttribute('href')).toBe('/item/49623');
    expect(screen.getByText('装备')).toBeTruthy();

    expect(screen.getByRole('heading', { name: '由物品教会' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /无敌的缰绳/ }).getAttribute('href')).toBe(
      '/item/50818',
    );
    expect(screen.getByText('无延迟使用')).toBeTruthy();

    expect(screen.getByRole('heading', { name: '由法术教授' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /大法师的睿智/ }).getAttribute('href')).toBe(
      '/spell/2001',
    );

    expect(screen.getByRole('heading', { name: '触发的法术' })).toBeTruthy();

    expect(screen.getByRole('heading', { name: '施放者 NPC' })).toBeTruthy();
    expect(screen.getAllByText('<冰霜女王>')).toHaveLength(2);
    expect(screen.getByText('80 - 83')).toBeTruthy();

    expect(screen.getByRole('heading', { name: '训练师' })).toBeTruthy();
    expect(screen.getByText('费用 1金23银45铜')).toBeTruthy();
    expect(screen.getByText('需求等级 10')).toBeTruthy();

    const npcLinks = screen.getAllByRole('link', { name: /辛达苟萨/ });
    expect(npcLinks.length).toBeGreaterThanOrEqual(2);
    for (const link of npcLinks) {
      expect(link.getAttribute('href')).toBe('/npc/30641');
    }

    expect(screen.getByRole('link', { name: 'Wowhead' }).getAttribute('href')).toBe(
      'https://www.wowhead.com/wotlk/spell=133',
    );
    expect(screen.getByRole('button', { name: '链接' })).toBeTruthy();

    // 内嵌声音区
    expect(screen.getByRole('heading', { name: '声音' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'FireballCast' }).getAttribute('href')).toBe(
      '/sound/2',
    );
    expect(screen.getByText('施法')).toBeTruthy();
    expect(screen.getByText('Sound\\Spells\\FireballCast.wav')).toBeTruthy();
  });

  it('当界面语言为英文时应优先显示英文名与英文学派 / 施法文案', async () => {
    stubDetailFetch();

    renderDetail('/spell/133?locale=0');

    expect(await screen.findByRole('heading', { name: 'Fireball' })).toBeTruthy();
    expect(document.title).toBe('Fireball - Spell - LoktaDB');
    expect(screen.getAllByText('火球术').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Fire').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Class Skills')).toBeTruthy();
    expect(screen.getByText('1.5 sec cast')).toBeTruthy();
  });

  it('当法术不存在返回 404 时应展示未找到提示', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => notFound()),
    );

    renderDetail('/spell/9999999');

    expect(await screen.findByText('未找到法术 #9999999。')).toBeTruthy();
  });

  it('当接口异常时应展示加载失败提示', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) })),
    );

    renderDetail('/spell/133');

    expect(await screen.findByText('加载法术详情失败，请稍后重试。')).toBeTruthy();
  });

  it('当 URL 中的法术 ID 非法时不发请求并提示无效 ID', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    renderDetail('/spell/not-a-number');

    expect(screen.getByText('无效的法术 ID。')).toBeTruthy();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
