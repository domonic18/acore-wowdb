import type { ReactNode } from 'react';
import { Link } from 'react-router';

import { type DictEntityType } from '../../../components/DictLink';
import { EntityLinks } from '../../../components/EntityLinks';
import { ItemIcon } from '../../../components/ItemIcon';
import { ApiError } from '../../../lib/api';
import { type MessageKey, useEntityName, useLocale } from '../../../lib/i18n';

export type Fact = readonly [labelKey: MessageKey, value: ReactNode];

/** 过滤掉条件不成立的事实行（页面用 `cond ? [key, value] : null` 表达） */
export function factsOf(entries: readonly (Fact | null)[]): Fact[] {
  return entries.filter((entry): entry is Fact => entry !== null);
}

const SECTION_CLASS = 'rounded border border-[#2a2d33] bg-[#12151a] p-4';
const SUBHEAD_CLASS = 'mb-1.5 text-xs font-bold tracking-wider text-[#a39f93] uppercase';
export { SECTION_CLASS, SUBHEAD_CLASS };

export function FactGrid({
  title,
  facts,
}: {
  readonly title: string;
  readonly facts: readonly Fact[];
}) {
  const { t } = useLocale();
  if (facts.length === 0) return null;
  return (
    <div className={SECTION_CLASS}>
      <h2 className="mb-3 text-sm font-bold text-[#ffd100]">{title}</h2>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
        {facts.map(([labelKey, value]) => (
          <div key={labelKey} className="flex flex-col">
            <dt className="text-xs text-[#7d7a70]">{t(labelKey)}</dt>
            <dd className="text-[#e6e1d3]">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function DetailSection({
  title,
  children,
}: {
  readonly title: string;
  readonly children: ReactNode;
}) {
  return (
    <section className={SECTION_CLASS}>
      <h2 className="mb-3 text-sm font-bold text-[#ffd100]">{title}</h2>
      {children}
    </section>
  );
}

export function SubHead({ children }: { readonly children: ReactNode }) {
  return <h3 className={SUBHEAD_CLASS}>{children}</h3>;
}

/** 「—」占位：字典页大量可选字段为空时的统一兜底 */
export function Dash() {
  return <span className="text-[#7d7a70]">—</span>;
}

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
      <div className="text-xs text-[#a39f93]">
        <Link to={listTo} className="hover:text-[#ffd100]">
          {listLabel}
        </Link>
        <span className="mx-2">/</span>
        <span>#{id}</span>
      </div>

      <header className="flex flex-wrap items-start gap-4">
        {icon !== '' && <ItemIcon icon={icon} name={name.primary} color="#ffd100" size="lg" />}
        <div className="min-w-0 flex-1 space-y-1">
          <h1 className="text-2xl font-bold leading-tight text-[#ffd100]">{name.primary}</h1>
          {name.secondary !== '' && <p className="text-sm text-[#a39f93]">{name.secondary}</p>}
        </div>
        <EntityLinks
          type={linkType}
          id={id}
          nameZh={nameZh}
          nameEn={nameEn}
          className="ml-auto self-start"
        />
      </header>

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
  return (
    <section className="space-y-3">
      <p className="text-sm text-[#ff8a8a]">
        {id <= 0
          ? t('dicts.detail.invalidId')
          : isNotFound
            ? t(notFoundKey, { id })
            : t('dicts.detail.loadFailed')}
      </p>
      <Link to={listTo} className="text-sm text-[#ffd100] hover:underline">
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
    return <p className="py-6 text-sm text-[#a39f93]">{t('dicts.detail.loading')}</p>;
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
