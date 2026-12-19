import { z } from 'zod';

import type { PreviewImage, PreviewResource } from '../parsers/preview.js';
import { createAcoreResClient, type AcoreResClientOptions } from './acore-res-client.js';

/**
 * acore-resouces 生态资源源（mount / pet / npc 与预览图）：
 * 列表按分页拉取（page_size 上限 100），资源 assets 的 image_files 给出图片相对路径，
 * 原始图片经 GET /api/preview/file/<path>（逐段 URL 编码）下载。令牌 401 时清空并重登一次。
 */

export type { PreviewImage, PreviewResource, PreviewTargets } from '../parsers/preview.js';

export interface PreviewSource {
  /** 登录取新令牌并记住；密码错误等非 401 失败直接抛错（重登无意义） */
  login(): Promise<string>;
  /** 拉取某类资源的全部分页并归一化为最小字段集 */
  listResources(kind: PreviewResource['kind']): Promise<PreviewResource[]>;
  /** 某资源的图片清单（image_files，保序） */
  listImages(kind: PreviewResource['kind'], id: number): Promise<PreviewImage[]>;
  /** 200 → 图片字节；404 / 422 → 'missing'（不重试）；401 重登一次仍 401 抛 UnauthorizedError */
  fetchImage(relativePath: string): Promise<Buffer | 'missing'>;
}

export type PreviewSourceOptions = AcoreResClientOptions;

const idField = z.number().int().nullable().optional();

const resourceItemSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().nullable().optional(),
  model_folder: z.string().nullable().optional(),
  official_db: z.object({ name: z.string().nullable().optional() }).nullable().optional(),
  dbc: z
    .object({
      spell: z.object({ id: idField }).nullable().optional(),
      item: z.object({ id: idField }).nullable().optional(),
    })
    .nullable()
    .optional(),
  db: z
    .object({
      item_template: z.object({ entry: idField }).nullable().optional(),
      creature_template: z.object({ entry: idField }).nullable().optional(),
    })
    .nullable()
    .optional(),
});

const resourceListSchema = z.object({
  total: z.number().int().min(0),
  items: z.array(resourceItemSchema),
});

const assetsSchema = z.object({
  image_files: z.array(
    z.object({
      name: z.string(),
      relative_path: z.string().min(1),
    }),
  ),
});

const PAGE_SIZE = 100;

function positiveInt(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null;
}

/** 资源 → 展示名：优先 official_db.name，其次顶层 name / model_folder，最后兜底 `kind #id` */
function resourceName(
  kind: PreviewResource['kind'],
  item: z.infer<typeof resourceItemSchema>,
): string {
  const official = item.official_db?.name?.trim();
  if (official) return official;
  const name = item.name?.trim();
  if (name) return name;
  const folder = item.model_folder?.trim();
  if (folder) return folder;
  return `${kind} #${item.id}`;
}

function hasForbiddenPathChar(char: string): boolean {
  const code = char.charCodeAt(0);
  return char === '\\' || code < 0x20 || code === 0x7f;
}

/** 相对路径来自远端 JSON：禁止绝对路径 / 反斜杠 / 控制字符 / 空段 / `..`，防 URL 路径穿越 */
export function assertPreviewPath(relativePath: string): void {
  if (
    relativePath.length === 0 ||
    relativePath.length > 512 ||
    relativePath.startsWith('/') ||
    relativePath.endsWith('/') ||
    [...relativePath].some(hasForbiddenPathChar) ||
    relativePath.split('/').some((segment) => segment === '' || segment === '.' || segment === '..')
  ) {
    throw new Error(`非法预览图路径：${JSON.stringify(relativePath)}`);
  }
}

export function previewFilePath(relativePath: string): string {
  assertPreviewPath(relativePath);
  return `/api/preview/file/${relativePath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/')}`;
}

export function createPreviewSource(options: PreviewSourceOptions): PreviewSource {
  const client = createAcoreResClient(options);

  async function authedGetJson<T>(path: string, schema: z.ZodType<T>): Promise<T> {
    const res = await client.authedGetOk(path, `GET ${path}`);
    return schema.parse(await res.json());
  }

  return {
    login: () => client.login(),

    async listResources(kind) {
      const resources: PreviewResource[] = [];
      let page = 1;
      let total = Number.POSITIVE_INFINITY;
      while (resources.length < total) {
        const path = `/api/resources/${kind}?page=${page}&page_size=${PAGE_SIZE}`;
        const payload = await authedGetJson(path, resourceListSchema);
        total = payload.total;
        if (payload.items.length === 0) break;
        for (const item of payload.items) {
          resources.push({
            kind,
            id: item.id,
            name: resourceName(kind, item),
            targets: {
              spellId: positiveInt(item.dbc?.spell?.id),
              itemId: positiveInt(item.dbc?.item?.id) ?? positiveInt(item.db?.item_template?.entry),
              npcId: positiveInt(item.db?.creature_template?.entry),
            },
          });
        }
        page += 1;
      }
      return resources;
    },

    async listImages(kind, id) {
      const path = `/api/resources/${kind}/${id}/assets`;
      const payload = await authedGetJson(path, assetsSchema);
      return payload.image_files.map((file) => ({
        relativePath: file.relative_path,
        name: file.name,
      }));
    },

    async fetchImage(relativePath) {
      const path = previewFilePath(relativePath);
      const res = await client.authedGet(path);
      const body = await res.arrayBuffer();
      if (res.status === 404 || res.status === 422) return 'missing';
      client.ensureOk(res, `GET ${path}`);
      return Buffer.from(body);
    },
  };
}
