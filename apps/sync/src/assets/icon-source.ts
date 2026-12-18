import { z } from 'zod';

import { createAcoreResClient, type AcoreResClientOptions } from './acore-res-client.js';

/**
 * acore-resouces 图标源（HTTP 实现，`ICON_SOURCE=acore-res`；MPQ 源见 mpq-icon-source.ts）。
 * 401 只在服务端重启 / 账号被改时出现，本层抛 UnauthorizedError，由资产管线上层重登一次后重试。
 */

export interface IconSource {
  /** 登录取新令牌并记住；密码错误等非 401 失败直接抛错（重登无意义） */
  login(): Promise<string>;
  listIcons(): Promise<string[]>;
  /** 200 → 图标字节；404 / 422 → 'missing'（不重试）；401 → UnauthorizedError；其余状态抛错 */
  fetchIcon(name: string): Promise<Buffer | 'missing'>;
  /** 持有文件句柄的源（MPQ 归档）在命令结束时释放；HTTP 源无需实现 */
  close?(): Promise<void>;
}

export type IconSourceOptions = AcoreResClientOptions;

const iconNamesSchema = z.array(z.string().min(1));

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
  const client = createAcoreResClient(options);

  return {
    // 每次显式登录都重取令牌：管线在 401 后靠它刷新失效令牌
    login: () => client.login(true),

    async listIcons() {
      const res = await client.send('/api/preview/icons', client.authorized());
      client.ensureOk(res, 'GET /api/preview/icons');
      return iconNamesSchema.parse(await res.json());
    },

    async fetchIcon(name: string) {
      assertIconName(name);
      const path = `/api/preview/icon/${encodeURIComponent(name)}`;
      const res = await client.send(path, client.authorized());
      // 错误体很小，先读完以释放连接
      const body = await res.arrayBuffer();
      if (res.status === 404 || res.status === 422) return 'missing';
      client.ensureOk(res, `GET ${path}`);
      return Buffer.from(body);
    },
  };
}
