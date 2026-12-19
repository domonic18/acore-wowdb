/**
 * 3D 模型解析纯函数：M2 贴图表、MPQ 文件键规范化、物品 / 生物模型与纹理解析。
 * 3.3.5a（MD20 v264）贴图表头偏移在 0x50/0x54（v263 为 0x54/0x58），每条 16 字节。
 */

export interface M2TextureDef {
  readonly type: number;
  readonly filename: string;
}

export interface ResolvedModelTexture {
  /** M2 贴图槽序号 */
  readonly slot: number;
  /** 不带扩展名的 COS 路径键（客户端拼 `.blp`） */
  readonly key: string;
}

export interface ItemModelIndex {
  /** 模型文件名主干 → 不带扩展名的路径键（如 `foo` → `item/objectcomponents/.../foo`） */
  readonly exact: ReadonlyMap<string, string>;
  /** 变体主干（`base_suffix`）→ 三字母后缀 → 路径键 */
  readonly variants: ReadonlyMap<string, ReadonlyMap<string, string>>;
}

const ITEM_MODEL_PREFIX = 'item/objectcomponents/';
const MODEL_EXTENSION = /\.(?:m2|mdx|skin|blp)$/;
const VARIANT_STEM = /^(.+)_([a-z]{3})$/;
/** 物品模型变体后缀偏好：人类优先，其次精灵，其余按字典序取第一个 */
const VARIANT_PREFERENCE = ['hum', 'huf'] as const;
const MAX_M2_TEXTURES = 64;

/** MPQ 路径键：小写、`\`→`/`、压缩斜杠、去首斜杠 */
export function modelFileKey(path: string): string {
  return path.trim().replace(/\\/g, '/').replace(/\/+/g, '/').replace(/^\/+/, '').toLowerCase();
}

export function stripModelExtension(key: string): string {
  return key.replace(MODEL_EXTENSION, '');
}

function decodeLatin1(bytes: Uint8Array, start: number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) out += String.fromCharCode(bytes[start + i]!);
  return out;
}

/**
 * 解析 M2 头部的贴图表：返回 `[{type, filename}]`。
 * 魔数不符 / 长度越界 / 版本不受支持时返回 null（调用方跳过该模型）。
 */
export function parseM2TextureDefs(buffer: Uint8Array): M2TextureDef[] | null {
  if (buffer.length < 0x5c) return null;
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  if (view.getUint32(0, true) !== 0x3032444d) return null; // 'MD20'
  const version = view.getUint32(4, true);
  const [countOffset, tableOffset] = version >= 264 ? [0x50, 0x54] : [0x54, 0x58];
  const count = view.getUint32(countOffset, true);
  const offset = view.getUint32(tableOffset, true);
  if (count === 0) return [];
  if (count > MAX_M2_TEXTURES) return null;
  if (offset + count * 16 > buffer.length) return null;
  const defs: M2TextureDef[] = [];
  for (let i = 0; i < count; i++) {
    const base = offset + i * 16;
    const type = view.getUint32(base, true);
    const nameLength = view.getUint32(base + 8, true);
    const nameOffset = view.getUint32(base + 12, true);
    let filename = '';
    if (nameLength > 0 && nameLength <= 0x1000 && nameOffset + nameLength <= buffer.length) {
      filename = decodeLatin1(buffer, nameOffset, nameLength).replace(/\0+$/, '').trim();
    }
    defs.push({ type, filename });
  }
  return defs;
}

/** 从 MPQ 文件键集合建立物品模型索引（仅 item/objectcomponents/**.m2；同一主干取字典序首个） */
export function buildItemModelIndex(fileKeys: Iterable<string>): ItemModelIndex {
  const exact = new Map<string, string>();
  const variants = new Map<string, Map<string, string>>();
  const keys = [...fileKeys]
    .filter((key) => key.startsWith(ITEM_MODEL_PREFIX) && key.endsWith('.m2'))
    .sort();
  for (const key of keys) {
    const modelKey = stripModelExtension(key);
    const stem = modelKey.slice(modelKey.lastIndexOf('/') + 1);
    if (!exact.has(stem)) exact.set(stem, modelKey);
    const variant = VARIANT_STEM.exec(stem);
    if (!variant) continue;
    const base = variant[1]!;
    const suffix = variant[2]!;
    let suffixes = variants.get(base);
    if (!suffixes) {
      suffixes = new Map<string, string>();
      variants.set(base, suffixes);
    }
    if (!suffixes.has(suffix)) suffixes.set(suffix, modelKey);
  }
  return { exact, variants };
}

/**
 * ItemDisplayInfo.ModelName_1/2 → 模型路径键（不带扩展名）。
 * 先精确匹配主干，再匹配 `<base>_<3 字母>` 变体（优先 hum / huf，其余按字典序）。
 */
export function resolveItemModel(
  modelNames: readonly string[],
  index: ItemModelIndex,
): string | null {
  for (const raw of modelNames) {
    const normalized = stripModelExtension(modelFileKey(raw));
    if (!normalized) continue;
    const exact = index.exact.get(normalized);
    if (exact) return exact;
    const variants = index.variants.get(normalized);
    if (!variants || variants.size === 0) continue;
    for (const preferred of VARIANT_PREFERENCE) {
      const hit = variants.get(preferred);
      if (hit) return hit;
    }
    const firstSuffix = [...variants.keys()].sort()[0];
    if (firstSuffix) return variants.get(firstSuffix)!;
  }
  return null;
}

/**
 * CreatureModelData.ModelPath → 模型路径键（不带扩展名）。
 * 路径不含分隔符时补 `creature/` 前缀；要求 `.m2` 与 `<key>00.skin` 都存在于 MPQ 文件集合。
 */
export function resolveCreatureModel(
  modelPath: string,
  fileKeys: ReadonlySet<string>,
): string | null {
  let key = stripModelExtension(modelFileKey(modelPath));
  if (!key) return null;
  if (!key.includes('/')) key = `creature/${key}`;
  if (fileKeys.has(`${key}.m2`) && fileKeys.has(`${key}00.skin`)) return key;
  return null;
}

function textureKey(
  rawName: string,
  modelDir: string,
  fileKeys: ReadonlySet<string>,
): string | null {
  const normalized = modelFileKey(rawName);
  if (!normalized) return null;
  const withoutExt = stripModelExtension(normalized);
  if (withoutExt.includes('/')) {
    return fileKeys.has(`${withoutExt}.blp`) ? withoutExt : null;
  }
  const relative = `${modelDir}/${withoutExt}`;
  if (fileKeys.has(`${relative}.blp`)) return relative;
  return fileKeys.has(`${withoutExt}.blp`) ? withoutExt : null;
}

/**
 * 物品 M2 纹理槽：type 0 直接路径；type 2 按序消费 ItemDisplayInfo.ModelTexture_1/2，
 * 与模型同目录拼 `<modelDir>/<name>.blp`。未能解析的槽跳过。
 */
export function resolveItemTextures(
  defs: readonly M2TextureDef[],
  modelTextures: readonly string[],
  modelDir: string,
  fileKeys: ReadonlySet<string>,
): ResolvedModelTexture[] {
  const resolved: ResolvedModelTexture[] = [];
  let textureCursor = 0;
  for (let slot = 0; slot < defs.length; slot++) {
    const def = defs[slot]!;
    let rawName: string;
    if (def.type === 0) {
      rawName = def.filename;
    } else if (def.type === 2) {
      rawName = (modelTextures[textureCursor++] ?? '').trim();
    } else {
      continue;
    }
    const key = textureKey(rawName, modelDir, fileKeys);
    if (key) resolved.push({ slot, key });
  }
  return resolved;
}

/**
 * 生物 M2 纹理槽：type 11/12/13 按序消费 CreatureDisplayInfo.TextureVariation_1..3
 * （槽位空时回退 M2 自带文件名），与模型同目录拼 `<modelDir>/<var>.blp`。
 */
export function resolveCreatureTextures(
  defs: readonly M2TextureDef[],
  variations: readonly string[],
  modelDir: string,
  fileKeys: ReadonlySet<string>,
): ResolvedModelTexture[] {
  const resolved: ResolvedModelTexture[] = [];
  let variationCursor = 0;
  for (let slot = 0; slot < defs.length; slot++) {
    const def = defs[slot]!;
    if (def.type !== 11 && def.type !== 12 && def.type !== 13) continue;
    const variation = (variations[variationCursor++] ?? '').trim();
    const rawName = variation !== '' ? variation : def.filename;
    const key = textureKey(rawName, modelDir, fileKeys);
    if (key) resolved.push({ slot, key });
  }
  return resolved;
}

export function modelDirOf(modelKey: string): string {
  const slash = modelKey.lastIndexOf('/');
  return slash < 0 ? '' : modelKey.slice(0, slash);
}
