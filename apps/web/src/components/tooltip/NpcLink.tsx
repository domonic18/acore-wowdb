import { entityDetailPath } from '@acore-wowdb/shared';
import { Link } from 'react-router';

import { useEntityName } from '../../lib/i18n';
import { rankColor } from '../../lib/quality';
import { ItemIcon } from '../ItemIcon';
import { TooltipTrigger } from './TooltipTrigger';

export interface NpcLinkProps {
  readonly id: number;
  readonly nameZh: string;
  /** 英文名为空时只显示中文名 */
  readonly nameEn?: string;
  /** 精英类型决定名称着色；检索表命中行没有该字段时缺省为普通（白） */
  readonly rankType?: number;
  readonly icon?: string;
  readonly showIcon?: boolean;
  readonly className?: string;
}

export function NpcLink({
  id,
  nameZh,
  nameEn = '',
  rankType = 0,
  icon = '',
  showIcon = false,
  className = '',
}: NpcLinkProps) {
  const name = useEntityName(nameZh, nameEn);
  const color = rankColor(rankType);
  return (
    <TooltipTrigger type="npc" id={id}>
      <Link
        to={entityDetailPath('npc', id)}
        className={`inline-flex items-center gap-2 hover:underline ${className}`}
        style={{ color }}
      >
        {showIcon && <ItemIcon icon={icon} name={name.primary} color={color} size="sm" />}
        <span>{name.primary}</span>
        {name.secondary !== '' && <span className="text-xs text-ink-muted">{name.secondary}</span>}
      </Link>
    </TooltipTrigger>
  );
}
