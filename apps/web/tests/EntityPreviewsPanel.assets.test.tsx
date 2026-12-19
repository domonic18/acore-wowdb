import type { EntityPreview } from '@acore-wowdb/shared';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

const ASSET_BASE = 'https://assets.example.test/wowdb';

vi.mock('../src/lib/env', () => ({
  env: { apiBaseUrl: '/api/v1', assetBaseUrl: ASSET_BASE, appVersion: 'test' },
}));

const { EntityPreviewsPanel } = await import('../src/components/EntityPreviewsPanel');
const { LocaleProvider } = await import('../src/lib/i18n');

const SAMPLE_PREVIEWS: EntityPreview[] = [
  { key: 'mount/aaaaaaaaaaaaaaaaaaaa.png', mediaType: 'image/png', label: '梦光符文牡鹿' },
  { key: 'spell/bbbbbbbbbbbbbbbbbbbb.gif', mediaType: 'image/gif', label: '' },
];

function renderPanel(previews: EntityPreview[]) {
  return render(
    <MemoryRouter>
      <LocaleProvider>
        <EntityPreviewsPanel previews={previews} />
      </LocaleProvider>
    </MemoryRouter>,
  );
}

describe('EntityPreviewsPanel（已配置资产域）', () => {
  it('当资产域已配置时应按 <base>/previews/<key> 渲染图片链接与标签', () => {
    renderPanel(SAMPLE_PREVIEWS);

    const first = screen.getByRole('img', { name: '梦光符文牡鹿' });
    expect(first.getAttribute('src')).toBe(`${ASSET_BASE}/previews/mount/aaaaaaaaaaaaaaaaaaaa.png`);
    expect(first.getAttribute('loading')).toBe('lazy');
    expect(first.closest('a')?.getAttribute('href')).toBe(
      `${ASSET_BASE}/previews/mount/aaaaaaaaaaaaaaaaaaaa.png`,
    );
    expect(screen.getByText('梦光符文牡鹿')).toBeTruthy();
  });

  it('当标签为空时应使用序号兜底可访问名称且不渲染 figcaption', () => {
    renderPanel(SAMPLE_PREVIEWS);

    const second = screen.getByRole('img', { name: '预览图 2' });
    expect(second.getAttribute('src')).toBe(
      `${ASSET_BASE}/previews/spell/bbbbbbbbbbbbbbbbbbbb.gif`,
    );
    expect(document.querySelectorAll('figcaption')).toHaveLength(1);
  });

  it('当点击预览图时应打开灯箱并支持切换与 Esc 关闭', () => {
    renderPanel(SAMPLE_PREVIEWS);

    fireEvent.click(screen.getByRole('img', { name: '梦光符文牡鹿' }));

    const dialog = screen.getByRole('dialog', { name: '预览图查看器' });
    expect(within(dialog).getByText('第 1 / 2 张')).toBeTruthy();
    expect(within(dialog).getByText('梦光符文牡鹿')).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: '下一张' }));
    expect(within(dialog).getByText('第 2 / 2 张')).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: '预览图查看器' })).toBeNull();
  });

  it('当带修饰键点击预览图时应保留新标签打开行为而不弹灯箱', () => {
    renderPanel(SAMPLE_PREVIEWS);

    fireEvent.click(screen.getByRole('img', { name: '梦光符文牡鹿' }), { metaKey: true });

    expect(screen.queryByRole('dialog', { name: '预览图查看器' })).toBeNull();
  });
});
