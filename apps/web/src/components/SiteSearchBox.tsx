import { type FormEvent, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';

const SIZE_CLASSES = {
  sm: 'w-full rounded border border-[#2a2d33] bg-[#0b0d10] px-3 py-1.5 text-sm outline-none focus:border-[#ffd100] sm:w-56',
  lg: 'min-w-0 flex-1 rounded-lg border border-[#2a2d33] bg-[#12151a] px-4 py-3 text-base outline-none focus:border-[#ffd100]',
} as const;

/** 顶栏 / 首页共用的搜索入口：只负责跳转 /search?q=…，查询由搜索页自己发起 */
export function SiteSearchBox({ size = 'sm' }: { size?: 'sm' | 'lg' }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const keyword = params.get('q') ?? '';
  // 输入框显示用户草稿，未编辑时跟随 URL 的 q；提交后草稿清空回到跟随状态
  const [draft, setDraft] = useState<string | null>(null);
  const value = draft ?? keyword;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = value.trim();
    setDraft(null);
    navigate(trimmed ? `/search?${new URLSearchParams({ q: trimmed })}` : '/search');
  }

  return (
    <form
      role="search"
      onSubmit={handleSubmit}
      className={size === 'lg' ? 'flex gap-2' : undefined}
    >
      <input
        type="search"
        aria-label="全站搜索"
        placeholder="搜索物品、NPC 名称或 ID"
        value={value}
        onChange={(event) => setDraft(event.target.value)}
        className={SIZE_CLASSES[size]}
      />
      {size === 'lg' && (
        <button
          type="submit"
          className="shrink-0 cursor-pointer rounded-lg border border-[#ffd100]/60 bg-[#1a1812] px-5 text-sm font-medium whitespace-nowrap text-[#ffd100] hover:bg-[#262218]"
        >
          搜索
        </button>
      )}
    </form>
  );
}
