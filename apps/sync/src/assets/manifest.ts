import { z } from 'zod';

/**
 * 资产管线通用增量 manifest：存 `<prefix>/<file>.json`（assets / maps / models / previews 各一份）。
 * 各域用 doneKey 区分子段「已完成」键名（icons / maps / models / previews）；已完成键 ∪ missing
 * 即无需再传的集合，网络 / 5xx / COS 错误不入 manifest，下次自然续跑；--force 时才无视 manifest 全量重传。
 * 本地不另存任何进度（self-hosted runner 的 checkout 目录不持久化）。
 */

export const MANIFEST_VERSION = 1;

export type UploadManifest<D extends string> = {
  readonly version: typeof MANIFEST_VERSION;
  readonly updatedAt: string;
} & { readonly [K in D]: readonly string[] } & { readonly missing: readonly string[] };

/** 图标 manifest（assets-manifest.json） */
export type Manifest = UploadManifest<'icons'>;

export interface ManifestResults {
  readonly uploaded: readonly string[];
  readonly missing: readonly string[];
}

export interface PlanOptions {
  readonly force: boolean;
  readonly limit?: number | undefined;
}

export interface ManifestCodec<D extends string> {
  empty(): UploadManifest<D>;
  parse(raw: string): UploadManifest<D>;
  apply(
    manifest: UploadManifest<D>,
    results: ManifestResults,
    updatedAt: string,
  ): UploadManifest<D>;
  serialize(manifest: UploadManifest<D>): string;
  /** manifest 已完成（已上传 ∪ 已知缺失）的键集合 */
  done(manifest: UploadManifest<D>): Set<string>;
}

function mergeKeys(existing: readonly string[], added: readonly string[]): string[] {
  return [...new Set([...existing, ...added])].sort();
}

/** 按「已完成键名 + manifest 文件名」生成编解码器；解析错误带文件名便于定位落盘对象 */
export function createManifestCodec<D extends string>(
  doneKey: D,
  fileName: string,
): ManifestCodec<D> {
  const schema = z.object({
    version: z.literal(MANIFEST_VERSION),
    updatedAt: z.string().min(1),
    [doneKey]: z.array(z.string()),
    missing: z.array(z.string()),
  });
  const build = (
    updatedAt: string,
    done: readonly string[],
    missing: readonly string[],
  ): UploadManifest<D> =>
    ({
      version: MANIFEST_VERSION,
      updatedAt,
      [doneKey]: done,
      missing,
    }) as UploadManifest<D>;
  return {
    empty: () => build(new Date(0).toISOString(), [], []),
    parse(raw) {
      let json: unknown;
      try {
        json = JSON.parse(raw);
      } catch {
        throw new Error(`${fileName} 不是合法 JSON`);
      }
      const parsed = schema.safeParse(json);
      if (!parsed.success) {
        throw new Error(`${fileName} 格式不符：${z.prettifyError(parsed.error)}`);
      }
      return parsed.data as unknown as UploadManifest<D>;
    },
    apply(manifest, results, updatedAt) {
      return build(
        updatedAt,
        mergeKeys(manifest[doneKey], results.uploaded),
        mergeKeys(manifest.missing, results.missing),
      );
    },
    serialize: (manifest) => JSON.stringify(manifest),
    done: (manifest) => new Set([...manifest[doneKey], ...manifest.missing]),
  };
}

/** 待传 = 任一键不在已完成集合的条目；force 时全量重传；limit 只截断待传列表 */
export function planUploadItems<T>(
  items: readonly T[],
  keysOf: (item: T) => readonly string[],
  done: ReadonlySet<string>,
  options: PlanOptions,
): T[] {
  const plan = options.force
    ? [...items]
    : items.filter((item) => keysOf(item).some((key) => !done.has(key)));
  return options.limit === undefined ? plan : plan.slice(0, options.limit);
}

export const iconManifestCodec = createManifestCodec('icons', 'assets-manifest.json');

export function emptyManifest(): Manifest {
  return iconManifestCodec.empty();
}

export function parseManifest(raw: string): Manifest {
  return iconManifestCodec.parse(raw);
}

export function planUpload(
  names: readonly string[],
  manifest: Manifest,
  options: PlanOptions,
): string[] {
  return planUploadItems(names, (name) => [name], iconManifestCodec.done(manifest), options);
}

/** 把本轮结果并入 manifest（去重 + 排序，便于对比）；只接受本轮新上传 / 新缺失的名字 */
export function applyResults(
  manifest: Manifest,
  results: ManifestResults,
  updatedAt: string,
): Manifest {
  return iconManifestCodec.apply(manifest, results, updatedAt);
}

export function serializeManifest(manifest: Manifest): string {
  return iconManifestCodec.serialize(manifest);
}
