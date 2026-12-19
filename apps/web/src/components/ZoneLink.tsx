import { entityDetailPath } from '@acore-wowdb/shared';
import { Link } from 'react-router';

import { useEntityName } from '../lib/i18n';

export interface ZoneLinkProps {
  readonly id: number;
  readonly nameZh: string;
  /** 英文名为空时只显示中文名 */
  readonly nameEn?: string;
  readonly className?: string;
}

/** 区域没有游戏内浮窗（/tooltip/zone 未定义），只做站内跳转 */
export function ZoneLink({ id, nameZh, nameEn = '', className = '' }: ZoneLinkProps) {
  const name = useEntityName(nameZh, nameEn);
  return (
    <Link
      to={entityDetailPath('zone', id)}
      className={`inline-flex items-center gap-2 text-ink hover:underline ${className}`}
    >
      <span>{name.primary}</span>
      {name.secondary !== '' && <span className="text-xs text-ink-muted">{name.secondary}</span>}
    </Link>
  );
}
