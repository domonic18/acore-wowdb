import { defineConfig } from 'vitest/config';
import { BaseSequencer } from 'vitest/node';

/** 管道间有数据依赖：区域等级区间读同轮 NPC 刷新的刷新点，物品用例先建好共享检索行，法术读线上物品 / 生物，字典读线上物品 / 法术 / 专业 */
const PIPELINE_ORDER = ['items', 'npcs', 'quests', 'zones-objects-vendors', 'spells', 'dict'];

class PipelineSequencer extends BaseSequencer {
  override async sort(files: Parameters<BaseSequencer['sort']>[0]) {
    const rank = (file: (typeof files)[number]): number => {
      const index = PIPELINE_ORDER.findIndex((name) =>
        file.moduleId.includes(`/${name}.pipeline.`),
      );
      return index === -1 ? PIPELINE_ORDER.length : index;
    };
    return [...files].sort((a, b) => rank(a) - rank(b));
  }
}

/**
 * 集成测试配置：不注入硬编码凭据，全部经 `node --env-file=../../.env` 从本地 .env 装载。
 * 连接串的库名重定向到 <基名>_test（基名 = WOWDB_PG_URL 的库名去掉末尾 _test，与 init/01-init.sh 的建库规则互逆；
 * 各测试文件的 *_test 守卫兜底），make test-integration 永远不会打到开发库
 */
function testPgUrl(): string {
  const source = process.env.WOWDB_PG_URL;
  if (!source) {
    throw new Error('缺少 WOWDB_PG_URL：请经 `node --env-file=../../.env` 装载本地 .env');
  }
  const url = new URL(source);
  const base = decodeURIComponent(url.pathname.replace(/^\/+/, '')).replace(/_test$/, '');
  if (!base) {
    throw new Error(`WOWDB_PG_URL 的库名非法：${url.pathname}`);
  }
  url.pathname = `/${base}_test`;
  url.search = '';
  return url.toString();
}

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.integration.test.ts'],
    testTimeout: 60_000,
    // 各管道用例共用同一 <基名>_test 库与 Redis 版本键且互相切表，文件必须按固定顺序串行
    fileParallelism: false,
    sequence: { sequencer: PipelineSequencer },
    env: { WOWDB_PG_URL: testPgUrl() },
  },
});
