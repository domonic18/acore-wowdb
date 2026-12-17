import {
  formatMoney,
  getBondingName,
  getItemClassName,
  getItemSubText,
  getInventoryTypeName,
  getQualityName,
  getStatTypeName,
  type ItemDetail,
  type Locale,
} from '@acore-wowdb/shared';

import { LIST_SEPARATOR, type MessageKey, type MessageParams } from '../../lib/i18n';

export type CompareTranslator = (key: MessageKey, params?: MessageParams) => string;

export type CompareDeltaTone = 'positive' | 'negative';

export interface CompareRow {
  readonly key: string;
  readonly label: string;
  readonly kind: 'text' | 'number';
  readonly cells: readonly string[];
  /** 与基准列（第 0 列）的差值；第 0 列、无差值或不可比时为 null */
  readonly deltas: readonly (string | null)[];
  readonly deltaTones: readonly (CompareDeltaTone | null)[];
  /** 文本行：非基准列与基准列文案不同（数字行恒 false，差异看 deltas） */
  readonly differs: readonly boolean[];
}

export interface CompareSection {
  readonly key: string;
  readonly title: string;
  readonly rows: readonly CompareRow[];
}

const RESIST_KEYS = ['holy', 'fire', 'frost', 'nature', 'shadow', 'arcane'] as const;

const RESIST_LABEL_KEYS: Readonly<Record<(typeof RESIST_KEYS)[number], MessageKey>> = {
  holy: 'compare.resist.holy',
  fire: 'compare.resist.fire',
  frost: 'compare.resist.frost',
  nature: 'compare.resist.nature',
  shadow: 'compare.resist.shadow',
  arcane: 'compare.resist.arcane',
};

const SOCKET_COLOR_KEYS: readonly (readonly [number, MessageKey])[] = [
  [1, 'compare.socketColor.meta'],
  [2, 'compare.socketColor.red'],
  [4, 'compare.socketColor.yellow'],
  [8, 'compare.socketColor.blue'],
];

function formatNumber(value: number, signed: boolean, decimals: number | undefined): string {
  if (value === 0) return '—';
  if (decimals !== undefined) {
    return signed && value > 0 ? `+${value.toFixed(decimals)}` : value.toFixed(decimals);
  }
  if (!signed) return String(value);
  return value > 0 ? `+${value}` : String(value);
}

function formatDelta(diff: number, decimals: number | undefined): string {
  const magnitude = decimals !== undefined ? diff.toFixed(decimals) : String(diff);
  return diff > 0 ? `+${magnitude}` : magnitude;
}

function numericRow(
  key: string,
  label: string,
  values: readonly (number | null)[],
  options: { readonly signed?: boolean; readonly decimals?: number } = {},
): CompareRow {
  const signed = Boolean(options.signed);
  const baseline = values[0] ?? null;
  const cells = values.map((value) =>
    value === null ? '—' : formatNumber(value, signed, options.decimals),
  );
  const deltas: (string | null)[] = [];
  const deltaTones: (CompareDeltaTone | null)[] = [];
  values.forEach((value, index) => {
    if (index === 0 || value === null || baseline === null) {
      deltas.push(null);
      deltaTones.push(null);
      return;
    }
    const diff = value - baseline;
    if (Math.abs(diff) < 1e-9) {
      deltas.push(null);
      deltaTones.push(null);
      return;
    }
    deltas.push(formatDelta(diff, options.decimals));
    deltaTones.push(diff > 0 ? 'positive' : 'negative');
  });
  return {
    key,
    label,
    kind: 'number',
    cells,
    deltas,
    deltaTones,
    differs: values.map(() => false),
  };
}

function textRow(key: string, label: string, rawCells: readonly string[]): CompareRow {
  const cells = rawCells.map((cell) => (cell === '' ? '—' : cell));
  const baseline = cells[0] ?? '—';
  return {
    key,
    label,
    kind: 'text',
    cells,
    deltas: cells.map(() => null),
    deltaTones: cells.map(() => null),
    differs: cells.map((cell, index) => index > 0 && cell !== baseline),
  };
}

function socketColorLabel(color: number, t: CompareTranslator): string {
  const parts = SOCKET_COLOR_KEYS.filter(([bit]) => (color & bit) !== 0).map(([, key]) => t(key));
  return parts.length > 0 ? parts.join(' / ') : t('compare.socketColor.any');
}

/** 每件装备按 ItemModType 汇总 statList（同一类型可能出现两行，需合并后再对比） */
function aggregateStats(item: ItemDetail): Map<number, number> {
  const map = new Map<number, number>();
  for (const stat of item.detail.statList) {
    map.set(stat.type, (map.get(stat.type) ?? 0) + stat.value);
  }
  return map;
}

function buildBasicRows(
  items: readonly ItemDetail[],
  locale: Locale,
  t: CompareTranslator,
): CompareRow[] {
  const rows: CompareRow[] = [
    numericRow(
      'ilvl',
      t('compare.row.ilvl'),
      items.map((item) => item.itemLevel),
    ),
    numericRow(
      'reqLevel',
      t('compare.row.reqLevel'),
      items.map((item) => item.requiredLevel),
    ),
    textRow(
      'quality',
      t('compare.row.quality'),
      items.map((item) => getQualityName(item.quality, locale)),
    ),
    textRow(
      'slot',
      t('compare.row.slot'),
      items.map((item) => getInventoryTypeName(item.inventoryType, locale)),
    ),
    textRow(
      'type',
      t('compare.row.type'),
      items.map(
        (item) =>
          getItemSubText(item.itemClass, item.itemSubclass, item.inventoryType, locale) ||
          getItemClassName(item.itemClass, locale),
      ),
    ),
    textRow(
      'bonding',
      t('compare.row.bonding'),
      items.map((item) => getBondingName(item.bonding, locale)),
    ),
  ];

  if (items.some((item) => item.armor > 0)) {
    rows.push(
      numericRow(
        'armor',
        t('compare.row.armor'),
        items.map((item) => item.armor),
      ),
    );
  }
  if (items.some((item) => item.detail.weapon !== null || item.dps !== null || item.delay > 0)) {
    rows.push(
      textRow(
        'damage',
        t('compare.row.damage'),
        items.map((item) => {
          const damages = item.detail.weapon?.damages ?? [];
          return damages
            .map((damage) => `${damage.min}-${damage.max}`)
            .join(LIST_SEPARATOR[locale]);
        }),
      ),
    );
    rows.push(
      textRow(
        'speed',
        t('compare.row.speed'),
        items.map((item) =>
          item.delay > 0 ? t('common.seconds', { sec: (item.delay / 1000).toFixed(2) }) : '',
        ),
      ),
    );
    rows.push(
      numericRow(
        'dps',
        t('compare.row.dps'),
        items.map((item) => item.dps),
        { decimals: 2 },
      ),
    );
  }
  if (items.some((item) => item.detail.maxDurability > 0)) {
    rows.push(
      numericRow(
        'durability',
        t('compare.row.durability'),
        items.map((item) => item.detail.maxDurability),
      ),
    );
  }
  if (items.some((item) => item.detail.sellPrice > 0)) {
    rows.push(
      textRow(
        'sellPrice',
        t('compare.row.sellPrice'),
        items.map((item) =>
          item.detail.sellPrice > 0 ? formatMoney(item.detail.sellPrice, locale) : '',
        ),
      ),
    );
  }
  return rows;
}

function buildStatRows(
  items: readonly ItemDetail[],
  locale: Locale,
  t: CompareTranslator,
): CompareRow[] {
  const perItem = items.map(aggregateStats);
  const types = [...new Set(perItem.flatMap((map) => [...map.keys()]))].sort((a, b) => a - b);
  return types.map((type) =>
    numericRow(
      `stat-${type}`,
      getStatTypeName(type, locale) || t('items.detail.statUnknown', { id: type }),
      perItem.map((map) => map.get(type) ?? 0),
      { signed: true },
    ),
  );
}

function buildResistRows(items: readonly ItemDetail[], t: CompareTranslator): CompareRow[] {
  const keys = RESIST_KEYS.filter((key) =>
    items.some((item) => (item.detail.resistances?.[key] ?? 0) !== 0),
  );
  return keys.map((key) =>
    numericRow(
      `resist-${key}`,
      t(RESIST_LABEL_KEYS[key]),
      items.map((item) => item.detail.resistances?.[key] ?? 0),
    ),
  );
}

function buildSocketRows(
  items: readonly ItemDetail[],
  locale: Locale,
  t: CompareTranslator,
): CompareRow[] {
  const hasSockets = items.some((item) => item.detail.sockets.length > 0);
  const hasBonus = items.some((item) => item.detail.socketBonusSpellId > 0);
  if (!hasSockets && !hasBonus) return [];
  const rows: CompareRow[] = [];
  if (hasSockets) {
    rows.push(
      textRow(
        'sockets',
        t('compare.row.sockets'),
        items.map((item) =>
          item.detail.sockets
            .map((socket) => socketColorLabel(socket.color, t))
            .join(LIST_SEPARATOR[locale]),
        ),
      ),
    );
  }
  if (hasBonus) {
    rows.push(
      textRow(
        'socketBonus',
        t('compare.row.socketBonus'),
        items.map((item) => {
          const id = item.detail.socketBonusSpellId;
          return id > 0 ? t('compare.socketBonusRef', { id }) : '';
        }),
      ),
    );
  }
  return rows;
}

/** 生成对比表全部分组：基础信息 / 属性 / 抗性 / 宝石插槽（无数据的可选行自动省略） */
export function buildCompareSections(
  items: readonly ItemDetail[],
  locale: Locale,
  t: CompareTranslator,
): CompareSection[] {
  if (items.length === 0) return [];
  const sections: CompareSection[] = [
    {
      key: 'basic',
      title: t('compare.section.basic'),
      rows: buildBasicRows(items, locale, t),
    },
  ];
  const statRows = buildStatRows(items, locale, t);
  if (statRows.length > 0) {
    sections.push({ key: 'stats', title: t('compare.section.stats'), rows: statRows });
  }
  const resistRows = buildResistRows(items, t);
  if (resistRows.length > 0) {
    sections.push({ key: 'resist', title: t('compare.section.resist'), rows: resistRows });
  }
  const socketRows = buildSocketRows(items, locale, t);
  if (socketRows.length > 0) {
    sections.push({ key: 'sockets', title: t('compare.section.sockets'), rows: socketRows });
  }
  return sections;
}
