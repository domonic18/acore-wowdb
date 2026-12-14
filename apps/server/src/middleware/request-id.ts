import { randomUUID } from 'node:crypto';

import type { NextFunction, Request, Response } from 'express';

/** 统一 RequestID：透传网关已分配的 ID，否则生成 UUID；响应头必回写便于串联日志 */
export function requestId(req: Request, res: Response, next: NextFunction): void {
  const id = req.header('x-request-id') ?? randomUUID();
  res.setHeader('x-request-id', id);
  res.locals['requestId'] = id;
  next();
}
