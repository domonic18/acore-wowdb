import type { Locale } from '../constants/locale.js';

/** 金 / 银 / 铜单位符号（3.3.5a：100 铜 = 1 银，100 银 = 1 金） */
const MONEY_UNITS: Readonly<Record<Locale, readonly [string, string, string]>> = {
  'zh-CN': ['金', '银', '铜'],
  'en-US': ['g', 's', 'c'],
};

/** 铜币 → 货币文本（中文「12金34银56铜」，英文「12g 34s 56c」） */
export function formatMoney(copper: number, locale: Locale): string {
  if (!Number.isFinite(copper) || copper < 0) {
    return '';
  }
  const gold = Math.floor(copper / 10_000);
  const silver = Math.floor((copper % 10_000) / 100);
  const rest = Math.floor(copper % 100);
  const [goldUnit, silverUnit, copperUnit] = MONEY_UNITS[locale];

  const parts: string[] = [];
  if (gold > 0) parts.push(`${gold}${goldUnit}`);
  if (silver > 0) parts.push(`${silver}${silverUnit}`);
  if (rest > 0 || parts.length === 0) parts.push(`${rest}${copperUnit}`);
  return parts.join(locale === 'zh-CN' ? '' : ' ');
}

/** 时长单位（中文连写「1天2小时」，英文缩写以空格分隔「1d 2h」） */
const DURATION_UNITS: Readonly<Record<Locale, readonly [string, string, string, string]>> = {
  'zh-CN': ['天', '小时', '分', '秒'],
  'en-US': ['d', 'h', 'm', 's'],
};

/** 毫秒 → 时长文本（如 1天2小时 / 1d 2h / 500毫秒 / 500ms），0 表示瞬发 */
export function formatDuration(ms: number, locale: Locale): string {
  if (!Number.isFinite(ms) || ms < 0) {
    return '';
  }
  if (ms === 0) {
    return locale === 'zh-CN' ? '瞬发' : 'Instant';
  }
  if (ms < 1000) {
    return locale === 'zh-CN' ? `${Math.round(ms)}毫秒` : `${Math.round(ms)}ms`;
  }

  const totalSeconds = Math.round(ms / 1000);
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const [dayUnit, hourUnit, minuteUnit, secondUnit] = DURATION_UNITS[locale];

  const parts: string[] = [];
  if (days > 0) parts.push(`${days}${dayUnit}`);
  if (hours > 0) parts.push(`${hours}${hourUnit}`);
  if (minutes > 0) parts.push(`${minutes}${minuteUnit}`);
  if (seconds > 0) parts.push(`${seconds}${secondUnit}`);
  return parts.join(locale === 'zh-CN' ? '' : ' ');
}

/** 等级区间展示（单级只显示数字；maxLevel ≤ 0 是「无等级上限」占位，显示「—」） */
export function formatLevelRange(minLevel: number, maxLevel: number): string {
  if (maxLevel <= 0) {
    return '—';
  }
  return minLevel === maxLevel ? String(maxLevel) : `${minLevel} - ${maxLevel}`;
}

/** 百分比展示（掉率等），默认保留两位小数并去除多余尾零 */
export function formatPercent(value: number, digits = 2): string {
  if (!Number.isFinite(value)) {
    return '';
  }
  const fixed = value.toFixed(digits);
  // 仅在存在小数点时裁剪尾零，避免把整数 1000 误裁成 1
  const trimmed = fixed.includes('.') ? fixed.replace(/\.?0+$/, '') : fixed;
  return `${trimmed}%`;
}
