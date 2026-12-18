import { z } from 'zod';

/**
 * acore-resouces 图标源（本机 / self-hosted runner 的 FastAPI 服务，默认 127.0.0.1:8000）。
 * 令牌由 POST /api/auth/login 发放且不过期；账号 wowdb-sync 为 viewer（mount / pet / npc 权限），
 * 401 只在服务端重启 / 账号被改时出现，上层重登一次即可。
 */

/** 令牌被拒绝（HTTP 401），区别于鉴权失败（密码错）与其他网络 / 服务端错误 */
export class UnauthorizedError extends Error {
  constructor(label: string) {
    super(`${label} → HTTP 401（令牌被拒绝）`);
    this.name = 'UnauthorizedError';
  }
}

export type FetchFn = typeof fetch;

export interface IconSource {
  /** 登录取新令牌并记住；密码错误等非 401 失败直接抛错（重登无意义） */
  login(): Promise<string>;
  listIcons(): Promise<string[]>;
  /** 200 → 图标字节；404 / 422 → 'missing'（不重试）；401 → UnauthorizedError；其余状态抛错 */
  fetchIcon(name: string): Promise<Buffer | 'missing'>;
  /** 持有文件句柄的源（MPQ 归档）在命令结束时释放；HTTP 源无需实现 */
  close?(): Promise<void>;
}

export interface IconSourceOptions {
  readonly baseUrl: string;
  readonly username: string;
  readonly password: string;
  readonly fetchFn?: FetchFn;
  readonly timeoutMs?: number;
}

const loginResponseSchema = z.object({ token: z.string().min(1) });
const iconNamesSchema = z.array(z.string().min(1));

const DEFAULT_TIMEOUT_MS = 30_000;
const MAX_ICON_NAME_LENGTH = 255;

function isForbiddenKeyChar(char: string): boolean {
  const code = char.charCodeAt(0);
  return char === '/' || char === '\\' || code < 0x20 || code === 0x7f;
}

/** 图标名直接拼进 COS 对象键：禁止路径分隔符与控制字符；空格 / 引号 / 点由源目录决定、原样保留 */
export function assertIconName(name: string): void {
  if (
    name.length === 0 ||
    name.length > MAX_ICON_NAME_LENGTH ||
    [...name].some(isForbiddenKeyChar)
  ) {
    throw new Error(`非法图标名：${JSON.stringify(name)}`);
  }
}

export function createIconSource(options: IconSourceOptions): IconSource {
  const fetchFn = options.fetchFn ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const baseUrl = options.baseUrl.replace(/\/+$/, '');
  let token = '';

  async function send(path: string, init: RequestInit): Promise<Response> {
    return fetchFn(`${baseUrl}${path}`, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  }

  function ensureOk(res: Response, label: string): void {
    if (res.ok) return;
    if (res.status === 401) throw new UnauthorizedError(label);
    throw new Error(`${label} → HTTP ${res.status}`);
  }

  function authorized(): RequestInit {
    return { headers: { authorization: `Bearer ${token}` } };
  }

  return {
    async login() {
      const res = await send('/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: options.username, password: options.password }),
      });
      // 登录失败不能抛 UnauthorizedError：那会触发上层重登，形成死循环
      if (!res.ok) throw new Error(`login ${options.username} → HTTP ${res.status}`);
      token = loginResponseSchema.parse(await res.json()).token;
      return token;
    },

    async listIcons() {
      const res = await send('/api/preview/icons', authorized());
      ensureOk(res, 'GET /api/preview/icons');
      return iconNamesSchema.parse(await res.json());
    },

    async fetchIcon(name: string) {
      assertIconName(name);
      const path = `/api/preview/icon/${encodeURIComponent(name)}`;
      const res = await send(path, authorized());
      // 错误体很小，先读完以释放连接
      const body = await res.arrayBuffer();
      if (res.status === 404 || res.status === 422) return 'missing';
      ensureOk(res, `GET ${path}`);
      return Buffer.from(body);
    },
  };
}
