import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PageBeacon } from '../src/app/PageBeacon';

interface BeaconCall {
  readonly url: string;
  readonly init: RequestInit | undefined;
}

function stubBeaconFetch(): BeaconCall[] {
  const calls: BeaconCall[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: URL, init?: RequestInit) => {
      calls.push({ url: String(url), init });
      return { ok: true, json: async () => ({}) } as unknown as Response;
    }),
  );
  return calls;
}

function Controls() {
  const navigate = useNavigate();
  return (
    <>
      <button type="button" onClick={() => navigate('/search?q=abc')}>
        query
      </button>
      <button type="button" onClick={() => navigate('/items')}>
        items
      </button>
      <button type="button" onClick={() => navigate('/admin/traffic')}>
        admin
      </button>
    </>
  );
}

function renderAt(entry: string) {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <PageBeacon />
      <Controls />
    </MemoryRouter>,
  );
}

function beaconBodies(calls: readonly BeaconCall[]): unknown[] {
  return calls.map((call) => JSON.parse(String(call.init?.body ?? 'null')) as unknown);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('PageBeacon', () => {
  it('当访问普通页面时应以 POST /api/v1/beacon 上报一次页面路径（keepalive）', () => {
    const calls = stubBeaconFetch();

    renderAt('/item/25');

    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toContain('/api/v1/beacon');
    expect(calls[0]?.init).toMatchObject({
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
    });
    expect(beaconBodies(calls)).toEqual([{ type: 'page', path: '/item/25' }]);
  });

  it('当路径为 /admin 开头时不应上报', () => {
    const calls = stubBeaconFetch();

    renderAt('/admin/traffic');

    expect(calls).toHaveLength(0);
  });

  it('当只改查询串时不应重复上报，切换到新路径时再上报', () => {
    const calls = stubBeaconFetch();

    renderAt('/search');
    fireEvent.click(screen.getByRole('button', { name: 'query' }));
    expect(calls).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'items' }));
    expect(calls).toHaveLength(2);
    expect(beaconBodies(calls)).toEqual([
      { type: 'page', path: '/search' },
      { type: 'page', path: '/items' },
    ]);

    fireEvent.click(screen.getByRole('button', { name: 'admin' }));
    expect(calls).toHaveLength(2);
  });
});
