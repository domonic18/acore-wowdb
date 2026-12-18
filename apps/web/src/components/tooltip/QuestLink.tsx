import { entityDetailPath } from '@acore-wowdb/shared';
import { Link } from 'react-router';

import { useEntityName } from '../../lib/i18n';
import { TooltipTrigger } from './TooltipTrigger';

export interface QuestLinkProps {
  readonly id: number;
  readonly nameZh: string;
  /** 英文名为空时只显示中文名 */
  readonly nameEn?: string;
  readonly className?: string;
}

/** 游戏内任务名无品质色，统一按客户端默认的黄色（|cffffd100）着色 */
export function QuestLink({ id, nameZh, nameEn = '', className = '' }: QuestLinkProps) {
  const name = useEntityName(nameZh, nameEn);
  return (
    <TooltipTrigger type="quest" id={id}>
      <Link
        to={entityDetailPath('quest', id)}
        className={`inline-flex items-center gap-2 text-gold hover:underline ${className}`}
      >
        <span>{name.primary}</span>
        {name.secondary !== '' && <span className="text-xs text-ink-muted">{name.secondary}</span>}
      </Link>
    </TooltipTrigger>
  );
}
