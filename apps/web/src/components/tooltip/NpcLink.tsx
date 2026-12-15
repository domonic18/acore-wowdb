import { Link } from 'react-router';

import { ItemIcon } from '../ItemIcon';
import { TooltipTrigger } from './TooltipTrigger';
import { rankColor } from '../../lib/quality';

export interface NpcLinkProps {
  readonly id: number;
  readonly nameZh: string;
  /** 精英类型决定名称着色；检索表命中行没有该字段时缺省为普通（白） */
  readonly rankType?: number;
  readonly icon?: string;
  readonly showIcon?: boolean;
  readonly className?: string;
}

export function NpcLink({
  id,
  nameZh,
  rankType = 0,
  icon = '',
  showIcon = false,
  className = '',
}: NpcLinkProps) {
  const color = rankColor(rankType);
  return (
    <TooltipTrigger type="npc" id={id}>
      <Link
        to={`/npc/${id}`}
        className={`inline-flex items-center gap-2 hover:underline ${className}`}
        style={{ color }}
      >
        {showIcon && <ItemIcon icon={icon} name={nameZh} color={color} size="sm" />}
        <span>{nameZh}</span>
      </Link>
    </TooltipTrigger>
  );
}
