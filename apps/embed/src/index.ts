import type { TooltipBatchSummary } from '@acore-wowdb/shared';

import { createBatcher } from './batcher.js';
import { createClient } from './client.js';
import { qualityColor } from './quality-colors.js';
import { createRenderer } from './renderer.js';
import { deriveBaseUrl, markLink, observeMutations, scanLinks } from './scanner.js';
import type { EmbedOptions, LinkRef } from './types.js';

declare const __EMBED_VERSION__: string;

const VERSION = __EMBED_VERSION__;
const HOVER_DELAY_MS = 120;

declare global {
  interface Window {
    wowdbTooltips?: Partial<EmbedOptions>;
    $WowdbPower?: { version: string; refreshLinks(): void };
  }
}

export interface EmbedApi {
  refreshLinks(): void;
  destroy(): void;
}

function readOptions(): EmbedOptions {
  const raw: Partial<EmbedOptions> = window.wowdbTooltips ?? {};
  return {
    baseUrl: typeof raw.baseUrl === 'string' ? raw.baseUrl : undefined,
    iconBaseUrl: typeof raw.iconBaseUrl === 'string' ? raw.iconBaseUrl : undefined,
    colorLinks: raw.colorLinks === true,
    iconizeLinks: raw.iconizeLinks === true,
    renameLinks: raw.renameLinks === true,
  };
}

function iconUrlOf(icon: string, iconBaseUrl: string | undefined): string | undefined {
  if (!iconBaseUrl || !icon) return undefined;
  return `${iconBaseUrl.replace(/\/+$/, '')}/${encodeURIComponent(icon)}.webp`;
}

function enhance(
  anchor: HTMLAnchorElement,
  summary: TooltipBatchSummary,
  options: EmbedOptions,
  doc: Document,
): void {
  if (options.colorLinks && anchor.getAttribute('data-wowdb-colored') !== '1') {
    anchor.style.color = qualityColor(summary.quality);
    anchor.setAttribute('data-wowdb-colored', '1');
  }

  // 链接图标化只认宿主显式配置的 iconBaseUrl，与浮窗头部图标（载荷 iconUrl）是两套来源
  const linkIconUrl =
    options.iconizeLinks && anchor.getAttribute('data-wowdb-iconized') !== '1'
      ? iconUrlOf(summary.icon, options.iconBaseUrl)
      : undefined;
  if (linkIconUrl) {
    const icon = doc.createElement('img');
    icon.src = linkIconUrl;
    icon.width = 16;
    icon.height = 16;
    icon.alt = '';
    icon.style.cssText = 'vertical-align:middle;margin-right:3px;border:1px solid #111;';
    anchor.prepend(icon);
    anchor.setAttribute('data-wowdb-iconized', '1');
  }

  if (options.renameLinks && summary.nameZh && anchor.getAttribute('data-wowdb-renamed') !== '1') {
    const texts = [...anchor.childNodes].filter((node): node is Text => node.nodeType === 3);
    const first = texts[0];
    if (first) {
      first.nodeValue = summary.nameZh;
      for (const extra of texts.slice(1)) extra.remove();
    } else {
      anchor.append(doc.createTextNode(summary.nameZh));
    }
    anchor.setAttribute('data-wowdb-renamed', '1');
  }
}

function findAnchor(target: EventTarget | null): HTMLAnchorElement | null {
  if (!target || typeof (target as Element).closest !== 'function') return null;
  return (target as Element).closest<HTMLAnchorElement>('a[data-wowdb-key]');
}

export function bootstrap(
  options: EmbedOptions,
  scriptSrc: string | null,
  doc: Document = document,
  fetchImpl: typeof fetch = fetch,
): EmbedApi {
  const baseUrl = (options.baseUrl ?? deriveBaseUrl(scriptSrc)).replace(/\/+$/, '');
  const client = createClient(baseUrl, fetchImpl);
  const renderer = createRenderer(doc);

  const batcher = createBatcher(async (keys) => {
    const summaries = await client.summarize(keys);
    const byKey = new Map(summaries.map((summary) => [summary.key, summary]));
    for (const anchor of doc.querySelectorAll<HTMLAnchorElement>('a[data-wowdb-key]')) {
      const summary = byKey.get(anchor.getAttribute('data-wowdb-key') ?? '');
      if (summary) enhance(anchor, summary, options, doc);
    }
  });

  function refreshLinks(): void {
    const refs: LinkRef[] = scanLinks(doc.body, baseUrl);
    for (const ref of refs) {
      markLink(ref);
      if (ref.anchor.getAttribute('data-wowdb-enhanced') === '1') continue;
      ref.anchor.setAttribute('data-wowdb-enhanced', '1');
      if (options.colorLinks || options.iconizeLinks || options.renameLinks) {
        batcher.add(ref.key);
      }
    }
  }

  let hoverTimer: ReturnType<typeof setTimeout> | undefined;

  function clearHover(): void {
    if (hoverTimer !== undefined) {
      clearTimeout(hoverTimer);
      hoverTimer = undefined;
    }
  }

  async function show(anchor: HTMLAnchorElement): Promise<void> {
    const key = anchor.getAttribute('data-wowdb-key') ?? '';
    const separator = key.indexOf(':');
    if (separator < 0) return;

    const type = key.slice(0, separator);
    const id = Number(key.slice(separator + 1));
    const payload = await client.get(type, id, anchor.getAttribute('data-wowdb-query') ?? '');
    if (payload) {
      // 头部图标优先服务端下发的绝对地址（已由 client 校验），旧服务端兼容回退宿主 iconBaseUrl
      const iconUrl = payload.iconUrl ?? iconUrlOf(payload.icon, options.iconBaseUrl);
      renderer.show(payload, anchor, iconUrl);
    }
  }

  const onPointerOver = (event: PointerEvent): void => {
    const anchor = findAnchor(event.target);
    if (!anchor) {
      clearHover();
      renderer.hide();
      return;
    }
    clearHover();
    hoverTimer = setTimeout(() => {
      hoverTimer = undefined;
      void show(anchor);
    }, HOVER_DELAY_MS);
  };

  const onPointerOut = (event: PointerEvent): void => {
    const anchor = findAnchor(event.target);
    if (!anchor || findAnchor(event.relatedTarget) === anchor) return;
    clearHover();
    renderer.hide();
  };

  doc.addEventListener('pointerover', onPointerOver);
  doc.addEventListener('pointerout', onPointerOut);

  const disconnect = observeMutations(doc.body, refreshLinks);
  refreshLinks();

  return {
    refreshLinks,
    destroy(): void {
      clearHover();
      disconnect();
      doc.removeEventListener('pointerover', onPointerOver);
      doc.removeEventListener('pointerout', onPointerOut);
    },
  };
}

// 经典脚本加载时 document.currentScript 必然存在；缺失（如测试环境）时不自动启动
const script = typeof document === 'undefined' ? null : document.currentScript;
if (script instanceof HTMLScriptElement) {
  const api = bootstrap(readOptions(), script.src);
  window.$WowdbPower = { version: VERSION, refreshLinks: api.refreshLinks };
}
