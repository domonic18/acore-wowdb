import type { Locale } from '../constants/locale.js';

/** 任务文本里玩家相关的客户端变量上下文；缺省时用通用词代替 */
export interface QuestTextContext {
  readonly name?: string;
  readonly className?: string;
  readonly raceName?: string;
}

const GENERIC_WORDS: Readonly<Record<Locale, { name: string; cls: string; race: string }>> = {
  'zh-CN': { name: '你', cls: '你的职业', race: '你的种族' },
  'en-US': { name: 'you', cls: 'your class', race: 'your race' },
};

/**
 * 展开 3.3.5a 任务文本的客户端变量：`$B` 换行、`$N` 玩家名、`$C` 职业、`$R` 种族、`$G男:女;` 取前者
 * （大小写不敏感）；连续空行折叠为一个换行。源库文本里的 `<他笑了。>` 是叙事括注，不是 HTML，原样保留。
 */
export function renderQuestText(raw: string, locale: Locale, ctx?: QuestTextContext): string {
  const words = GENERIC_WORDS[locale];
  let text = raw.replace(/\$g([^:;]*):([^;]*);/gi, '$1');
  text = text
    .replace(/\$b/gi, '\n')
    .replace(/\$n/gi, ctx?.name ?? words.name)
    .replace(/\$c/gi, ctx?.className ?? words.cls)
    .replace(/\$r/gi, ctx?.raceName ?? words.race);
  return text
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
