import { entityDetailPath } from '@acore-wowdb/shared';
import { Link } from 'react-router';

import { useEntityName } from '../../lib/i18n';
import { schoolColor } from '../../lib/quality';
import { ItemIcon } from '../ItemIcon';
import { TooltipTrigger } from './TooltipTrigger';

export interface SpellLinkProps {
  readonly id: number;
  readonly nameZh: string;
  /** 英文名为空时只显示中文名 */
  readonly nameEn?: string;
  /** 等级描述（如「等级 1」），为空不显示 */
  readonly rankZh?: string;
  /** 学派位掩码决定名称着色；0 回落金黄色 */
  readonly schoolMask?: number;
  readonly icon?: string;
  readonly showIcon?: boolean;
  readonly className?: string;
}

export function SpellLink({
  id,
  nameZh,
  nameEn = '',
  rankZh = '',
  schoolMask = 0,
  icon = '',
  showIcon = false,
  className = '',
}: SpellLinkProps) {
  const name = useEntityName(nameZh, nameEn);
  const color = schoolColor(schoolMask);
  return (
    <TooltipTrigger type="spell" id={id}>
      <Link
        to={entityDetailPath('spell', id)}
        className={`inline-flex items-center gap-2 hover:underline ${className}`}
        style={{ color }}
      >
        {showIcon && <ItemIcon icon={icon} name={name.primary} color={color} size="sm" />}
        <span>{name.primary}</span>
        {name.secondary !== '' && <span className="text-xs text-ink-muted">{name.secondary}</span>}
        {rankZh !== '' && <span className="text-xs text-ink-muted">{rankZh}</span>}
      </Link>
    </TooltipTrigger>
  );
}
