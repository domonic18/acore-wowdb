import compression from 'compression';
import type { NextFunction, Request, Response } from 'express';

import { matchesEdgeOriginToken } from './edge-origin.js';

const gzip = compression({ enforceEncoding: 'gzip' });

/**
 * 函数网关把全部请求的 Accept-Encoding 改写成 identity，标准内容协商永远不压缩，回源出流量按明文计费。
 * 回源令牌匹配 = 请求来自 EdgeOne，节点必能解 gzip：删掉被网关改写的头，让 compression 按
 * enforceEncoding 无条件 gzip（阈值 / mime / 304 / Vary 交给 compression）；无令牌的直连请求
 * 保持 identity。访问日志里 CDN 请求因此不带 accept-encoding，属预期。
 * 只挂在 /api/v1（EO 对 JSON 不做智能压缩，且 API 回源是费用大头）；静态文件由 EO 智能压缩
 * （br / gzip）且回源几乎全 HIT，/api/mcp 的程序化客户端不动。
 */
export function edgeCompression(req: Request, res: Response, next: NextFunction): void {
  if (!matchesEdgeOriginToken(req)) {
    next();
    return;
  }
  delete req.headers['accept-encoding'];
  gzip(req, res, next);
}
