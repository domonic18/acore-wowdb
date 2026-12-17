import express, { Router, type IRouter } from 'express';

import { AppError } from '../errors/app-error.js';
import { extractJsonRpcId, sendMcpError } from '../mcp/error.js';
import { handleMcpRequest } from '../mcp/handler.js';

const RAW_BODY_LIMIT = '64kb';

const endpoint = Router();

endpoint.use((req, _res, next) => {
  if (req.method !== 'POST') {
    next(AppError.methodNotAllowed('仅支持 POST 请求'));
    return;
  }
  next();
});

// 独立原始体解析：必须在全局 express.json 之前挂载，避免请求体被提前消费
endpoint.use(express.raw({ type: () => true, limit: RAW_BODY_LIMIT }));

endpoint.post('/', (req, res, next) => {
  void handleMcpRequest(req, res).catch(next);
});

endpoint.use(
  (error: unknown, req: express.Request, res: express.Response, _next: express.NextFunction) => {
    sendMcpError(res, error, extractJsonRpcId(req.body));
  },
);

export const mcpRouter: IRouter = Router();

mcpRouter.use('/mcp', endpoint);
