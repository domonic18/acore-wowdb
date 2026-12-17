import { BarChart3, LogOut, RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import { ApiError } from '../../../lib/api';
import { useLocale, type MessageKey, type MessageParams } from '../../../lib/i18n';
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
  formatRoute,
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

/** 契约要求消费者容忍未知 kind：已知值取字典，其余统一显示「未知」 */
const KIND_LABEL_KEYS: Readonly<Record<string, MessageKey>> = {
  page: 'traffic.kind.page',
  api: 'traffic.kind.api',
  tooltip: 'traffic.kind.tooltip',
  embed: 'traffic.kind.embed',
  mcp: 'traffic.kind.mcp',
  static: 'traffic.kind.static',
  other: 'traffic.kind.other',
};

const ROUTE_TABLE_LIMIT = 20;

function kindLabel(t: (key: MessageKey, params?: MessageParams) => string, kind: string): string {
  return t(KIND_LABEL_KEYS[kind] ?? 'traffic.kind.unknown');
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
 * 后台统计页（隐藏路由，不进导航）：直接消费服务端的契约 v1 导出端点，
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

      {summary !== null && query.error === null && summary.totalPv === 0 && (
        <EmptyState title={t('traffic.empty.title')} description={t('traffic.empty.description')} />
      )}

      {summary !== null && query.error === null && summary.totalPv > 0 && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <StatCard label={t('traffic.summary.pv')} value={formatNumber(summary.totalPv)} />
            <StatCard label={t('traffic.summary.pvHuman')} value={formatNumber(summary.humanPv)} />
            <StatCard label={t('traffic.summary.pvBot')} value={formatNumber(summary.botPv)} />
            <StatCard
              label={t('traffic.summary.botShare')}
              value={`${(summary.botShare * 100).toFixed(1)}%`}
            />
            <StatCard label={t('traffic.summary.uv')} value={formatNumber(summary.humanUv)} />
          </div>

          <Section
            title={t('traffic.hourly.title')}
            action={
              <span className="flex items-center gap-3 text-[11px]">
                <span className="flex items-center gap-1">
                  <span aria-hidden="true" className="h-2 w-2 rounded-sm bg-gold" />
                  {t('traffic.hourly.human')}
                </span>
                <span className="flex items-center gap-1">
                  <span aria-hidden="true" className="h-2 w-2 rounded-sm bg-ink-muted/60" />
                  {t('traffic.hourly.bot')}
                </span>
                <span className="text-ink-muted">· {t('traffic.hourly.partial')}</span>
              </span>
            }
          >
            <TrafficHourlyBars points={summary.hourly} />
          </Section>

          <div className="grid gap-5 lg:grid-cols-2">
            <Section title={t('traffic.byKind.title')}>
              <DataTable
                columns={[
                  { label: t('traffic.col.kind') },
                  { label: t('traffic.col.pv'), align: 'right' },
                  { label: t('traffic.col.share'), align: 'right' },
                ]}
              >
                {summary.kinds.map((kind) => (
                  <tr key={kind.kind} className={TR_CLASS}>
                    <td className={TD_NAME_CLASS}>{kindLabel(t, kind.kind)}</td>
                    <td className={`${TD_CLASS} text-right tabular-nums`}>
                      {formatNumber(kind.pv)}
                    </td>
                    <td className={`${TD_CLASS} text-right tabular-nums`}>
                      {(kind.share * 100).toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </DataTable>
            </Section>

            <Section title={t('traffic.byStatus.title')}>
              <DataTable
                columns={[
                  { label: t('traffic.col.status') },
                  { label: t('traffic.col.pv'), align: 'right' },
                ]}
              >
                {summary.statuses.map((status) => (
                  <tr key={status.status} className={TR_CLASS}>
                    <td className={TD_NAME_CLASS}>{status.status}xx</td>
                    <td className={`${TD_CLASS} text-right tabular-nums`}>
                      {formatNumber(status.pv)}
                    </td>
                  </tr>
                ))}
              </DataTable>
            </Section>
          </div>

          {summary.routes.length > 0 && (
            <Section
              title={t('traffic.byRoute.title')}
              count={
                summary.routes.length > ROUTE_TABLE_LIMIT ? `top ${ROUTE_TABLE_LIMIT}` : undefined
              }
            >
              <DataTable
                columns={[
                  { label: t('traffic.col.kind') },
                  { label: t('traffic.col.route') },
                  { label: t('traffic.col.pv'), align: 'right' },
                ]}
              >
                {summary.routes.slice(0, ROUTE_TABLE_LIMIT).map((route) => (
                  <tr key={`${route.kind}|${route.route}`} className={TR_CLASS}>
                    <td className={TD_CLASS}>{kindLabel(t, route.kind)}</td>
                    <td className={TD_NAME_CLASS}>{formatRoute(route.route)}</td>
                    <td className={`${TD_CLASS} text-right tabular-nums`}>
                      {formatNumber(route.pv)}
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
                  { label: t('traffic.col.uvHuman'), align: 'right' },
                  { label: t('traffic.col.uvBot'), align: 'right' },
                ]}
              >
                {summary.days.map((day) => (
                  <tr key={day.day} className={TR_CLASS}>
                    <td className={TD_NAME_CLASS}>{day.day}</td>
                    <td className={`${TD_CLASS} text-right tabular-nums`}>
                      {formatNumber(day.human)}
                    </td>
                    <td className={`${TD_CLASS} text-right tabular-nums`}>
                      {formatNumber(day.bot)}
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
