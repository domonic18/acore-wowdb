import { useParams } from 'react-router';

import { ItemLink } from '../../../components/tooltip/ItemLink';
import { useEntityName, useLocale } from '../../../lib/i18n';
import { usePageTitle } from '../../../lib/use-page-title';
import { CategoryRef } from '../components/CategorySidebar';
import {
  Dash,
  DetailSection,
  detailIdParam,
  DictDetailFrame,
  factsOf,
  useDictDetailGate,
} from '../components/DictDetailFrame';
import { useCurrencyDetail } from '../hooks';

export function CurrencyDetailPage() {
  const { t } = useLocale();
  const id = detailIdParam(useParams().id);
  const { data: currency, isPending, isError, error } = useCurrencyDetail(id);
  const name = useEntityName(currency?.nameZh ?? '', currency?.nameEn ?? '');
  usePageTitle(
    currency
      ? t('dicts.currencies.detail.pageTitle', { name: name.primary })
      : t('dicts.currencies.title'),
  );

  const gate = useDictDetailGate({
    listTo: '/currencies',
    backLabelKey: 'dicts.currencies.detail.back',
    notFoundKey: 'dicts.currencies.detail.notFound',
    id,
    isPending,
    isError,
    error,
  });
  if (gate !== null || !currency) return gate;

  const description = currency.descriptionZh ?? '';
  const facts = factsOf([
    ['dicts.currencies.detail.fact.id', `#${currency.id}`],
    [
      'dicts.currencies.detail.fact.category',
      <CategoryRef
        listPath="/currencies"
        categoryId={currency.categoryId}
        nameZh={currency.categoryNameZh}
        nameEn={currency.categoryNameEn}
      />,
    ],
    [
      'dicts.currencies.detail.fact.item',
      currency.itemId > 0 ? (
        <ItemLink id={currency.itemId} nameZh={`#${currency.itemId}`} quality={1} />
      ) : (
        <Dash />
      ),
    ],
  ]);

  return (
    <DictDetailFrame
      listTo="/currencies"
      listLabel={t('dicts.currencies.dbTitle')}
      id={currency.id}
      nameZh={currency.nameZh}
      nameEn={currency.nameEn}
      linkType="currency"
      icon={currency.icon}
      facts={facts}
    >
      <DetailSection title={t('dicts.currencies.detail.description')}>
        {description !== '' ? (
          <p className="whitespace-pre-line text-sm leading-relaxed text-[#e6e1d3]">
            {description}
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
