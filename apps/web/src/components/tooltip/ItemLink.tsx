import { entityDetailPath } from '@acore-wowdb/shared';
import { Link } from 'react-router';

import { useEntityName } from '../../lib/i18n';
import { qualityColor } from '../../lib/quality';
import { ItemIcon } from '../ItemIcon';
import { TooltipTrigger } from './TooltipTrigger';

export interface ItemLinkProps {
  readonly id: number;
  readonly nameZh: string;
  /** 英文名为空时只显示中文名 */
  readonly nameEn?: string;
  readonly quality: number;
  readonly icon?: string;
  readonly showIcon?: boolean;
  readonly className?: string;
}

export function ItemLink({
  id,
  nameZh,
  nameEn = '',
  quality,
  icon = '',
  showIcon = false,
  className = '',
}: ItemLinkProps) {
  const name = useEntityName(nameZh, nameEn);
  return (
    <TooltipTrigger type="item" id={id}>
      <Link
        to={entityDetailPath('item', id)}
        className={`inline-flex items-center gap-2 hover:underline ${className}`}
        style={{ color: qualityColor(quality) }}
      >
        {showIcon && <ItemIcon icon={icon} name={name.primary} quality={quality} size="sm" />}
        <span>{name.primary}</span>
        {name.secondary !== '' && <span className="text-xs text-ink-muted">{name.secondary}</span>}
      </Link>
    </TooltipTrigger>
  );
}
