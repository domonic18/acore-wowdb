import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';

import { sendBeacon } from '../lib/beacon';

function isExcluded(pathname: string): boolean {
  return pathname === '/admin' || pathname.startsWith('/admin/');
}

/** 路由切换（仅 pathname 变化）时上报业务页面访问；`/admin*` 运营后台不上报，同一路径重复渲染不重发 */
export function PageBeacon() {
  const { pathname } = useLocation();
  const lastPathRef = useRef<string | null>(null);
  useEffect(() => {
    if (isExcluded(pathname) || lastPathRef.current === pathname) return;
    lastPathRef.current = pathname;
    sendBeacon({ type: 'page', path: pathname });
  }, [pathname]);
  return null;
}
