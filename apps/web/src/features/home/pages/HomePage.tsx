import { Link } from 'react-router';

import { ItemLink } from '../../../components/tooltip/ItemLink';

const MILESTONES = [
  'M0 工程骨架：已完成（六包 Monorepo、35 张表 DDL、power.js 骨架、/healthz、CI/CD 与 Docker）',
  'M1a 核心闭环与首次上线：进行中（物品 + NPC 同步、列表/详情/掉落/搜索与站内 Tooltip 闭环已就绪）',
  'M1b 补齐 P0 资料库与复合筛选：待实现',
  'M2 完整对标 db.nfuwow.com/80/ 与对外 Tooltip：待实现',
  'M3 进阶体验（装备对比、3D 预览）：待实现',
];

export function HomePage() {
  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#ffd100]">acore-wowdb</h1>
        <p className="mt-2 text-sm text-[#a39f93]">
          AzerothCore 3.3.5a 游戏数据库 · 对外 Tooltip SDK · 只读 MCP 服务
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-sm">
        <Link
          to="/items"
          className="rounded border border-[#ffd100]/60 bg-[#1a1812] px-4 py-2 font-medium text-[#ffd100] hover:bg-[#262218]"
        >
          浏览物品数据库 →
        </Link>
        <Link
          to="/npcs"
          className="rounded border border-[#2a2d33] bg-[#12151a] px-4 py-2 text-[#e6e1d3] hover:border-[#ffd100]"
        >
          浏览 NPC 数据库 →
        </Link>
        <Link
          to="/search"
          className="rounded border border-[#2a2d33] bg-[#12151a] px-4 py-2 text-[#e6e1d3] hover:border-[#ffd100]"
        >
          全站搜索 →
        </Link>
        <span className="text-xs text-[#7d7a70]">示例：</span>
        <ItemLink id={49623} nameZh="影之哀伤" quality={5} icon="inv_axe_113" showIcon />
      </div>

      <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
        <h2 className="text-sm font-bold">当前迭代状态</h2>
        <ul className="mt-3 space-y-2 text-sm text-[#a39f93]">
          {MILESTONES.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-[#7d7a70]">状态真相源：docs/plan/development-plan.md</p>
      </div>
    </section>
  );
}
