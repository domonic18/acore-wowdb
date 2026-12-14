import type { TooltipEntityType } from '@acore-wowdb/shared';

/** 宿主页面通过 window.wowdbTooltips 传入的增强开关 */
export interface EmbedOptions {
  /** 覆写自动推导的本服站点根地址（如 https://db.example.com） */
  baseUrl?: string;
  /** 图标资产前缀（自有 COS/CDN）；未配置时不渲染任何图标 */
  iconBaseUrl?: string;
  colorLinks: boolean;
  iconizeLinks: boolean;
  renameLinks: boolean;
}

export interface LinkRef {
  anchor: HTMLAnchorElement;
  type: TooltipEntityType;
  id: number;
  /** 形如 item:49623 */
  key: string;
  /** 动态 Tooltip 参数原始串（ench / gems / pcs 等），无则为空串 */
  query: string;
}
