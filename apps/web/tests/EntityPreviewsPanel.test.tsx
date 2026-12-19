import type { EntityPreview } from '@acore-wowdb/shared';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import { EntityPreviewsPanel } from '../src/components/EntityPreviewsPanel';
import { LocaleProvider } from '../src/lib/i18n';

const SAMPLE_PREVIEWS: EntityPreview[] = [
  { key: 'mount/aaaaaaaaaaaaaaaaaaaa.png', mediaType: 'image/png', label: '梦光符文牡鹿' },
  { key: 'spell/bbbbbbbbbbbbbbbbbbbb.gif', mediaType: 'image/gif', label: '骑乘效果' },
];

function renderPanel(previews: EntityPreview[] | null | undefined) {
  return render(
    <MemoryRouter>
      <LocaleProvider>
        <EntityPreviewsPanel previews={previews} />
      </LocaleProvider>
    </MemoryRouter>,
  );
}

describe('EntityPreviewsPanel', () => {
  it('当预览图为空数组时应整块不渲染', () => {
    const { container } = renderPanel([]);
    expect(container.firstChild).toBeNull();
  });

  it('当预览图为 null 时整块不渲染', () => {
    const { container } = renderPanel(null);
    expect(container.firstChild).toBeNull();
  });

  it('当预览图为 undefined 时整块不渲染', () => {
    const { container } = renderPanel(undefined);
    expect(container.firstChild).toBeNull();
  });

  it('当资产域未配置时应展示标题、数量与降级图片键文本且不渲染 img', () => {
    const { container } = renderPanel(SAMPLE_PREVIEWS);

    expect(screen.getByRole('heading', { name: '预览图' })).toBeTruthy();
    expect(screen.getByText('共 2 张')).toBeTruthy();
    expect(screen.getByText(/mount\/aaaaaaaaaaaaaaaaaaaa\.png/)).toBeTruthy();
    expect(container.querySelector('img')).toBeNull();
  });

  it('当界面语言为英文时应渲染英文标题与降级文案', () => {
    localStorage.setItem('wowdb:locale', 'en-US');

    renderPanel(SAMPLE_PREVIEWS);

    expect(screen.getByRole('heading', { name: 'Preview Images' })).toBeTruthy();
    expect(screen.getByText(/VITE_ASSET_BASE_URL/)).toBeTruthy();
    expect(screen.getByText('2 image(s)')).toBeTruthy();
  });
});
