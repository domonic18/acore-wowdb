import type { EntityType, ItemSource } from '@acore-wowdb/shared';

import { EntityLink } from '../../../components/EntityLink';

const SOURCE_REF_ENTITY_TYPES: Readonly<Partial<Record<string, EntityType>>> = {
  creature: 'npc',
  gameobject: 'object',
  zone: 'zone',
  quest: 'quest',
};

/** 来源引用实体按 refType 渲染站内链接；容器（item）行没有品质快照，退化为纯文本 */
export function ItemSourceRef({ src }: { readonly src: ItemSource }) {
  const label = src.refNameZh || src.refNameEn || `${src.refType} #${src.refId}`;
  const nameEn = src.refNameZh ? src.refNameEn : '';
  return (
    <EntityLink
      type={SOURCE_REF_ENTITY_TYPES[src.refType] ?? null}
      id={src.refId}
      nameZh={label}
      nameEn={src.refType === 'zone' ? '' : nameEn}
    />
  );
}
