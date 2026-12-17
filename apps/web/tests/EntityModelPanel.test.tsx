import type { EntityModel } from '@acore-wowdb/shared';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { EntityModelPanel } from '../src/components/EntityModelPanel';
import { LocaleProvider } from '../src/lib/i18n';

const SAMPLE_MODEL: EntityModel = {
  m2Key: 'item/objectcomponents/weapon/sword_2h_glorenzelg',
  skinKey: 'item/objectcomponents/weapon/sword_2h_glorenzelg00',
  textures: [{ slot: 0, key: 'item/objectcomponents/weapon/sword_2h_glorenzelg' }],
};

function renderPanel(model: EntityModel | null | undefined) {
  return render(
    <MemoryRouter>
      <LocaleProvider>
        <EntityModelPanel model={model} />
      </LocaleProvider>
    </MemoryRouter>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('EntityModelPanel', () => {
  it('当模型存在但资产域未配置时应展示标题与降级路径文本且不发起请求', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    const { container } = renderPanel(SAMPLE_MODEL);

    expect(screen.getByRole('heading', { name: '3D 模型' })).toBeTruthy();
    expect(screen.getByText(/item\/objectcomponents\/weapon\/sword_2h_glorenzelg00/)).toBeTruthy();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(container.querySelector('canvas')).toBeNull();
  });

  it('当模型为 null 时整块不渲染', () => {
    const { container } = renderPanel(null);

    expect(container.firstChild).toBeNull();
  });

  it('当模型为 undefined 时整块不渲染', () => {
    const { container } = renderPanel(undefined);

    expect(container.firstChild).toBeNull();
  });

  it('当界面语言为英文时应渲染英文标题与降级文案', () => {
    localStorage.setItem('wowdb:locale', 'en-US');

    renderPanel(SAMPLE_MODEL);

    expect(screen.getByRole('heading', { name: '3D Model' })).toBeTruthy();
    expect(screen.getByText(/VITE_ASSET_BASE_URL/)).toBeTruthy();
  });
});
