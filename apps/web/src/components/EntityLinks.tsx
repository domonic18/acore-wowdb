import { Check, Copy, ExternalLink, Link2 } from 'lucide-react';
import { useState } from 'react';

import { qualityColor } from '../lib/quality';

import type { MessageKey } from '../lib/i18n';
import { useLocale } from '../lib/i18n';
import { cn } from '../lib/cn';
import { DICT_DETAIL_PATHS, type DictEntityType } from './DictLink';
import { Button, buttonClass } from './ui/Button';
import { Dialog } from './ui/Dialog';

export type EntityLinkType =
  'item' | 'npc' | 'object' | 'zone' | 'quest' | 'spell' | DictEntityType;

export interface EntityLinksProps {
  readonly type: EntityLinkType;
  readonly id: number;
  readonly nameZh: string;
  readonly nameEn?: string;
  readonly quality?: number;
  /** 任务等级：任务的游戏内链接 `|Hquest:{id}:{level}|h` 需要带上 */
  readonly level?: number;
  readonly className?: string;
}

/** 标签只带字典键，显示文案由调用方按当前语言翻译 */
export interface EntityCode {
  readonly labelKey: MessageKey;
  readonly value: string;
}

interface EntityRef {
  readonly type: EntityLinkType;
  readonly id: number;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly quality: number;
  /** 仅任务链接需要（`|Hquest:{id}:{level}|h`），其余类型可省略 */
  readonly level?: number;
}

const DETAIL_PATHS: Readonly<Record<EntityLinkType, string>> = {
  item: '/item',
  npc: '/npc',
  object: '/object',
  zone: '/zone',
  quest: '/quest',
  spell: '/spell',
  ...DICT_DETAIL_PATHS,
};

/** Wowhead 的查询参数名（套装是 itemset=，与站内路径 /item-set 不同） */
const WOWHEAD_KEYS: Readonly<Record<EntityLinkType, string>> = {
  item: 'item',
  npc: 'npc',
  object: 'object',
  zone: 'zone',
  quest: 'quest',
  spell: 'spell',
  item_set: 'itemset',
  achievement: 'achievement',
  faction: 'faction',
  skill: 'skill',
  event: 'event',
  title: 'title',
  currency: 'currency',
};

/** NPC / 任务 / 法术链接无品质色，按客户端默认的黄色名字（|cffffd100）生成 */
const YELLOW_LINK_COLOR = 'ffd100';

/** 可生成游戏内超链接代码的类型；物体 / 区域 / 字典实体的 |H 链接依赖刷新点 GUID 或玩家 GUID，不生成 */
const IN_GAME_CODE_TYPES: Readonly<Record<EntityLinkType, boolean>> = {
  item: true,
  npc: true,
  object: false,
  zone: false,
  quest: true,
  spell: true,
  item_set: false,
  achievement: false,
  faction: false,
  skill: false,
  event: false,
  title: false,
  currency: false,
};

function inGameCode(type: EntityLinkType, ref: EntityRef, name: string): string {
  const color = type === 'item' ? qualityColor(ref.quality).slice(1) : YELLOW_LINK_COLOR;
  let body: string;
  if (type === 'item') body = `item:${ref.id}::::::::`;
  else if (type === 'quest') body = `quest:${ref.id}:${ref.level ?? 0}`;
  else if (type === 'spell') body = `spell:${ref.id}`;
  else body = `npc:${ref.id}`;
  return `|cff${color}|H${body}|h[${name}]|h|r`;
}

/** 页面 URL / BBCode / 游戏内链接代码（英文代码仅在有英文名时附上） */
export function buildEntityCodes(ref: EntityRef, origin: string): EntityCode[] {
  const pageUrl = `${origin}${DETAIL_PATHS[ref.type]}/${ref.id}`;
  const codes: EntityCode[] = [
    { labelKey: 'links.pageUrl', value: pageUrl },
    { labelKey: 'links.bbcode', value: `[url=${pageUrl}]${ref.nameZh}[/url]` },
  ];
  if (IN_GAME_CODE_TYPES[ref.type]) {
    codes.push({ labelKey: 'links.inGameCode', value: inGameCode(ref.type, ref, ref.nameZh) });
    if (ref.nameEn) {
      codes.push({ labelKey: 'links.inGameCodeEn', value: inGameCode(ref.type, ref, ref.nameEn) });
    }
  }
  return codes;
}

export function EntityLinks({
  type,
  id,
  nameZh,
  nameEn = '',
  quality = 1,
  level = 0,
  className = '',
}: EntityLinksProps) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<MessageKey | null>(null);
  const [copyFailed, setCopyFailed] = useState(false);

  const ref: EntityRef = { type, id, nameZh, nameEn, quality, level };
  const codes = open ? buildEntityCodes(ref, window.location.origin) : [];

  const copy = async (code: EntityCode) => {
    setCopyFailed(false);
    // 非安全上下文（http://IP 访问）下 clipboard 不存在，退化为让用户手动选中
    if (!navigator.clipboard) {
      setCopyFailed(true);
      return;
    }
    try {
      await navigator.clipboard.writeText(code.value);
      setCopiedKey(code.labelKey);
    } catch {
      setCopyFailed(true);
    }
  };

  const close = () => {
    setOpen(false);
    setCopiedKey(null);
    setCopyFailed(false);
  };

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      <a
        href={`https://www.wowhead.com/wotlk/${WOWHEAD_KEYS[type]}=${id}`}
        target="_blank"
        rel="noopener noreferrer"
        className={buttonClass('secondary', 'sm')}
      >
        Wowhead
        <ExternalLink size={12} aria-hidden="true" />
      </a>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <Link2 size={12} aria-hidden="true" />
        {t('links.button')}
      </Button>

      <Dialog
        open={open}
        onClose={close}
        title={t('links.dialogTitle')}
        closeLabel={t('common.close')}
      >
        <dl className="space-y-3">
          {codes.map((code, idx) => {
            const label = t(code.labelKey);
            const copied = copiedKey === code.labelKey;
            return (
              <div key={code.labelKey}>
                <dt className="text-xs font-medium text-ink-soft">{label}</dt>
                <dd className="mt-1 flex gap-2">
                  <input
                    readOnly
                    autoFocus={idx === 0}
                    value={code.value}
                    aria-label={label}
                    onFocus={(e) => e.currentTarget.select()}
                    className="min-w-0 flex-1 rounded-md border border-edge bg-canvas px-2.5 py-1.5 font-mono text-xs text-ink outline-none transition-colors duration-150 focus:border-gold"
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void copy(code)}
                    className={cn(
                      'shrink-0',
                      copied &&
                        'border-success/40 text-success hover:border-success hover:text-success',
                    )}
                  >
                    {copyFailed ? (
                      t('common.copyFailed')
                    ) : copied ? (
                      <>
                        <Check size={12} aria-hidden="true" />
                        {t('common.copied')}
                      </>
                    ) : (
                      <>
                        <Copy size={12} aria-hidden="true" />
                        {t('common.copy')}
                      </>
                    )}
                  </Button>
                </dd>
              </div>
            );
          })}
        </dl>
        {copyFailed && (
          <p className="mt-3 rounded-md border border-danger-edge bg-danger-bg px-3 py-2 text-xs text-danger">
            {t('links.clipboardDenied')}
          </p>
        )}
      </Dialog>
    </div>
  );
}
