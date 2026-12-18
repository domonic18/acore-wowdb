import { ArrowLeft, AlertTriangle, SearchX } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';

import { type DictEntityType } from '../../../components/DictLink';
import { EntityLinks } from '../../../components/EntityLinks';
import { ItemIcon } from '../../../components/ItemIcon';
import { SkeletonDetail } from '../../../components/ui/Skeleton';
import { PageHeader } from '../../../components/ui/PageHeader';
import { ApiError } from '../../../lib/api';
import { type MessageKey, useEntityName, useLocale } from '../../../lib/i18n';
import { GOLD_HEX } from '../../../lib/quality';

import {
  Dash,
  DetailSection,
  FactGrid,
  SubHead,
  factsOf,
  type Fact,
  SECTION_CLASS,
  SUBHEAD_CLASS,
} from '../../../components/ui/Detail';

export { Dash, DetailSection, FactGrid, SubHead, factsOf, SECTION_CLASS, SUBHEAD_CLASS };
export type { Fact };

export interface DictDetailFrameProps {
  readonly listTo: string;
  readonly listLabel: string;
  readonly id: number;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly linkType: DictEntityType;
  /** 字典实体图标（成就 / 专业 / 货币 / 事件有，套装 / 阵营 / 头衔没有） */
  readonly icon?: string;
  readonly facts: readonly Fact[];
  readonly children: ReactNode;
}

/** 字典详情页骨架：面包屑 + 标题（可选图标）+ 外链小件 + 基础信息；加载 / 错误态由页面先行处理 */
export function DictDetailFrame({
  listTo,
  listLabel,
  id,
  nameZh,
  nameEn,
  linkType,
  icon = '',
  facts,
  children,
}: DictDetailFrameProps) {
  const { t } = useLocale();
  const name = useEntityName(nameZh, nameEn);

  return (
    <section className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: listLabel, to: listTo }, { label: `#${id}` }]}
        icon={
          icon !== '' ? (
            <ItemIcon icon={icon} name={name.primary} color={GOLD_HEX} size="lg" />
          ) : undefined
        }
        title={name.primary}
        subtitle={name.secondary}
        actions={<EntityLinks type={linkType} id={id} nameZh={nameZh} nameEn={nameEn} />}
      />

      <div className="space-y-4">
        <FactGrid title={t('dicts.detail.basicInfo')} facts={facts} />
        {children}
      </div>
    </section>
  );
}

/** 详情页通用的无效 ID / 未找到 / 加载失败三种出口 */
export function DictDetailStatus({
  listTo,
  backLabelKey,
  notFoundKey,
  id,
  isNotFound,
}: {
  readonly listTo: string;
  readonly backLabelKey: MessageKey;
  readonly notFoundKey: MessageKey;
  readonly id: number;
  readonly isNotFound: boolean;
}) {
  const { t } = useLocale();
  const invalid = id <= 0;
  return (
    <section className="flex flex-col items-center gap-4 rounded-panel border border-edge bg-panel px-6 py-14 text-center shadow-panel">
      <span
        aria-hidden="true"
        className="flex h-12 w-12 items-center justify-center rounded-full border border-danger-edge bg-danger-bg text-danger"
      >
        {invalid || isNotFound ? <SearchX size={22} /> : <AlertTriangle size={22} />}
      </span>
      <p className="text-sm text-danger">
        {invalid
          ? t('dicts.detail.invalidId')
          : isNotFound
            ? t(notFoundKey, { id })
            : t('dicts.detail.loadFailed')}
      </p>
      <Link
        to={listTo}
        className="inline-flex items-center gap-1.5 rounded-md border border-gold/50 bg-gold/10 px-3 py-1.5 text-sm text-gold transition-colors duration-150 hover:border-gold hover:bg-gold/20"
      >
        <ArrowLeft size={14} aria-hidden="true" />
        {t(backLabelKey)}
      </Link>
    </section>
  );
}

/** 详情页三态（无效 ID / 加载中 / 失败或未找到）；返回 null 表示可渲染正文 */
export function useDictDetailGate({
  listTo,
  backLabelKey,
  notFoundKey,
  id,
  isPending,
  isError,
  error,
}: {
  readonly listTo: string;
  readonly backLabelKey: MessageKey;
  readonly notFoundKey: MessageKey;
  readonly id: number;
  readonly isPending: boolean;
  readonly isError: boolean;
  readonly error: unknown;
}): ReactNode | null {
  const { t } = useLocale();
  // 禁用的查询（id 无效）isPending 恒为 true，必须先判 id
  if (id <= 0) {
    return (
      <DictDetailStatus
        listTo={listTo}
        backLabelKey={backLabelKey}
        notFoundKey={notFoundKey}
        id={id}
        isNotFound={false}
      />
    );
  }
  if (isPending) {
    return (
      <div className="space-y-4">
        <span className="sr-only">{t('dicts.detail.loading')}</span>
        <SkeletonDetail />
      </div>
    );
  }
  if (isError) {
    return (
      <DictDetailStatus
        listTo={listTo}
        backLabelKey={backLabelKey}
        notFoundKey={notFoundKey}
        id={id}
        isNotFound={error instanceof ApiError && error.status === 404}
      />
    );
  }
  return null;
}

export function detailIdParam(rawId: string | undefined): number {
  return rawId && /^[1-9]\d*$/.test(rawId) ? Number(rawId) : 0;
}
