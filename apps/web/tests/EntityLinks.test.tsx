import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  buildEntityCodes,
  type EntityLinksProps,
  EntityLinks,
} from '../src/components/EntityLinks';
import { LocaleProvider } from '../src/lib/i18n';

function renderLinks(props: EntityLinksProps) {
  return render(
    <MemoryRouter>
      <LocaleProvider>
        <EntityLinks {...props} />
      </LocaleProvider>
    </MemoryRouter>,
  );
}

function stubClipboard(): ReturnType<typeof vi.fn> {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  return writeText;
}

afterEach(() => {
  Reflect.deleteProperty(navigator, 'clipboard');
});

describe('buildEntityCodes', () => {
  it('当物品带品质与英文名时应生成页面 URL / BBCode / 品质色游戏内代码及英文代码', () => {
    expect(
      buildEntityCodes(
        { type: 'item', id: 49623, nameZh: '影之哀伤', nameEn: 'Shadowmourne', quality: 5 },
        'https://db.example.com',
      ),
    ).toEqual([
      { labelKey: 'links.pageUrl', value: 'https://db.example.com/item/49623' },
      {
        labelKey: 'links.bbcode',
        value: '[url=https://db.example.com/item/49623]影之哀伤[/url]',
      },
      { labelKey: 'links.inGameCode', value: '|cffff8000|Hitem:49623::::::::|h[影之哀伤]|h|r' },
      {
        labelKey: 'links.inGameCodeEn',
        value: '|cffff8000|Hitem:49623::::::::|h[Shadowmourne]|h|r',
      },
    ]);
  });

  it('当 NPC 无英文名时应只生成固定黄色的中文代码且不附英文行', () => {
    const codes = buildEntityCodes(
      { type: 'npc', id: 30641, nameZh: '辛达苟萨', nameEn: '', quality: 1 },
      'https://db.example.com',
    );

    expect(codes).toHaveLength(3);
    expect(codes[2]).toEqual({
      labelKey: 'links.inGameCode',
      value: '|cffffd100|Hnpc:30641|h[辛达苟萨]|h|r',
    });
  });

  it('当任务带等级与英文名时应生成带等级的黄色任务链接及英文代码', () => {
    expect(
      buildEntityCodes(
        {
          type: 'quest',
          id: 2744,
          nameZh: '消失的行动',
          nameEn: 'The Vanishing',
          quality: -1,
          level: 40,
        },
        'https://db.example.com',
      ),
    ).toEqual([
      { labelKey: 'links.pageUrl', value: 'https://db.example.com/quest/2744' },
      {
        labelKey: 'links.bbcode',
        value: '[url=https://db.example.com/quest/2744]消失的行动[/url]',
      },
      { labelKey: 'links.inGameCode', value: '|cffffd100|Hquest:2744:40|h[消失的行动]|h|r' },
      {
        labelKey: 'links.inGameCodeEn',
        value: '|cffffd100|Hquest:2744:40|h[The Vanishing]|h|r',
      },
    ]);
  });

  it('当物体带英文名时应只生成页面 URL 与 BBCode（游戏内链接依赖刷新点 GUID）', () => {
    expect(
      buildEntityCodes(
        { type: 'object', id: 1731, nameZh: '牢狱大门', nameEn: 'Doodad', quality: -1 },
        'https://db.example.com',
      ),
    ).toEqual([
      { labelKey: 'links.pageUrl', value: 'https://db.example.com/object/1731' },
      {
        labelKey: 'links.bbcode',
        value: '[url=https://db.example.com/object/1731]牢狱大门[/url]',
      },
    ]);
  });

  it('当法术带英文名时应生成黄色游戏内代码及英文代码', () => {
    expect(
      buildEntityCodes(
        { type: 'spell', id: 133, nameZh: '火球术', nameEn: 'Fireball', quality: 1 },
        'https://db.example.com',
      ),
    ).toEqual([
      { labelKey: 'links.pageUrl', value: 'https://db.example.com/spell/133' },
      {
        labelKey: 'links.bbcode',
        value: '[url=https://db.example.com/spell/133]火球术[/url]',
      },
      { labelKey: 'links.inGameCode', value: '|cffffd100|Hspell:133|h[火球术]|h|r' },
      { labelKey: 'links.inGameCodeEn', value: '|cffffd100|Hspell:133|h[Fireball]|h|r' },
    ]);
  });

  it('当区域无英文名时应只生成页面 URL 与 BBCode', () => {
    expect(
      buildEntityCodes(
        { type: 'zone', id: 1519, nameZh: '艾尔文森林', nameEn: '', quality: -1 },
        'https://db.example.com',
      ),
    ).toEqual([
      { labelKey: 'links.pageUrl', value: 'https://db.example.com/zone/1519' },
      {
        labelKey: 'links.bbcode',
        value: '[url=https://db.example.com/zone/1519]艾尔文森林[/url]',
      },
    ]);
  });

  it('当为套装时应生成 /item-set 页面 URL 且不生成游戏内代码', () => {
    expect(
      buildEntityCodes(
        { type: 'item_set', id: 831, nameZh: '救赎套装', nameEn: '', quality: -1 },
        'https://db.example.com',
      ),
    ).toEqual([
      { labelKey: 'links.pageUrl', value: 'https://db.example.com/item-set/831' },
      {
        labelKey: 'links.bbcode',
        value: '[url=https://db.example.com/item-set/831]救赎套装[/url]',
      },
    ]);
  });
});

describe('EntityLinks', () => {
  it('当点击链接时应弹出对话框展示各类代码，复制后显示已复制，Esc 应关闭', async () => {
    const writeText = stubClipboard();

    renderLinks({
      type: 'item',
      id: 49623,
      nameZh: '影之哀伤',
      nameEn: 'Shadowmourne',
      quality: 5,
    });

    const wowhead = screen.getByRole('link', { name: 'Wowhead' });
    expect(wowhead.getAttribute('href')).toBe('https://www.wowhead.com/wotlk/item=49623');
    expect(wowhead.getAttribute('target')).toBe('_blank');
    expect(wowhead.getAttribute('rel')).toContain('noopener');
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: '链接' }));

    // vitest 的 jsdom 默认 origin 为 http://localhost:3000，以运行时值为准
    const pageUrl = `${window.location.origin}/item/49623`;
    const dialog = screen.getByRole('dialog', { name: '链接与代码' });
    expect(within(dialog).getByLabelText('页面 URL')).toHaveProperty('value', pageUrl);
    expect(within(dialog).getByLabelText('BBCode')).toHaveProperty(
      'value',
      `[url=${pageUrl}]影之哀伤[/url]`,
    );
    expect(within(dialog).getByLabelText('游戏内代码')).toHaveProperty(
      'value',
      '|cffff8000|Hitem:49623::::::::|h[影之哀伤]|h|r',
    );
    expect(within(dialog).getByLabelText('游戏内代码（英文）')).toHaveProperty(
      'value',
      '|cffff8000|Hitem:49623::::::::|h[Shadowmourne]|h|r',
    );

    const copyButtons = within(dialog).getAllByRole('button', { name: '复制' });
    expect(copyButtons).toHaveLength(4);
    fireEvent.click(copyButtons[0] as HTMLElement);

    await waitFor(() => expect(screen.getByRole('button', { name: '已复制' })).toBeTruthy());
    expect(writeText).toHaveBeenCalledWith(pageUrl);
    expect(screen.getAllByRole('button', { name: '复制' })).toHaveLength(3);

    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('当 NPC 无英文名时 Wowhead 应指向 npc 页且对话框不出现英文代码', () => {
    stubClipboard();

    renderLinks({ type: 'npc', id: 30641, nameZh: '辛达苟萨' });

    expect(screen.getByRole('link', { name: 'Wowhead' }).getAttribute('href')).toBe(
      'https://www.wowhead.com/wotlk/npc=30641',
    );
    fireEvent.click(screen.getByRole('button', { name: '链接' }));

    const dialog = screen.getByRole('dialog', { name: '链接与代码' });
    expect(within(dialog).getByLabelText('游戏内代码')).toHaveProperty(
      'value',
      '|cffffd100|Hnpc:30641|h[辛达苟萨]|h|r',
    );
    expect(within(dialog).queryByLabelText('游戏内代码（英文）')).toBeNull();
  });

  it('当物体时 Wowhead 应指向 object 页且对话框不出现游戏内代码', () => {
    renderLinks({ type: 'object', id: 1731, nameZh: '牢狱大门' });

    expect(screen.getByRole('link', { name: 'Wowhead' }).getAttribute('href')).toBe(
      'https://www.wowhead.com/wotlk/object=1731',
    );
    fireEvent.click(screen.getByRole('button', { name: '链接' }));

    const dialog = screen.getByRole('dialog', { name: '链接与代码' });
    expect(within(dialog).getByLabelText('页面 URL')).toHaveProperty(
      'value',
      `${window.location.origin}/object/1731`,
    );
    expect(within(dialog).queryByLabelText('游戏内代码')).toBeNull();
    expect(within(dialog).getAllByRole('button', { name: '复制' })).toHaveLength(2);
  });

  it('当区域时 Wowhead 应指向 zone 页', () => {
    renderLinks({ type: 'zone', id: 1519, nameZh: '艾尔文森林' });

    expect(screen.getByRole('link', { name: 'Wowhead' }).getAttribute('href')).toBe(
      'https://www.wowhead.com/wotlk/zone=1519',
    );
  });

  it('当为套装时 Wowhead 应指向 itemset= 页（与站内 /item-set 路径不同）', () => {
    renderLinks({ type: 'item_set', id: 831, nameZh: '救赎套装' });

    expect(screen.getByRole('link', { name: 'Wowhead' }).getAttribute('href')).toBe(
      'https://www.wowhead.com/wotlk/itemset=831',
    );
  });

  it('当为成就时 Wowhead 应指向 achievement= 页', () => {
    renderLinks({ type: 'achievement', id: 456, nameZh: '为了部落' });

    expect(screen.getByRole('link', { name: 'Wowhead' }).getAttribute('href')).toBe(
      'https://www.wowhead.com/wotlk/achievement=456',
    );
  });

  it('当任务时 Wowhead 应指向 quest 页且对话框代码带任务等级', () => {
    renderLinks({ type: 'quest', id: 2744, nameZh: '消失的行动', level: 40 });

    expect(screen.getByRole('link', { name: 'Wowhead' }).getAttribute('href')).toBe(
      'https://www.wowhead.com/wotlk/quest=2744',
    );
    fireEvent.click(screen.getByRole('button', { name: '链接' }));

    const dialog = screen.getByRole('dialog', { name: '链接与代码' });
    expect(within(dialog).getByLabelText('游戏内代码')).toHaveProperty(
      'value',
      '|cffffd100|Hquest:2744:40|h[消失的行动]|h|r',
    );
    expect(within(dialog).queryByLabelText('游戏内代码（英文）')).toBeNull();
  });

  it('当法术时 Wowhead 应指向 spell 页且对话框带法术代码', () => {
    renderLinks({ type: 'spell', id: 133, nameZh: '火球术' });

    expect(screen.getByRole('link', { name: 'Wowhead' }).getAttribute('href')).toBe(
      'https://www.wowhead.com/wotlk/spell=133',
    );
    fireEvent.click(screen.getByRole('button', { name: '链接' }));

    const dialog = screen.getByRole('dialog', { name: '链接与代码' });
    expect(within(dialog).getByLabelText('游戏内代码')).toHaveProperty(
      'value',
      '|cffffd100|Hspell:133|h[火球术]|h|r',
    );
    expect(within(dialog).queryByLabelText('游戏内代码（英文）')).toBeNull();
  });

  it('当剪贴板不可用时应提示复制失败而不抛错', () => {
    renderLinks({ type: 'item', id: 49623, nameZh: '影之哀伤', quality: 5 });

    fireEvent.click(screen.getByRole('button', { name: '链接' }));
    const dialog = screen.getByRole('dialog', { name: '链接与代码' });
    fireEvent.click(within(dialog).getAllByRole('button', { name: '复制' })[0] as HTMLElement);

    expect(screen.getAllByRole('button', { name: '复制失败' })).toHaveLength(3);
    expect(screen.getByText('当前环境不允许访问剪贴板，请手动选中复制。')).toBeTruthy();
  });
});
