import { entityDetailPath, type EntityType } from '@acore-wowdb/shared';
import { Link } from 'react-router';

import { useEntityName } from '../lib/i18n';
import { GOLD_HEX } from '../lib/quality';
import { ItemIcon } from './ItemIcon';

/** 字典实体类型（没有独立详情组件的七类），没有游戏内浮窗，只做站内跳转；详情路径由 shared 的 entityDetailPath 统一生成 */
export type DictEntityType =
  'item_set' | 'achievement' | 'faction' | 'skill' | 'event' | 'title' | 'currency';

const DICT_ENTITY_TYPES: readonly DictEntityType[] = [
  'item_set',
  'achievement',
  'faction',
  'skill',
  'event',
  'title',
  'currency',
];

export function isDictEntityType(type: EntityType): type is DictEntityType {
  return (DICT_ENTITY_TYPES as readonly string[]).includes(type);
}

export interface DictLinkProps {
  readonly type: DictEntityType;
  readonly id: number;
  readonly nameZh: string;
  /** 英文名为空时只显示中文名 */
  readonly nameEn?: string;
  /** 字典实体图标（成就 / 专业 / 事件 / 货币有），空串不渲染 */
  readonly icon?: string;
  readonly showIcon?: boolean;
  readonly className?: string;
}

/** 套装 / 成就 / 阵营 / 专业 / 事件 / 头衔 / 货币的站内链接（与 ZoneLink 同款，无 Tooltip） */
export function DictLink({
  type,
  id,
  nameZh,
  nameEn = '',
  icon = '',
  showIcon = false,
  className = '',
}: DictLinkProps) {
  const name = useEntityName(nameZh, nameEn);
  return (
    <Link
      to={entityDetailPath(type, id)}
      className={`inline-flex items-center gap-2 text-gold hover:underline ${className}`}
    >
      {showIcon && icon !== '' && (
        <ItemIcon icon={icon} name={name.primary} color={GOLD_HEX} size="sm" />
      )}
      <span>{name.primary}</span>
      {name.secondary !== '' && <span className="text-xs text-ink-muted">{name.secondary}</span>}
    </Link>
  );
}
