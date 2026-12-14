const command = process.argv[2] ?? 'help';

console.error('[acore-wowdb] MCP 令牌 CLI 尚未就绪（M1a 待实现）');
console.error(`  请求的子命令：${command}`);
console.error(
  '  计划实现：create / list / rotate / revoke / stats，落库 wowdb_sys_mcp_tokens（仅存 SHA-256 哈希）',
);
console.error('  状态真相源：docs/plan/development-plan.md');
process.exit(1);
