import { Router, type IRouter } from 'express';

import * as trafficService from '../services/traffic.service.js';

/**
 * 服务流量导出（契约 v1）：GET /api/internal/traffic?from=&to=
 * 令牌未配置 = 功能关闭，与不存在的路径同为 JSON 404（next() 交给 /api 兜底）；
 * 响应只有聚合计数且 Cache-Control: no-store。
 */
export const internalTrafficRouter: IRouter = Router();

internalTrafficRouter.get('/traffic', async (req, res, next) => {
  const auth = await trafficService.authorizeTrafficExport(req.headers.authorization);
  if (auth === 'disabled') {
    next();
    return;
  }
  if (auth === 'unauthorized') {
    res
      .status(401)
      .set('Cache-Control', 'no-store')
      .json({
        error: { code: 'UNAUTHORIZED', message: '令牌无效' },
      });
    return;
  }
  const range = trafficService.resolveTrafficRange(req.query.from, req.query.to, new Date());
  const payload = await trafficService.exportTraffic(range);
  res.status(200).set('Cache-Control', 'no-store').json(payload);
});
