import type { EntityType } from '@acore-wowdb/shared';

import { DictLink, isDictEntityType } from './DictLink';
import { ItemLink } from './tooltip/ItemLink';
import { NpcLink } from './tooltip/NpcLink';
import { ObjectLink } from './tooltip/ObjectLink';
import { QuestLink } from './tooltip/QuestLink';
import { SpellLink } from './tooltip/SpellLink';
import { ZoneLink } from './ZoneLink';

export interface EntityLinkProps {
  readonly type: EntityType | null;
  readonly id: number;
  readonly nameZh: string;
  readonly nameEn?: string;
  readonly icon?: string;
  readonly quality?: number;
  readonly rankType?: number;
  readonly showIcon?: boolean;
  readonly className?: string;
}

/** 按实体类型分发到对应站内链接组件；type 为 null（来源引用里的容器等不可链接实体）退化为纯文本 */
export function EntityLink({
  type,
  id,
  nameZh,
  nameEn = '',
  icon = '',
  quality = 0,
  rankType = 0,
  showIcon = false,
  className = '',
}: EntityLinkProps) {
  if (type === 'item') {
    return (
      <ItemLink
        id={id}
        nameZh={nameZh}
        nameEn={nameEn}
        quality={quality}
        icon={icon}
        showIcon={showIcon}
        className={className}
      />
    );
  }
  if (type === 'npc') {
    return (
      <NpcLink
        id={id}
        nameZh={nameZh}
        nameEn={nameEn}
        rankType={rankType}
        icon={icon}
        showIcon={showIcon}
        className={className}
      />
    );
  }
  if (type === 'object') {
    return <ObjectLink id={id} nameZh={nameZh} nameEn={nameEn} className={className} />;
  }
  if (type === 'quest') {
    return <QuestLink id={id} nameZh={nameZh} nameEn={nameEn} className={className} />;
  }
  if (type === 'zone') {
    return <ZoneLink id={id} nameZh={nameZh} nameEn={nameEn} className={className} />;
  }
  if (type === 'spell' || type === 'mount') {
    return (
      <SpellLink
        id={id}
        nameZh={nameZh}
        nameEn={nameEn}
        icon={icon}
        showIcon={showIcon}
        className={className}
      />
    );
  }
  if (type !== null && isDictEntityType(type)) {
    return (
      <DictLink
        type={type}
        id={id}
        nameZh={nameZh}
        nameEn={nameEn}
        icon={icon}
        showIcon={showIcon}
        className={className}
      />
    );
  }
  return <span className="text-ink">{nameZh}</span>;
}
