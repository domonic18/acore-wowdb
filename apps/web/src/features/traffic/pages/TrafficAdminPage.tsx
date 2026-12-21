import { ENTITY_TYPES, type EntityType } from '@acore-wowdb/shared';
import { BarChart3, LogOut, RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import { ApiError } from '../../../lib/api';
import {
  ENTITY_TYPE_LABEL_KEYS,
  useLocale,
  type MessageKey,
  type MessageParams,
} from '../../../lib/i18n';
import { usePageTitle } from '../../../lib/use-page-title';
import { Button } from '../../../components/ui/Button';
import { Chip } from '../../../components/ui/Chip';
import { DataTable, TD_CLASS, TD_NAME_CLASS, TR_CLASS } from '../../../components/ui/Table';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorState } from '../../../components/ui/ErrorState';
import { PageHeader } from '../../../components/ui/PageHeader';
import { Section } from '../../../components/ui/Section';
import { SkeletonRows } from '../../../components/ui/Skeleton';
import { useTrafficExport } from '../hooks';
import {
  buildRange,
  summarizeTraffic,
  TRAFFIC_RANGE_OPTIONS,
  type TrafficRangeHours,
} from '../model';
import { clearTrafficToken, readTrafficToken, writeTrafficToken } from '../token';
import { TrafficHourlyBars } from '../components/TrafficHourlyBars';
import { TrafficTokenGate } from '../components/TrafficTokenGate';

const RANGE_LABEL_KEYS: Readonly<
  Record<TrafficRangeHours, 'traffic.range.24h' | 'traffic.range.3d' | 'traffic.range.7d'>
> = {
  24: 'traffic.range.24h',
  72: 'traffic.range.3d',
  168: 'traffic.range.7d',
};

/** 非实体页面功能（实体类型功能由 shared 的 ENTITY_TYPES → i18n 实体名映射） */
const SPECIAL_FEATURE_LABEL_KEYS: Readonly<Record<string, MessageKey>> = {
  search: 'traffic.feature.search',
  compare: 'traffic.feature.compare',
  home: 'traffic.feature.home',
  other: 'traffic.feature.other',
};

const OTHER_TERM_SENTINEL = '__other__';
const TABLE_ROW_LIMIT = 20;

function featureLabel(
  t: (key: MessageKey, params?: MessageParams) => string,
  feature: string,
): string {
  const special = SPECIAL_FEATURE_LABEL_KEYS[feature];
  if (special !== undefined) return t(special);
  if ((ENTITY_TYPES as readonly string[]).includes(feature)) {
    return t(ENTITY_TYPE_LABEL_KEYS[feature as EntityType]);
  }
  return t('traffic.feature.unknown');
}

function StatCard({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <div className="rounded-panel border border-edge bg-panel px-4 py-3 shadow-panel">
      <p className="text-xs text-ink-muted">{label}</p>
      <p className="font-display text-2xl font-bold text-ink">{value}</p>
    </div>
  );
}

/**
 * 后台业务统计页（隐藏路由，不进导航）：消费服务端的契约 v1 导出端点里的 business 段，
 * 令牌由运营者手动输入、只住 sessionStorage；404 表示服务端未配置令牌（功能关闭）。
 */
export function TrafficAdminPage() {
  const { t, locale } = useLocale();
  usePageTitle(t('traffic.title'));
  const [token, setToken] = useState(readTrafficToken);
  const [hours, setHours] = useState<TrafficRangeHours>(24);
  const [anchor, setAnchor] = useState(() => Date.now());

  const range = useMemo(() => buildRange(hours, new Date(anchor)), [hours, anchor]);
  const query = useTrafficExport(token, range);
  // 401 直接从查询结果派生，令牌只清 sessionStorage；重新提交会换掉 queryKey 自然复位
  const invalid = query.error instanceof ApiError && query.error.status === 401;

  useEffect(() => {
    if (invalid) {
      clearTrafficToken();
    }
  }, [invalid]);

  if (token === '' || invalid) {
    return (
      <section className="space-y-5">
        <PageHeader
          icon={
            <span
              aria-hidden="true"
              className="flex h-12 w-12 items-center justify-center rounded-md border border-gold/40 bg-panel text-gold"
            >
              <BarChart3 size={22} />
            </span>
          }
          title={t('traffic.title')}
          subtitle={t('traffic.subtitle')}
        />
        <TrafficTokenGate
          invalid={invalid}
          onSubmit={(next) => {
            writeTrafficToken(next);
            setToken(next);
          }}
        />
      </section>
    );
  }

  const summary = query.data === undefined ? null : summarizeTraffic(query.data);
  const formatNumber = (value: number) => value.toLocaleString(locale);
  const hasData =
    summary !== null && (summary.totalPv > 0 || summary.searchCount > 0 || summary.days.length > 0);
  const featureTotal = summary === null ? 0 : summary.features.reduce((sum, f) => sum + f.pv, 0);

  return (
    <section className="space-y-5">
      <PageHeader
        icon={
          <span
            aria-hidden="true"
            className="flex h-12 w-12 items-center justify-center rounded-md border border-gold/40 bg-panel text-gold"
          >
            <BarChart3 size={22} />
          </span>
        }
        title={t('traffic.title')}
        subtitle={t('traffic.subtitle')}
        meta={
          query.data !== undefined ? (
            <>
              <span className="text-xs text-ink-muted">
                {t('traffic.generatedAt', {
                  time: new Date(query.data.generatedAt).toLocaleString(locale),
                })}
              </span>
              <span className="text-xs text-ink-muted">
                {t('traffic.rangeLabel', {
                  from: new Date(query.data.range.from).toLocaleString(locale),
                  to: new Date(query.data.range.to).toLocaleString(locale),
                })}
              </span>
            </>
          ) : undefined
        }
        actions={
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setAnchor(Date.now())}
              disabled={query.isFetching}
            >
              <RefreshCw
                size={12}
                aria-hidden="true"
                className={query.isFetching ? 'animate-spin' : undefined}
              />
              {t('traffic.refresh')}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                clearTrafficToken();
                setToken('');
              }}
            >
              <LogOut size={12} aria-hidden="true" />
              {t('traffic.tokenClear')}
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap gap-2" role="group" aria-label={t('traffic.range.pick')}>
        {TRAFFIC_RANGE_OPTIONS.map((option) => (
          <Chip key={option} active={hours === option} onClick={() => setHours(option)}>
            {t(RANGE_LABEL_KEYS[option])}
          </Chip>
        ))}
      </div>

      {query.isPending && <SkeletonRows rows={6} />}

      {query.error instanceof ApiError && query.error.status === 404 && (
        <ErrorState
          message={t('traffic.disabled.title')}
          description={t('traffic.disabled.description')}
        />
      )}
      {query.error !== null &&
        !(query.error instanceof ApiError && query.error.status === 404) &&
        !(query.error instanceof ApiError && query.error.status === 401) && (
          <ErrorState
            message={t('traffic.loadFailed')}
            onRetry={() => void query.refetch()}
            retryLabel={t('common.retry')}
          />
        )}

      {summary !== null && query.error === null && !hasData && (
        <EmptyState title={t('traffic.empty.title')} description={t('traffic.empty.description')} />
      )}

      {summary !== null && query.error === null && hasData && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <StatCard label={t('traffic.summary.pv')} value={formatNumber(summary.totalPv)} />
            <StatCard label={t('traffic.summary.uv')} value={formatNumber(summary.totalUv)} />
            <StatCard
              label={t('traffic.summary.search')}
              value={formatNumber(summary.searchCount)}
            />
            <StatCard
              label={t('traffic.summary.emptySearch')}
              value={formatNumber(summary.emptySearchCount)}
            />
            <StatCard
              label={t('traffic.summary.latestDay')}
              value={
                summary.latestDay === null
                  ? '—'
                  : `${formatNumber(summary.latestDay.pv)} / ${formatNumber(summary.latestDay.uv)}`
              }
            />
          </div>

          <Section
            title={t('traffic.hourly.title')}
            action={
              <span className="text-[11px] text-ink-muted">· {t('traffic.hourly.partial')}</span>
            }
          >
            <TrafficHourlyBars points={summary.hourly} />
          </Section>

          <div className="grid gap-5 lg:grid-cols-2">
            <Section
              title={t('traffic.pages.title')}
              count={summary.pages.length > TABLE_ROW_LIMIT ? `top ${TABLE_ROW_LIMIT}` : undefined}
            >
              <DataTable
                columns={[
                  { label: t('traffic.col.page') },
                  { label: t('traffic.col.pv'), align: 'right' },
                  { label: t('traffic.col.share'), align: 'right' },
                ]}
              >
                {summary.pages.slice(0, TABLE_ROW_LIMIT).map((page) => (
                  <tr key={page.page} className={TR_CLASS}>
                    <td className={TD_NAME_CLASS}>{page.page}</td>
                    <td className={`${TD_CLASS} text-right tabular-nums`}>
                      {formatNumber(page.pv)}
                    </td>
                    <td className={`${TD_CLASS} text-right tabular-nums`}>
                      {summary.totalPv === 0
                        ? '0.0%'
                        : `${((page.pv / summary.totalPv) * 100).toFixed(1)}%`}
                    </td>
                  </tr>
                ))}
              </DataTable>
            </Section>

            <Section
              title={t('traffic.features.title')}
              count={
                summary.features.length > TABLE_ROW_LIMIT ? `top ${TABLE_ROW_LIMIT}` : undefined
              }
            >
              <DataTable
                columns={[
                  { label: t('traffic.col.feature') },
                  { label: t('traffic.col.count'), align: 'right' },
                  { label: t('traffic.col.share'), align: 'right' },
                ]}
              >
                {summary.features.slice(0, TABLE_ROW_LIMIT).map((feature) => (
                  <tr key={feature.feature} className={TR_CLASS}>
                    <td className={TD_NAME_CLASS}>{featureLabel(t, feature.feature)}</td>
                    <td className={`${TD_CLASS} text-right tabular-nums`}>
                      {formatNumber(feature.pv)}
                    </td>
                    <td className={`${TD_CLASS} text-right tabular-nums`}>
                      {featureTotal === 0
                        ? '0.0%'
                        : `${((feature.pv / featureTotal) * 100).toFixed(1)}%`}
                    </td>
                  </tr>
                ))}
              </DataTable>
            </Section>
          </div>

          {summary.terms.length > 0 && (
            <Section
              title={t('traffic.terms.title')}
              count={summary.terms.length > TABLE_ROW_LIMIT ? `top ${TABLE_ROW_LIMIT}` : undefined}
            >
              <DataTable
                columns={[
                  { label: t('traffic.col.term') },
                  { label: t('traffic.col.count'), align: 'right' },
                  { label: t('traffic.col.emptyCount'), align: 'right' },
                ]}
              >
                {summary.terms.slice(0, TABLE_ROW_LIMIT).map((term) => (
                  <tr key={term.term} className={TR_CLASS}>
                    <td className={TD_NAME_CLASS}>
                      {term.term === OTHER_TERM_SENTINEL ? t('traffic.term.other') : term.term}
                    </td>
                    <td className={`${TD_CLASS} text-right tabular-nums`}>
                      {formatNumber(term.pv)}
                    </td>
                    <td className={`${TD_CLASS} text-right tabular-nums`}>
                      {formatNumber(term.emptyPv)}
                    </td>
                  </tr>
                ))}
              </DataTable>
            </Section>
          )}

          {summary.days.length > 0 && (
            <Section title={t('traffic.days.title')}>
              <DataTable
                columns={[
                  { label: t('traffic.col.day') },
                  { label: t('traffic.col.pv'), align: 'right' },
                  { label: t('traffic.col.uv'), align: 'right' },
                ]}
              >
                {summary.days.map((day) => (
                  <tr key={day.day} className={TR_CLASS}>
                    <td className={TD_NAME_CLASS}>{day.day}</td>
                    <td className={`${TD_CLASS} text-right tabular-nums`}>
                      {formatNumber(day.pv)}
                    </td>
                    <td className={`${TD_CLASS} text-right tabular-nums`}>
                      {formatNumber(day.uv)}
                    </td>
                  </tr>
                ))}
              </DataTable>
            </Section>
          )}
        </>
      )}
    </section>
  );
}
