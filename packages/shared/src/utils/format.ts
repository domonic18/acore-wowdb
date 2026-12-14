/** 铜币 → 「金/银/铜」中文文本（3.3.5a：100 铜 = 1 银，100 银 = 1 金） */
export function formatMoney(copper: number): string {
  if (!Number.isFinite(copper) || copper < 0) {
    return '';
  }
  const gold = Math.floor(copper / 10_000);
  const silver = Math.floor((copper % 10_000) / 100);
  const rest = Math.floor(copper % 100);

  const parts: string[] = [];
  if (gold > 0) parts.push(`${gold}金`);
  if (silver > 0) parts.push(`${silver}银`);
  if (rest > 0 || parts.length === 0) parts.push(`${rest}铜`);
  return parts.join('');
}

/** 毫秒 → 中文时长（如 1天2小时 / 1分30秒 / 500毫秒） */
export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) {
    return '';
  }
  if (ms === 0) {
    return '瞬发';
  }
  if (ms < 1000) {
    return `${Math.round(ms)}毫秒`;
  }

  const totalSeconds = Math.round(ms / 1000);
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days}天`);
  if (hours > 0) parts.push(`${hours}小时`);
  if (minutes > 0) parts.push(`${minutes}分`);
  if (seconds > 0) parts.push(`${seconds}秒`);
  return parts.join('');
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
