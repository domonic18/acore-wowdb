import { z } from 'zod';

/**
 * acore-resouces HTTP 公共客户端（本机 / self-hosted runner 的 FastAPI 服务，默认 127.0.0.1:8000）：
 * 图标源与生态预览图源共用登录（POST /api/auth/login，令牌不过期）、Bearer 头与 401 语义。
 * 登录失败必须抛普通错误而不是 UnauthorizedError，否则上层的「401 重登一次」会形成死循环。
 */

/** 令牌被拒绝（HTTP 401），区别于鉴权失败（密码错）与其他网络 / 服务端错误 */
export class UnauthorizedError extends Error {
  constructor(label: string) {
    super(`${label} → HTTP 401（令牌被拒绝）`);
    this.name = 'UnauthorizedError';
  }
}

export type FetchFn = typeof fetch;

export interface AcoreResClientOptions {
  readonly baseUrl: string;
  readonly username: string;
  readonly password: string;
  readonly fetchFn?: FetchFn;
  readonly timeoutMs?: number;
}

export interface AcoreResClient {
  /** 原始 fetch：附带超时 AbortSignal，不附带令牌 */
  send(path: string, init?: RequestInit): Promise<Response>;
  /** 附带当前 Bearer 令牌的请求参数 */
  authorized(): RequestInit;
  /**
   * 登录取新令牌并记住：force=false 且已有令牌时直接复用；并发登录共享同一个 promise。
   * 密码错误等非 401 失败直接抛普通 Error（`login <user> → HTTP <status>`）。
   */
  login(force?: boolean): Promise<string>;
  /** 非 2xx 抛错：401 → UnauthorizedError，其余 → `${label} → HTTP ${status}` */
  ensureOk(res: Response, label: string): void;
  /**
   * 已登录 GET：无令牌先登录；401 清空令牌、共享重登一次并重试一次。
   * 返回最终响应原样（可能仍非 2xx，由调用方判定 404 / 422 等），不做状态检查。
   */
  authedGet(path: string): Promise<Response>;
  /** authedGet + ensureOk：返回 2xx 响应，否则按 ensureOk 抛错 */
  authedGetOk(path: string, label: string): Promise<Response>;
}

const loginResponseSchema = z.object({ token: z.string().min(1) });
const DEFAULT_TIMEOUT_MS = 30_000;

export function createAcoreResClient(options: AcoreResClientOptions): AcoreResClient {
  const fetchFn = options.fetchFn ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const baseUrl = options.baseUrl.replace(/\/+$/, '');
  let token = '';
  let loginInFlight: Promise<string> | null = null;

  async function send(path: string, init: RequestInit = {}): Promise<Response> {
    return fetchFn(`${baseUrl}${path}`, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  }

  function authorized(): RequestInit {
    return { headers: { authorization: `Bearer ${token}` } };
  }

  function ensureOk(res: Response, label: string): void {
    if (res.ok) return;
    if (res.status === 401) throw new UnauthorizedError(label);
    throw new Error(`${label} → HTTP ${res.status}`);
  }

  function login(force = false): Promise<string> {
    if (!force && token) return Promise.resolve(token);
    if (loginInFlight) return loginInFlight;
    if (force) token = '';
    loginInFlight = (async () => {
      const res = await send('/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: options.username, password: options.password }),
      });
      // 登录失败不能抛 UnauthorizedError：那会触发上层重登，形成死循环
      if (!res.ok) throw new Error(`login ${options.username} → HTTP ${res.status}`);
      token = loginResponseSchema.parse(await res.json()).token;
      return token;
    })().finally(() => {
      loginInFlight = null;
    });
    return loginInFlight;
  }

  async function authedGet(path: string): Promise<Response> {
    if (!token) await login();
    let res = await send(path, authorized());
    if (res.status === 401) {
      await login(true);
      res = await send(path, authorized());
    }
    return res;
  }

  return {
    send,
    authorized,
    login,
    ensureOk,
    authedGet,
    async authedGetOk(path, label) {
      const res = await authedGet(path);
      ensureOk(res, label);
      return res;
    },
  };
}
