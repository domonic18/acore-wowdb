import {
  CU_FLAGS,
  formatDuration,
  formatMoney,
  formatPercent,
  getCreatureRankNameZh,
  getNpcFlagLabelsZh,
  getUnitClassNameZh,
  type NpcDrop,
  type NpcSpawn,
} from '@acore-wowdb/shared';
import { useState } from 'react';
import { Link, useParams } from 'react-router';

import { EntityLinks } from '../../../components/EntityLinks';
import { ItemIcon } from '../../../components/ItemIcon';
import { ItemLink } from '../../../components/tooltip/ItemLink';
import { NpcLink } from '../../../components/tooltip/NpcLink';
import { useTooltip } from '../../../components/tooltip/hooks';
import { TooltipCard } from '../../../components/tooltip/TooltipCard';
import { ApiError } from '../../../lib/api';
import { rankColor } from '../../../lib/quality';
import { usePageTitle } from '../../../lib/use-page-title';
import { useNpcDetail, useNpcDrops, useNpcSpawns } from '../hooks';

const SUB_PAGE_SIZE = 20;

function formatCoordinate(value: number): string {
  return value.toFixed(1);
}

function Pager({
  page,
  totalPages,
  onChange,
}: {
  readonly page: number;
  readonly totalPages: number;
  readonly onChange: (next: number) => void;
}) {
  return (
    <div className="mt-3 flex items-center justify-between text-xs">
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => onChange(Math.max(1, page - 1))}
        className="cursor-pointer rounded border border-[#2a2d33] px-2.5 py-1 hover:border-[#ffd100] disabled:opacity-40"
      >
        上一页
      </button>
      <span className="text-[#a39f93]">
        第 {page} / {totalPages} 页
      </span>
      <button
        type="button"
        disabled={page >= totalPages}
        onClick={() => onChange(Math.min(totalPages, page + 1))}
        className="cursor-pointer rounded border border-[#2a2d33] px-2.5 py-1 hover:border-[#ffd100] disabled:opacity-40"
      >
        下一页
      </button>
    </div>
  );
}

function DropsTable({ drops }: { readonly drops: readonly NpcDrop[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-[#2a2d33] text-left text-xs text-[#a39f93]">
            <th className="py-2 pr-3">物品</th>
            <th className="py-2 pr-3 text-right">等级</th>
            <th className="py-2 pr-3 text-right">掉率</th>
            <th className="py-2 pr-3 text-right">数量</th>
            <th className="py-2 text-right">拾取模式</th>
          </tr>
        </thead>
        <tbody>
          {drops.map((drop) => (
            <tr key={drop.itemId} className="border-b border-[#1b1e23] last:border-b-0">
              <td className="py-2 pr-3">
                <ItemLink
                  id={drop.itemId}
                  nameZh={drop.nameZh}
                  quality={drop.quality}
                  icon={drop.icon}
                  showIcon
                />
                {drop.isQuestRequired && (
                  <span className="ml-2 rounded border border-[#4a4d55] bg-[#1e2127] px-1.5 py-0.5 text-[11px] text-[#a39f93]">
                    任务物品
                  </span>
                )}
              </td>
              <td className="py-2 pr-3 text-right font-mono text-[#ffd100]">{drop.itemLevel}</td>
              <td className="py-2 pr-3 text-right font-mono text-[#ffd100]">
                {formatPercent(drop.dropChance)}
              </td>
              <td className="py-2 pr-3 text-right font-mono text-[#a39f93]">
                {drop.minCount === drop.maxCount
                  ? drop.minCount
                  : `${drop.minCount} - ${drop.maxCount}`}
              </td>
              <td className="py-2 text-right font-mono text-[#a39f93]">
                {drop.lootMode > 1 ? drop.lootMode : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SpawnsTable({ spawns }: { readonly spawns: readonly NpcSpawn[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-[#2a2d33] text-left text-xs text-[#a39f93]">
            <th className="py-2 pr-3">地图</th>
            <th className="py-2 pr-3">区域</th>
            <th className="py-2 pr-3">世界坐标</th>
            <th className="py-2 pr-3">重生时间</th>
            <th className="py-2 text-right">相位掩码</th>
          </tr>
        </thead>
        <tbody>
          {spawns.map((spawn) => (
            <tr key={spawn.id} className="border-b border-[#1b1e23] last:border-b-0">
              <td className="py-2 pr-3 font-mono text-[#e6e1d3]">#{spawn.mapId}</td>
              <td className="py-2 pr-3 font-mono text-[#a39f93]">
                {spawn.zoneId !== null ? `#${spawn.zoneId}` : '—'}
              </td>
              <td className="py-2 pr-3 font-mono text-[#a39f93]">
                {formatCoordinate(spawn.worldX)}, {formatCoordinate(spawn.worldY)},{' '}
                {formatCoordinate(spawn.worldZ)}
              </td>
              <td className="py-2 pr-3 text-[#a39f93]">
                {spawn.respawnSec !== null ? formatDuration(spawn.respawnSec * 1000) : '—'}
              </td>
              <td className="py-2 text-right font-mono text-[#a39f93]">{spawn.phaseMask}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function NpcDetailPage() {
  const { id: rawId } = useParams();
  const id = rawId && /^[1-9]\d*$/.test(rawId) ? Number(rawId) : 0;
  const [dropPage, setDropPage] = useState(1);
  const [spawnPage, setSpawnPage] = useState(1);

  const { data: npc, isPending, isError, error } = useNpcDetail(id);
  const { data: tooltip } = useTooltip('npc', id, id > 0);
  const { data: drops, isPending: dropsPending } = useNpcDrops(id, dropPage, SUB_PAGE_SIZE);
  const { data: spawns, isPending: spawnsPending } = useNpcSpawns(id, spawnPage, SUB_PAGE_SIZE);
  usePageTitle(npc ? `${npc.nameZh} - NPC` : 'NPC');

  if (id <= 0) {
    return (
      <section className="space-y-3">
        <p className="text-sm text-[#ff8a8a]">无效的 NPC ID。</p>
        <Link to="/npcs" className="text-sm text-[#ffd100] hover:underline">
          ← 返回 NPC 列表
        </Link>
      </section>
    );
  }

  if (isPending) {
    return <p className="py-6 text-sm text-[#a39f93]">正在加载 NPC 详情…</p>;
  }

  if (isError || !npc) {
    const isNotFound = error instanceof ApiError && error.status === 404;
    return (
      <section className="space-y-3">
        <p className="text-sm text-[#ff8a8a]">
          {isNotFound ? `未找到 NPC #${id}。` : '加载 NPC 详情失败，请稍后重试。'}
        </p>
        <Link to="/npcs" className="text-sm text-[#ffd100] hover:underline">
          ← 返回 NPC 列表
        </Link>
      </section>
    );
  }

  const color = rankColor(npc.rankType);
  const rankName = getCreatureRankNameZh(npc.rankType);
  const flagLabels = getNpcFlagLabelsZh(npc.npcFlags);
  const isUnavailable = (npc.cuFlags & CU_FLAGS.UNAVAILABLE) !== 0;
  const isExcluded = (npc.cuFlags & CU_FLAGS.EXCLUDE_FOR_LISTVIEW) !== 0;
  const { detail } = npc;

  const facts: readonly (readonly [string, string])[] = [
    ['NPC ID', `#${npc.id}`],
    [
      '等级',
      npc.minLevel === npc.maxLevel ? String(npc.maxLevel) : `${npc.minLevel} - ${npc.maxLevel}`,
    ],
    ['精英类型', rankName || '—'],
    ['类型', npc.typeNameZh || '—'],
    ...(npc.familyNameZh ? ([['家族', npc.familyNameZh]] as const) : []),
    ...(npc.factionId > 0 ? ([['阵营 ID', `#${npc.factionId}`]] as const) : []),
    ...(npc.zoneId !== null ? ([['区域 ID', `#${npc.zoneId}`]] as const) : []),
    ...(npc.displayId !== null ? ([['显示模型', `#${npc.displayId}`]] as const) : []),
    ...(detail.unitClass > 0
      ? ([['单位职业', getUnitClassNameZh(detail.unitClass) || `#${detail.unitClass}`]] as const)
      : []),
    ...(flagLabels.length > 0 ? ([['职能', flagLabels.join('、')]] as const) : []),
  ];

  const attributes: readonly (readonly [string, string])[] = [
    ['生命倍数', String(detail.healthModifier)],
    ...(detail.manaModifier > 0 ? ([['法力倍数', String(detail.manaModifier)]] as const) : []),
    ['护甲倍数', String(detail.armorModifier)],
    ['伤害倍数', String(detail.damageModifier)],
    ...(detail.baseAttackTime > 0
      ? ([['攻击间隔', `${(detail.baseAttackTime / 1000).toFixed(2)} 秒`]] as const)
      : []),
    ...(detail.rangeAttackTime > 0
      ? ([['远程攻击间隔', `${(detail.rangeAttackTime / 1000).toFixed(2)} 秒`]] as const)
      : []),
    ['行走速度', String(detail.speedWalk)],
    ['奔跑速度', String(detail.speedRun)],
    ...(detail.maxGold > 0
      ? ([['金钱掉落', `${formatMoney(detail.minGold)} - ${formatMoney(detail.maxGold)}`]] as const)
      : []),
  ];

  const hasVariants = npc.baseCreatureId !== null || npc.difficultyIds.length > 0;
  const dropTotalPages = drops ? Math.max(1, Math.ceil(drops.total / drops.pageSize)) : 1;
  const spawnTotalPages = spawns ? Math.max(1, Math.ceil(spawns.total / spawns.pageSize)) : 1;

  return (
    <section className="space-y-6">
      <div className="text-xs text-[#a39f93]">
        <Link to="/npcs" className="hover:text-[#ffd100]">
          NPC 数据库
        </Link>
        <span className="mx-2">/</span>
        <span>#{npc.id}</span>
      </div>

      <header className="flex flex-wrap items-start gap-4">
        <ItemIcon icon={npc.icon} name={npc.nameZh} color={color} size="lg" />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold leading-tight" style={{ color }}>
              {npc.nameZh}
            </h1>
            {npc.isBoss && (
              <span className="rounded border border-[#664d1f] bg-[#2a2110] px-2 py-0.5 text-xs text-[#ffd100]">
                首领
              </span>
            )}
            {isUnavailable && (
              <span className="rounded border border-[#4a4d55] bg-[#1e2127] px-2 py-0.5 text-xs text-[#a39f93]">
                无刷新点 / 无掉落
              </span>
            )}
            {isExcluded && (
              <span className="rounded border border-[#4a4d55] bg-[#1e2127] px-2 py-0.5 text-xs text-[#a39f93]">
                占位或内部项
              </span>
            )}
          </div>
          {npc.subNameZh && <p className="text-sm text-[#ffd100]">&lt;{npc.subNameZh}&gt;</p>}
          {npc.nameEn && <p className="text-sm text-[#a39f93]">{npc.nameEn}</p>}
        </div>
        <EntityLinks
          type="npc"
          id={npc.id}
          nameZh={npc.nameZh}
          nameEn={npc.nameEn}
          className="ml-auto self-start"
        />
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(280px,340px)_1fr]">
        <div>
          <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#a39f93]">
            游戏内浮窗预览
          </h2>
          {tooltip ? (
            <TooltipCard payload={tooltip} />
          ) : (
            <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4 text-xs text-[#7d7a70]">
              加载浮窗信息中…
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
            <h2 className="mb-3 text-sm font-bold text-[#ffd100]">基础信息</h2>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
              {facts.map(([label, value]) => (
                <div key={label} className="flex flex-col">
                  <dt className="text-xs text-[#7d7a70]">{label}</dt>
                  <dd className="text-[#e6e1d3]">{value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
            <h2 className="mb-3 text-sm font-bold text-[#ffd100]">战斗数值</h2>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
              {attributes.map(([label, value]) => (
                <div key={label} className="flex flex-col">
                  <dt className="text-xs text-[#7d7a70]">{label}</dt>
                  <dd className="font-mono text-[#e6e1d3]">{value}</dd>
                </div>
              ))}
            </dl>
          </div>

          {hasVariants && (
            <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
              <h2 className="mb-3 text-sm font-bold text-[#ffd100]">难度变体</h2>
              <p className="mb-2 text-xs text-[#7d7a70]">
                掉落按各难度 entry 独立记录，不跨变体合并。
              </p>
              <div className="flex flex-wrap gap-3">
                {npc.baseCreatureId !== null && (
                  <NpcLink id={npc.baseCreatureId} nameZh={`基础形态 #${npc.baseCreatureId}`} />
                )}
                {npc.difficultyIds.map((variantId) => (
                  <NpcLink key={variantId} id={variantId} nameZh={`难度变体 #${variantId}`} />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-bold text-[#ffd100]">掉落</h2>
          {drops && <span className="text-xs text-[#a39f93]">共 {drops.total} 条掉落记录</span>}
        </div>
        {dropsPending && <p className="text-sm text-[#a39f93]">正在加载掉落…</p>}
        {drops && drops.items.length === 0 && (
          <p className="text-sm text-[#7d7a70]">暂无掉落记录。</p>
        )}
        {drops && drops.items.length > 0 && (
          <>
            <DropsTable drops={drops.items} />
            {drops.total > SUB_PAGE_SIZE && (
              <Pager page={drops.page} totalPages={dropTotalPages} onChange={setDropPage} />
            )}
          </>
        )}
      </div>

      <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-bold text-[#ffd100]">刷新点</h2>
          {spawns && <span className="text-xs text-[#a39f93]">共 {spawns.total} 个刷新点</span>}
        </div>
        {spawnsPending && <p className="text-sm text-[#a39f93]">正在加载刷新点…</p>}
        {spawns && spawns.items.length === 0 && (
          <p className="text-sm text-[#7d7a70]">
            暂无刷新点（地图名称与坐标投影将在后续迭代接入）。
          </p>
        )}
        {spawns && spawns.items.length > 0 && (
          <>
            <SpawnsTable spawns={spawns.items} />
            {spawns.total > SUB_PAGE_SIZE && (
              <Pager page={spawns.page} totalPages={spawnTotalPages} onChange={setSpawnPage} />
            )}
          </>
        )}
      </div>
    </section>
  );
}
