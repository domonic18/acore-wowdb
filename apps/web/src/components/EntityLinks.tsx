import { qualityColor } from '../lib/quality';
import { useState } from 'react';

export type EntityLinkType = 'item' | 'npc';

export interface EntityLinksProps {
  readonly type: EntityLinkType;
  readonly id: number;
  readonly nameZh: string;
  readonly nameEn?: string;
  readonly quality?: number;
  readonly className?: string;
}

export interface EntityCode {
  readonly label: string;
  readonly value: string;
}

interface EntityRef {
  readonly type: EntityLinkType;
  readonly id: number;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly quality: number;
}

const DETAIL_PATHS: Readonly<Record<EntityLinkType, string>> = {
  item: '/item',
  npc: '/npc',
};

/** NPC 链接无品质色，按客户端默认的黄色名字（|cffffd100）生成 */
const NPC_LINK_COLOR = 'ffd100';

function inGameCode(type: EntityLinkType, ref: EntityRef, name: string): string {
  const color = type === 'item' ? qualityColor(ref.quality).slice(1) : NPC_LINK_COLOR;
  const body = type === 'item' ? `item:${ref.id}::::::::` : `npc:${ref.id}`;
  return `|cff${color}|H${body}|h[${name}]|h|r`;
}

/** 页面 URL / BBCode / 游戏内链接代码（英文代码仅在有英文名时附上） */
export function buildEntityCodes(ref: EntityRef, origin: string): EntityCode[] {
  const pageUrl = `${origin}${DETAIL_PATHS[ref.type]}/${ref.id}`;
  const codes: EntityCode[] = [
    { label: '页面 URL', value: pageUrl },
    { label: 'BBCode', value: `[url=${pageUrl}]${ref.nameZh}[/url]` },
    { label: '游戏内代码', value: inGameCode(ref.type, ref, ref.nameZh) },
  ];
  if (ref.nameEn) {
    codes.push({ label: '游戏内代码（英文）', value: inGameCode(ref.type, ref, ref.nameEn) });
  }
  return codes;
}

const BUTTON_CLASS =
  'cursor-pointer rounded border border-[#2a2d33] px-2.5 py-1 text-xs text-[#e6e1d3] hover:border-[#ffd100] hover:text-[#ffd100] disabled:opacity-40';

export function EntityLinks({
  type,
  id,
  nameZh,
  nameEn = '',
  quality = 1,
  className = '',
}: EntityLinksProps) {
  const [open, setOpen] = useState(false);
  const [copiedLabel, setCopiedLabel] = useState<string | null>(null);
  const [copyFailed, setCopyFailed] = useState(false);

  const ref: EntityRef = { type, id, nameZh, nameEn, quality };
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
      setCopiedLabel(code.label);
    } catch {
      setCopyFailed(true);
    }
  };

  const close = () => {
    setOpen(false);
    setCopiedLabel(null);
    setCopyFailed(false);
  };

  const titleId = `entity-links-title-${type}-${id}`;

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      <a
        href={`https://www.wowhead.com/wotlk/${DETAIL_PATHS[type].slice(1)}=${id}`}
        target="_blank"
        rel="noopener noreferrer"
        className={BUTTON_CLASS}
      >
        Wowhead
      </a>
      <button type="button" onClick={() => setOpen(true)} className={BUTTON_CLASS}>
        链接
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) close();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              close();
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="w-full max-w-lg rounded border border-[#3a3d45] bg-[#12151a] p-4 shadow-xl"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 id={titleId} className="text-sm font-bold text-[#ffd100]">
                链接与代码
              </h2>
              <button
                type="button"
                aria-label="关闭"
                onClick={close}
                className="cursor-pointer px-2 text-sm text-[#a39f93] hover:text-[#ffd100]"
              >
                ✕
              </button>
            </div>
            <dl className="space-y-3">
              {codes.map((code, idx) => (
                <div key={code.label}>
                  <dt className="text-xs text-[#7d7a70]">{code.label}</dt>
                  <dd className="mt-1 flex gap-2">
                    <input
                      readOnly
                      autoFocus={idx === 0}
                      value={code.value}
                      aria-label={code.label}
                      onFocus={(e) => e.currentTarget.select()}
                      className="min-w-0 flex-1 rounded border border-[#2a2d33] bg-[#0b0d10] px-2 py-1 font-mono text-xs text-[#e6e1d3]"
                    />
                    <button
                      type="button"
                      onClick={() => void copy(code)}
                      className={`${BUTTON_CLASS} shrink-0 ${
                        copiedLabel === code.label ? 'border-[#2a6b1f] text-[#1eff00]' : ''
                      }`}
                    >
                      {copyFailed ? '复制失败' : copiedLabel === code.label ? '已复制' : '复制'}
                    </button>
                  </dd>
                </div>
              ))}
            </dl>
            {copyFailed && (
              <p className="mt-3 text-xs text-[#ff8a8a]">
                当前环境不允许访问剪贴板，请手动选中复制。
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
