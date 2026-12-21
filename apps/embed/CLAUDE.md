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
├── client.ts          # 页面内存缓存 + 静默降级请求器；`sanitizePayload` 逐项校验可选字段（不合规则只丢弃该字段），`SOCKET_COLORS` 本地副本由单测与 shared 断言一致
├── renderer.ts        # Shadow DOM 单例渲染器（纯 DOM 节点 + textContent；Wowhead 式深色金边浮窗、44px 头部图标外置 / 内联、金币 / 插槽 SVG、双列 / 多色段 / 小字后缀）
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
2. **绝不向宿主页面抛错**：网络失败、JSON 异常、接口 4xx/5xx、**响应形状不符契约**（接入方反向代理 / 拦截可能把 tooltip 请求改写成通用响应）一律静默降级（返回 `null` / 空数组），Tooltip 不显示即可。`client.ts` 是唯一的外部 JSON 入口：`getJson` 返回 `unknown`，必填字段（`nameZh` / `quality` / `lines[].text`、摘要 `key`）不符即整条丢弃；可选字段（`right` / `small` / `copper` / `socket` / `parts` / `indent` / `color` / `iconUrl`）由 `sanitizeLine` / `sanitizePayload` 逐项校验，**不合法只丢弃该字段、仍按 `text` 完整渲染**（`right` / `small` 必须是 `text` 后缀，`parts` ≤ 12 段且拼接等于 `text`，`iconUrl` 须 `^https?://`、≤ 256 字符、图片扩展名）。`renderer` / `enhance` 只接收已校验的强类型对象，不得再各自兜底。
3. **只扫本服链接**：`baseUrl` 由 `document.currentScript.src` 推导（或显式覆写）；未推导成功时只认显式 `data-wowdb`，避免误增强宿主自身链接。
4. **图标地址两套来源、都经白名单校验**：① 浮窗头部 44px 图标优先取载荷 `iconUrl`（服务端由 `VITE_ASSET_BASE_URL` 拼装，client 校验 scheme / 长度 / 扩展名后才渲染），无则回退宿主 `iconBaseUrl + '/' + encodeURIComponent(icon) + '.webp'`（旧服务端兼容）；② 链接图标化 `iconizeLinks` **仍只认宿主显式配置的 `iconBaseUrl`**，未配置则不插链接图标。图标源与主站同一份 COS 资产（`wowdb-sync assets upload` 同步 acore-resouces 整库，公共读、一年 immutable 缓存，**不开 Referer 防盗链**以便第三方站点渲染），接入方配置 `iconBaseUrl: 'https://assets.lokta.cn/wowdb/icons'`（基址须含 `/icons`），只需改此配置，SDK 不发版。（2026-12-21 用户裁决放宽：此前头部图标也只认 `iconBaseUrl`，ranking 等零配置宿主因此浮窗无图；放宽后由服务端下发绝对地址，SDK 侧以校验兜底。）
5. **幂等**：重复 `refreshLinks()`、多次批量返回都不得重复插图标 / 重复改名 / 重复着色（靠 `data-wowdb-*` 标记位保证）。
6. **体积敏感**：不得引入 polyfill、不得引入 zod / 框架；新增逻辑前先看 gzip 余量。
7. **结构化行渲染只走 DOM API**：`renderer.renderLine` 对 `copper`（`createElementNS` 内联 SVG 金 / 银 / 铜圆，仅非零档，label 取 `：` 前）、`socket`（14px 插槽色圆）、`right`（flex 两端对齐、左段去尾空格）、`parts`（各段 span + 自身 color）、`small`（灰色小字）、空行（`div.gap`）逐项渲染，`parts` 存在时覆盖整行不再拆 `right` / `small`；头部图标是否外置（`.tip.out`，悬于卡片左上角外侧）由 `position()` 返回的左缘 ≥ `ICON_OUTSIDE_MIN_LEFT_PX`(60) 决定，否则内联在名字左侧，每次 `show` 都要重算（`classList.toggle`）避免沿用上一次的外置态。
8. **显式退出约定**：`data-wowdb="off"` 为单条链接的接入退出值——`parseLink` 直接返回 `null` 且**不回退 href**（无 Tooltip、不图标化、不着色）；`data-wowdb` 一旦出现即为权威，其余解析不出的值同样不回退 href（防把写错的键猜成别的实体）。退出语义锚定在字面量 `off` 上，由 `scanner.test.ts` / `index.test.ts` 锁死，**不得改成「非法值回退 href」**（会静默破坏接入方的退出链接）；门户 acore-portal 的 `WOWDB_SDK_OPT_OUT` 同值，改值须两仓同步。

## 5. 测试规范

- 全部测试就近放在 `src/*.test.ts`（jsdom 环境），覆盖：链接解析与边界、分片上限、批处理时序与失败降级、Shadow DOM 隔离、XSS 纯文本渲染（含 `parts[].text` / `right` / `small` 恶意串）、`bootstrap` 端到端时序、可选字段非法只丢字段（`client.test.ts`）、金币档位 / 插槽配色 / 双列 / 头部图标外置与内联钳位（`renderer.test.ts`，锚点位置经 `anchorAt(left)` 钉死 `getBoundingClientRect`）、产物体积与禁用 API 扫描。
- 计时相关用例统一用 `vi.useFakeTimers()` + `advanceTimersByTimeAsync`，断言「未到阈值不请求 / 到阈值请求一次」。
- 任何新增 DOM 写入路径都必须补一条 XSS 用例（恶意字符串不得变成元素）。

## 6. 任务完成后检查清单

1. `pnpm --filter @acore-wowdb/embed typecheck`
2. `pnpm --filter @acore-wowdb/embed test`（含 build 与体积门禁）
3. 确认未新增运行时依赖（`package.json` 的 `dependencies` 必须为空）
4. 契约字段变更时确认与 `@acore-wowdb/shared` 的 `TooltipPayload` / `TooltipBatchSummary` 同步
