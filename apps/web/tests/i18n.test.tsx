import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Component, type ReactNode } from 'react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LocaleMenu } from '../src/components/LocaleMenu';
import {
  interpolate,
  LocaleProvider,
  LOCALE_STORAGE_KEY,
  parseLocaleParam,
  translate,
  translatePlural,
  useEntityName,
  useLocale,
} from '../src/lib/i18n';
import { enUS } from '../src/lib/i18n/messages.en-US';
import { zhCN } from '../src/lib/i18n/messages.zh-CN';

function Probe() {
  const { locale, t } = useLocale();
  const location = useLocation();
  return (
    <>
      <p data-testid="locale">{locale}</p>
      <p data-testid="text">{t('common.boss')}</p>
      <p data-testid="search">{location.search}</p>
    </>
  );
}

function NameProbe({ nameEn }: { readonly nameEn?: string }) {
  const name = useEntityName('影之哀伤', nameEn);
  return (
    <>
      <span data-testid="primary">{name.primary}</span>
      <span data-testid="secondary">{name.secondary}</span>
    </>
  );
}

class Capture extends Component<{ children: ReactNode }, { error: Error | null }> {
  override state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  override render() {
    return this.state.error ? (
      <p data-testid="error">{this.state.error.message}</p>
    ) : (
      this.props.children
    );
  }
}

function renderAt(entry: string, ui: ReactNode = <Probe />) {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <LocaleProvider>{ui}</LocaleProvider>
    </MemoryRouter>,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('i18n 字典与纯函数', () => {
  it('中英字典应逐键对应且无空文案', () => {
    expect(Object.keys(enUS).sort()).toEqual(Object.keys(zhCN).sort());
    for (const value of [...Object.values(enUS), ...Object.values(zhCN)]) {
      expect(value.trim()).not.toBe('');
    }
  });

  it('当模板带参数时应插值，缺失参数保留占位符', () => {
    expect(interpolate('第 {page} / {pages} 页', { page: 1, pages: 3 })).toBe('第 1 / 3 页');
    expect(interpolate('{a} 与 {missing}', { a: 'x' })).toBe('x 与 {missing}');
    expect(interpolate('无参数')).toBe('无参数');
  });

  it.each([
    ['4', 'zh-CN'],
    ['0', 'en-US'],
    ['9', null],
    ['', null],
    [null, null],
  ])('当 AoWoW 兼容参数为 %s 时应解析为 %s', (raw, expected) => {
    expect(parseLocaleParam(raw)).toBe(expected);
  });

  it('当数量为 1 时应取 .one 文案，其余取 .other 并带千分位', () => {
    expect(translatePlural('en-US', 'items.summary', 1, { page: 1, pages: 3 })).toBe(
      '1 item (page 1 / 3)',
    );
    expect(translatePlural('en-US', 'items.summary', 46321, { page: 1, pages: 10 })).toBe(
      '46,321 items (page 1 / 10)',
    );
    expect(translatePlural('zh-CN', 'items.summary', 46321, { page: 1, pages: 10 })).toBe(
      '共 46,321 件物品（第 1 / 10 页）',
    );
  });

  it('当缺少参数时应原样保留占位符而不抛错', () => {
    expect(translate('zh-CN', 'common.pageStatus', { page: 2 })).toBe('第 2 / {pages} 页');
  });
});

describe('LocaleProvider', () => {
  it('当无 URL 参数与存储记录时应默认简体中文并同步 <html lang>', () => {
    renderAt('/');

    expect(screen.getByTestId('locale').textContent).toBe('zh-CN');
    expect(screen.getByTestId('text').textContent).toBe('首领');
    expect(document.documentElement.lang).toBe('zh-CN');
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('zh-CN');
  });

  it('当首帧带 ?locale=0 时应切到英文并清理 URL（replace，保留其余参数）', async () => {
    renderAt('/items?locale=0&quality=5');

    expect(screen.getByTestId('locale').textContent).toBe('en-US');
    expect(screen.getByTestId('text').textContent).toBe('Boss');
    await waitFor(() => expect(screen.getByTestId('search').textContent).toBe('?quality=5'));
    expect(document.documentElement.lang).toBe('en-US');
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('en-US');
  });

  it('当 ?locale=4 与存储的英文冲突时 URL 参数应优先', () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, 'en-US');

    renderAt('/?locale=4');

    expect(screen.getByTestId('locale').textContent).toBe('zh-CN');
  });

  it('当无 URL 参数时应沿用 localStorage 持久化的语言', () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, 'en-US');

    renderAt('/');

    expect(screen.getByTestId('locale').textContent).toBe('en-US');
    expect(screen.getByTestId('search').textContent).toBe('');
  });

  it('当在 Provider 外调用 useLocale 时应抛出明确错误', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    render(
      <Capture>
        <Probe />
      </Capture>,
    );

    expect(screen.getByTestId('error').textContent).toContain('LocaleProvider');
    expect(consoleError).toHaveBeenCalled();
  });
});

describe('useEntityName', () => {
  it('当有英文名时两种语言都应主名在前、副名在后', () => {
    const { unmount } = renderAt('/', <NameProbe nameEn="Shadowmourne" />);
    expect(screen.getByTestId('primary').textContent).toBe('影之哀伤');
    expect(screen.getByTestId('secondary').textContent).toBe('Shadowmourne');
    unmount();

    window.localStorage.setItem(LOCALE_STORAGE_KEY, 'en-US');
    renderAt('/', <NameProbe nameEn="Shadowmourne" />);
    expect(screen.getByTestId('primary').textContent).toBe('Shadowmourne');
    expect(screen.getByTestId('secondary').textContent).toBe('影之哀伤');
  });

  it('当英文名缺失时英文界面应回落中文名且不显示副名', () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, 'en-US');

    renderAt('/', <NameProbe />);

    expect(screen.getByTestId('primary').textContent).toBe('影之哀伤');
    expect(screen.getByTestId('secondary').textContent).toBe('');
  });
});

describe('LocaleMenu', () => {
  it('当经菜单切换到 English 时应即时切换文案、同步 <html lang> 并持久化', () => {
    renderAt(
      '/',
      <>
        <LocaleMenu />
        <Probe />
      </>,
    );

    const trigger = screen.getByRole('button', { name: '语言' });
    expect(trigger.textContent).toContain('中文');
    expect(screen.queryByRole('menu')).toBeNull();

    fireEvent.click(trigger);
    const menu = screen.getByRole('menu', { name: '语言' });
    expect(
      within(menu).getByRole('menuitemradio', { name: '中文' }).getAttribute('aria-checked'),
    ).toBe('true');
    expect(
      within(menu).getByRole('menuitemradio', { name: 'English' }).getAttribute('aria-checked'),
    ).toBe('false');

    fireEvent.click(within(menu).getByRole('menuitemradio', { name: 'English' }));

    expect(screen.queryByRole('menu')).toBeNull();
    expect(screen.getByTestId('locale').textContent).toBe('en-US');
    expect(screen.getByTestId('text').textContent).toBe('Boss');
    const switched = screen.getByRole('button', { name: 'Language' });
    expect(switched.textContent).toContain('English');
    expect(switched.getAttribute('aria-expanded')).toBe('false');
    expect(document.documentElement.lang).toBe('en-US');
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('en-US');
  });
});
