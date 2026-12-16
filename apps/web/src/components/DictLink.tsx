import type { EntityType } from '@acore-wowdb/shared';
import { Link } from 'react-router';

import { useEntityName } from '../lib/i18n';
import { ItemIcon } from './ItemIcon';

/** 字典实体类型（与 EntityLinks 的字典子集一致），没有游戏内浮窗，只做站内跳转 */
export type DictEntityType =
  'item_set' | 'achievement' | 'faction' | 'skill' | 'event' | 'title' | 'currency';

export const DICT_DETAIL_PATHS: Readonly<Record<DictEntityType, string>> = {
  item_set: '/item-set',
  achievement: '/achievement',
  faction: '/faction',
  skill: '/skill',
  event: '/event',
  title: '/title',
  currency: '/currency',
};

const DICT_ENTITY_TYPES = Object.keys(DICT_DETAIL_PATHS) as DictEntityType[];

export function isDictEntityType(type: EntityType): type is DictEntityType {
  return (DICT_ENTITY_TYPES as string[]).includes(type);
}

/** 检索行直达详情页的路径前缀；非字典类型返回 undefined */
export function dictDetailPathOf(type: EntityType): string | undefined {
  return isDictEntityType(type) ? DICT_DETAIL_PATHS[type] : undefined;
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
      to={`${DICT_DETAIL_PATHS[type]}/${id}`}
      className={`inline-flex items-center gap-2 text-[#ffd100] hover:underline ${className}`}
    >
      {showIcon && icon !== '' && (
        <ItemIcon icon={icon} name={name.primary} color="#ffd100" size="sm" />
      )}
      <span>{name.primary}</span>
      {name.secondary !== '' && <span className="text-xs text-[#7d7a70]">{name.secondary}</span>}
    </Link>
  );
}
