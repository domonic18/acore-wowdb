import { ENTITY_TYPES, type EntityType, type SearchHit } from '@acore-wowdb/shared';
import { Link, useSearchParams } from 'react-router';

import { ItemLink } from '../../../components/tooltip/ItemLink';
import { NpcLink } from '../../../components/tooltip/NpcLink';
import { qualityColor } from '../../../lib/quality';
import { usePageTitle } from '../../../lib/use-page-title';
import { useSearch, useSearchOverview } from '../hooks';

const PAGE_SIZE = 20;

const ENTITY_TYPE_LABELS: Readonly<Record<string, string>> = {
  item: '物品',
  npc: 'NPC',
  quest: '任务',
  spell: '法术',
  object: '物体',
  achievement: '成就',
  zone: '区域',
  faction: '阵营',
  item_set: '套装',
  mount: '坐骑',
  title: '头衔',
  currency: '货币',
};

function parseType(raw: string | null): EntityType | undefined {
  return raw && (ENTITY_TYPES as readonly string[]).includes(raw) ? (raw as EntityType) : undefined;
}

function HitName({ hit }: { hit: SearchHit }) {
  if (hit.entityType === 'item') {
    return (
      <ItemLink
        id={hit.entityId}
        nameZh={hit.nameZh}
        quality={hit.quality}
        icon={hit.icon}
        showIcon
      />
    );
  }
  if (hit.entityType === 'npc') {
    return <NpcLink id={hit.entityId} nameZh={hit.nameZh} icon={hit.icon} showIcon />;
  }
  return <span style={{ color: qualityColor(hit.quality) }}>{hit.nameZh}</span>;
}

function HitTable({ hits, showType }: { hits: readonly SearchHit[]; showType: boolean }) {
  return (
    <div className="overflow-x-auto rounded border border-[#2a2d33] bg-[#12151a]">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-[#2a2d33] bg-[#161920] text-left text-xs text-[#a39f93]">
            <th className="px-3 py-2">名称</th>
            <th className="px-3 py-2">分类</th>
            {showType && <th className="px-3 py-2">类型</th>}
            <th className="px-3 py-2 text-right">装等</th>
            <th className="px-3 py-2 text-right">需求</th>
          </tr>
        </thead>
        <tbody>
          {hits.map((hit) => (
            <tr
              key={`${hit.entityType}:${hit.entityId}`}
              className="border-b border-[#1b1e23] last:border-b-0 hover:bg-[#181c23]"
            >
              <td className="px-3 py-2">
                <HitName hit={hit} />
              </td>
              <td className="px-3 py-2 text-[#a39f93]">{hit.subTextZh || '—'}</td>
              {showType && (
                <td className="px-3 py-2 text-xs text-[#7d7a70]">
                  {ENTITY_TYPE_LABELS[hit.entityType] ?? hit.entityType}
                </td>
              )}
              <td className="px-3 py-2 text-right font-mono text-[#ffd100]">
                {hit.itemLevel > 0 ? hit.itemLevel : '—'}
              </td>
              <td className="px-3 py-2 text-right font-mono text-[#a39f93]">
                {hit.reqLevel > 0 ? hit.reqLevel : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const TAB_CLASS = ({ selected }: { selected: boolean }) =>
  `whitespace-nowrap border-b-2 px-3 py-1.5 text-sm ${
    selected
      ? 'border-[#ffd100] font-medium text-[#ffd100]'
      : 'border-transparent text-[#a39f93] hover:text-[#ffd100]'
  }`;

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const keyword = params.get('q') ?? '';
  const trimmed = keyword.trim();
  const rawPage = params.get('page');
  const page = rawPage && /^[1-9]\d*$/.test(rawPage) ? Number(rawPage) : 1;
  const type = parseType(params.get('type'));

  const overview = useSearchOverview(trimmed);
  // 未选类型时只展示总览分组，分页列表请求按类型 tab 才发起
  const search = useSearch({ q: trimmed, type, page, pageSize: PAGE_SIZE }, type !== undefined);
  const groups = overview.data ?? [];
  const totalPages = search.data
    ? Math.max(1, Math.ceil(search.data.total / search.data.pageSize))
    : 1;
  usePageTitle(trimmed ? `${trimmed} - 搜索` : '全站搜索');

  function goToPage(nextPage: number) {
    const next = new URLSearchParams(params);
    if (nextPage <= 1) next.delete('page');
    else next.set('page', String(nextPage));
    setParams(next);
  }

  function typeUrl(nextType?: EntityType): string {
    const next = new URLSearchParams();
    next.set('q', keyword);
    if (nextType !== undefined) next.set('type', nextType);
    return `/search?${next.toString()}`;
  }

  const tabs = groups.map((group) => ({
    entityType: group.entityType,
    label: `${ENTITY_TYPE_LABELS[group.entityType] ?? group.entityType} ${group.total.toLocaleString('zh-CN')}`,
  }));

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-xl font-bold text-[#ffd100]">全站搜索</h1>
      </div>

      <input
        type="search"
        aria-label="搜索关键词"
        value={keyword}
        onChange={(event) => {
          const next = event.target.value;
          setParams(next ? { q: next } : {}, { replace: true });
        }}
        placeholder="输入物品 / NPC 中文名、英文名或 ID（如：影之哀伤、辛达苟斯、49623）"
        className="w-full max-w-md rounded border border-[#2a2d33] bg-[#12151a] px-3 py-2 text-sm outline-none focus:border-[#ffd100]"
      />

      {trimmed === '' && <p className="text-sm text-[#7d7a70]">请输入关键词开始搜索。</p>}

      {trimmed !== '' && (overview.isPending || (type !== undefined && search.isPending)) && (
        <p className="text-sm text-[#a39f93]">加载中…</p>
      )}

      {(overview.isError || search.isError) && (
        <p className="rounded border border-[#5a2424] bg-[#241212] p-3 text-sm text-[#ff8a8a]">
          搜索请求失败，请稍后重试。
        </p>
      )}

      {tabs.length > 0 && (
        <div
          role="tablist"
          aria-label="结果类型"
          className="flex flex-wrap gap-1 border-b border-[#2a2d33]"
        >
          <Link
            role="tab"
            aria-selected={type === undefined}
            to={typeUrl()}
            className={TAB_CLASS({ selected: type === undefined })}
          >
            全部
          </Link>
          {tabs.map((tab) => (
            <Link
              key={tab.entityType}
              role="tab"
              aria-selected={type === tab.entityType}
              to={typeUrl(tab.entityType)}
              className={TAB_CLASS({ selected: type === tab.entityType })}
            >
              {tab.label}
            </Link>
          ))}
        </div>
      )}

      {trimmed !== '' && overview.isSuccess && groups.length === 0 && (
        <p className="text-sm text-[#a39f93]">未找到匹配结果。</p>
      )}

      {type === undefined &&
        groups.map((group) => (
          <section key={group.entityType} className="space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-base font-semibold text-[#e6e1d3]">
                {ENTITY_TYPE_LABELS[group.entityType] ?? group.entityType}
                <span className="ml-2 text-xs font-normal text-[#a39f93]">
                  共 {group.total.toLocaleString('zh-CN')} 条
                </span>
              </h2>
              {group.total > group.items.length && (
                <Link
                  to={typeUrl(group.entityType)}
                  className="text-xs text-[#a39f93] hover:text-[#ffd100]"
                >
                  更多结果 »
                </Link>
              )}
            </div>
            <HitTable hits={group.items} showType={false} />
          </section>
        ))}

      {type !== undefined && search.data && search.data.items.length === 0 && (
        <p className="text-sm text-[#a39f93]">未找到匹配结果。</p>
      )}

      {type !== undefined && search.data && search.data.items.length > 0 && (
        <>
          <p className="text-xs text-[#a39f93]">
            共命中 {search.data.total.toLocaleString('zh-CN')} 条（第 {search.data.page} /{' '}
            {totalPages} 页）
          </p>
          <HitTable hits={search.data.items} showType={false} />

          {search.data.total > PAGE_SIZE && (
            <div className="flex items-center justify-between text-sm">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => goToPage(page - 1)}
                className="cursor-pointer rounded border border-[#2a2d33] bg-[#12151a] px-3 py-1.5 hover:border-[#ffd100] disabled:opacity-40"
              >
                上一页
              </button>
              <span className="text-xs text-[#a39f93]">
                第 {search.data.page} / {totalPages} 页
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => goToPage(page + 1)}
                className="cursor-pointer rounded border border-[#2a2d33] bg-[#12151a] px-3 py-1.5 hover:border-[#ffd100] disabled:opacity-40"
              >
                下一页
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
