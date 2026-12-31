import { describe, expect, it } from 'vitest';

/** 只读源码：外壳是「入口 JS 到位前」的界面，不渲染组件 */
const sources = import.meta.glob(['../../index.html', '../main.tsx'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

/** #root 的内部标记：取到最后一个 </div> 为止（构建后入口脚本会被挪到 head，不依赖它的位置） */
function rootInnerHtml(): string {
  const html = sources['../../index.html'] ?? '';
  const start = html.indexOf('<div id="root">');
  const end = html.lastIndexOf('</div>');
  expect(start, 'index.html 应有 #root 挂载点').toBeGreaterThan(-1);
  expect(end, '#root 应有闭合标签').toBeGreaterThan(start);
  return html.slice(start, end);
}

describe('入口 JS 到位前的静态加载外壳', () => {
  it('当解析 index.html 时 #root 内应有内联样式的加载外壳', () => {
    const inner = rootInnerHtml();
    expect(inner).toContain('data-boot-shell');
    // 底色与文案用内联样式直接写在元素上：不等外部样式文件，也就不被它阻塞
    expect(inner.replace(/\s+/g, '')).toContain('background:#0b0d10');
    expect(inner).toContain('正在加载');
    expect(inner).toContain('<noscript>');
    // 不用 style 标签（构建工具会把内联样式并入外部样式文件），也不引用任何外部资源
    expect(inner).not.toContain('<style');
    expect(inner).not.toContain('src=');
    // 加载中保持安静：不放转圈等动画
    expect(inner).not.toContain('<animateTransform');
    expect(inner).not.toContain('animate');
  });

  it('当 React 挂载前应先清空 #root，外壳不会与真实界面叠在一起', () => {
    const main = sources['../main.tsx'] ?? '';
    const clearAt = main.indexOf('container.replaceChildren()');
    const mountAt = main.indexOf('createRoot(');
    expect(clearAt, 'main.tsx 应清空 #root').toBeGreaterThan(-1);
    expect(clearAt).toBeLessThan(mountAt);
  });
});
