import type { TooltipLine } from '@acore-wowdb/shared';

import { cn } from '../../lib/cn';

/** 3.3.5a 客户端金币配色：金 #ffd100 / 银 #c8c8c8 / 铜 #e26a3a（描边取同色系暗部） */
const COIN_STYLES = [
  { fill: '#ffd100', stroke: '#8a6a00' },
  { fill: '#c8c8c8', stroke: '#6f6f6f' },
  { fill: '#e26a3a', stroke: '#8a3a14' },
] as const;

function coinTiers(copper: number): { amount: number; style: (typeof COIN_STYLES)[number] }[] {
  return [
    { amount: Math.floor(copper / 10000), style: COIN_STYLES[0] },
    { amount: Math.floor((copper % 10000) / 100), style: COIN_STYLES[1] },
    { amount: copper % 100, style: COIN_STYLES[2] },
  ];
}

export interface MoneyCoinsProps {
  readonly copper: number;
  /** 完整纯文本（如「卖价：50金47银62铜」），供读屏与无样式环境 */
  readonly text: string;
  readonly className?: string;
}

/** 卖价金币：数字在前 + 14px 圆形币，只出非零档（与 Wowhead 一致，0 不出行由服务端保证） */
export function MoneyCoins({ copper, text, className }: MoneyCoinsProps) {
  const tiers = coinTiers(copper);
  return (
    <>
      <span aria-hidden="true" className={cn('inline-flex items-center gap-1.5', className)}>
        {tiers.map(({ amount, style }, index) =>
          amount > 0 ? (
            <span key={index} className="inline-flex items-center gap-0.5">
              <span>{amount}</span>
              <svg
                width="14"
                height="14"
                viewBox="0 0 14 14"
                className="inline-block shrink-0 translate-y-[1px]"
              >
                <circle
                  cx="7"
                  cy="7"
                  r="6"
                  fill={style.fill}
                  stroke={style.stroke}
                  strokeWidth="1"
                />
                <ellipse cx="5" cy="4.5" rx="2.2" ry="1.3" fill="rgba(255,255,255,0.45)" />
              </svg>
            </span>
          ) : null,
        )}
      </span>
      <span className="sr-only">{text}</span>
    </>
  );
}

/** 金钱行契约：`text = '<label>：<formatMoney(copper)>'`，渲染方取「：」前的 label 后接币图 */
export function moneyLineLabel(line: TooltipLine): string | null {
  const separator = line.text.indexOf('：');
  return separator > 0 ? line.text.slice(0, separator) : null;
}
