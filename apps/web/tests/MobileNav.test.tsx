import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import { MobileNav } from '../src/components/MobileNav';
import { LocaleProvider } from '../src/lib/i18n';

function renderNav() {
  return render(
    <MemoryRouter>
      <LocaleProvider>
        <MobileNav />
      </LocaleProvider>
    </MemoryRouter>,
  );
}

describe('MobileNav', () => {
  it('当点击汉堡按钮时应打开抽屉并展示一级导航与子菜单', () => {
    renderNav();

    const trigger = screen.getByRole('button', { name: '打开导航菜单' });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('dialog', { name: '导航菜单' })).toBeNull();

    fireEvent.click(trigger);

    const drawer = screen.getByRole('dialog', { name: '导航菜单' });
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(within(drawer).getByRole('link', { name: '物品' }).getAttribute('href')).toBe('/items');

    const submenu = within(drawer).getByRole('button', { name: '物品子菜单' });
    expect(submenu.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(submenu);

    expect(submenu.getAttribute('aria-expanded')).toBe('true');
    expect(within(drawer).getByRole('link', { name: '全部物品' }).getAttribute('href')).toBe(
      '/items',
    );
    expect(within(drawer).getByRole('link', { name: '武器' }).getAttribute('href')).toContain(
      '/items?',
    );
  });

  it('当逐级展开时应支持任意深度的手风琴子菜单并以叶子链接收尾', () => {
    renderNav();

    fireEvent.click(screen.getByRole('button', { name: '打开导航菜单' }));
    const drawer = screen.getByRole('dialog', { name: '导航菜单' });

    fireEvent.click(within(drawer).getByRole('button', { name: '物品子菜单' }));
    fireEvent.click(within(drawer).getByRole('button', { name: '护甲子菜单' }));
    expect(within(drawer).queryByRole('link', { name: '头部' })).toBeNull();
    fireEvent.click(within(drawer).getByRole('button', { name: '布甲子菜单' }));

    expect(within(drawer).getByRole('link', { name: '布甲' }).getAttribute('href')).toBe(
      '/items?class=4&subclass=1',
    );
    expect(within(drawer).getByRole('link', { name: '头部' }).getAttribute('href')).toBe(
      '/items?class=4&subclass=1&slot=1',
    );

    // 同一路径再点一次只收起该层，上层保持展开
    const plateToggle = within(drawer).getByRole('button', { name: '板甲子菜单' });
    fireEvent.click(within(drawer).getByRole('button', { name: '布甲子菜单' }));
    expect(within(drawer).queryByRole('link', { name: '头部' })).toBeNull();
    expect(plateToggle.getAttribute('aria-expanded')).toBe('false');
    expect(
      within(drawer).getByRole('button', { name: '护甲子菜单' }).getAttribute('aria-expanded'),
    ).toBe('true');
  });

  it('当按 Esc 时应关闭抽屉', () => {
    renderNav();

    fireEvent.click(screen.getByRole('button', { name: '打开导航菜单' }));
    expect(screen.getByRole('dialog', { name: '导航菜单' })).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: '导航菜单' })).toBeNull();
  });

  it('当点击抽屉内链接时应关闭抽屉', () => {
    renderNav();

    fireEvent.click(screen.getByRole('button', { name: '打开导航菜单' }));
    const drawer = screen.getByRole('dialog', { name: '导航菜单' });
    fireEvent.click(within(drawer).getByRole('link', { name: '物品' }));

    expect(screen.queryByRole('dialog', { name: '导航菜单' })).toBeNull();
  });
});
