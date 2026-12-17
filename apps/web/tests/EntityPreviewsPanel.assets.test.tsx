import type { EntityPreview } from '@acore-wowdb/shared';
import { render, screen } from '@testing-library/react';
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
});
