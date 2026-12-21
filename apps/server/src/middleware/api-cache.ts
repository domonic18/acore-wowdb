import type { NextFunction, Request, Response } from 'express';
import onHeaders from 'on-headers';

/** /api/v1 200 响应在 EdgeOne 节点（节点缓存 TTL 遵循源站）的缓存秒数；派生库只在 sync 切表时变化，切表后 make edge-purge */
export const API_CACHE_MAX_AGE_SEC = 3600;

/**
 * 挂在 /api/v1 路由之前：200 响应发 public, max-age 让边缘缓存吸收爬虫与重复请求（回源流量、调用次数、
 * 派生库压力同源消失），≥400 的错误响应补 no-store 防止边缘缓存错误。
 * 必须在 writeHead 时按状态码决定（onHeaders），不能在中间件入口直接 setHeader——否则错误响应也会带 public。
 */
export function apiCacheControl(_req: Request, res: Response, next: NextFunction): void {
  onHeaders(res, () => {
    if (res.statusCode === 200) {
      res.setHeader('Cache-Control', `public, max-age=${API_CACHE_MAX_AGE_SEC}`);
    } else if (res.statusCode >= 400 && res.getHeader('Cache-Control') === undefined) {
      res.setHeader('Cache-Control', 'no-store');
    }
  });
  next();
}
