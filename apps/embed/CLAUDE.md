# @acore-wowdb/embed — Claude Code AI 上下文

> 本目录规则是对仓库根 [CLAUDE.md](../../CLAUDE.md) 的补充，通用规则以根文件为准。

## 1. 定位 / 技术栈

- **定位**：对外 Tooltip SDK，产物为单个自包含 IIFE `dist/power.js`（宿主页面 `<script src="https://db.example.com/embed/power.js" async>` 即可用），**零运行时三方依赖**，gzip 后 ≤ 15KB。
- **技术栈**：TypeScript 5.9（DOM lib）+ esbuild 打包（IIFE / es2019 / minify）；`tsc` 仅做类型检查，不产出 `dist`。

## 2. 开发命令

```bash
pnpm --filter @acore-wowdb/embed build      # esbuild 产出 dist/power.js 并打印 raw/gzip 体积
pnpm --filter @acore-wowdb/embed typecheck  # tsc --noEmit（含 src）
pnpm --filter @acore-wowdb/embed test       # 先 build 再 vitest（jsdom）
```

体积门禁有三道（共用 `scripts/limits.mjs` 的 `GZIP_LIMIT`，唯一真相源）：本包 `scripts/build.mjs`（构建即失败）、`scripts/check-size.mjs`（由 `docker/Dockerfile` 镜像构建阶段调用）与 `src/bundle-size.test.ts`（`make check` / `make test`）。任一超限都不得合入。

## 3. 目录结构约定

```
src/
├── scanner.ts         # script src 推导 baseUrl、<a>/[data-wowdb] 解析、MutationObserver
├── batcher.ts         # 50ms 微批、去重排序、50 条 / 2KB URL 双上限分片
├── client.ts          # 页面内存缓存 + 静默降级请求器
├── renderer.ts        # Shadow DOM 单例渲染器（纯 DOM 节点 + textContent）
├── quality-colors.ts  # 品质色本地副本（不可值导入 shared）
├── types.ts           # EmbedOptions / LinkRef
├── index.ts           # bootstrap 编排 + window.$WowdbPower 全局 API
└── *.test.ts          # 就近 jsdom 单测（扫描、批处理、渲染、bootstrap、品质色、产物体积）
scripts/build.mjs      # esbuild 打包 + gzip 体积校验（引 limits.mjs）
scripts/check-size.mjs # 镜像构建阶段体积门禁（docker/Dockerfile 调用，引 limits.mjs）
scripts/limits.mjs     # GZIP_LIMIT 唯一真相源（15360 字节；配 limits.d.mts 供 TS 单测 import）
```

**依赖方向（强制）**：
- `src/` 内**禁止任何运行时依赖**，对 `@acore-wowdb/shared` 只允许 `import type`（ESLint `allowTypeImports` 静态阻断值导入；`*.test.ts` 不在该 ESLint 块内，可值导入 shared / node 模块做一致性断言）。
- 因此 `QUALITY_COLORS` 等常量必须在本地复制，并由 `tests/quality-colors.test.ts` 与 shared 做一致性断言。

## 4. 编码规范

### 命名约定

| 类型 | 规范 | 示例 |
|------|------|------|
| 文件 | `kebab-case.ts` | `quality-colors.ts` |
| 函数 | `camelCase` | `deriveBaseUrl`、`chunkKeys` |
| 常量 | `UPPER_SNAKE_CASE` | `HOVER_DELAY_MS`、`BATCH_MAX_KEYS` |
| DOM 标记属性 | `data-wowdb-*` | `data-wowdb-key`、`data-wowdb-query` |

### 架构强制项（违反视为事故级）

1. **禁止 `innerHTML` / `outerHTML` / `document.write`**（ESLint 静态拦截）：所有文本走 `textContent`，所有结构走 `createElement`。
2. **绝不向宿主页面抛错**：网络失败、JSON 异常、接口 4xx/5xx、**响应形状不符契约**（接入方反向代理 / 拦截可能把 tooltip 请求改写成通用响应）一律静默降级（返回 `null` / 空数组），Tooltip 不显示即可。`client.ts` 是唯一的外部 JSON 入口：`getJson` 返回 `unknown`，由 `isTooltipPayload` / `isTooltipBatchSummary` 按 SDK 实际消费字段（`nameZh` / `quality` / `lines[].text`、摘要 `key`）校验后才进缓存 / 返回；`renderer` / `enhance` 只接收已校验的强类型对象，不得再各自兜底。
3. **只扫本服链接**：`baseUrl` 由 `document.currentScript.src` 推导（或显式覆写）；未推导成功时只认显式 `data-wowdb`，避免误增强宿主自身链接。
4. **图标 URL 只接受宿主显式配置的 `iconBaseUrl` 前缀**，未配置则不渲染任何图标（拼装 `iconBaseUrl.replace(/\/+$/, '') + '/' + encodeURIComponent(icon) + '.webp'`）。图标源与主站同一份 COS 资产（`wowdb-sync assets upload` 同步 acore-resouces 整库，公共读、一年 immutable 缓存，**不开 Referer 防盗链**以便第三方站点渲染），接入方配置 `iconBaseUrl: 'https://assets.lokta.cn/wowdb/icons'`（基址须含 `/icons`），只需改此配置，SDK 不发版。
5. **幂等**：重复 `refreshLinks()`、多次批量返回都不得重复插图标 / 重复改名 / 重复着色（靠 `data-wowdb-*` 标记位保证）。
6. **体积敏感**：不得引入 polyfill、不得引入 zod / 框架；新增逻辑前先看 gzip 余量。

## 5. 测试规范

- 全部测试就近放在 `src/*.test.ts`（jsdom 环境），覆盖：链接解析与边界、分片上限、批处理时序与失败降级、Shadow DOM 隔离、XSS 纯文本渲染、`bootstrap` 端到端时序、产物体积与禁用 API 扫描。
- 计时相关用例统一用 `vi.useFakeTimers()` + `advanceTimersByTimeAsync`，断言「未到阈值不请求 / 到阈值请求一次」。
- 任何新增 DOM 写入路径都必须补一条 XSS 用例（恶意字符串不得变成元素）。

## 6. 任务完成后检查清单

1. `pnpm --filter @acore-wowdb/embed typecheck`
2. `pnpm --filter @acore-wowdb/embed test`（含 build 与体积门禁）
3. 确认未新增运行时依赖（`package.json` 的 `dependencies` 必须为空）
4. 契约字段变更时确认与 `@acore-wowdb/shared` 的 `TooltipPayload` / `TooltipBatchSummary` 同步
