import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes } from 'react-router';

import { HomePage } from '../features/home/pages/HomePage';
import { ItemDetailPage } from '../features/items/pages/ItemDetailPage';
import { ItemListPage } from '../features/items/pages/ItemListPage';
import { MountListPage } from '../features/mounts/pages/MountListPage';
import { NpcDetailPage } from '../features/npcs/pages/NpcDetailPage';
import { NpcListPage } from '../features/npcs/pages/NpcListPage';
import { ObjectDetailPage } from '../features/objects/pages/ObjectDetailPage';
import { ObjectListPage } from '../features/objects/pages/ObjectListPage';
import { QuestDetailPage } from '../features/quests/pages/QuestDetailPage';
import { QuestListPage } from '../features/quests/pages/QuestListPage';
import { SearchPage } from '../features/search/pages/SearchPage';
import { SpellDetailPage } from '../features/spells/pages/SpellDetailPage';
import { SpellListPage } from '../features/spells/pages/SpellListPage';
import { ZoneDetailPage } from '../features/zones/pages/ZoneDetailPage';
import { ZoneListPage } from '../features/zones/pages/ZoneListPage';
import { AppShell } from './AppShell';
import { LocaleProvider } from '../lib/i18n';
import { queryClient } from './query-client';

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <LocaleProvider>
          <AppShell>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/items" element={<ItemListPage />} />
              <Route path="/item/:id" element={<ItemDetailPage />} />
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
              <Route path="/search" element={<SearchPage />} />
            </Routes>
          </AppShell>
        </LocaleProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
