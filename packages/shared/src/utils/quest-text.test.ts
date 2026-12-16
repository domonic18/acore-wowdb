import { describe, expect, it } from 'vitest';

import { renderQuestText } from './quest-text.js';

describe('renderQuestText', () => {
  it('当文本含 $B / $b 时应展开为换行并折叠连续空行', () => {
    expect(renderQuestText('第一段$B$B第二段$b第三段', 'zh-CN')).toBe('第一段\n\n第二段\n第三段');
  });

  it.each([
    ['zh-CN', '拿着这个，$n。', '拿着这个，你。'],
    ['en-US', 'Here you go, $N.', 'Here you go, you.'],
  ] as const)('当 %s 文本含 $N / $n 且无玩家上下文时应替换为通用称呼', (locale, raw, expected) => {
    expect(renderQuestText(raw, locale)).toBe(expected);
  });

  it('当给了玩家上下文时应替换 $N / $C / $R 为具体值', () => {
    expect(
      renderQuestText('$N，作为一名$C，你的$R出身……', 'zh-CN', {
        name: '阿尔萨斯',
        className: '死亡骑士',
        raceName: '人类',
      }),
    ).toBe('阿尔萨斯，作为一名死亡骑士，你的人类出身……');
  });

  it('当无玩家上下文时 $C / $R 应按语言替换为通用词', () => {
    expect(renderQuestText('Your $c skills and $r heritage.', 'en-US')).toBe(
      'Your your class skills and your race heritage.',
    );
  });

  it('当文本含 $G男:女; 时应取男性形式', () => {
    expect(renderQuestText('你是$G主人:女主人;,欢迎。', 'zh-CN')).toBe('你是主人,欢迎。');
    expect(renderQuestText('$gshe:he; is ready.', 'en-US')).toBe('she is ready.');
  });

  it('当文本含叙事括注时应原样保留', () => {
    expect(renderQuestText('<他笑了。>', 'zh-CN')).toBe('<他笑了。>');
  });

  it('当文本首尾有空白时应去除', () => {
    expect(renderQuestText('  $B文本$B ', 'zh-CN')).toBe('文本');
  });
});
