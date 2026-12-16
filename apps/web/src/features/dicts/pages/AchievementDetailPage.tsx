import { getSideName } from '@acore-wowdb/shared';
import { useParams } from 'react-router';

import { DictLink } from '../../../components/DictLink';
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
import { useAchievementDetail } from '../hooks';

export function AchievementDetailPage() {
  const { locale, t } = useLocale();
  const id = detailIdParam(useParams().id);
  const { data: achievement, isPending, isError, error } = useAchievementDetail(id);
  const name = useEntityName(achievement?.nameZh ?? '', achievement?.nameEn ?? '');
  usePageTitle(
    achievement
      ? t('dicts.achievements.detail.pageTitle', { name: name.primary })
      : t('dicts.achievements.title'),
  );

  const gate = useDictDetailGate({
    listTo: '/achievements',
    backLabelKey: 'dicts.achievements.detail.back',
    notFoundKey: 'dicts.achievements.detail.notFound',
    id,
    isPending,
    isError,
    error,
  });
  if (gate !== null || !achievement) return gate;

  const description = achievement.descriptionZh ?? '';
  const facts = factsOf([
    ['dicts.achievements.detail.fact.id', `#${achievement.id}`],
    [
      'dicts.achievements.detail.fact.category',
      <CategoryRef
        listPath="/achievements"
        categoryId={achievement.categoryId}
        nameZh={achievement.categoryNameZh}
        nameEn={achievement.categoryNameEn}
      />,
    ],
    ['dicts.achievements.detail.fact.points', achievement.points],
    ['dicts.achievements.detail.fact.side', getSideName(achievement.side, locale) || <Dash />],
    achievement.rewardZh !== ''
      ? ['dicts.achievements.detail.fact.reward', achievement.rewardZh]
      : null,
    achievement.detail.minimumCriteria > 0
      ? ['dicts.achievements.detail.fact.minimumCriteria', achievement.detail.minimumCriteria]
      : null,
    achievement.detail.instanceId > 0
      ? ['dicts.achievements.detail.fact.instance', `#${achievement.detail.instanceId}`]
      : null,
  ]);

  return (
    <DictDetailFrame
      listTo="/achievements"
      listLabel={t('dicts.achievements.dbTitle')}
      id={achievement.id}
      nameZh={achievement.nameZh}
      nameEn={achievement.nameEn}
      linkType="achievement"
      icon={achievement.icon}
      facts={facts}
    >
      {description !== '' && (
        <DetailSection title={t('dicts.achievements.detail.description')}>
          <p className="whitespace-pre-line text-sm leading-relaxed text-[#e6e1d3]">
            {description}
          </p>
        </DetailSection>
      )}

      {achievement.prevAchievement && (
        <DetailSection title={t('dicts.achievements.detail.prev')}>
          <DictLink
            type="achievement"
            id={achievement.prevAchievement.id}
            nameZh={achievement.prevAchievement.nameZh}
            nameEn={achievement.prevAchievement.nameEn}
            icon={achievement.prevAchievement.icon}
            showIcon
          />
          <span className="ml-2 text-xs text-[#7d7a70]">
            {t('dicts.achievements.col.points')}: {achievement.prevAchievement.points}
          </span>
        </DetailSection>
      )}

      <DetailSection title={t('dicts.achievements.detail.criteria')}>
        {achievement.criteria.length === 0 ? (
          <p className="text-sm text-[#7d7a70]">{t('dicts.achievements.detail.criteriaEmpty')}</p>
        ) : (
          <ul className="space-y-1.5 text-sm">
            {achievement.criteria.map((criterion) => (
              <li key={criterion.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="text-[#e6e1d3]">{criterion.descriptionZh || '—'}</span>
                {criterion.quantity > 1 && (
                  <span className="text-xs text-[#7d7a70]">
                    {t('dicts.achievements.detail.criteriaQuantity', { count: criterion.quantity })}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </DetailSection>
    </DictDetailFrame>
  );
}
