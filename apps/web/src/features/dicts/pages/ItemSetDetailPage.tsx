import { getItemSetTypeName } from '@acore-wowdb/shared';
import { useParams } from 'react-router';

import { ClassIconRow } from '../../../components/ClassIcons';
import { DictLink } from '../../../components/DictLink';
import { ItemSetBonusList } from '../../../components/ItemSetBonusList';
import { ItemLink } from '../../../components/tooltip/ItemLink';
import { classIdsOfMask } from '../../../lib/class-icons';
import { useEntityName, useLocale } from '../../../lib/i18n';
import { usePageTitle } from '../../../lib/use-page-title';
import {
  Dash,
  DetailSection,
  detailIdParam,
  DictDetailFrame,
  type Fact,
  factsOf,
  useDictDetailGate,
} from '../components/DictDetailFrame';
import { useItemSetDetail, useSkillDetail } from '../hooks';

export function ItemSetDetailPage() {
  const { locale, t } = useLocale();
  const id = detailIdParam(useParams().id);
  const { data: set, isPending, isError, error } = useItemSetDetail(id);
  const { data: skill } = useSkillDetail(set?.requiredSkillId ?? 0);
  const name = useEntityName(set?.nameZh ?? '', set?.nameEn ?? '');
  usePageTitle(
    set ? t('dicts.itemSets.detail.pageTitle', { name: name.primary }) : t('dicts.itemSets.title'),
  );

  const gate = useDictDetailGate({
    listTo: '/item-sets',
    backLabelKey: 'dicts.itemSets.detail.back',
    notFoundKey: 'dicts.itemSets.detail.notFound',
    id,
    isPending,
    isError,
    error,
  });
  if (gate !== null || !set) return gate;

  const skillFact: Fact | null =
    set.requiredSkillId > 0
      ? [
          'dicts.itemSets.detail.fact.skill',
          skill ? (
            <span className="inline-flex flex-wrap items-baseline gap-x-1">
              <DictLink type="skill" id={skill.id} nameZh={skill.nameZh} nameEn={skill.nameEn} />
              {set.requiredSkillRank > 0 && (
                <span className="text-xs text-ink-muted">
                  {t('dicts.itemSets.detail.skillRank', { rank: set.requiredSkillRank })}
                </span>
              )}
            </span>
          ) : (
            `#${set.requiredSkillId}`
          ),
        ]
      : null;

  const facts = factsOf([
    ['dicts.itemSets.detail.fact.id', `#${set.id}`],
    ['dicts.itemSets.detail.fact.type', getItemSetTypeName(set.setType, locale)],
    [
      'dicts.itemSets.detail.fact.classes',
      classIdsOfMask(set.classMask).length === 0 ? (
        t('dicts.itemSets.allClasses')
      ) : (
        <ClassIconRow mask={set.classMask} />
      ),
    ],
    ['dicts.itemSets.detail.fact.pieces', set.pieceCount],
    [
      'dicts.itemSets.detail.fact.ilvl',
      set.minItemLevel === set.maxItemLevel
        ? set.minItemLevel
        : t('dicts.itemSets.ilvlRange', { min: set.minItemLevel, max: set.maxItemLevel }),
    ],
    skillFact,
  ]);

  return (
    <DictDetailFrame
      listTo="/item-sets"
      listLabel={t('dicts.itemSets.dbTitle')}
      id={set.id}
      nameZh={set.nameZh}
      nameEn={set.nameEn}
      linkType="item_set"
      facts={facts}
    >
      <DetailSection title={t('dicts.itemSets.detail.pieces')}>
        {set.pieces.length === 0 ? (
          <p className="text-sm text-ink-muted">
            <Dash />
          </p>
        ) : (
          <ul className="space-y-1.5">
            {set.pieces.map((piece) => (
              <li
                key={piece.itemId}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm"
              >
                <ItemLink
                  id={piece.itemId}
                  nameZh={piece.nameZh}
                  nameEn={piece.nameEn}
                  quality={piece.quality}
                  icon={piece.icon}
                  showIcon
                />
                <span className="text-xs text-ink-muted">
                  {piece.reqLevel > 0
                    ? t('dicts.itemSets.detail.pieceMeta', {
                        ilvl: piece.itemLevel,
                        reqLevel: piece.reqLevel,
                      })
                    : t('dicts.itemSets.detail.pieceMetaIlvl', { ilvl: piece.itemLevel })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </DetailSection>
      <DetailSection title={t('dicts.itemSets.detail.bonuses')}>
        {set.bonuses.length === 0 ? (
          <p className="text-sm text-ink-muted">{t('dicts.itemSets.detail.bonusEmpty')}</p>
        ) : (
          <ItemSetBonusList bonuses={set.bonuses} />
        )}
      </DetailSection>
    </DictDetailFrame>
  );
}
