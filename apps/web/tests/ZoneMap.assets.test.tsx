import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

const ASSET_BASE = 'https://assets.example.test/wowdb';

vi.mock('../src/lib/env', () => ({
  env: { apiBaseUrl: '/api/v1', assetBaseUrl: ASSET_BASE, appVersion: 'test' },
}));

const { ZoneMap } = await import('../src/components/ZoneMap');
const { LocaleProvider } = await import('../src/lib/i18n');

function renderMap(props: Parameters<typeof ZoneMap>[0]) {
  return render(
    <MemoryRouter>
      <LocaleProvider>
        <ZoneMap {...props} />
      </LocaleProvider>
    </MemoryRouter>,
  );
}

const PINS = [
  { xPct: 25, yPct: 60, floor: 1, label: '机关一', tone: 'boss' as const },
  { xPct: 80, yPct: 10, floor: 2, label: '首领二', tone: 'npc' as const },
  { xPct: 50, yPct: 50, label: '公共', tone: 'quest' as const },
];

function PinnedMap() {
  const [selected, setSelected] = useState<number | null>(null);
  return (
    <ZoneMap
      zoneId={4812}
      floorCount={2}
      pins={PINS}
      selectedPin={selected}
      onSelectPin={setSelected}
    />
  );
}

describe('ZoneMap（已配置资产域）', () => {
  it('当为单层区域时应直接加载 <zoneId>.png 且不显示楼层切换', () => {
    renderMap({ zoneId: 1519 });

    const img = screen.getByRole('img', { name: '地图' });
    expect(img.getAttribute('src')).toBe(`${ASSET_BASE}/maps/1519.png`);
    expect(screen.getByRole('status').textContent).toBe('正在加载地图…');
    expect(screen.queryByText('楼层')).toBeNull();

    fireEvent.load(img);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('当为多层区域时应按楼层切换图片文件名并回显 aria-pressed', () => {
    renderMap({ zoneId: 4812, floorCount: 3 });

    expect(screen.getByRole('img', { name: '地图' }).getAttribute('src')).toBe(
      `${ASSET_BASE}/maps/4812-1.png`,
    );
    expect(screen.getByRole('button', { name: '第 1 层' }).getAttribute('aria-pressed')).toBe(
      'true',
    );

    fireEvent.click(screen.getByRole('button', { name: '第 3 层' }));

    expect(screen.getByRole('img', { name: '地图' }).getAttribute('src')).toBe(
      `${ASSET_BASE}/maps/4812-3.png`,
    );
    expect(screen.getByRole('button', { name: '第 3 层' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(screen.getByRole('button', { name: '第 1 层' }).getAttribute('aria-pressed')).toBe(
      'false',
    );
  });

  it('当渲染标记时应按百分比定位、按楼层过滤并根据色调展示图例', () => {
    render(
      <MemoryRouter>
        <LocaleProvider>
          <PinnedMap />
        </LocaleProvider>
      </MemoryRouter>,
    );

    const first = screen.getByRole('button', { name: '机关一' });
    expect(first.style.left).toBe('25%');
    expect(first.style.top).toBe('60%');
    expect(screen.getByRole('button', { name: '公共' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '首领二' })).toBeNull();
    expect(screen.getByText('首领')).toBeTruthy();
    expect(screen.getByText('任务目标')).toBeTruthy();
    expect(screen.queryByText('NPC')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: '公共' }));
    expect(screen.getByRole('button', { name: '公共' }).getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: '第 2 层' }));
    expect(screen.queryByRole('button', { name: '机关一' })).toBeNull();
    expect(screen.getByRole('button', { name: '首领二' })).toBeTruthy();
    expect(screen.getByText('NPC')).toBeTruthy();
    expect(screen.queryByText('首领')).toBeNull();
  });

  it('当图片加载失败时应展示暂无地图降级块并隐藏标记与图例', () => {
    renderMap({ zoneId: 36, pins: [{ xPct: 10, yPct: 10, label: '入口一', tone: 'entrance' }] });

    fireEvent.error(screen.getByRole('img', { name: '地图' }));

    expect(screen.getByText('该区域暂无地图')).toBeTruthy();
    expect(screen.queryByRole('img', { name: '地图' })).toBeNull();
    expect(screen.queryByRole('button', { name: '入口一' })).toBeNull();
    expect(screen.queryByText('入口')).toBeNull();
  });

  it('当点击标记时应触发 onSelectPin 回调并携带下标', () => {
    const onSelectPin = vi.fn();
    renderMap({
      zoneId: 4812,
      pins: [{ xPct: 40, yPct: 50, label: '刷新点 1' }],
      onSelectPin,
    });

    fireEvent.click(screen.getByRole('button', { name: '刷新点 1' }));
    expect(onSelectPin).toHaveBeenCalledWith(0);
  });
});
