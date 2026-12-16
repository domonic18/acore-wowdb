import { getSideName } from '@acore-wowdb/shared';
import { useParams } from 'react-router';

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
import { useTitleDetail } from '../hooks';

export function TitleDetailPage() {
  const { locale, t } = useLocale();
  const id = detailIdParam(useParams().id);
  const { data: title, isPending, isError, error } = useTitleDetail(id);
  const name = useEntityName(title?.nameMaleZh ?? '', title?.nameEn ?? '');
  usePageTitle(
    title ? t('dicts.titles.detail.pageTitle', { name: name.primary }) : t('dicts.titles.title'),
  );

  const gate = useDictDetailGate({
    listTo: '/titles',
    backLabelKey: 'dicts.titles.detail.back',
    notFoundKey: 'dicts.titles.detail.notFound',
    id,
    isPending,
    isError,
    error,
  });
  if (gate !== null || !title) return gate;

  const femaleFact: Fact | null =
    title.nameFemaleZh !== '' && title.nameFemaleZh !== title.nameMaleZh
      ? ['dicts.titles.detail.fact.female', title.nameFemaleZh]
      : null;
  const facts = factsOf([
    ['dicts.titles.detail.fact.id', `#${title.id}`],
    ['dicts.titles.detail.fact.male', title.nameMaleZh],
    femaleFact,
    ['dicts.titles.detail.fact.side', getSideName(title.side, locale) || <Dash />],
  ]);

  const sourceFacts = factsOf([
    title.source.conditionId > 0
      ? ['dicts.titles.detail.fact.condition', `#${title.source.conditionId}`]
      : null,
    title.source.maskId > 0 ? ['dicts.titles.detail.fact.mask', title.source.maskId] : null,
  ]);

  return (
    <DictDetailFrame
      listTo="/titles"
      listLabel={t('dicts.titles.dbTitle')}
      id={title.id}
      nameZh={title.nameMaleZh}
      nameEn={title.nameEn}
      linkType="title"
      facts={facts}
    >
      <DetailSection title={t('dicts.titles.detail.source')}>
        {sourceFacts.length > 0 ? (
          <p className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
            {sourceFacts.map(([labelKey, value]) => (
              <span key={labelKey} className="flex items-baseline gap-2">
                <span className="text-xs text-[#7d7a70]">{t(labelKey)}</span>
                <span className="font-mono text-[#e6e1d3]">{value}</span>
              </span>
            ))}
          </p>
        ) : (
          <p className="text-sm text-[#7d7a70]">
            <Dash />
          </p>
        )}
      </DetailSection>
    </DictDetailFrame>
  );
}
