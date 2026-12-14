const argv = process.argv.slice(2).filter((arg) => arg !== 'sync');
const command = argv[0] ?? 'help';
const rest = argv.slice(1).join(' ');

const PLANNED: Record<string, string> = {
  full: '抽取 acore_world + 245 个 .dbc → 构建 32 张业务表 → 影子表写入 → 质量守卫 → 原子 RENAME 切换',
  verify: '只读校验派生库与源库一致性（行数、抽样、sync_version）',
  assets: 'MPQ/BLP → WebP 图标提取与 COS 增量上传',
  audit: '清理超过 90 天的 wowdb_sys_mcp_audit 记录',
};

console.error('[acore-wowdb] 离线同步器 wowdb-sync 尚未就绪（M1a 待实现）');
console.error(`  请求的子命令：${command}${rest ? ` ${rest}` : ''}`);
console.error(`  计划实现：${PLANNED[command] ?? 'full / verify / assets upload / audit prune'}`);
console.error('  状态真相源：docs/plan/development-plan.md');
process.exit(1);
