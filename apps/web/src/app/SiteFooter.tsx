import type { SiteMeta } from '@acore-wowdb/shared';

import { useSiteMeta } from '../features/site/hooks';
import { env } from '../lib/env';
import { SITE_COPYRIGHT, SITE_DISCLAIMER, SITE_NAME } from '../lib/site';

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function buildMetaLine(meta: SiteMeta): string {
  const parts = [`v${meta.version}`, `build ${meta.buildSha}`];
  if (meta.buildTime !== '') parts.push(`构建于 ${formatDateTime(meta.buildTime)}`);
  if (meta.dataUpdatedAt !== null) parts.push(`数据更新于 ${formatDateTime(meta.dataUpdatedAt)}`);
  return parts.join(' · ');
}

/** 版本 / 构建号属非关键元信息：接口未就绪或失败时静默降级为仅显示前端版本号 */
export function SiteFooter() {
  const { data } = useSiteMeta();

  return (
    <footer className="border-t border-[#2a2d33] bg-[#12151a] px-6 py-5 text-xs text-[#7d7a70]">
      <div className="mx-auto flex max-w-6xl flex-col gap-1.5">
        <p>
          {SITE_COPYRIGHT} · {SITE_NAME}
        </p>
        <p>{SITE_DISCLAIMER}</p>
        <p className="mt-1 font-mono">{data ? buildMetaLine(data) : `v${env.appVersion}`}</p>
      </div>
    </footer>
  );
}
