import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes } from 'react-router';

import { AchievementDetailPage } from '../features/dicts/pages/AchievementDetailPage';
import { AchievementListPage } from '../features/dicts/pages/AchievementListPage';
import { CurrencyDetailPage } from '../features/dicts/pages/CurrencyDetailPage';
import { CurrencyListPage } from '../features/dicts/pages/CurrencyListPage';
import { EventDetailPage } from '../features/dicts/pages/EventDetailPage';
import { EventListPage } from '../features/dicts/pages/EventListPage';
import { FactionDetailPage } from '../features/dicts/pages/FactionDetailPage';
import { FactionListPage } from '../features/dicts/pages/FactionListPage';
import { ItemSetDetailPage } from '../features/dicts/pages/ItemSetDetailPage';
import { ItemSetListPage } from '../features/dicts/pages/ItemSetListPage';
import { SkillDetailPage } from '../features/dicts/pages/SkillDetailPage';
import { SkillListPage } from '../features/dicts/pages/SkillListPage';
import { TitleDetailPage } from '../features/dicts/pages/TitleDetailPage';
import { TitleListPage } from '../features/dicts/pages/TitleListPage';
import { HomePage } from '../features/home/pages/HomePage';
import { ItemComparePage } from '../features/items/pages/ItemComparePage';
import { ItemDetailPage } from '../features/items/pages/ItemDetailPage';
import { ItemListPage } from '../features/items/pages/ItemListPage';
import { MountListPage } from '../features/mounts/pages/MountListPage';
import { NotFoundPage } from '../features/not-found/pages/NotFoundPage';
import { NpcDetailPage } from '../features/npcs/pages/NpcDetailPage';
import { NpcListPage } from '../features/npcs/pages/NpcListPage';
import { ObjectDetailPage } from '../features/objects/pages/ObjectDetailPage';
import { ObjectListPage } from '../features/objects/pages/ObjectListPage';
import { QuestDetailPage } from '../features/quests/pages/QuestDetailPage';
import { QuestListPage } from '../features/quests/pages/QuestListPage';
import { SearchPage } from '../features/search/pages/SearchPage';
import { SpellDetailPage } from '../features/spells/pages/SpellDetailPage';
import { SpellListPage } from '../features/spells/pages/SpellListPage';
import { TrafficAdminPage } from '../features/traffic/pages/TrafficAdminPage';
import { ZoneDetailPage } from '../features/zones/pages/ZoneDetailPage';
import { ZoneListPage } from '../features/zones/pages/ZoneListPage';
import { AppShell } from './AppShell';
import { PageBeacon } from './PageBeacon';
import { ScrollToTop } from './ScrollToTop';
import { LocaleProvider } from '../lib/i18n';
import { queryClient } from './query-client';

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <LocaleProvider>
          <ScrollToTop />
          <PageBeacon />
          <AppShell>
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
          </AppShell>
        </LocaleProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
