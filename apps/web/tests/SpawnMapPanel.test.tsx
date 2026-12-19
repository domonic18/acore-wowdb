import type { NpcSpawn } from '@acore-wowdb/shared';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import { SpawnMapPanel } from '../src/components/SpawnMapPanel';
import { LocaleProvider } from '../src/lib/i18n';

function makeSpawn(overrides: Partial<NpcSpawn>): NpcSpawn {
  return {
    id: 1,
    guid: 1001,
    mapId: 0,
    zoneId: 1519,
    zoneNameZh: '暴风城',
    zoneNameEn: 'Stormwind City',
    floor: 0,
    areaX: 50,
    areaY: 50,
    worldX: 0,
    worldY: 0,
    worldZ: 0,
    respawnSec: 300,
    spawnMask: 1,
    phaseMask: 1,
    ...overrides,
  };
}

function renderPanel(spawns: NpcSpawn[]) {
  return render(
    <MemoryRouter>
      <LocaleProvider>
        <SpawnMapPanel spawns={spawns} />
      </LocaleProvider>
    </MemoryRouter>,
  );
}

describe('SpawnMapPanel', () => {
  it('当刷新点都没有百分比投影时应整块不渲染', () => {
    const { container } = renderPanel([
      makeSpawn({ areaX: null, areaY: null }),
      makeSpawn({ id: 2, guid: 1002, zoneId: null }),
    ]);

    expect(container.textContent).toBe('');
  });

  it('当存在多个区域时应按刷新点数量排序并提供区域切换', () => {
    renderPanel([
      makeSpawn({ id: 1, guid: 1, zoneId: 1519, zoneNameZh: '暴风城', zoneNameEn: 'Stormwind' }),
      makeSpawn({
        id: 2,
        guid: 2,
        zoneId: 12,
        zoneNameZh: '艾尔文森林',
        zoneNameEn: 'Elwynn Forest',
      }),
      makeSpawn({
        id: 3,
        guid: 3,
        zoneId: 12,
        zoneNameZh: '艾尔文森林',
        zoneNameEn: 'Elwynn Forest',
      }),
    ]);

    const elwynn = screen.getByRole('button', { name: '艾尔文森林 (2)' });
    const stormwind = screen.getByRole('button', { name: '暴风城 (1)' });
    expect(elwynn.getAttribute('aria-pressed')).toBe('true');
    expect(stormwind.getAttribute('aria-pressed')).toBe('false');
    expect(
      screen.getByText('地图资产未配置（VITE_ASSET_BASE_URL），地图文件：maps/12.png'),
    ).toBeTruthy();

    fireEvent.click(stormwind);
    expect(stormwind.getAttribute('aria-pressed')).toBe('true');
    expect(
      screen.getByText('地图资产未配置（VITE_ASSET_BASE_URL），地图文件：maps/1519.png'),
    ).toBeTruthy();
  });

  it('当刷新点带楼层时应把最大楼层传给地图', () => {
    renderPanel([
      makeSpawn({ id: 1, guid: 1, zoneId: 4812, zoneNameZh: '冰冠堡垒', floor: 1 }),
      makeSpawn({ id: 2, guid: 2, zoneId: 4812, zoneNameZh: '冰冠堡垒', floor: 4 }),
    ]);

    expect(
      screen.getByText('地图资产未配置（VITE_ASSET_BASE_URL），地图文件：maps/4812-1.png'),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: '第 4 层' })).toBeTruthy();
    // 单区域时不渲染区域切换按钮
    expect(screen.queryByRole('button', { name: /冰冠堡垒/ })).toBeNull();
  });
});
