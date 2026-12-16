/**
 * 声音路径工具：DBC 的 DirectoryBase + File 拼接为展示路径，并推导 COS 音频对象键。
 * 同步器写 `files_json.key` 与资产上传管线建对象共用同一函数，两侧必须一致。
 */

function normalizeSeparators(value: string): string {
  return value.trim().replace(/\//g, '\\');
}

/** 拼接目录与文件名（压缩重复反斜杠、去掉首尾反斜杠）；任一侧为空返回另一侧 */
export function resolveSoundPath(directoryBase: string, fileName: string): string {
  const dir = normalizeSeparators(directoryBase).replace(/\\+$/, '').replace(/^\\+/, '');
  const file = normalizeSeparators(fileName).replace(/^\\+/, '');
  if (dir === '') return file.replace(/\\+/g, '\\');
  if (file === '') return dir;
  return `${dir}\\${file}`.replace(/\\+/g, '\\');
}

/**
 * 音频对象键：小写、分隔符统一为 `/`、压缩斜杠、去首尾斜杠，并去掉 `.wav` / `.mp3` 扩展名。
 * 例：`Sound\Item\Weapons\Axe1H\m1hAxeHitWood1A.wav` → `sound/item/weapons/axe1h/m1haxehitwood1a`。
 */
export function soundAudioKey(path: string): string {
  return path
    .trim()
    .toLowerCase()
    .replace(/\\/g, '/')
    .replace(/\/+/g, '/')
    .replace(/^\/+|\/+$/g, '')
    .replace(/\.(wav|mp3)$/, '');
}
