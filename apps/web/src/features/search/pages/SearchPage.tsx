import { useSearchParams } from 'react-router';

import { env } from '../../../lib/env';
import { qualityColor } from '../../../lib/quality';
import { useSearch } from '../hooks';

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const keyword = params.get('q') ?? '';
  const trimmed = keyword.trim();
  const { data, isPending, isError } = useSearch({ q: keyword });

  return (
    <section className="space-y-4">
      <h1 className="text-xl font-bold text-[#ffd100]">全站搜索</h1>

      <input
        type="search"
        value={keyword}
        onChange={(event) => {
          const next = event.target.value;
          setParams(next ? { q: next } : {}, { replace: true });
        }}
        placeholder="输入物品 / NPC / 任务 / 法术名称"
        className="w-full max-w-md rounded border border-[#2a2d33] bg-[#12151a] px-3 py-2 text-sm outline-none focus:border-[#ffd100]"
      />

      {trimmed === '' && <p className="text-sm text-[#7d7a70]">请输入关键词开始搜索。</p>}
      {trimmed !== '' && isPending && <p className="text-sm text-[#a39f93]">加载中…</p>}
      {isError && (
        <p className="text-sm text-[#ff6b6b]">
          搜索接口尚未就绪（M1a 待实现：GET {env.apiBaseUrl}/search）。
        </p>
      )}

      {data && data.items.length === 0 && <p className="text-sm">未找到匹配结果。</p>}

      {data && data.items.length > 0 && (
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-[#2a2d33] text-left text-[#a39f93]">
              <th className="py-2">名称</th>
              <th className="py-2">类型</th>
              <th className="py-2">物品等级</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((hit) => (
              <tr
                key={`${hit.entityType}:${hit.entityId}`}
                className="border-b border-[#1b1e23] hover:bg-[#12151a]"
              >
                <td className="py-2" style={{ color: qualityColor(hit.quality) }}>
                  {hit.nameZh}
                </td>
                <td className="py-2 text-[#a39f93]">{hit.entityType}</td>
                <td className="py-2 text-[#a39f93]">{hit.itemLevel}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
