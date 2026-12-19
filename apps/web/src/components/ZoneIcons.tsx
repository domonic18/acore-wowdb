import { type ZoneType, getExpansionName } from '@acore-wowdb/shared';
import { type LucideIcon, Crosshair, DoorOpen, Map as MapIcon, Skull, Swords } from 'lucide-react';

import { expansionIconName } from '../lib/class-icons';
import { cn } from '../lib/cn';
import { useLocale } from '../lib/i18n';
import { ItemIcon } from './ItemIcon';

const ZONE_TYPE_ICONS: Readonly<Record<ZoneType, LucideIcon>> = {
  outdoor: MapIcon,
  dungeon: DoorOpen,
  raid: Skull,
  battleground: Swords,
  arena: Crosshair,
};

/** 区域类型图标：户外地图 / 副本门 / 团本骷髅 / 战场交叉剑 / 竞技场准星 */
export function ZoneTypeIcon({
  zoneType,
  className,
}: {
  readonly zoneType: ZoneType;
  readonly className?: string;
}) {
  const Icon = ZONE_TYPE_ICONS[zoneType];
  return <Icon className={cn('h-3.5 w-3.5 shrink-0', className)} />;
}

/** 资料片图标（expansionicon_*），相邻文字已说明资料片名，按装饰渲染 */
export function ExpansionIcon({
  expansion,
  size = 'sm',
}: {
  readonly expansion: number;
  readonly size?: 'sm' | 'md' | 'lg';
}) {
  const { locale } = useLocale();
  const icon = expansionIconName(expansion);
  if (icon === '') return null;
  return <ItemIcon icon={icon} name={getExpansionName(expansion, locale)} size={size} decorative />;
}
