import type { QuestRelatedRef } from '@acore-wowdb/shared';

import { EntityLink } from '../../../components/EntityLink';

// 变量名避开 ref：React Compiler 规则会把名为 ref 的标识符当作 React ref 并禁止渲染期访问
export function RelatedRefLink({ entity }: { readonly entity: QuestRelatedRef }) {
  return (
    <EntityLink
      type={entity.entityType}
      id={entity.id}
      nameZh={entity.nameZh}
      nameEn={entity.nameEn}
      quality={entity.entityType === 'item' ? entity.quality : undefined}
      icon={entity.entityType === 'item' ? entity.icon : undefined}
      rankType={entity.entityType === 'npc' ? entity.rankType : undefined}
      showIcon={entity.entityType === 'item'}
    />
  );
}
