import { Link } from 'react-router';

import { qualityColor } from '../../lib/quality';
import { ItemIcon } from '../ItemIcon';
import { TooltipTrigger } from './TooltipTrigger';

export interface ItemLinkProps {
  readonly id: number;
  readonly nameZh: string;
  readonly quality: number;
  readonly icon?: string;
  readonly showIcon?: boolean;
  readonly className?: string;
}

export function ItemLink({
  id,
  nameZh,
  quality,
  icon = '',
  showIcon = false,
  className = '',
}: ItemLinkProps) {
  return (
    <TooltipTrigger type="item" id={id}>
      <Link
        to={`/item/${id}`}
        className={`inline-flex items-center gap-2 hover:underline ${className}`}
        style={{ color: qualityColor(quality) }}
      >
        {showIcon && <ItemIcon icon={icon} name={nameZh} quality={quality} size="sm" />}
        <span>{nameZh}</span>
      </Link>
    </TooltipTrigger>
  );
}
