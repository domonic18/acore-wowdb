import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes } from 'react-router';

import { AppShell } from '../components/AppShell';
import { HomePage } from '../features/home/pages/HomePage';
import { ItemDetailPage } from '../features/items/pages/ItemDetailPage';
import { ItemListPage } from '../features/items/pages/ItemListPage';
import { SearchPage } from '../features/search/pages/SearchPage';
import { NpcDetailPage } from '../features/npcs/pages/NpcDetailPage';
import { NpcListPage } from '../features/npcs/pages/NpcListPage';
import { queryClient } from './query-client';

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AppShell>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/items" element={<ItemListPage />} />
            <Route path="/item/:id" element={<ItemDetailPage />} />
            <Route path="/npcs" element={<NpcListPage />} />
            <Route path="/npc/:id" element={<NpcDetailPage />} />
            <Route path="/search" element={<SearchPage />} />
          </Routes>
        </AppShell>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
