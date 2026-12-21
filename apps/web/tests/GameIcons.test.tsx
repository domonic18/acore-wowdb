import { render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import { ClassIconRow } from '../src/components/ClassIcons';
import { BossBadge, NpcRankIcon } from '../src/components/NpcRankIcon';
import { SideLabel } from '../src/components/SideIcon';
import { ExpansionIcon, ZoneTypeIcon } from '../src/components/ZoneIcons';
import {
  classIdsOfMask,
  classIconName,
  expansionIconName,
  glyphIconName,
} from '../src/lib/class-icons';
import { LocaleProvider } from '../src/lib/i18n';

function renderUi(ui: ReactElement) {
  return render(
    <MemoryRouter>
      <LocaleProvider>{ui}</LocaleProvider>
    </MemoryRouter>,
  );
}

describe('class-icons 纯函数', () => {
  it('当掩码含多个职业位时应按职业 ID 升序展开', () => {
    expect(classIdsOfMask(1 | 32)).toEqual([1, 6]);
    expect(classIdsOfMask(1 << 10)).toEqual([11]);
  });

  // 0x5ff = 全部已知职业位；32767 = ICC 装备常见写法（低 15 位全 1），均等价于不限职业
  it.each([[0], [-1], [0xffffffff], [0x5ff], [32767], [1.5], [Number.NaN]])(
    '当掩码为 %s 时应视为不限职业',
    (mask) => {
      expect(classIdsOfMask(mask)).toEqual([]);
    },
  );

  it('当职业 / 资料片 / 雕文类型有效时应返回图标库名', () => {
    expect(classIconName(1)).toBe('classicon_warrior');
    expect(classIconName(11)).toBe('classicon_druid');
    expect(classIconName(10)).toBe('');
    expect(expansionIconName(0)).toBe('expansionicon_classic');
    expect(expansionIconName(2)).toBe('expansionicon_wrathofthelichking');
    expect(expansionIconName(9)).toBe('');
    expect(glyphIconName(6, 1)).toBe('inv_glyph_majordeathknight');
    expect(glyphIconName(11, 2)).toBe('inv_glyph_minordruid');
    expect(glyphIconName(10, 1)).toBe('');
  });
});

describe('图标组件', () => {
  it('当职业掩码受限时 ClassIconRow 应为每个职业渲染 chip 且图标按装饰处理', () => {
    const { container } = renderUi(<ClassIconRow mask={1 | 32} />);

    expect(screen.getByText('战士')).toBeTruthy();
    expect(screen.getByText('死亡骑士')).toBeTruthy();
    // 资产域未配置：图标走首字母兜底色块（aria-hidden），不暴露 img 角色
    expect(screen.queryByRole('img')).toBeNull();
    const fallbacks = container.querySelectorAll('span[aria-hidden="true"]');
    expect(fallbacks.length).toBe(2);
    expect(fallbacks[0]?.getAttribute('title')).toBe('classicon_warrior');
    expect(fallbacks[1]?.textContent).toBe('死');
  });

  it('当职业掩码不限时 ClassIconRow 应不渲染', () => {
    const { container } = renderUi(<ClassIconRow mask={-1} />);
    expect(container.textContent).toBe('');
  });

  it.each([
    [1, true],
    [2, true],
    [3, true],
    [4, true],
    [0, false],
    [5, false],
  ] as const)('当精英类型为 %s 时 NpcRankIcon 是否渲染图标应为 %s', (rankType, hasIcon) => {
    const { container } = renderUi(<NpcRankIcon rankType={rankType} />);
    expect(container.querySelector('svg') !== null).toBe(hasIcon);
  });

  it('当渲染 BossBadge 时应带王冠图标与首领文案', () => {
    const { container } = renderUi(<BossBadge />);
    expect(screen.getByText('首领')).toBeTruthy();
    expect(container.querySelector('svg')).toBeTruthy();
  });

  it.each(['outdoor', 'dungeon', 'raid', 'battleground', 'arena'] as const)(
    '当区域类型为 %s 时 ZoneTypeIcon 应渲染图标',
    (zoneType) => {
      const { container } = renderUi(<ZoneTypeIcon zoneType={zoneType} />);
      expect(container.querySelector('svg')).toBeTruthy();
    },
  );

  it('当资料片有效时 ExpansionIcon 应渲染装饰图标且未知资料片不渲染', () => {
    const { container } = renderUi(<ExpansionIcon expansion={2} />);
    expect(screen.queryByRole('img')).toBeNull();
    expect(container.querySelector('span[title="expansionicon_wrathofthelichking"]')).toBeTruthy();

    const unknown = renderUi(<ExpansionIcon expansion={9} />);
    expect(unknown.container.textContent).toBe('');
  });

  it('当阵营已知时 SideLabel 应渲染图标与名称且中立只渲染名称', () => {
    const { container } = renderUi(<SideLabel side={2} />);
    expect(screen.getByText('部落')).toBeTruthy();
    expect(container.querySelector('svg')).toBeTruthy();

    const neutral = renderUi(<SideLabel side={0} />);
    expect(screen.getByText('中立')).toBeTruthy();
    expect(neutral.container.querySelector('svg')).toBeNull();
  });

  it('当阵营值无名称时 SideLabel 应回落占位符', () => {
    renderUi(<SideLabel side={9} />);
    expect(screen.getByText('—')).toBeTruthy();
  });
});
