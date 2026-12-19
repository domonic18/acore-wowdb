import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const ASSET_BASE = 'https://assets.example.test/wowdb';

vi.mock('../src/lib/env', () => ({
  env: { apiBaseUrl: '/api/v1', assetBaseUrl: ASSET_BASE, appVersion: 'test' },
}));

const { ItemIcon } = await import('../src/components/ItemIcon');

describe('ItemIcon', () => {
  it('当有资产前缀时应按 <base>/icons/<icon>.webp 取图并以名称作可访问名称', () => {
    render(<ItemIcon icon="inv_sword_04" name="影之哀伤" quality={5} size="lg" />);

    const img = screen.getByRole('img', { name: '影之哀伤' });
    expect(img.getAttribute('src')).toBe(`${ASSET_BASE}/icons/inv_sword_04.webp`);
    expect(img.getAttribute('alt')).toBe('影之哀伤');
    expect(img.getAttribute('width')).toBe('48');
  });

  it('当图片加载失败时应回退为首字母色块并保留可访问名称', () => {
    render(<ItemIcon icon="inv_sword_04" name="影之哀伤" quality={5} />);

    fireEvent.error(screen.getByRole('img', { name: '影之哀伤' }));

    const fallback = screen.getByRole('img', { name: '影之哀伤' });
    expect(fallback.textContent).toBe('影');
    expect(fallback.getAttribute('title')).toBe('inv_sword_04');
  });

  it('当 decorative 且图片可用时应输出空 alt + aria-hidden，不进入可访问性树', () => {
    const { container } = render(
      <div>
        <ItemIcon icon="inv_misc_map_01" name="区域" color="#ffd100" decorative />
      </div>,
    );

    // 空 alt 的 <img> 按 WAI-ARIA 视为呈现性元素，role 查询里查不到，只能按 DOM 取
    const img = container.querySelector('img');
    expect(img).not.toBeNull();
    expect(img!.getAttribute('src')).toBe(`${ASSET_BASE}/icons/inv_misc_map_01.webp`);
    expect(img!.getAttribute('alt')).toBe('');
    expect(img!.getAttribute('aria-hidden')).toBe('true');
    expect(img!.style.borderColor).toBe('rgb(255, 209, 0)');
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.queryByText('区')).toBeNull();
  });

  it('当 decorative 且图片加载失败时兜底色块不应带 role / aria-label', () => {
    const { container } = render(
      <div>
        <ItemIcon icon="inv_misc_map_01" name="区域" decorative />
      </div>,
    );

    fireEvent.error(container.querySelector('img')!);

    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.queryByLabelText('区域')).toBeNull();
    const tile = screen.getByText('区');
    expect(tile.tagName).toBe('SPAN');
    expect(tile.getAttribute('aria-hidden')).toBe('true');
    expect(tile.getAttribute('role')).toBeNull();
    expect(tile.getAttribute('aria-label')).toBeNull();
  });
});
