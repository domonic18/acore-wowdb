/**
 * 站点支持的语言（BCP 47）。中文为基准语言，英文 UI 的实体名依赖 enUS DBC 回填 `name_en`，
 * 缺失时实体名回落中文，静态标签则始终有英文。
 */
export const LOCALES = ['zh-CN', 'en-US'] as const;
export type Locale = (typeof LOCALES)[number];

/** 随 UI 语言取值的短文案（品牌 / 导航 / 分区入口等不进消息字典的字符串） */
export type LocaleText = Readonly<Record<Locale, string>>;
