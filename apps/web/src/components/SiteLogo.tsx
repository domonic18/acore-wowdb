import { SITE_LOGO_HREF } from '../lib/site';

/** 站点 logo 与 favicon 共用 public/favicon.svg 单一来源 */
export function SiteLogo({ size = 28 }: { size?: number }) {
  return (
    <img
      src={SITE_LOGO_HREF}
      alt=""
      width={size}
      height={size}
      className="shrink-0"
      aria-hidden="true"
    />
  );
}
