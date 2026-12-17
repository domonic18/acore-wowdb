import { getAllowableRaceLabels } from '@acore-wowdb/shared';
import { useParams } from 'react-router';

import { DictLink } from '../../../components/DictLink';
import { SideLabel } from '../../../components/SideIcon';
import { useEntityName, useLocale } from '../../../lib/i18n';
import { usePageTitle } from '../../../lib/use-page-title';
import {
  Dash,
  DetailSection,
  detailIdParam,
  DictDetailFrame,
  factsOf,
  useDictDetailGate,
} from '../components/DictDetailFrame';
import { DictTable, TD_CLASS, TR_CLASS } from '../components/DictListLayout';
import { useFactionDetail } from '../hooks';
import { repRankKey } from '../rep-rank';

export function FactionDetailPage() {
  const { locale, t } = useLocale();
  const id = detailIdParam(useParams().id);
  const { data: faction, isPending, isError, error } = useFactionDetail(id);
  const name = useEntityName(faction?.nameZh ?? '', faction?.nameEn ?? '');
  usePageTitle(
    faction
      ? t('dicts.factions.detail.pageTitle', { name: name.primary })
      : t('dicts.factions.title'),
  );

  const gate = useDictDetailGate({
    listTo: '/factions',
    backLabelKey: 'dicts.factions.detail.back',
    notFoundKey: 'dicts.factions.detail.notFound',
    id,
    isPending,
    isError,
    error,
  });
  if (gate !== null || !faction) return gate;

  const description = faction.descriptionZh ?? '';
  const facts = factsOf([
    ['dicts.factions.detail.fact.id', `#${faction.id}`],
    faction.parentFactionId !== null
      ? [
          'dicts.factions.detail.fact.parent',
          <DictLink
            type="faction"
            id={faction.parentFactionId}
            nameZh={faction.parentNameZh || `#${faction.parentFactionId}`}
            nameEn={faction.parentNameEn}
          />,
        ]
      : null,
    [
      'dicts.factions.detail.fact.side',
      <SideLabel key="side" side={faction.side} fallback={<Dash />} />,
    ],
    faction.detail.reputationListId > 0
      ? ['dicts.factions.detail.fact.repList', `#${faction.detail.reputationListId}`]
      : null,
  ]);

  // 种族槽位与基础声望值按下标配对；掩码 0 / -1 表示对全部种族生效
  const repRows = faction.detail.baseRepValues.map((value, index) => ({
    value,
    raceText:
      getAllowableRaceLabels(faction.detail.raceMasks[index] ?? 0, locale).join(' / ') ||
      t('dicts.factions.detail.repAll'),
  }));

  return (
    <DictDetailFrame
      listTo="/factions"
      listLabel={t('dicts.factions.dbTitle')}
      id={faction.id}
      nameZh={faction.nameZh}
      nameEn={faction.nameEn}
      linkType="faction"
      facts={facts}
    >
      {description !== '' && (
        <DetailSection title={t('dicts.factions.detail.description')}>
          <p className="whitespace-pre-line text-sm leading-relaxed text-ink">{description}</p>
        </DetailSection>
      )}

      {repRows.length > 0 && (
        <DetailSection title={t('dicts.factions.detail.baseRep')}>
          <DictTable
            columns={[
              t('dicts.factions.detail.baseRepRace'),
              t('dicts.factions.detail.baseRepValue'),
            ]}
          >
            {repRows.map((row, index) => (
              <tr key={index} className={TR_CLASS}>
                <td className={`${TD_CLASS} text-ink`}>{row.raceText}</td>
                <td className={TD_CLASS}>
                  <span className="font-mono">{row.value}</span>
                  <span className="ml-2 text-ink-soft">{t(repRankKey(row.value))}</span>
                </td>
              </tr>
            ))}
          </DictTable>
        </DetailSection>
      )}
    </DictDetailFrame>
  );
}
