import { useEffect } from 'react';
import { useLocation } from 'react-router';

/** 路由切换（仅 pathname 变化）时滚回页面顶部；只改查询串不滚动 */
export function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}
