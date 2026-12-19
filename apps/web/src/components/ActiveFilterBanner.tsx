import { X } from 'lucide-react';

interface ActiveFilterBannerProps {
  readonly text: string;
  readonly onClear: () => void;
  readonly clearLabel: string;
}

/** 由菜单 / 其它页面带入、筛选栏没有对应控件的 URL 筛选提示条（如任务区域、法术技能线） */
export function ActiveFilterBanner({ text, onClear, clearLabel }: ActiveFilterBannerProps) {
  return (
    <div className="flex items-center gap-2 rounded-panel border border-gold/30 bg-gold/5 px-3 py-2 text-xs text-ink-soft">
      <span>{text}</span>
      <button
        type="button"
        aria-label={clearLabel}
        onClick={onClear}
        className="inline-flex cursor-pointer items-center rounded border border-edge px-1.5 py-0.5 text-ink-soft transition-colors hover:border-gold hover:text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
      >
        <X size={12} aria-hidden="true" />
      </button>
    </div>
  );
}
