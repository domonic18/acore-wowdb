import { QueryClientProvider } from '@tanstack/react-query';
import { lazy, Suspense, type ComponentType } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router';

import { SkeletonDetail } from '../components/ui/Skeleton';
import { HomePage } from '../features/home/pages/HomePage';
import { NotFoundPage } from '../features/not-found/pages/NotFoundPage';
import { AppShell } from './AppShell';
import { PageBeacon } from './PageBeacon';
import { ScrollToTop } from './ScrollToTop';
import { LocaleProvider } from '../lib/i18n';
import { queryClient } from './query-client';

/** 分包加载失败后的重试间隔（毫秒）：弱网下连接被重置很常见，重试两次再把错误抛给调用方 */
const CHUNK_RETRY_DELAYS_MS = [400, 1200];

async function loadWithRetry<M>(load: () => Promise<M>): Promise<M> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= CHUNK_RETRY_DELAYS_MS.length; attempt += 1) {
    try {
      return await load();
    } catch (error) {
      lastError = error;
      const delay = CHUNK_RETRY_DELAYS_MS[attempt];
      if (delay === undefined) break;
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastError;
}

/**
 * 页面按需加载：首页与 404 留在入口包，其余路由各自拆成独立分包。
 * 首屏因此只下载外壳与当前页面，不必为进任何一个页面先拉完整包；
 * 导出名经 `keyof` 约束，拼错在编译期报错。
 */
function lazyPage<M extends Record<string, unknown>>(
  load: () => Promise<M>,
  name: keyof M & string,
) {
  return lazy(async () => ({ default: (await loadWithRetry(load))[name] as ComponentType }));
}

const AchievementDetailPage = lazyPage(
  () => import('../features/dicts/pages/AchievementDetailPage'),
  'AchievementDetailPage',
);
const AchievementListPage = lazyPage(
  () => import('../features/dicts/pages/AchievementListPage'),
  'AchievementListPage',
);
const CurrencyDetailPage = lazyPage(
  () => import('../features/dicts/pages/CurrencyDetailPage'),
  'CurrencyDetailPage',
);
const CurrencyListPage = lazyPage(
  () => import('../features/dicts/pages/CurrencyListPage'),
  'CurrencyListPage',
);
const EventDetailPage = lazyPage(
  () => import('../features/dicts/pages/EventDetailPage'),
  'EventDetailPage',
);
const EventListPage = lazyPage(
  () => import('../features/dicts/pages/EventListPage'),
  'EventListPage',
);
const FactionDetailPage = lazyPage(
  () => import('../features/dicts/pages/FactionDetailPage'),
  'FactionDetailPage',
);
const FactionListPage = lazyPage(
  () => import('../features/dicts/pages/FactionListPage'),
  'FactionListPage',
);
const ItemSetDetailPage = lazyPage(
  () => import('../features/dicts/pages/ItemSetDetailPage'),
  'ItemSetDetailPage',
);
const ItemSetListPage = lazyPage(
  () => import('../features/dicts/pages/ItemSetListPage'),
  'ItemSetListPage',
);
const SkillDetailPage = lazyPage(
  () => import('../features/dicts/pages/SkillDetailPage'),
  'SkillDetailPage',
);
const SkillListPage = lazyPage(
  () => import('../features/dicts/pages/SkillListPage'),
  'SkillListPage',
);
const TitleDetailPage = lazyPage(
  () => import('../features/dicts/pages/TitleDetailPage'),
  'TitleDetailPage',
);
const TitleListPage = lazyPage(
  () => import('../features/dicts/pages/TitleListPage'),
  'TitleListPage',
);
const ItemComparePage = lazyPage(
  () => import('../features/items/pages/ItemComparePage'),
  'ItemComparePage',
);
const ItemDetailPage = lazyPage(
  () => import('../features/items/pages/ItemDetailPage'),
  'ItemDetailPage',
);
const ItemListPage = lazyPage(() => import('../features/items/pages/ItemListPage'), 'ItemListPage');
const MountListPage = lazyPage(
  () => import('../features/mounts/pages/MountListPage'),
  'MountListPage',
);
const NpcDetailPage = lazyPage(
  () => import('../features/npcs/pages/NpcDetailPage'),
  'NpcDetailPage',
);
const NpcListPage = lazyPage(() => import('../features/npcs/pages/NpcListPage'), 'NpcListPage');
const ObjectDetailPage = lazyPage(
  () => import('../features/objects/pages/ObjectDetailPage'),
  'ObjectDetailPage',
);
const ObjectListPage = lazyPage(
  () => import('../features/objects/pages/ObjectListPage'),
  'ObjectListPage',
);
const QuestDetailPage = lazyPage(
  () => import('../features/quests/pages/QuestDetailPage'),
  'QuestDetailPage',
);
const QuestListPage = lazyPage(
  () => import('../features/quests/pages/QuestListPage'),
  'QuestListPage',
);
const SearchPage = lazyPage(() => import('../features/search/pages/SearchPage'), 'SearchPage');
const SpellDetailPage = lazyPage(
  () => import('../features/spells/pages/SpellDetailPage'),
  'SpellDetailPage',
);
const SpellListPage = lazyPage(
  () => import('../features/spells/pages/SpellListPage'),
  'SpellListPage',
);
const TrafficAdminPage = lazyPage(
  () => import('../features/traffic/pages/TrafficAdminPage'),
  'TrafficAdminPage',
);
const ZoneDetailPage = lazyPage(
  () => import('../features/zones/pages/ZoneDetailPage'),
  'ZoneDetailPage',
);
const ZoneListPage = lazyPage(() => import('../features/zones/pages/ZoneListPage'), 'ZoneListPage');

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <LocaleProvider>
          <ScrollToTop />
          <PageBeacon />
          <AppShell>
            {/* 分包加载中只换内容区：导航与页脚保持可见，页面骨架先行占位 */}
            <Suspense fallback={<SkeletonDetail />}>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/items" element={<ItemListPage />} />
                <Route path="/item/:id" element={<ItemDetailPage />} />
                <Route path="/compare" element={<ItemComparePage />} />
                <Route path="/item-sets" element={<ItemSetListPage />} />
                <Route path="/item-set/:id" element={<ItemSetDetailPage />} />
                <Route path="/npcs" element={<NpcListPage />} />
                <Route path="/npc/:id" element={<NpcDetailPage />} />
                <Route path="/zones" element={<ZoneListPage />} />
                <Route path="/zone/:id" element={<ZoneDetailPage />} />
                <Route path="/objects" element={<ObjectListPage />} />
                <Route path="/object/:id" element={<ObjectDetailPage />} />
                <Route path="/quests" element={<QuestListPage />} />
                <Route path="/quest/:id" element={<QuestDetailPage />} />
                <Route path="/spells" element={<SpellListPage />} />
                <Route path="/spell/:id" element={<SpellDetailPage />} />
                <Route path="/mounts" element={<MountListPage />} />
                <Route path="/skills" element={<SkillListPage />} />
                <Route path="/skill/:id" element={<SkillDetailPage />} />
                <Route path="/factions" element={<FactionListPage />} />
                <Route path="/faction/:id" element={<FactionDetailPage />} />
                <Route path="/achievements" element={<AchievementListPage />} />
                <Route path="/achievement/:id" element={<AchievementDetailPage />} />
                <Route path="/events" element={<EventListPage />} />
                <Route path="/event/:id" element={<EventDetailPage />} />
                <Route path="/titles" element={<TitleListPage />} />
                <Route path="/title/:id" element={<TitleDetailPage />} />
                <Route path="/currencies" element={<CurrencyListPage />} />
                <Route path="/currency/:id" element={<CurrencyDetailPage />} />
                <Route path="/search" element={<SearchPage />} />
                {/* 运营后台：令牌门禁的访问统计，不进导航 */}
                <Route path="/admin/traffic" element={<TrafficAdminPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Suspense>
          </AppShell>
        </LocaleProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
