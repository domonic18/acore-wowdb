import { Link } from 'react-router';

export interface SoundLinkProps {
  readonly id: number;
  /** DBC 内部名（SoundEntries 无本地化列），原样展示 */
  readonly name: string;
  readonly className?: string;
}

/** 声音的站内链接（无 Tooltip） */
export function SoundLink({ id, name, className = '' }: SoundLinkProps) {
  return (
    <Link to={`/sound/${id}`} className={`text-[#ffd100] hover:underline ${className}`}>
      {name || `#${id}`}
    </Link>
  );
}
