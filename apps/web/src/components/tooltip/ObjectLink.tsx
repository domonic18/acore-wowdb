import { entityDetailPath } from '@acore-wowdb/shared';
import { Link } from 'react-router';

import { useEntityName } from '../../lib/i18n';
import { TooltipTrigger } from './TooltipTrigger';

export interface ObjectLinkProps {
  readonly id: number;
  readonly nameZh: string;
  /** 英文名为空时只显示中文名 */
  readonly nameEn?: string;
  readonly className?: string;
}

/** 游戏内物体名无品质色，统一按客户端默认白色着色 */
export function ObjectLink({ id, nameZh, nameEn = '', className = '' }: ObjectLinkProps) {
  const name = useEntityName(nameZh, nameEn);
  return (
    <TooltipTrigger type="object" id={id}>
      <Link
        to={entityDetailPath('object', id)}
        className={`inline-flex items-center gap-2 text-ink hover:underline ${className}`}
      >
        <span>{name.primary}</span>
        {name.secondary !== '' && <span className="text-xs text-ink-muted">{name.secondary}</span>}
      </Link>
    </TooltipTrigger>
  );
}
