import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import { ZoneMap } from '../src/components/ZoneMap';
import { LocaleProvider } from '../src/lib/i18n';

function renderMap(props: Parameters<typeof ZoneMap>[0]) {
  return render(
    <MemoryRouter>
      <LocaleProvider>
        <ZoneMap {...props} />
      </LocaleProvider>
    </MemoryRouter>,
  );
}

describe('ZoneMap（资产域未配置）', () => {
  it('当资产域未配置时应降级为地图路径文本且不渲染图片与标记', () => {
    const { container } = renderMap({
      zoneId: 4812,
      floorCount: 2,
      pins: [{ xPct: 10, yPct: 20, label: '刷新点 1' }],
    });

    expect(container.querySelector('img')).toBeNull();
    expect(
      screen.getByText('地图资产未配置（VITE_ASSET_BASE_URL），地图文件：maps/4812-1.png'),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: '刷新点 1' })).toBeNull();
    expect(screen.queryByText('地图')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: '第 2 层' }));
    expect(
      screen.getByText('地图资产未配置（VITE_ASSET_BASE_URL），地图文件：maps/4812-2.png'),
    ).toBeTruthy();
  });

  it('当只有单层时不应渲染楼层切换按钮', () => {
    renderMap({ zoneId: 1519 });

    expect(
      screen.getByText('地图资产未配置（VITE_ASSET_BASE_URL），地图文件：maps/1519.png'),
    ).toBeTruthy();
    expect(screen.queryByText('楼层')).toBeNull();
  });
});
