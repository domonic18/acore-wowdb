# lib/m2 — 3.3.5a M2 模型解析与 three.js 装配边界

- **解析层**（`parser` / `geometry` / `skeleton` / `animation` / `animationIds` / `material` / `coordinates` / `camera` / `types` / `constants` / `blp`）：纯数据解析与 3.3.5a → three 坐标/材质语义映射，输入是字节或已解析 DTO，不依赖 React，不渲染 DOM。`blp` 只是 `@acore-wowdb/shared` BLP2 解码器的 DataTexture 封装，解码实现只有 shared 一份。
- **装配层**（`viewer/create-viewer.ts`）：唯一直接操作 three 渲染器、场景、动画循环与 COS 资产 fetch 的地方，导出 `createViewer(container, model)` 与 `ModelViewerHandle`。生命周期（挂载 / 卸载 / 重试 / 控件）由 `components/ModelViewer.tsx` 负责，后者是唯一允许懒加载本目录的 UI 入口（`EntityModelPanel`）。
- **依赖方向**：`lib/m2/**` 只能依赖 `@acore-wowdb/shared`、`lib/env` 与 three；禁止 import `components/`、`features/`、`app/`。`lib/` 下的 UI 组件层不得反向依赖本目录以外的 React 组件。
