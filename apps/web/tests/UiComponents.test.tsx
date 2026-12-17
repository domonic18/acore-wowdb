import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { Lightbox } from '../src/components/ui/Lightbox';
import { pageItems, Pagination } from '../src/components/ui/Pagination';
import { SelectField } from '../src/components/ui/SelectField';
import { Checkbox } from '../src/components/ui/Checkbox';
import { Chip } from '../src/components/ui/Chip';
import { EmptyState } from '../src/components/ui/EmptyState';
import { ErrorState } from '../src/components/ui/ErrorState';
import { Tabs } from '../src/components/ui/Tabs';
import { LocaleProvider } from '../src/lib/i18n';

function renderWithProviders(ui: ReactNode) {
  return render(
    <MemoryRouter>
      <LocaleProvider>{ui}</LocaleProvider>
    </MemoryRouter>,
  );
}

describe('Pagination', () => {
  it('当总页数大于 7 时应渲染首末页、当前页窗口与省略号', () => {
    expect(pageItems(5, 20)).toEqual([1, 'ellipsis-start', 4, 5, 6, 'ellipsis-end', 20]);
    expect(pageItems(1, 5)).toEqual([1, 2, 3, 4, 5]);
  });

  it('当点击页码、上一页、首页或跳页时应回调目标页', () => {
    const onChange = vi.fn();
    renderWithProviders(<Pagination page={5} totalPages={20} onChange={onChange} />);

    expect(screen.getByText('第 5 / 20 页')).toBeTruthy();
    expect(screen.getByRole('button', { name: '第 5 页' }).getAttribute('aria-current')).toBe(
      'page',
    );

    fireEvent.click(screen.getByRole('button', { name: '第 20 页' }));
    expect(onChange).toHaveBeenLastCalledWith(20);

    fireEvent.click(screen.getByRole('button', { name: '上一页' }));
    expect(onChange).toHaveBeenLastCalledWith(4);

    fireEvent.click(screen.getByRole('button', { name: '首页' }));
    expect(onChange).toHaveBeenLastCalledWith(1);

    const jumpInput = screen.getByRole('textbox', { name: '跳至页码' });
    fireEvent.change(jumpInput, { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: '跳转' }));
    expect(onChange).toHaveBeenLastCalledWith(12);
  });

  it('当位于第一页时上一页与首页应禁用', () => {
    renderWithProviders(<Pagination page={1} totalPages={3} onChange={vi.fn()} />);

    expect((screen.getByRole('button', { name: '上一页' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect((screen.getByRole('button', { name: '首页' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: '下一页' }) as HTMLButtonElement).disabled).toBe(
      false,
    );
  });
});

describe('Lightbox', () => {
  const IMAGES = [
    { src: 'https://assets.test/a.png', alt: '图 A', caption: '图注 A' },
    { src: 'https://assets.test/b.png', alt: '图 B' },
  ];

  it('当打开灯箱时应渲染对话框、计数与图注，并支持切换 / Esc 关闭', () => {
    const onClose = vi.fn();
    const onIndexChange = vi.fn();
    renderWithProviders(
      <Lightbox
        src={IMAGES[0]!.src}
        alt={IMAGES[0]!.alt}
        images={IMAGES}
        index={0}
        onIndexChange={onIndexChange}
        onClose={onClose}
      />,
    );

    const dialog = screen.getByRole('dialog', { name: '预览图查看器' });
    expect(within(dialog).getByText('第 1 / 2 张')).toBeTruthy();
    expect(within(dialog).getByText('图注 A')).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: '下一张' }));
    expect(onIndexChange).toHaveBeenLastCalledWith(1);
    fireEvent.click(within(dialog).getByRole('button', { name: '上一张' }));
    expect(onIndexChange).toHaveBeenLastCalledWith(1);

    fireEvent.keyDown(document, { key: 'ArrowRight' });
    expect(onIndexChange).toHaveBeenLastCalledWith(1);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(within(dialog).getByRole('button', { name: '关闭' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('当只有单张图片时不应渲染切换按钮', () => {
    renderWithProviders(<Lightbox src="https://assets.test/a.png" alt="图 A" onClose={vi.fn()} />);

    expect(screen.getByRole('dialog', { name: '预览图查看器' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '下一张' })).toBeNull();
  });
});

describe('表单控件与状态组件', () => {
  it('当使用 SelectField 时应保留原生 combobox 角色与选项', () => {
    renderWithProviders(
      <SelectField aria-label="品质" defaultValue="4" onChange={vi.fn()}>
        <option value="4">史诗</option>
        <option value="5">传说</option>
      </SelectField>,
    );

    const select = screen.getByRole('combobox', { name: '品质' });
    expect(select.tagName).toBe('SELECT');
    expect(within(select).getAllByRole('option')).toHaveLength(2);
  });

  it('当点击 Checkbox 标签时应切换原生 checkbox 勾选状态', () => {
    const onChange = vi.fn();
    renderWithProviders(<Checkbox label="仅首领" onChange={onChange} />);

    const checkbox = screen.getByRole('checkbox', { name: '仅首领' }) as HTMLInputElement;
    expect(checkbox.checked).toBe(false);
    fireEvent.click(screen.getByText('仅首领'));
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('当点击 Chip 时应暴露 aria-pressed 并触发回调', () => {
    const onClick = vi.fn();
    renderWithProviders(
      <Chip active onClick={onClick}>
        武器
      </Chip>,
    );

    const chip = screen.getByRole('button', { name: '武器' });
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(chip);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('当列表为空时应渲染 EmptyState 文案与操作', () => {
    renderWithProviders(
      <EmptyState
        title="暂无结果"
        description="换个关键词试试"
        action={<button type="button">清除筛选</button>}
      />,
    );

    expect(screen.getByText('暂无结果')).toBeTruthy();
    expect(screen.getByText('换个关键词试试')).toBeTruthy();
    expect(screen.getByRole('button', { name: '清除筛选' })).toBeTruthy();
  });

  it('当加载失败时应渲染 alert 与可点击的重试按钮', () => {
    const onRetry = vi.fn();
    renderWithProviders(<ErrorState message="加载失败" onRetry={onRetry} retryLabel="重试" />);

    expect(screen.getByRole('alert').textContent).toContain('加载失败');
    fireEvent.click(screen.getByRole('button', { name: '重试' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('当渲染 Tabs 时应保留 tablist / tab 角色与选中态', () => {
    renderWithProviders(
      <Tabs
        label="结果分类"
        items={[
          { key: 'all', label: '全部', to: '/search?q=x', active: true },
          { key: 'item', label: '物品', to: '/search?q=x&type=item', active: false },
        ]}
      />,
    );

    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(2);
    expect(tabs[0]!.getAttribute('aria-selected')).toBe('true');
    expect(tabs[1]!.getAttribute('aria-selected')).toBe('false');
  });
});
