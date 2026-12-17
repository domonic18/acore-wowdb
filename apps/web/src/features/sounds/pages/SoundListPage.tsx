import {
  getSoundTypeName,
  SOUND_SORT_VALUES,
  SOUND_TYPE_NAMES_ZH,
  type SoundSort,
} from '@acore-wowdb/shared';
import { Search } from 'lucide-react';

import { ListPageLayout } from '../../../components/ListPageLayout';
import { SoundLink } from '../../../components/SoundLink';
import { Field } from '../../../components/ui/Field';
import { FilterPanel } from '../../../components/ui/FilterPanel';
import { SelectField } from '../../../components/ui/SelectField';
import { DataTable, TD_CLASS, TD_NAME_CLASS, TR_CLASS } from '../../../components/ui/Table';
import { TextInput } from '../../../components/ui/TextInput';
import { type MessageKey, useLocale } from '../../../lib/i18n';
import { usePageTitle } from '../../../lib/use-page-title';
import { useSounds } from '../hooks';
import { parseBoundedInt, parseEnum, parsePage, useListUrlState } from '../list-url-state';

const PAGE_SIZE = 20;

const TYPE_VALUES = Object.keys(SOUND_TYPE_NAMES_ZH)
  .map(Number)
  .sort((a, b) => a - b);

const SORT_LABEL_KEYS: Readonly<Record<SoundSort, MessageKey>> = {
  id: 'sounds.sort.id',
  '-id': 'sounds.sort.idDesc',
  name: 'sounds.sort.name',
  '-name': 'sounds.sort.nameDesc',
};

export function SoundListPage() {
  const { locale, t, tn } = useLocale();
  usePageTitle(t('sounds.title'));
  const { params, update, reset, setPage } = useListUrlState();

  const q = params.get('q') ?? '';
  const typeValue = params.get('type') ?? '';
  const sortValue = params.get('sort') ?? '';
  const page = parsePage(params.get('page'));
  const type = parseBoundedInt(typeValue, 0, 255);
  const sort = parseEnum<SoundSort>(sortValue, SOUND_SORT_VALUES, 'id');

  const { data, isPending, isError, refetch } = useSounds({
    q: q.trim() || undefined,
    type,
    sort,
    page,
    pageSize: PAGE_SIZE,
  });

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const activeCount =
    (q.trim() !== '' ? 1 : 0) + (typeValue !== '' ? 1 : 0) + (sort !== 'id' ? 1 : 0);

  return (
    <ListPageLayout
      title={t('sounds.dbTitle')}
      summary={
        data ? tn('sounds.summary', data.total, { page: data.page, pages: totalPages }) : undefined
      }
      filter={
        <FilterPanel activeCount={activeCount} onReset={reset} resetLabel={t('dicts.filter.reset')}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label={t('sounds.filter.keyword')}>
              <TextInput
                type="search"
                icon={<Search size={14} aria-hidden="true" />}
                value={q}
                onChange={(event) =>
                  update(
                    { q: event.target.value, type: typeValue, sort: sortValue },
                    { sort: 'id' },
                  )
                }
                placeholder={t('sounds.filter.keywordPlaceholder')}
                onClear={() => update({ q: '', type: typeValue, sort: sortValue }, { sort: 'id' })}
                clearLabel={t('common.clear')}
              />
            </Field>
            <Field label={t('sounds.filter.type')}>
              <SelectField
                value={typeValue}
                onChange={(event) =>
                  update({ q, type: event.target.value, sort: sortValue }, { sort: 'id' })
                }
              >
                <option value="">{t('sounds.filter.typeAny')}</option>
                {TYPE_VALUES.map((value) => (
                  <option key={value} value={String(value)}>
                    {getSoundTypeName(value, locale)}
                  </option>
                ))}
              </SelectField>
            </Field>
            <Field label={t('sounds.filter.sort')}>
              <SelectField
                value={sort}
                onChange={(event) =>
                  update({ q, type: typeValue, sort: event.target.value }, { sort: 'id' })
                }
              >
                {SOUND_SORT_VALUES.map((value) => (
                  <option key={value} value={value}>
                    {t(SORT_LABEL_KEYS[value])}
                  </option>
                ))}
              </SelectField>
            </Field>
          </div>
        </FilterPanel>
      }
      isPending={isPending}
      isError={isError}
      isEmpty={data !== undefined && data.items.length === 0}
      loadingText={t('sounds.loading')}
      errorText={t('sounds.loadFailed')}
      emptyText={t('sounds.empty')}
      onRetry={() => void refetch()}
      onClearFilters={reset}
      page={page}
      totalPages={totalPages}
      onPageChange={setPage}
    >
      {data && data.items.length > 0 && (
        <DataTable
          columns={[
            { label: t('sounds.col.name') },
            { label: t('sounds.col.type') },
            { label: t('sounds.col.directory') },
            { label: t('sounds.col.files') },
          ]}
        >
          {data.items.map((sound) => (
            <tr key={sound.id} className={TR_CLASS}>
              <td className={TD_NAME_CLASS}>
                <SoundLink id={sound.id} name={sound.name} />
                <span className="ml-2 font-mono text-xs text-ink-muted">#{sound.id}</span>
              </td>
              <td className={TD_CLASS}>{getSoundTypeName(sound.soundType, locale)}</td>
              <td className={`${TD_CLASS} font-mono break-all`}>{sound.directoryBase || '—'}</td>
              <td className={`${TD_CLASS} font-mono`}>{sound.files.length}</td>
            </tr>
          ))}
        </DataTable>
      )}
    </ListPageLayout>
  );
}
