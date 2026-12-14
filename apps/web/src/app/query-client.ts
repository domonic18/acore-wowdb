import { QueryClient } from '@tanstack/react-query';

/** 游戏数据属极低频更新：拉长 staleTime，避免切页反复请求 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});
