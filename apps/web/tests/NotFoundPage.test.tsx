import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { NotFoundPage } from '../src/features/not-found/pages/NotFoundPage';
import { LocaleProvider } from '../src/lib/i18n';

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <LocaleProvider>
          <NotFoundPage />
        </LocaleProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('NotFoundPage', () => {
  it('当中文界面时应渲染 404 提示、全站搜索、常用入口与返回首页', () => {
    vi.stubGlobal('fetch', vi.fn());

    renderPage();

    expect(document.title).toContain('页面未找到');
    expect(screen.getByText('404')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: '页面未找到' })).toBeTruthy();
    expect(screen.getByRole('searchbox', { name: '全站搜索' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: '常用入口' })).toBeTruthy();
    expect(screen.getByRole('link', { name: '物品' }).getAttribute('href')).toBe('/items');
    expect(screen.getByRole('link', { name: /返回首页/ }).getAttribute('href')).toBe('/');

    vi.unstubAllGlobals();
  });

  it('当英文界面时应渲染英文标题与返回首页文案', () => {
    localStorage.setItem('wowdb:locale', 'en-US');
    vi.stubGlobal('fetch', vi.fn());

    renderPage();

    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Back to home/ }).getAttribute('href')).toBe('/');

    vi.unstubAllGlobals();
  });
});
