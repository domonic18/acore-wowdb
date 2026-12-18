import { useSearchParams } from 'react-router';

import { buildListParams } from './url-params';

/** 列表页的 URL 状态：筛选值只住在查询串里，改筛选一律回第 1 页 */
export function useListUrlState() {
  const [params, setParams] = useSearchParams();

  function update(
    filterValues: Readonly<Record<string, string | number | undefined>>,
    defaults: Readonly<Record<string, string | number>> = {},
  ) {
    setParams(buildListParams(filterValues, defaults), { replace: true });
  }

  function reset() {
    setParams({}, { replace: true });
  }

  function setPage(page: number) {
    const next = new URLSearchParams(params);
    if (page <= 1) next.delete('page');
    else next.set('page', String(page));
    setParams(next);
  }

  /** 清除菜单 / 其它页面带入、筛选栏没有控件的参数，并把页码重置回第 1 页 */
  function remove(keys: readonly string[]) {
    const next = new URLSearchParams(params);
    for (const key of keys) next.delete(key);
    next.delete('page');
    setParams(next, { replace: true });
  }

  return { params, update, reset, setPage, remove };
}
