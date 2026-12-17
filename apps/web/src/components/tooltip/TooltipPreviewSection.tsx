import type { TooltipPayload } from '@acore-wowdb/shared';

import { cn } from '../../lib/cn';
import { type MessageKey, useLocale } from '../../lib/i18n';
import { SECTION_CLASS } from '../ui/Detail';
import { SectionTitle } from '../ui/Section';
import { TooltipCard } from './TooltipCard';

interface TooltipPreviewSectionProps {
  readonly titleKey: MessageKey;
  readonly loadingKey: MessageKey;
  readonly tooltip: TooltipPayload | undefined;
}

/**
 * 详情页「游戏内浮窗预览」区：与右侧 FactGrid 共用 SECTION_CLASS 外框与同款标题，
 * 并以 h-full 填满 grid 行高，使左右两栏的上下边缘对齐。
 */
export function TooltipPreviewSection({
  titleKey,
  loadingKey,
  tooltip,
}: TooltipPreviewSectionProps) {
  const { t } = useLocale();
  return (
    <section className={cn(SECTION_CLASS, 'h-full')}>
      <SectionTitle title={t(titleKey)} />
      {tooltip ? (
        <TooltipCard payload={tooltip} layout="block" />
      ) : (
        <p className="text-xs text-ink-muted">{t(loadingKey)}</p>
      )}
    </section>
  );
}
