export interface PgConnectionString {
  readonly host: string;
  readonly port: number;
  readonly user: string;
  readonly password: string;
  readonly database: string;
}

const PG_DEFAULT_PORT = 5432;

/**
 * 解析 PostgreSQL 连接串 `postgres(ql)://用户:密码@主机[:端口]/库名`（与 acore-manager 的 ACM_DB_URL 同口径）。
 * 只取这五项，查询参数（sslmode 等）不透传；协议不符、缺主机或库名、百分号编码非法时返回 null。
 */
export function parsePgUrl(url: string): PgConnectionString | null {
  let parsed: URL;
  let user: string;
  let password: string;
  let database: string;
  try {
    parsed = new URL(url);
    // URL 的 getter 原样返回百分号编码（用户 / 密码 / 路径），须显式解码
    user = decodeURIComponent(parsed.username);
    password = decodeURIComponent(parsed.password);
    database = decodeURIComponent(parsed.pathname.replace(/^\/+/, ''));
  } catch {
    return null;
  }
  if (parsed.protocol !== 'postgresql:' && parsed.protocol !== 'postgres:') return null;
  const port = parsed.port ? Number(parsed.port) : PG_DEFAULT_PORT;
  // IPv6 主机在 URL 里带方括号（[::1]），pg 连接参数要去掉
  const host = parsed.hostname.startsWith('[') ? parsed.hostname.slice(1, -1) : parsed.hostname;
  if (!host || !database || !Number.isInteger(port) || port < 1 || port > 65535) {
    return null;
  }
  return { host, port, user, password, database };
}
