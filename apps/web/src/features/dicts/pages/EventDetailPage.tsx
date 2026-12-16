import { formatDuration } from '@acore-wowdb/shared';
import { useParams } from 'react-router';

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
import { useEventDetail } from '../hooks';

export function EventDetailPage() {
  const { locale, t } = useLocale();
  const id = detailIdParam(useParams().id);
  const { data: event, isPending, isError, error } = useEventDetail(id);
  const name = useEntityName(event?.nameZh ?? '', event?.nameEn ?? '');
  usePageTitle(
    event ? t('dicts.events.detail.pageTitle', { name: name.primary }) : t('dicts.events.title'),
  );

  const gate = useDictDetailGate({
    listTo: '/events',
    backLabelKey: 'dicts.events.detail.back',
    notFoundKey: 'dicts.events.detail.notFound',
    id,
    isPending,
    isError,
    error,
  });
  if (gate !== null || !event) return gate;

  const description = event.descriptionZh ?? '';
  const facts = factsOf([
    ['dicts.events.detail.fact.id', `#${event.id}`],
    event.holidayId > 0 ? ['dicts.events.detail.fact.holiday', `#${event.holidayId}`] : null,
    [
      'dicts.events.detail.fact.occurrence',
      event.detail.occurrenceSec === 0
        ? t('dicts.events.once')
        : formatDuration(event.detail.occurrenceSec * 1000, locale),
    ],
    event.detail.lengthSec > 0
      ? ['dicts.events.detail.fact.length', formatDuration(event.detail.lengthSec * 1000, locale)]
      : null,
    event.detail.holidayStage > 0
      ? ['dicts.events.detail.fact.stage', event.detail.holidayStage]
      : null,
    event.detail.worldEvent > 0
      ? ['dicts.events.detail.fact.worldEvent', `#${event.detail.worldEvent}`]
      : null,
  ]);

  return (
    <DictDetailFrame
      listTo="/events"
      listLabel={t('dicts.events.dbTitle')}
      id={event.id}
      nameZh={event.nameZh}
      nameEn={event.nameEn}
      linkType="event"
      icon={event.icon}
      facts={facts}
    >
      <DetailSection title={t('dicts.events.detail.description')}>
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
