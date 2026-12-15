import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';

import { env } from '../lib/env';

/** `?embed=1` 时隐藏导航与页脚，供 iframe 嵌入（与同生态站点共用协议） */
export function AppShell({ children }: { children: ReactNode }) {
  const [params] = useSearchParams();
  const embedded = params.get('embed') === '1';

  return (
    <div className="min-h-screen bg-[#0b0d10] text-[#e6e1d3]">
      {!embedded && (
        <header className="border-b border-[#2a2d33] bg-[#12151a] px-6 py-3">
          <nav className="mx-auto flex max-w-6xl items-center gap-6">
            <Link to="/" className="text-lg font-bold text-[#ffd100]">
              acore-wowdb
            </Link>
            <Link to="/items" className="text-sm hover:text-[#ffd100]">
              物品
            </Link>
            <Link to="/npcs" className="text-sm hover:text-[#ffd100]">
              NPC
            </Link>
            <Link to="/search" className="text-sm hover:text-[#ffd100]">
              搜索
            </Link>
          </nav>
        </header>
      )}

      <main className="mx-auto max-w-6xl px-6 py-6">{children}</main>

      {!embedded && (
        <footer className="border-t border-[#2a2d33] px-6 py-4 text-xs text-[#7d7a70]">
          v{env.appVersion} · 数据源：AzerothCore 3.3.5a
        </footer>
      )}
    </div>
  );
}
