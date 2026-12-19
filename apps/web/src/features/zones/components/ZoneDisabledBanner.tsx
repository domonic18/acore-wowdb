import type { ZoneDisabled, ZoneSummary } from '@acore-wowdb/shared';
import { Ban } from 'lucide-react';

import { Badge } from '../../../components/ui/Badge';
import { type MessageKey, type MessageParams, useLocale } from '../../../lib/i18n';

/** disables.flags 的难度位（从 1 起）→ 文案；战场 / 竞技场无难度概念，按全部处理 */
const DIFFICULTY_LABELS: Readonly<
  Record<'dungeon' | 'raid', Readonly<Record<number, MessageKey>>>
> = {
  dungeon: {
    1: 'zones.detail.difficulty.dungeon.1',
    2: 'zones.detail.difficulty.dungeon.2',
  },
  raid: {
    1: 'zones.detail.difficulty.raid.1',
    2: 'zones.detail.difficulty.raid.2',
    3: 'zones.detail.difficulty.raid.3',
    4: 'zones.detail.difficulty.raid.4',
  },
};

export function formatDisabledModes(
  zoneType: ZoneSummary['zoneType'],
  disabled: ZoneDisabled,
  t: (key: MessageKey, params?: MessageParams) => string,
): string {
  const labels = DIFFICULTY_LABELS[zoneType === 'raid' ? 'raid' : 'dungeon'];
  const keys = disabled.modes
    .map((mode) => labels[mode])
    .filter((key): key is MessageKey => key !== undefined);
  if (keys.length === 0 || keys.length >= Object.keys(labels).length) {
    return t('zones.detail.disabledAllModes');
  }
  return keys.map((key) => t(key)).join(' / ');
}

/**
 * 运营禁用横幅：核心 disables 表 / 封禁模块命中时说明来源、生效难度与备注；
 * 只标注不隐藏（列表仍列出并打「未开放」），直达链接的用户据此判断不要前往。
 */
export function ZoneDisabledBanner({
  zoneType,
  disabled,
}: {
  readonly zoneType: ZoneSummary['zoneType'];
  readonly disabled: ZoneDisabled;
}) {
  const { t } = useLocale();
  // 只有 disables 来源才有难度位；仅封禁模块命中时按整体封锁展示
  const modesText = disabled.sources.includes('disables')
    ? formatDisabledModes(zoneType, disabled, t)
    : '';
  return (
    <aside
      role="note"
      className="flex items-start gap-3 rounded-panel border border-danger-edge bg-danger-bg/60 px-4 py-3"
    >
      <Ban aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-danger" />
      <div className="min-w-0 space-y-1 text-sm">
        <p className="flex flex-wrap items-center gap-2 font-medium text-danger">
          {t('zones.detail.disabledTitle')}
          <Badge tone="danger">{t('zones.disabledBadge')}</Badge>
        </p>
        <p className="text-ink-soft">{t('zones.detail.disabledLead')}</p>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
          <span>
            {disabled.sources
              .map((source) => t(`zones.detail.disabledSource.${source}`))
              .join(' + ')}
          </span>
          {modesText !== '' && <span>{t('zones.detail.disabledModes', { modes: modesText })}</span>}
        </p>
        {disabled.comment !== '' && (
          <p className="text-xs text-ink-muted">
            {t('zones.detail.disabledComment', { comment: disabled.comment })}
          </p>
        )}
      </div>
    </aside>
  );
}
