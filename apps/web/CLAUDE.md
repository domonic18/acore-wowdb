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
├── app/            # App（Router：/、/items、/item/:id、/compare、/npcs、/npc/:id、/zones、/zone/:id、/objects、/object/:id、/quests、/quest/:id、/spells、/spell/:id、/mounts、/search、/item-sets、/item-set/:id、/achievements、/achievement/:id、/factions、/faction/:id、/skills、/skill/:id、/events、/event/:id、/titles、/title/:id、/currencies、/currency/:id、/admin/traffic（运营统计隐藏路由，不进导航）、* → NotFoundPage + QueryClientProvider）、AppShell（sticky 顶栏导航 + 移动端抽屉 + ?embed=1 Layout + 对比栏挂载与底部留白）、ScrollToTop（pathname 变化滚顶）、PageBeacon（pathname 变化时经 `lib/beacon` 上报业务页面访问，`/admin*` 不上报）、SiteFooter（版权 + 版本 / 构建 / 数据更新时间）、theme.css（@theme 设计 token + keyframes + 全局 focus-visible / 滚动条 / reduced-motion）
├── components/     # 跨页公共组件：SiteLogo、SiteSearchBox（顶栏 / 首页，200ms 防抖联想下拉，↑↓/Enter/Esc）、NavMenu（一级链接 + ▾ 子菜单，open = hovered || pinned；没有一级页面的「更多」整项是展开按钮）、LocaleMenu（语言菜单）、MobileNav（窄屏抽屉，lg 以下汉堡按钮，Esc / 遮罩 / 路由变化关闭）、
│                   #   ui/（基础控件与骨架，禁止页面再手写样式常量；`cn` 只是字符串拼接、不做工具类冲突合并，同类属性以后出现的 / 更细粒度的为准——想覆盖内边距不要靠 `p-0` 压 `px-*`）：Button / IconButton（primary|secondary|ghost|danger；IconButton 不叠加 SIZES 内边距，`p-0` + 固定 `h-8 w-8` / `h-6 w-6`）、Badge、Card、Section（面板 + 标题 + count/action）、Field、TextInput、SelectField（保留原生 select）、Checkbox（保留原生 checkbox + peer 自绘）、Chip（aria-pressed）、Tabs（role=tab）、Skeleton / SkeletonRows / SkeletonDetail / Spinner、EmptyState、ErrorState、Breadcrumbs、PageHeader、Pagination（页码窗口 + 省略号 + 首末页 + 跳页）、Lightbox（预览图灯箱）、Dialog、Table（TABLE_WRAPPER_CLASS / TR_CLASS / TD_CLASS / DataTable；全站 24 张表唯一出口——`TABLE_CLASS` 带 `min-w-max lg:min-w-0`：lg 以下按内容自然宽度排、靠外层 `overflow-x-auto` 面板内横向滚动，不压缩列宽（否则中文名被挤成一字一行）；lg 及以上拉伸填满面板，页面不得再给 `<table>` 另设宽度类）、Detail（Fact / FactGrid / DetailSection / SubHead / Dash）、DetailStatus / DetailLoading、FilterPanel、
│                   #   DictLink（套装 / 成就 / 阵营 / 专业 / 事件 / 头衔 / 货币的站内链接，无浮窗；`isDictEntityType` 按 `EntityType` 收窄，详情路径由 shared `entityDetailPath` 生成）、ItemSetBonusList（套装加成：阈值 + 法术链接 + 描述，套装详情与物品详情共用）、
│                   #   EntityLinks（Wowhead 外链 + 「链接」对话框：页面 URL / BBCode / 游戏内代码 + 复制）、EntityLink（按 `EntityType` 统一分发到 ItemLink / NpcLink / ObjectLink / QuestLink / SpellLink / ZoneLink / DictLink；`type` 为 null 退化为纯文本）、ItemIcon、Pager、ListPageLayout（列表页统一骨架：标题 + 筛选 + 内容态 + 分页）、ZoneLink（区域链接，无浮窗）、
│                   #   DropsTable / SpawnsTable（掉落 / 包含于 / 分解产物 / 刷新点表共用；DropsTable 支持 `hideLootMode` 与自定义表头键，行契约 `DropsTableRow`）、VendorCells（VendorPrice / VendorStock / VendorRestock）、
│                   #   EntityQuests（EntityQuestsPanel：NPC / 物体「任务」区；ItemQuestsPanel：物品任务区）、
│                   #   ZoneMap（区域地图：按 zoneId（多层带楼层）加载 `${assetBaseUrl}/maps/<zoneId>[-<floor>].png`，`MapPin { xPct, yPct, floor?, label, tone? }` 百分比绝对定位（标记点是 10px 的 `MapPinDot`：同色系 radial-gradient 宝石质感（左上高光 → 基色 → 暗边）+ 深色描边与投影，点击热区 16px；不要放大成光晕圆圈或换成扁平纯色点） + 楼层切换 + 图例；assetBaseUrl 为空降级为地图路径文本、贴图 onError 显示「该区域暂无地图」，任何情况都不回退显示世界坐标）、SpawnMapPanel（刷新点地图：把带 `areaX / areaY` 的 spawns 按 zoneId + floor 分组，多区域 / 多楼层用 Button 切换，pin 带序号并与列表行选中态联动）、ActiveFilterBanner（菜单 / 其它页面带入而筛选栏没有对应控件的 URL 筛选提示条 + 清除按钮）、
│                   #   ClassIcons（ClassIconRow：职业位掩码 → `classicon_*` 图标 + 职业名 chip）、NpcRankIcon（精英 / 首领 / 稀有排名图标 + BossBadge）、SideIcon（SideLabel：阵营 side 图标标签）、ZoneIcons（ZoneTypeIcon 区域类型 / ExpansionIcon 资料片图标）、CompareTray（底部常驻对比栏，有已选物品时出现，跳转 /compare?ids=…，?embed=1 不挂载）/ CompareToggleButton（物品列表 / 详情页的对比开关，同槽位自动开启新一轮对比、满 4 件禁用）、
│                   #   EntityPreviewsPanel（NPC / 法术 / 物品详情的生态预览图区：previews 为空不渲染、assetBaseUrl 为空降级为图片键文本、否则 `<img loading="lazy">` + 外链原图 + figcaption + 点击开 Lightbox 灯箱）、EntityModelPanel / ModelViewer（3D 模型预览：EntityModelPanel 在 model 为空时不渲染、assetBaseUrl 为空降级为模型路径文本、否则 React.lazy 加载 ModelViewer；createViewer 核心在 lib/m2/viewer/create-viewer.ts，ModelViewer 为 vanilla three + OrbitControls，按 M2 材质语义分层着色（混合模式 / 单双面 / unlit）、三点光 + RoomEnvironment 环境光 + ACES 色调映射、mipmap + 各向异性过滤、包围盒按宽高比取景、径向渐变舞台与接触阴影，支持 stand / walk / run 内嵌动画切换（0.2s 交叉淡化）、自动旋转、线框、重置视角（控件条用 ui/SelectField / Checkbox / Button）与 WebGL 不可用降级；反射层（`layer>0` 且纹理名含 `reflect` 的批次）按视图空间反射向量采样球面贴图叠加；材质按物品 / 生物分档（粗糙度 / 金属度 / 环境强度）；渲染循环随 IntersectionObserver（离屏）与 `visibilitychange`（隐藏）暂停，BLP 解码结果模块级缓存（32MB 上限 LRU），平均帧耗时连续超 30fps 预算时逐级下调设备像素比（最低 1））、tooltip/{api,hooks,TooltipCard（结构化行渲染：`text` 完整纯文本回退 + 可选 `right` 两端对齐 / `small` 灰色小字后缀 / `copper` 金币行「label + MoneyCoins」/ `socket` 行首 SocketIcon / `parts` 多色段 / `indent` 缩进 / 空行占位；头部 44px `ItemIcon size="xl"` decorative，`iconPlacement='outside'` 时经 `absolute right-full mr-3` 悬于卡片左上角外侧（Wowhead 样式），`inline` 内联在名字左侧；web 图标仍只走 `ItemIcon` 的 `assetBaseUrl` 拼装，忽略载荷 `iconUrl`）、TooltipTrigger（120ms 悬停延迟 + 进场 / 退场动画、role=tooltip；左右钳位在渲染期按锚点与载荷计算，卡片左缘 ≥ `TOOLTIP_ICON_OVERHANG_PX`(56) 且载荷带图标才外置，否则内联）、MoneyCoins（数字在前 + 14px 内联 SVG 金 / 银 / 铜圆，只出非零档，`sr-only` 保留完整文本）、SocketIcon（16px 内联 SVG：多彩紫 / 红 / 黄 / 蓝）,ItemLink,NpcLink,ObjectLink,QuestLink,SpellLink}
├── features/       # 业务域自治（每个域 api / hooks / components / pages）：home/、items/（列表筛选栏支持菜单带入的 CSV 子类合成选项 + 雕文大 / 小 + 对比开关列；详情页对比开关与 `components/` 分区组件（ItemSpellsSection / ItemRecipesSection / ItemSourcesSection / ItemSourceRef / ItemVendorsSection / ItemContainedInSection）；对比页 /compare 与 compare-model 差值表）、npcs/（列表 + 详情：刷新点地图 / 掉落 / 出售 / 训练 / 任务）、zones/（区域列表 + 详情：区域地图（实例楼层切换）/ 子区域 / 生物 / 物体；`ZoneDisabledBanner` 运营禁用横幅 + 列表「未开放」徽章）、
│                   #   objects/（物体列表 + 详情：刷新点地图 / 掉落 / 任务）、quests/（任务列表 + 详情：任务地点地图（POI 点位）/ 系列 / 目标 / 任务文本 / 奖励 / 发布者；详情组件在 components/（ObjectiveRow / SeriesList / RewardItem / RelatedRefLink / RelatedRefList / IconValue），目标文本取值 `quest-text.ts` `pickObjectiveText`）、
│                   #   spells/（法术列表 + 详情：基础信息 / 施法数据 / 效果 / 材料 / 关联 / 浮窗预览；详情组件在 components/（SpellRefList / SpellItemList / CastByNpcList / TrainerList / EffectCard））、mounts/（坐骑列表，URL `type=ground|flying` → API `mountType`）、search/（联想 + 按类型分 tab 的结果页）、
│                   #   dicts/（七类字典：套装 / 成就 / 阵营 / 专业 / 事件 / 头衔 / 货币的列表 + 详情——api / hooks / rep-rank / components（DictDetailFrame 骨架 + 三态 gate、DictListLayout、DictFilterBar、CategorySidebar 成就树 / 平铺分类、CategoryRef）/ pages；列表筛选状态经 `lib/list-url-state`）、traffic/（运营访问统计 `/admin/traffic`：token（sessionStorage `wowdb:traffic-token`）/ api（`apiGetRaw` + Bearer 头）/ model（区间构造、`summarizeTraffic` 消费契约 `business` 段：零填充小时 PV 序列、跨小时累加热门页面 / 功能 / 搜索词、北京日 PV / UV）/ hooks / components（TrafficTokenGate 密码门禁、TrafficHourlyBars 纯 CSS 单柱）/ pages；404 = 服务端未配置令牌、401 = 清令牌回门禁）、not-found/（NotFoundPage：404 文案 + 全站搜索 + 常用入口 + 返回首页）
├── lib/            # env（VITE_*）、api（唯一 HTTP 出口；数组参数序列化为 CSV；`apiGet` 走 `env.apiBaseUrl` 且**不带自定义头**，`apiGetRaw(absolutePath, query, { headers })` 是唯一允许携带 Authorization 头的出口，当前只有 `features/traffic` 使用——同源绝对路径，不放任何 `VITE_*` 密钥）、beacon（`sendBeacon` 业务上报：`POST ${apiBaseUrl}/beacon`，keepalive + 失败静默；页面访问由 `app/PageBeacon` 触发，搜索词由 `SearchPage` 在 800ms 防抖且总览成功后上报含 `empty` 标记）、compare（对比栏外部 store：useSyncExternalStore + localStorage `wowdb:compare`，同槽位校验 / 上限 4 件 / 基准置顶；纯状态层不依赖 react-router，供 AppShell / 列表 / 详情 / 对比页共用）、i18n/（index：LocaleProvider + useLocale + t / tn；messages.zh-CN 基准字典 + messages.en-US 同键字典）、site（站名 / 版权 / 分区入口 `SITE_SECTIONS` / 热门搜索等品牌常量，均为 LocaleText）、site-nav（从 site 拆出的导航树：`NavNode` / `NavEntry` / `NAV_ENTRIES` / `getNavEntries`，消费方从 lib/site-nav 取）、site-meta（站点元信息 `getSiteMeta` / `useSiteMeta`：首页与页脚共用的全局元信息，不属任何业务域）、url-params（列表页 URL 查询串解析 / 构造 `parseOptionalInt` / `parseIntList` / `parsePage` / `parseBoundedInt` / `parseEnum` / `buildListParams`）、list-url-state（`useListUrlState`：全部列表页共用的筛选 URL 状态，改筛选回第 1 页、与默认值相同的参数不进 URL）、pagination（`totalPages(total, pageSize)` 至少 1 页）、nav-data（导航静态数据：`NavRef { id, zh, en }` / `NavIconRef` 双语表——大陆 / 各资料片区域 / 副本 / 战场 / 竞技场、职业、技能线（专精 / 种族 / 宠物 / 专业）、生物类型 / 家族、阵营父节点、成就分类树、物体技能筛选、任务分类 sort，`findNavZone / findNavSkillLine` 供筛选条按 ID 回显名称）、class-icons（`PLAYER_CLASS_IDS` / `classIdMask` / `classIdsOfMask` 直接 re-export 自 `@acore-wowdb/shared`——全位 / 覆盖全部已知职业位（ICC 装备的 32767）= 不限返回空数组，本地不得再写第二份；`classicon_*` 图标名映射留在本地）、use-debounced-value、use-page-title（document.title）、quality（品质色 qualityColor / 精英类型色 rankColor / 法术学派色 schoolColor；`GOLD_HEX` 是内联 style 用金色 #ffd100 的单一出口，与 theme.css `--color-gold` 同值）、m2/（3.3.5a M2 解析库 + `viewer/create-viewer.ts` three.js 场景装配核心，边界见 `m2/README.md`：parser（MD20 v264 + SKIN）、geometry（子网格几何 / 蒙皮权重）、skeleton（骨架子节点）、animation（内嵌动画关键帧 → AnimationClip，外链 .anim 返回 null）、animationIds（动画 ID 查找表 stand / walk / run / flight）、material（M2 材质语义：混合模式 / 光照 / 双面 → three 材质、纹理槽解析、反射层识别、纹理槽 → URL）、coordinates（M2 → three 坐标轴转换）、camera（模型包围盒 / 相机取景）、blp（re-export `@acore-wowdb/shared` 的 BLP2 解码器并封装为 RGBA DataTexture；解码逻辑下沉到 shared 供 `wowdb-sync assets maps upload` 复用）；viewer/create-viewer.ts 是唯一直接操作 three 渲染器 / 场景 / 动画循环与 COS 模型 fetch 的地方，ModelViewer 只负责 React 生命周期与控件）
├── main.tsx        # 入口
└── vite-env.d.ts
public/             # favicon.svg（单一图案来源，SiteLogo 与 <link rel="icon"> 共用）
tests/              # 页面级 / 组件级集成测试（AppShell / MobileNav / HomePage / SearchPage / ItemListPage / ItemDetailPage / Compare / ItemIcon / NpcListPage / NpcDetailPage / ZoneListPage / ZoneDetailPage / ObjectListPage / ObjectDetailPage / QuestListPage / QuestDetailPage / SpellListPage / SpellDetailPage / MountListPage / DictsPages / GameIcons（ClassIconRow / NpcRankIcon / SideIcon / ZoneIcons）/ TooltipCard（纯文本回退 / 金币档位 / 双列 / 插槽 / 多色段 / 小字后缀 / 头部图标外置与内联）/ ZoneMap/ ZoneMap.assets / SpawnMapPanel / SiteSearchBox / EntityLinks / EntityModelPanel / EntityPreviewsPanel / EntityPreviewsPanel.assets / UiComponents / NotFoundPage / TrafficAdminPage / i18n，RTL + jsdom；渲染一律包 MemoryRouter + LocaleProvider）
```

**实体链接约定**：跨页跳转一律用 `components/tooltip/` 的 `ItemLink` / `NpcLink` / `ObjectLink` / `QuestLink` / `SpellLink`（自带悬浮 Tooltip + 按品质 / 精英类型 / 学派着色）或 `components/ZoneLink`（区域无浮窗），业务页不得手写 `<Link to="/item/…">`；套装 / 成就 / 阵营 / 专业 / 事件 / 头衔 / 货币一律用 `components/DictLink`（`type` 取 `DictEntityType`，套装的键是 `'item_set'`——与 `@acore-wowdb/shared` 的 `EntityType` 一致，路由段 `/item-set` 由 shared 决定）；`NpcLink` 的 `rankType` 缺省 0（白），检索表命中行没有该字段时用缺省即可。区域名 DTO 同时带 `nameZh / nameEn`（`nameEn` 可能空），一律经 `ZoneLink` 内的 `useEntityName` 展示，不要在页面里拼接语言分支。

**站点路径唯一出口**：14 种实体的 `/item/:id` 式详情路径只从 `@acore-wowdb/shared` 的 `entityDetailPath(entityType, id)` 生成（坐骑复用 `/spell/:id`；需要透传原始 id 串的兼容重定向用 `entityDetailSegment`），列表页段 `/items` 等的真相源是 shared `ENTITY_LIST_SEGMENTS`（`entityListPath(entityType)`）。`App.tsx` 的路由声明由 `app/app-routes.test.ts` 契约测试双向绑定两张表（每个详情段 ↔ 一条 `/:id` 路由、每个列表段 ↔ 一条精确路由）——业务代码禁止再手写 `` to={`/x/${id}`} `` 模板或另建路径表（web / server 的 MCP、Tooltip、compat 与访问统计归类同源）；`lib/site.ts` 导航的 `to` 列表页字面量经该契约测试间接保证目标路由存在。

**依赖方向（强制，ESLint `wowdb-web/layer-boundaries` 静态阻断）**：
- 层级序 `app/ → features/<domain>/ → components/ → lib/`，**只能向下依赖**：`features` 禁止 import `app/`，`components` 禁止 import `features/` 与 `app/`，`lib/` 禁止 import 上面三层（规则按解析后的真实路径判定层级，相对路径 `../../site/hooks` 这种写法同样会被拦；`src/` 根的 `main.tsx` 是组装根，不受约束）。
- `features/A` 禁止 import `features/B` 内部文件；跨域复用必须下沉到 `components/` 或 `lib/`。
- 唯一特许：`components/SiteSearchBox` 是全站搜索入口，允许 import `features/search`（联想）；特许只认 `components/SiteSearchBox.tsx` → `features/search`。
- 禁止导入 `@acore-wowdb/db`、`apps/server`、`apps/sync` 及任何 `node:*` 模块（ESLint 静态阻断）。
- 仅可依赖 `@acore-wowdb/shared`（契约与常量）。

**顶栏下拉（`NavMenu` / `MobileNav`）**：一级文字始终是链接（点击即跳转），旁边的 ▾ 按钮负责展开；`open = hovered || pinned`——悬停与点击分开记状态，点击只做 pin 切换，否则鼠标用户悬停展开后再点 ▾ 反而会收起。Esc / 焦点移出 / 点击菜单项均解除 pin。**点击任意菜单项 / 一级链接后进入 `dismissed`**：鼠标仍停在菜单区域内也不重新展开（否则悬停用户点完必须把鼠标移出去菜单才收起），移出再进入才恢复。没有 `to` 的条目（「更多」）整项是 `<button aria-haspopup="menu">`，下拉里没有「全部 X」项。**顶栏间距**：所有一级入口（含无子菜单的「坐骑」）都保留同宽的 caret 占位区（`CARET_ZONE_CLASS`），入口之间由同一容器的 `gap-x-2` 等距排布，最后一个入口与右侧搜索框之间只隔外层的 `gap-x-3`。

**多级导航模型（对标 nfuwow）**：`lib/site.ts` 的 `NavNode { key, label: LocaleText, to?, icon?, children? }` 递归树（`NavEntry extends NavNode` 为一级），`NAV_ENTRIES` 静态声明 12 个一级入口（物品 / 套装 / NPC / 地区 / 道具 / 任务 / 法术 / 专业 / 阵营 / 成就 / 坐骑 / 更多），全部标签双语静态化，分组数据来自 `lib/nav-data.ts`；`getNavEntries(locale)` 供渲染取值。`NavMenu` 把带children的 children渲染为**多列分组面板**：每个复合节点是一列 `<section>`（组标题有 `to` 时是 `role=menuitem` 链接，没有 `to` 时 `role=presentation` 不可点击），叶子为 `role=menuitem` 链接，叶子多时列内 grid 多列 + 面板限宽内部滚动；`NavNode.icon` 用 `ItemIcon`（decorative）渲染，图标名必须是图标库里确定存在的名字。`MobileNav` 手风琴支持任意深度（按节点 key 记录展开态，叶子是链接）。**菜单叶子必须指向非空列表**：列表恒为 `EXCLUDE_FOR_LISTVIEW` 的分类（护甲精通 / 武器技能 / 语言法术、书籍 / 陷阱物体）不进菜单或改指专业字典（`/skills?category=…`）。测试按 role 断言（`menuitem` / `button "${label}子菜单"`，同名分组用 `getAllByRole`），页面路由在 `renderShell` 里按需登记。

**列表页筛选只住 URL + 菜单带入参数**：各域 `list-url-state` 继续遵循「筛选只住 URL、与默认值相同的参数不进 URL」；菜单会带入筛选栏没有对应控件的参数（任务 `zoneId` / 法术 `skillLineId` 等），由 `components/ActiveFilterBanner` 按 `nav-data` 回显名称并提供清除，物品列表对 CSV 子类（`subclass=15,13,0,4,7`）在下拉里合成一个受控选项；新增可筛选参数必须同时补契约（`packages/shared`）、仓储（`apps/server`）、`list-url-state` 与页面筛选栏 / 横幅。

**详情页外链小件（`EntityLinks`）**：Wowhead 外链固定 `https://www.wowhead.com/wotlk/<type>=<id>`（`target=_blank` + `rel="noopener noreferrer"`）；「链接」对话框内容由纯函数 `buildEntityCodes(ref, origin)` 生成（页面 URL / BBCode / 游戏内代码，物品按品质着色、任务用 `|Hquest:{id}:{level}|h`（`level` 缺省 0）、法术用 `|cffffd100|Hspell:{id}|h`、`nameEn` 非空时附英文代码），格式改动必须先改 `tests/EntityLinks.test.tsx` 的黄金断言。

**字典页（`features/dicts`）**：列表筛选只住 URL 查询串（统一 `lib/list-url-state` 的 `useListUrlState` 与 `lib/url-params` 的 `parseBoundedInt` / `parseOptionalEnum`，改筛选一律回第 1 页，与默认值相同的参数不进 URL，非法值回落而不是透传接口）；详情页先过 `useDictDetailGate`（无效 ID → 不发请求；404 → 未找到；其余 → 加载失败），ID 经 `detailIdParam` 只认正整数。分类侧栏是按钮不是链接（选中态 `aria-pressed`），成就树按 `parentId` 缩进、专业 / 货币按 `CategoryCount` 平铺（`id=0` 显示「未分类」）。物品详情的「所属套装」区读 `/items/:id/item-set`（hook 放在 `features/items`，`features/dicts` 不得被其它域反向引用），加成列表复用 `components/ItemSetBonusList`。

**视觉 token 与基础控件（`app/theme.css` + `components/ui/`）**：颜色 / 字体 / 圆角 / 阴影 / 动画只从 `app/theme.css` 的 `@theme` 取（`canvas / panel / panel-raised / panel-hover / edge / edge-subtle / gold / gold-bright / gold-dim / ink / ink-soft / ink-muted / danger / danger-bg / danger-edge / success`、`font-display`、`rounded-panel`、`shadow-panel / shadow-glow / shadow-pop`、`animate-fade-in / fade-out / fade-in-up / scale-in / shimmer`）；页面禁止新增硬编码 hex（数据驱动的品质 / 学派 / 精英色除外；无品质色实体的金色与学派色兜底一律 `lib/quality.GOLD_HEX`，不得再写 `#ffd100`）。列表分页默认页大小用 shared `PAGINATION.defaultPageSize`（20）、上限 `PAGINATION.maxPageSize`（50），总页数统一 `lib/pagination.totalPages`，页内 `Math.max(1, Math.ceil(total / pageSize))` 不再手写。控件一律组合 `components/ui/`：`SelectField` / `Checkbox` 必须保持原生 `<select>` / `<input type="checkbox">`（role 契约），`Tabs` 保持 `role=tab`，`Dialog` / `Lightbox` 保持 `role=dialog` + `aria-modal` + Esc 关闭；列表页统一走 `components/ListPageLayout` + `ui/Pagination`（页码窗口 + 首末页 + 跳页，取代仅上下页）、详情页统一走 `ui/PageHeader`（标题块 `basis-48` + 操作区同一 flex-wrap 行：窄屏放不下时操作按钮换到标题下方、仍在图标右侧，绝不把标题挤成一字一行；操作区不要加 `ml-auto`，标题块 `flex-1` 已把它推到右侧）+ `ui/Section` / `ui/Detail`；空态 / 加载 / 失败分别用 `EmptyState` / `Skeleton*` / `ErrorState`（保留既有空态与 `DetailStatus` 文案键）。未知路由由 `features/not-found` 兜底。

**游戏内地图（`components/ZoneMap` / `SpawnMapPanel`）**：位置一律用游戏内地图 + 标记展示，**任何页面不得再渲染世界坐标（x / y / z）或 `#mapId` 文本**。贴图键 `${assetBaseUrl}/maps/<zoneId>.png`（多层区域 `<zoneId>-<floor>.png`，最低楼层同时别名 `<zoneId>.png`），由 `wowdb-sync assets maps upload` 从 MPQ 的 WorldMap 贴图 4×3 拼图经 ffmpeg 转 PNG 上传 COS；pin 坐标是 `wowdb_spawns.area_x / area_y`（0~100 百分比投影，服务端 DTO `areaX / areaY`）与任务 `detail_json.poi[].points[].areaX / areaY`。降级：`assetBaseUrl === ''`（单测）显示地图路径文本不发请求；贴图 `onError`（部分经典副本确无贴图）显示「该区域暂无地图」；无投影坐标的 spawn 不进地图但仍留在 `SpawnsTable`（区域 ZoneLink + 楼层 + 刷新时间 + 相位，无坐标列）；任务 POI 的 `zoneId` 为空时忽略该 POI，全部不可用则整块不渲染。`ZoneMap` 测试覆盖降级分支，`<img>` / pin 分支在 `tests/ZoneMap.assets.test.tsx`（显式 `vi.mock('../src/lib/env')`）。

**运营禁用展示（`CU_FLAGS.SERVER_DISABLED`）**：弃用物品（`cuFlags & SERVER_DISABLED`）与核心 `disables` 任务（`quest.serverDisabled`）在详情页标题下打红色「已禁用」徽章（物品徽章优先级：已禁用 > 无掉落来源 > 占位 / 内部；任务命中禁用时不再显示「内部 / 不可接」），列表 / 搜索 / 联想不出现这类实体；区域不隐藏——列表行打「未开放」（`zones.disabledBadge`），详情在 `PageHeader` 下渲染 `features/zones/components/ZoneDisabledBanner`（`aside[role=note]`：来源「核心禁用表 / 区域封禁」、仅 disables 来源显示「生效难度」（位掩码全覆盖时显示「全部难度」）、备注非空才显示），直达链接的用户据此判断不要前往。徽章文案 `items.detail.serverDisabled` / `quests.badge.serverDisabled`。

**运营访问统计页（`features/traffic` → `/admin/traffic`）**：隐藏路由（`lib/site.ts` 导航不登记），直接消费服务端 `GET /api/internal/traffic`（契约 v1 `trafficExportSchema`）的 `business` 业务口径段（旧载荷缺 `business` 按空数据处理）。令牌由运营者手动输入、只住 sessionStorage `wowdb:traffic-token`，刷新页不丢、关标签即失效；401 时派生 `invalid` 回到门禁并清令牌（effect 里只做清存储，不在 effect 里 setState），404 显示「导出功能未开启」（服务端未配置导出令牌），其余错误 `ErrorState` 可重试。页面展示：汇总卡（页面 PV、日 UV 合计、搜索次数、无结果搜索、最新日 PV / UV）、每小时页面访问柱状图、热门页面（含占比）、功能使用（实体类型映射业务大类名，`search / compare / home / other` 走字典，未知显示「未知」）、搜索词（原始文本 + 次数 + 无结果次数，兜底词 `__other__` 显示「其他搜索词」）、每日访问（北京时间，PV / UV）。区间 24h / 3d / 7d 由 `buildRange` 取 `to = ceil(now)` 整点、左闭右开，所以末桶恒为计数中的当前小时（`partial`，柱子半透明）；小时序列按 `payload.range` 零填充；旧技术请求口径（kind / status / bot）不再展示。

**详情页「游戏内浮窗预览」区（`components/tooltip/TooltipPreviewSection`）**：物品 / NPC / 法术 / 物体 / 任务详情的浮窗预览统一走该组件——与右侧 `FactGrid` 共用 `SECTION_CLASS` 外框与同款 `SectionTitle`，并以 `h-full` 填满 grid 行高，使左右两栏上下边缘对齐；`TooltipCard` 以 `layout="block"` 渲染（占满容器宽度）。详情页不得再各自手写预览区外框。

**生态预览图（`components/EntityPreviewsPanel`）**：物品 / NPC / 法术详情 DTO 内嵌 `previews`（`EntityPreview[]`），统一由 `EntityPreviewsPanel` 渲染（空数组整块不渲染），详情页不得各自重写预览图区。资产域配置时按 `${env.assetBaseUrl}/previews/${key}` 渲染 `<img loading="lazy">`（外链原图、`figcaption` 显示 `label`，`label` 为空用序号兜底 alt），点击图片打开 `ui/Lightbox` 灯箱（多图 ← → 切换 / 计数 / 图注 / 原图链接，修饰键点击仍走新标签），`assetBaseUrl` 为空（单测）降级为图片键文本不发请求；图片对象由 `wowdb-sync assets previews upload` 同步到 COS。

**装备横向对比（`lib/compare.ts` + `CompareToggleButton` / `CompareTray` + `features/items/ItemComparePage`）**：对比栏状态由 `useSyncExternalStore` + `localStorage` 的 `wowdb:compare` 持久化（上限 `COMPARE_MAX_ITEMS = 4`；加入不同 `inventoryType` 物品时自动以新物品开启新一轮对比；重复加入无操作）；`AppShell` 在有已选物品且非 `?embed=1` 时底部挂载 `CompareTray` 并给 `<main>` 增加底部留白；`/compare?ids=1,2,3` 的 URL 是页面唯一数据源（`parseIds` 只认正整数、去重、截断到 4 件），数据走 `useQueries` + `fetchItemDetail` 复用既有 `/api/v1/items/:id`，插槽奖励按既有契约显示 `法术 #{id}`（`socketBonus` 实为 SpellItemEnchantment ID，无名称数据源）；差值表由纯函数 `features/items/compare-model.ts` 的 `buildCompareSections` 生成（基准 = 第 0 列，数值行输出 `(+N)` 差值并按正负着色，文本行 `differs` 标差异；`statList` 按 ItemModType 合并后对比），附魔 / 已镶嵌宝石无数据源不参与对比（偏离项：仅对比宝石槽位与插槽奖励）。**对比状态是对比页与列表 / 详情页共享的本地状态，不写入 URL 以外；测试 `tests/Compare.test.tsx` 覆盖 store / 对比栏 / 空态 / 成功差值 / 非法 ids / 部分失败 / 全部失败重试。**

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
9. **3D 模型预览（`lib/m2` + `components/ModelViewer` + `components/EntityModelPanel`）**：物品详情页与 NPC 详情页的 3D 预览统一走 `EntityModelPanel`（`model === null` 整块不渲染；`assetBaseUrl === ''` 降级为模型路径文本不发请求；否则 `React.lazy` 懒加载 `ModelViewer`，three.js 主包留在独立异步 chunk）。`lib/m2/viewer/create-viewer.ts` 直接 fetch COS 二进制资产 `${env.assetBaseUrl}/models/<key>.{m2,skin,blp}`（不走 `lib/api.ts`，仅该 viewer 核心豁免「UI 组件禁止裸调 fetch」；边界见 `lib/m2/README.md`），按 submesh 构建几何并绑定骨架，仅播放 M2 内嵌动画（stand 默认，可切 walk / run，切换带 0.2s 交叉淡化；外链 `.anim` 回退 bind pose），反射层走球面环境贴图叠加，材质按物品 / 生物分档，纹理槽解码失败直接跳过不阻塞渲染，`transparencyAnimationLookup` / `uvAnimationLookup` 暂未实现（静默按静态材质渲染），WebGL 不可用时展示降级文案、加载失败可重试。M2 解析沿用 `acore-resouces` 验证过的口径：M2→three 坐标轴转换、四元数 int16 解压、平移轨叠加 bind pose 骨骼局部位置；`blp.ts` 对未知编码 / 越界输入返回 null。`vitest.config.ts` 的 `include` 同时覆盖 `tests/**/*.test.tsx` 与 `src/**/*.test.ts`（`lib/m2/blp.test.ts` 就近单测），测试侧 `VITE_ASSET_BASE_URL` 为空串所以面板测试只断言降级分支、不加载 WebGL chunk。

**图标渲染只走 `components/ItemIcon`**（界面小图标只用 lucide-react，禁止页面手写 `<img>` / `<audio>`）：URL 拼装（`${env.assetBaseUrl}/icons/<icon>.webp`，`VITE_ASSET_BASE_URL` 编译期内联，图标源 = acore-resouces 整库经 `wowdb-sync assets upload` 同步到 COS）与失败兜底（首字母色块，色值来自 `quality` 或调用方传入的 `color`）只有这一处实现，任何列表 / 详情 / 搜索联想 / Tooltip 链接 / 首页分区卡**禁止各自手写 `<img>`**；`assetBaseUrl` 为空时直接走兜底不发请求。纯装饰场景（如首页分区卡）必须传 `decorative`（`alt=""` + `aria-hidden`，兜底色块不带 `role="img"`），避免图标首字母污染链接的可访问名称；`SiteSection.icon` 必须是图标库里确定存在的名字（新增前先对照 acore-resouces `/api/preview/icons`）。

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
