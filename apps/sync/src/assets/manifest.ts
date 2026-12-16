import { z } from 'zod';

/**
 * 图标资产 manifest：存 COS `<prefix>/assets-manifest.json`，本地与 CI 共享上传进度
 * （self-hosted runner 的 checkout 目录不持久化，进度不能放本地文件）。
 * icons = 已上传；missing = 源端 404 / 422（不重试，--force 时才重查）；网络 / 5xx / COS 错误不入 manifest，下次自然续跑。
 */

export const MANIFEST_VERSION = 1;

const manifestSchema = z.object({
  version: z.literal(MANIFEST_VERSION),
  updatedAt: z.string().min(1),
  icons: z.array(z.string()),
  missing: z.array(z.string()),
});

export interface Manifest {
  readonly version: typeof MANIFEST_VERSION;
  readonly updatedAt: string;
  readonly icons: readonly string[];
  readonly missing: readonly string[];
}

export interface PlanOptions {
  readonly force: boolean;
  readonly limit?: number | undefined;
}

export function emptyManifest(): Manifest {
  return {
    version: MANIFEST_VERSION,
    updatedAt: new Date(0).toISOString(),
    icons: [],
    missing: [],
  };
}

export function parseManifest(raw: string): Manifest {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new Error('assets-manifest.json 不是合法 JSON');
  }
  const parsed = manifestSchema.safeParse(json);
  if (!parsed.success)
    throw new Error(`assets-manifest.json 格式不符：${z.prettifyError(parsed.error)}`);
  return parsed.data;
}

/** 待传 = 清单里既不在 icons 也不在 missing 的名字；force 时全量重传；limit 只截断待传列表 */
export function planUpload(
  names: readonly string[],
  manifest: Manifest,
  options: PlanOptions,
): string[] {
  const done = new Set([...manifest.icons, ...manifest.missing]);
  const plan = options.force ? [...names] : names.filter((name) => !done.has(name));
  return options.limit === undefined ? plan : plan.slice(0, options.limit);
}

/** 把本轮结果并入 manifest（去重 + 排序，便于对比）；只接受本轮新上传 / 新缺失的名字 */
export function applyResults(
  manifest: Manifest,
  results: { readonly uploaded: readonly string[]; readonly missing: readonly string[] },
  updatedAt: string,
): Manifest {
  return {
    version: MANIFEST_VERSION,
    updatedAt,
    icons: [...new Set([...manifest.icons, ...results.uploaded])].sort(),
    missing: [...new Set([...manifest.missing, ...results.missing])].sort(),
  };
}

export function serializeManifest(manifest: Manifest): string {
  return JSON.stringify(manifest);
}
