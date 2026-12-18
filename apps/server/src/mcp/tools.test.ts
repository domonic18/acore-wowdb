import { MCP_TOOL_NAMES } from '@acore-wowdb/shared';
import { describe, expect, it } from 'vitest';

import { MCP_TOOL_DEFINITIONS } from './tools.js';

// 令牌 allowed-tools 经 shared 的 MCP_TOOL_NAMES 枚举校验，运行时白名单却是本地注册表：
// 两份名单任一漂移都会让令牌能授权不存在的工具、或新工具无法被单独授权
describe('MCP_TOOL_NAMES ↔ MCP_TOOL_DEFINITIONS 注册表契约', () => {
  it('当注册工具时应无重名', () => {
    const names = MCP_TOOL_DEFINITIONS.map((definition) => definition.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('当遍历契约工具名时应都已在注册表中定义', () => {
    const registered = new Set(MCP_TOOL_DEFINITIONS.map((definition) => definition.name));
    expect(MCP_TOOL_NAMES.filter((name) => !registered.has(name))).toEqual([]);
  });

  it('当遍历注册表时应都已在契约工具名中登记', () => {
    const contracted = new Set<string>(MCP_TOOL_NAMES);
    expect(
      MCP_TOOL_DEFINITIONS.map((definition) => definition.name).filter(
        (name) => !contracted.has(name),
      ),
    ).toEqual([]);
  });
});
