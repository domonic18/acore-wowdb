import { useSiteMeta } from '../features/site/hooks';
import { env } from '../lib/env';
import { pickText, useLocale } from '../lib/i18n';
import { SITE_COPYRIGHT, SITE_DISCLAIMER, SITE_TITLE } from '../lib/site';

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** 版本 / 构建号属非关键元信息：接口未就绪或失败时静默降级为仅显示前端版本号 */
export function SiteFooter() {
  const { data } = useSiteMeta();
  const { locale, t } = useLocale();

  const parts = data
    ? [
        `v${data.version}`,
        `build ${data.buildSha}`,
        ...(data.buildTime !== ''
          ? [t('footer.buildAt', { time: formatDateTime(data.buildTime) })]
          : []),
        ...(data.dataUpdatedAt !== null
          ? [t('footer.dataUpdatedAt', { time: formatDateTime(data.dataUpdatedAt) })]
          : []),
      ]
    : [`v${env.appVersion}`];

  return (
    <footer className="border-t border-[#2a2d33] bg-[#12151a] px-6 py-5 text-xs text-[#7d7a70]">
      <div className="mx-auto flex max-w-6xl flex-col gap-1.5">
        <p>
          {SITE_COPYRIGHT} · {pickText(SITE_TITLE, locale)}
        </p>
        <p>{pickText(SITE_DISCLAIMER, locale)}</p>
        <p className="mt-1 font-mono">{parts.join(' · ')}</p>
      </div>
    </footer>
  );
}
