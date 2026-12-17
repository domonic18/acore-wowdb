# @acore-wowdb/web — Claude Code AI 上下文

> 本目录规则是对仓库根 [CLAUDE.md](../../CLAUDE.md) 的补充，通用规则以根文件为准。

## 1. 定位 / 技术栈

- **定位**：`acore-wowdb` 主站 SPA（独立子域名根路径部署），仅深色魔兽主题；构建产物 `dist/` 由 `apps/server` 静态托管。
- **技术栈**：React 19 + TypeScript 5.9 + Vite 6 + React Router 7 + Tailwind CSS v4 + TanStack Query v5 + three.js（3D 模型查看器，懒加载）+ lucide-react（唯一图标库，按需 import）；测试 Vitest + Testing Library（jsdom）。

## 2. 开发命令

```bash
pnpm --filter @acore-wowdb/web dev        # Vite 开发服务器（/api 代理到 127.0.0.1:9000）
pnpm --filter @acore-wowdb/web build      # 产出 dist/
pnpm --filter @acore-wowdb/web typecheck  # tsc --noEmit（含 src 与 tests）
pnpm --filter @acore-wowdb/web test       # vitest run
```

## 3. 目录结构约定（Feature-First）

```
src/
├── app/            # App（Router：/、/items、/item/:id、/npcs、/npc/:id、/zones、/zone/:id、/objects、/object/:id、/quests、/quest/:id、/spells、/spell/:id、/mounts、/search、/item-sets、/item-set/:id、/achievements、/achievement/:id、/factions、/faction/:id、/skills、/skill/:id、/events、/event/:id、/titles、/title/:id、/currencies、/currency/:id、/sounds、/sound/:id、* → NotFoundPage + QueryClientProvider）、AppShell（sticky 顶栏导航 + 移动端抽屉 + ?embed=1 Layout）、ScrollToTop（pathname 变化滚顶）、SiteFooter（版权 + 版本 / 构建 / 数据更新时间）、theme.css（@theme 设计 token + keyframes + 全局 focus-visible / 滚动条 / reduced-motion）
├── components/     # 跨页公共组件：SiteLogo、SiteSearchBox（顶栏 / 首页，200ms 防抖联想下拉，↑↓/Enter/Esc）、NavMenu（一级链接 + ▾ 子菜单，open = hovered || pinned；没有一级页面的「更多」整项是展开按钮）、LocaleMenu（语言菜单）、MobileNav（窄屏抽屉，lg 以下汉堡按钮，Esc / 遮罩 / 路由变化关闭）、
│                   #   ui/（基础控件与骨架，禁止页面再手写样式常量）：Button / IconButton（primary|secondary|ghost|danger）、Badge、Card、Section（面板 + 标题 + count/action）、Field、TextInput、SelectField（保留原生 select）、Checkbox（保留原生 checkbox + peer 自绘）、Chip（aria-pressed）、Tabs（role=tab）、Skeleton / SkeletonRows / SkeletonDetail / Spinner、EmptyState、ErrorState、Breadcrumbs、PageHeader、Pagination（页码窗口 + 省略号 + 首末页 + 跳页）、Lightbox（预览图灯箱）、Dialog、Table（TABLE_WRAPPER_CLASS / TR_CLASS / TD_CLASS / DataTable）、Detail（Fact / FactGrid / DetailSection / SubHead / Dash）、DetailStatus / DetailLoading、FilterPanel、
│                   #   DictLink（套装 / 成就 / 阵营 / 专业 / 事件 / 头衔 / 货币的站内链接，无浮窗；`isDictEntityType` / `dictDetailPathOf` 供搜索命中直达）、ItemSetBonusList（套装加成：阈值 + 法术链接 + 描述，套装详情与物品详情共用）、
│                   #   EntityLinks（Wowhead 外链 + 「链接」对话框：页面 URL / BBCode / 游戏内代码 + 复制）、ItemIcon、Pager、ListPageLayout（列表页统一骨架：标题 + 筛选 + 内容态 + 分页）、ZoneLink（区域链接，无浮窗）、
│                   #   DropsTable / SpawnsTable（掉落 / 刷新点表，NPC 与物体共用）、VendorCells（VendorPrice / VendorStock / VendorRestock）、
│                   #   EntityQuests（EntityQuestsPanel：NPC / 物体「任务」区；ItemQuestsPanel：物品任务区）、
│                   #   SoundLink（声音详情链接）、SoundPlayer（自绘控件音频播放器：播放 / 暂停、进度条、时间、静音，DOM 内保留隐藏 `<audio preload="none">`；assetBaseUrl 为空降级为路径文本、onError 显示「音频暂缺」）、EntitySounds（EntitySoundsPanel：NPC / 法术 / 物品详情的声音区）、EntityPreviewsPanel（NPC / 法术 / 物品详情的生态预览图区：previews 为空不渲染、assetBaseUrl 为空降级为图片键文本、否则 `<img loading="lazy">` + 外链原图 + figcaption + 点击开 Lightbox 灯箱）、EntityModelPanel / ModelViewer（3D 模型预览：EntityModelPanel 在 model 为空时不渲染、assetBaseUrl 为空降级为模型路径文本、否则 React.lazy 加载 ModelViewer；ModelViewer 为 vanilla three + OrbitControls，按 M2 材质语义分层着色（混合模式 / 单双面 / unlit）、三点光 + RoomEnvironment 环境光 + ACES 色调映射、mipmap + 各向异性过滤、包围盒按宽高比取景、径向渐变舞台与接触阴影，支持 stand / walk / run 内嵌动画切换（0.2s 交叉淡化）、自动旋转、线框、重置视角（控件条用 ui/SelectField / Checkbox / Button）与 WebGL 不可用降级；反射层（`layer>0` 且纹理名含 `reflect` 的批次）按视图空间反射向量采样球面贴图叠加；材质按物品 / 生物分档（粗糙度 / 金属度 / 环境强度）；渲染循环随 IntersectionObserver（离屏）与 `visibilitychange`（隐藏）暂停，BLP 解码结果模块级缓存（32MB 上限 LRU），平均帧耗时连续超 30fps 预算时逐级下调设备像素比（最低 1））、tooltip/{api,hooks,TooltipCard,TooltipTrigger（120ms 悬停延迟 + 进场 / 退场动画、role=tooltip）,ItemLink,NpcLink,ObjectLink,QuestLink,SpellLink}
├── features/       # 业务域自治（每个域 api / hooks / components / pages）：home/、site/（站点元信息）、items/、npcs/、zones/（区域列表 + 详情：子区域 / 生物 / 物体）、
│                   #   objects/（物体列表 + 详情：刷新点 / 掉落）、quests/（任务列表 + 详情：系列 / 目标 / 任务文本 / 奖励 / 发布者）、
│                   #   spells/（法术列表 + 详情：基础信息 / 施法数据 / 效果 / 材料 / 关联 / 浮窗预览）、mounts/（坐骑列表）、search/（联想 + 按类型分 tab 的结果页）、
│                   #   dicts/（七类字典：套装 / 成就 / 阵营 / 专业 / 事件 / 头衔 / 货币的列表 + 详情——api / hooks / url-params（查询串解析）/ list-url-state（筛选只住 URL）/ item-set-utils / rep-rank / components（DictDetailFrame 骨架 + 三态 gate、DictListLayout、DictFilterBar、CategorySidebar 成就树 / 平铺分类、CategoryRef）/ pages）、
│                   #   sounds/（声音列表 + 详情：关键词 / 类型 / 排序筛选只住 URL、详情基础信息 / 音频文件与 PlaySoundFile 代码复制 / 关联 NPC·法术·物品——api / hooks / list-url-state（本域自持，不跨域引用 dicts）/ pages）、not-found/（NotFoundPage：404 文案 + 全站搜索 + 常用入口 + 返回首页）
├── lib/            # env（VITE_*）、api（唯一 HTTP 出口；数组参数序列化为 CSV）、i18n/（index：LocaleProvider + useLocale + t / tn；messages.zh-CN 基准字典 + messages.en-US 同键字典）、site（站名 / 导航菜单 NAV_ENTRIES / 版权 / 分区入口等品牌常量，均为 LocaleText，经 getNavEntries(locale) 取值）、use-debounced-value、use-page-title（document.title）、quality（品质色 qualityColor / 精英类型色 rankColor / 法术学派色 schoolColor）、m2/（3.3.5a M2 解析器：parser（MD20 v264 + SKIN）、geometry（子网格几何 / 蒙皮权重）、skeleton（骨架子节点）、animation（内嵌动画关键帧 → AnimationClip，外链 .anim 返回 null）、animationIds（动画 ID 查找表 stand / walk / run / flight）、material（M2 材质语义：混合模式 / 光照 / 双面 → three 材质、纹理槽解析、反射层识别、纹理槽 → URL）、coordinates（M2 → three 坐标轴转换）、camera（模型包围盒 / 相机取景）、blp（BLP2 解码器：调色板 / DXT1·DXT3·DXT5 / BGRA → RGBA DataTexture））
├── main.tsx        # 入口
└── vite-env.d.ts
public/             # favicon.svg（单一图案来源，SiteLogo 与 <link rel="icon"> 共用）
tests/              # 页面级 / 组件级集成测试（AppShell / HomePage / SearchPage / ItemListPage / ItemDetailPage / NpcListPage / NpcDetailPage / ZoneListPage / ZoneDetailPage / ObjectListPage / ObjectDetailPage / QuestListPage / QuestDetailPage / SpellListPage / SpellDetailPage / MountListPage / DictsPages / SoundsPages / SoundPlayer / SiteSearchBox / EntityLinks / EntityModelPanel / EntityPreviewsPanel / EntityPreviewsPanel.assets / UiComponents / MobileNav / NotFoundPage / i18n，RTL + jsdom；渲染一律包 MemoryRouter + LocaleProvider）
```

**实体链接约定**：跨页跳转一律用 `components/tooltip/` 的 `ItemLink` / `NpcLink` / `ObjectLink` / `QuestLink` / `SpellLink`（自带悬浮 Tooltip + 按品质 / 精英类型 / 学派着色）或 `components/ZoneLink`（区域无浮窗），业务页不得手写 `<Link to="/item/…">`；套装 / 成就 / 阵营 / 专业 / 事件 / 头衔 / 货币一律用 `components/DictLink`（`type` 取 `DictEntityType`，套装的键是 `'item_set'`——与 `@acore-wowdb/shared` 的 `EntityType` 一致，路由却是 `/item-set/:id`）；声音一律用 `components/SoundLink`（无浮窗，路由 `/sound/:id`）；`NpcLink` 的 `rankType` 缺省 0（白），检索表命中行没有该字段时用缺省即可。区域名 DTO 同时带 `nameZh / nameEn`（`nameEn` 可能空），一律经 `ZoneLink` 内的 `useEntityName` 展示，不要在页面里拼接语言分支。

**依赖方向（强制）**：
- `features/A` 禁止 import `features/B` 内部文件；跨域复用必须下沉到 `components/` 或 `lib/`。
- 唯一特许：`components/SiteSearchBox` 是全站搜索入口，允许 import `features/search/hooks`（联想）；其余 `components/` 不得反向依赖 `features/`。
- 禁止导入 `@acore-wowdb/db`、`apps/server`、`apps/sync` 及任何 `node:*` 模块（ESLint 静态阻断）。
- 仅可依赖 `@acore-wowdb/shared`（契约与常量）。

**顶栏下拉（`NavMenu`）**：一级文字始终是链接（点击即跳转），旁边的 ▾ 按钮负责展开；`open = hovered || pinned`——悬停与点击分开记状态，点击只做 pin 切换，否则鼠标用户悬停展开后再点 ▾ 反而会收起。Esc / 焦点移出 / 点击菜单项均解除 pin。没有 `to` 的条目（「更多」）整项是 `<button aria-haspopup="menu">`，下拉里没有「全部 X」项。

**详情页外链小件（`EntityLinks`）**：Wowhead 外链固定 `https://www.wowhead.com/wotlk/<type>=<id>`（`target=_blank` + `rel="noopener noreferrer"`）；「链接」对话框内容由纯函数 `buildEntityCodes(ref, origin)` 生成（页面 URL / BBCode / 游戏内代码，物品按品质着色、任务用 `|Hquest:{id}:{level}|h`（`level` 缺省 0）、法术用 `|cffffd100|Hspell:{id}|h`、`nameEn` 非空时附英文代码），格式改动必须先改 `tests/EntityLinks.test.tsx` 的黄金断言。

**字典页（`features/dicts`）**：列表筛选只住 URL 查询串（`useListUrlState`：改筛选一律回第 1 页，与默认值相同的参数不进 URL；解析用 `url-params` 的 `parseBoundedInt` / `parseOptionalEnum`，非法值回落而不是透传接口）；详情页先过 `useDictDetailGate`（无效 ID → 不发请求；404 → 未找到；其余 → 加载失败），ID 经 `detailIdParam` 只认正整数。分类侧栏是按钮不是链接（选中态 `aria-pressed`），成就树按 `parentId` 缩进、专业 / 货币按 `CategoryCount` 平铺（`id=0` 显示「未分类」）。物品详情的「所属套装」区读 `/items/:id/item-set`（hook 放在 `features/items`，`features/dicts` 不得被其它域反向引用），加成列表复用 `components/ItemSetBonusList`。

**视觉 token 与基础控件（`app/theme.css` + `components/ui/`）**：颜色 / 字体 / 圆角 / 阴影 / 动画只从 `app/theme.css` 的 `@theme` 取（`canvas / panel / panel-raised / panel-hover / edge / edge-subtle / gold / gold-bright / gold-dim / ink / ink-soft / ink-muted / danger / danger-bg / danger-edge / success`、`font-display`、`rounded-panel`、`shadow-panel / shadow-glow / shadow-pop`、`animate-fade-in / fade-out / fade-in-up / scale-in / shimmer`）；页面禁止新增硬编码 hex（数据驱动的品质 / 学派 / 精英色除外）。控件一律组合 `components/ui/`：`SelectField` / `Checkbox` 必须保持原生 `<select>` / `<input type="checkbox">`（role 契约），`Tabs` 保持 `role=tab`，`Dialog` / `Lightbox` 保持 `role=dialog` + `aria-modal` + Esc 关闭；列表页统一走 `components/ListPageLayout` + `ui/Pagination`（页码窗口 + 首末页 + 跳页，取代仅上下页）、详情页统一走 `ui/PageHeader` + `ui/Section` / `ui/Detail`；空态 / 加载 / 失败分别用 `EmptyState` / `Skeleton*` / `ErrorState`（保留既有空态与 `DetailStatus` 文案键）。未知路由由 `features/not-found` 兜底。

**声音（`features/sounds` + `components/Sound*`）**：列表 `GET /sounds`（`q / type / sort / page`，筛选只住 URL；`features/sounds/list-url-state` 自持解析，禁止 import `features/dicts`）、详情 `GET /sounds/:id`；NPC / 法术 / 物品详情 DTO 内嵌 `sounds`（`EntitySound[]`），由 `components/EntitySounds` 的 `EntitySoundsPanel` 渲染（空数组整块不渲染，`kind` 决定 activity / source 名表），详情页不得各自重写声音区。`SoundPlayer` 用 `${env.assetBaseUrl}/sounds/<key>.ogg` 渲染隐藏 `<audio preload="none">` + 自绘控件条（播放 / 暂停、进度条、`mm:ss / mm:ss`、静音，aria-label 走 `sounds.player.*`），`assetBaseUrl` 为空（单测）时降级为路径文本、`onError` 显示「音频暂缺」；音频对象由 `wowdb-sync assets sounds upload` 同步到 COS（长缓存 immutable）。

**生态预览图（`components/EntityPreviewsPanel`）**：物品 / NPC / 法术详情 DTO 内嵌 `previews`（`EntityPreview[]`），统一由 `EntityPreviewsPanel` 渲染（空数组整块不渲染），详情页不得各自重写预览图区。资产域配置时按 `${env.assetBaseUrl}/previews/${key}` 渲染 `<img loading="lazy">`（外链原图、`figcaption` 显示 `label`，`label` 为空用序号兜底 alt），点击图片打开 `ui/Lightbox` 灯箱（多图 ← → 切换 / 计数 / 图注 / 原图链接，修饰键点击仍走新标签），`assetBaseUrl` 为空（单测）降级为图片键文本不发请求；图片对象由 `wowdb-sync assets previews upload` 同步到 COS。

**中英文（`lib/i18n`）**：`LocaleProvider` 位于 `BrowserRouter` 内，初始语言 = `?locale=`（AoWoW 口径 `4`=zh-CN / `0`=en-US，挂载后 replace 清理该参数）→ localStorage `wowdb:locale` → 默认 zh-CN，并同步 `<html lang>`；文案一律 `t('section.key', params)`，复数 `tn(key, count, params)`（`.one` / `.other` 成对）；实体名经 `useEntityName(nameZh, nameEn)`（当前语言主名 + 另一语言副名，`nameEn` 为空时英文界面回落中文名）；品牌 / 导航 / 分区等不入字典的短文案以 `LocaleText`（`{ zh, en }`）留在 `lib/site.ts`；静态标签双语表在 `@acore-wowdb/shared`（`*_NAMES_ZH` / `*_NAMES_EN`，取值函数带必填 `locale`）。Tooltip 与 `/embed/power.js` 在 enUS DBC 回填 `name_en` 前保持中文。

## 4. 编码规范

### 命名约定

| 类型 | 规范 | 示例 |
|------|------|------|
| 组件文件 | `PascalCase.tsx` | `SearchPage.tsx`、`AppShell.tsx` |
| 非组件源码 | `kebab-case.ts` | `query-client.ts` |
| Hooks | `useXxx` | `useSearch` |
| DTO 字段 | `camelCase`（与 API 输出一致） | `itemLevel`、`entityType` |

### 架构强制项（违反视为事故级）

1. **UI 组件禁止裸调 `fetch`**：统一 `lib/api.ts` + `features/<domain>/hooks.ts`（TanStack Query）。
2. **禁止 `dangerouslySetInnerHTML`**（ESLint 静态拦截）：Tooltip 等富文本一律结构化渲染。
3. **只读展示，不做 SEO 专项**：不引入 SSR / 预渲染 / meta 注入。
4. **`?embed=1` 必须隐藏导航与页脚**（iframe 嵌入协议，与同生态站点一致）。
5. 密钥零容忍：`VITE_*` 变量会进浏览器产物，只允许公开配置（API 前缀、资产前缀、版本号）。`vite.config.ts` 的 `envDir: '../..'` 让 Vite 读**仓库根** `.env`（与 server / sync 同一份配置），但只向产物暴露 `VITE_*`。测试侧 `vitest.config.ts` 用 `define` 把 `import.meta.env.VITE_ASSET_BASE_URL` 钉死为空串（CI workflow 级 env 注入了同名变量，不钉死会本地 / CI 行为不一致）→ 测试里 `ItemIcon` 默认渲染首字母兜底、`EntityModelPanel` 走降级分支；需要验证 `<img>` 分支的用例显式 `vi.mock('../src/lib/env')`。
6. 接口未就绪时必须给出**明确的里程碑提示**，禁止渲染空白页或吞掉错误（例外：站点外壳的版本 / 构建号 / 数据更新时间等非关键元信息允许静默降级为仅显示 `VITE_APP_VERSION`）。
7. **页面不得暴露内部迭代状态**（里程碑清单、`docs/` 路径等）；首页分区入口以 `lib/site.ts` 的 `SITE_SECTIONS` 为准，未上线分区灰显「待上线」；每个页面必须调用 `usePageTitle` 设置浏览器标题。
8. **新页面从第一行走 i18n**：界面文案禁止硬编码中文，一律 `t()` / `tn()` + `useEntityName`；新增文案先补 `messages.zh-CN.ts`（基准键）再补 `messages.en-US.ts`（`Record<MessageKey, string>`，缺键即类型报错）；品牌 / 导航等不入字典的短文案用 `LocaleText` 留在 `lib/site.ts`。
9. **3D 模型预览（`lib/m2` + `components/ModelViewer` + `components/EntityModelPanel`）**：物品详情页与 NPC 详情页的 3D 预览统一走 `EntityModelPanel`（`model === null` 整块不渲染；`assetBaseUrl === ''` 降级为模型路径文本不发请求；否则 `React.lazy` 懒加载 `ModelViewer`，three.js 主包留在独立异步 chunk）。`ModelViewer` 直接 fetch COS 二进制资产 `${env.assetBaseUrl}/models/<key>.{m2,skin,blp}`（不走 `lib/api.ts`，仅此组件豁免「UI 组件禁止裸调 fetch」），按 submesh 构建几何并绑定骨架，仅播放 M2 内嵌动画（stand 默认，可切 walk / run，切换带 0.2s 交叉淡化；外链 `.anim` 回退 bind pose），反射层走球面环境贴图叠加，材质按物品 / 生物分档，纹理槽解码失败直接跳过不阻塞渲染，`transparencyAnimationLookup` / `uvAnimationLookup` 暂未实现（静默按静态材质渲染），WebGL 不可用时展示降级文案、加载失败可重试。M2 解析沿用 `acore-resouces` 验证过的口径：M2→three 坐标轴转换、四元数 int16 解压、平移轨叠加 bind pose 骨骼局部位置；`blp.ts` 对未知编码 / 越界输入返回 null。`vitest.config.ts` 的 `include` 同时覆盖 `tests/**/*.test.tsx` 与 `src/**/*.test.ts`（`lib/m2/blp.test.ts` 就近单测），测试侧 `VITE_ASSET_BASE_URL` 为空串所以面板测试只断言降级分支、不加载 WebGL chunk。

**图标渲染只走 `components/ItemIcon`**（声音播放统一走 `components/SoundPlayer`，禁止页面手写 `<audio>`）：URL 拼装（`${env.assetBaseUrl}/icons/<icon>.webp`，`VITE_ASSET_BASE_URL` 编译期内联，图标源 = acore-resouces 整库经 `wowdb-sync assets upload` 同步到 COS）与失败兜底（首字母色块，色值来自 `quality` 或调用方传入的 `color`）只有这一处实现，任何列表 / 详情 / 搜索联想 / Tooltip 链接 / 首页分区卡**禁止各自手写 `<img>`**；`assetBaseUrl` 为空时直接走兜底不发请求。纯装饰场景（如首页分区卡）必须传 `decorative`（`alt=""` + `aria-hidden`，兜底色块不带 `role="img"`），避免图标首字母污染链接的可访问名称；`SiteSection.icon` 必须是图标库里确定存在的名字（新增前先对照 acore-resouces `/api/preview/icons`）。

## 5. 测试规范

- 页面级测试放 `tests/`（`*.test.tsx`），用 Testing Library 从用户视角断言（`findByText` / `getByRole`），禁止断言实现细节。
- 网络一律 `vi.stubGlobal('fetch', …)` 打桩，零真实请求；`QueryClient` 在测试中关闭 `retry`。
- 筛选栏的 `<option>` / 面包屑会与表格单元格同名（如「世界首领」「#30641」），断言用 `within(row)` 收窄或 `getAllByText` 计数，不要依赖全文 `getByText` 唯一性。
- 布尔筛选项经 `apiGet` 序列化为 `isBoss=true`（不是 `1`），断言 URL 时以此为准；多选 chips（品质 / 槽位）序列化为 CSV（`quality=4,5`），单选不带逗号。
- 渲染一律包 `<MemoryRouter>` + `<LocaleProvider>`（Provider 依赖 `useSearchParams`）；`tests/setup.ts` 每个用例后清空 localStorage，避免语言持久化串扰后续用例。
- `ItemLink` / `NpcLink` 的可访问名称 = 当前语言主名 + 另一语言副名（如「巫妖王The Lich King」，带图标占位时前缀为图标首字母），断言链接用正则或 `textContent`，不要依赖精确 name；`decorative` 图标（首页分区卡）被 `aria-hidden` 隐藏，`queryByRole('img')` 查不到，断言 DOM 用 `container.querySelector('img')` 或 `getByText(首字母)`。
- 站名 / 导航菜单 / 分区入口以 `lib/site.ts` 为唯一来源，测试里不得硬编码站名；新增导航项先改 `NAV_ENTRIES`，再按 `key` 点亮首页分区。
- 每个页面至少覆盖：成功渲染、接口失败、无输入/空态三类路径。

## 6. 任务完成后检查清单

1. `pnpm --filter @acore-wowdb/web typecheck`
2. `pnpm --filter @acore-wowdb/web test`
3. `pnpm --filter @acore-wowdb/web build`（确认产物可被 server 静态托管）
4. 新增路由 / 业务域时同步更新 `src/app/App.tsx` 与 `docs/arch/00` 目录树
