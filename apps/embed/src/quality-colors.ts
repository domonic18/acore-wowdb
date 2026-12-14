/**
 * 品质色与 @acore-wowdb/shared 的 QUALITY_COLORS 保持一致。
 * embed 仅允许 type-only 引用 shared，故此处必须本地复制；一致性由 tests/quality-colors.test.ts 守卫。
 */
export const QUALITY_COLORS: Record<number, string> = {
  0: '#9d9d9d',
  1: '#ffffff',
  2: '#1eff00',
  3: '#0070dd',
  4: '#a335ee',
  5: '#ff8000',
  6: '#e6cc80',
  7: '#e6cc80',
};

export function qualityColor(quality: number): string {
  return QUALITY_COLORS[quality] ?? '#ffffff';
}
