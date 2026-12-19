import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { describe, expect, it } from 'vitest';

import { useListUrlState } from '../src/lib/list-url-state';

function Harness() {
  const { params, update, reset, setPage, remove } = useListUrlState();
  const location = useLocation();
  return (
    <div>
      <p data-testid="location">
        {location.pathname}
        {location.search}
      </p>
      <p data-testid="q">{params.get('q') ?? ''}</p>
      <button type="button" onClick={() => update({ q: 'frost', type: 'a' }, { type: 'a' })}>
        update
      </button>
      <button type="button" onClick={() => update({ q: 'frost', type: 'b' }, { type: 'a' })}>
        update-nondefault
      </button>
      <button type="button" onClick={() => setPage(3)}>
        page3
      </button>
      <button type="button" onClick={() => setPage(1)}>
        page1
      </button>
      <button type="button" onClick={() => remove(['zoneId'])}>
        remove-zone
      </button>
      <button type="button" onClick={reset}>
        reset
      </button>
    </div>
  );
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Harness />
    </MemoryRouter>,
  );
}

describe('useListUrlState', () => {
  it('当初始 URL 带参数时应原样读出', () => {
    renderAt('/items?q=fire&page=2');
    expect(screen.getByTestId('q').textContent).toBe('fire');
    expect(screen.getByTestId('location').textContent).toBe('/items?q=fire&page=2');
  });

  it('当更新筛选时应丢弃默认值参数并把页码重置回第 1 页', () => {
    renderAt('/items?q=fire&page=2');
    fireEvent.click(screen.getByRole('button', { name: 'update' }));
    expect(screen.getByTestId('location').textContent).toBe('/items?q=frost');
  });

  it('当更新的筛选值不同于默认值时应写入查询串', () => {
    renderAt('/items?page=4');
    fireEvent.click(screen.getByRole('button', { name: 'update-nondefault' }));
    expect(screen.getByTestId('location').textContent).toBe('/items?q=frost&type=b');
  });

  it('当翻页时应保留既有筛选且第 1 页不写 page', () => {
    renderAt('/items?q=frost&type=b');
    fireEvent.click(screen.getByRole('button', { name: 'page3' }));
    expect(screen.getByTestId('location').textContent).toBe('/items?q=frost&type=b&page=3');
    fireEvent.click(screen.getByRole('button', { name: 'page1' }));
    expect(screen.getByTestId('location').textContent).toBe('/items?q=frost&type=b');
  });

  it('当清除外部带入的参数时应删除该参数与页码', () => {
    renderAt('/quests?zoneId=51&side=2&page=4');
    fireEvent.click(screen.getByRole('button', { name: 'remove-zone' }));
    expect(screen.getByTestId('location').textContent).toBe('/quests?side=2');
  });

  it('当重置时应清空全部查询串', () => {
    renderAt('/items?q=fire&page=2');
    fireEvent.click(screen.getByRole('button', { name: 'reset' }));
    expect(screen.getByTestId('location').textContent).toBe('/items');
  });
});
