import { Link, useParams } from 'react-router';

import { useEntityName, useLocale } from '../../../lib/i18n';
import { usePageTitle } from '../../../lib/use-page-title';
import { CategoryRef } from '../components/CategorySidebar';
import {
  DetailSection,
  detailIdParam,
  DictDetailFrame,
  factsOf,
  useDictDetailGate,
} from '../components/DictDetailFrame';
import { useSkillDetail } from '../hooks';

export function SkillDetailPage() {
  const { t } = useLocale();
  const id = detailIdParam(useParams().id);
  const { data: skill, isPending, isError, error } = useSkillDetail(id);
  const name = useEntityName(skill?.nameZh ?? '', skill?.nameEn ?? '');
  usePageTitle(
    skill ? t('dicts.skills.detail.pageTitle', { name: name.primary }) : t('dicts.skills.title'),
  );

  const gate = useDictDetailGate({
    listTo: '/skills',
    backLabelKey: 'dicts.skills.detail.back',
    notFoundKey: 'dicts.skills.detail.notFound',
    id,
    isPending,
    isError,
    error,
  });
  if (gate !== null || !skill) return gate;

  const description = skill.descriptionZh ?? '';
  const facts = factsOf([
    ['dicts.skills.detail.fact.id', `#${skill.id}`],
    [
      'dicts.skills.detail.fact.category',
      <CategoryRef
        listPath="/skills"
        categoryId={skill.categoryId}
        nameZh={skill.categoryNameZh}
        nameEn={skill.categoryNameEn}
      />,
    ],
  ]);

  return (
    <DictDetailFrame
      listTo="/skills"
      listLabel={t('dicts.skills.dbTitle')}
      id={skill.id}
      nameZh={skill.nameZh}
      nameEn={skill.nameEn}
      linkType="skill"
      icon={skill.icon}
      facts={facts}
    >
      {description !== '' && (
        <DetailSection title={t('dicts.skills.detail.description')}>
          <p className="whitespace-pre-line text-sm leading-relaxed text-[#e6e1d3]">
            {description}
          </p>
        </DetailSection>
      )}

      <DetailSection title={t('dicts.skills.detail.spells')}>
        <Link
          to={`/spells?skillLineId=${skill.id}`}
          className="text-sm text-[#ffd100] hover:underline"
        >
          {t('dicts.skills.detail.viewSpells')}
        </Link>
      </DetailSection>
    </DictDetailFrame>
  );
}
