import {
  getSoundTypeName,
  SOUND_SORT_VALUES,
  SOUND_TYPE_NAMES_ZH,
  type SoundSort,
} from '@acore-wowdb/shared';

import { SoundLink } from '../../../components/SoundLink';
import { Pager } from '../../../components/Pager';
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

const TABLE_WRAPPER_CLASS = 'overflow-x-auto rounded border border-[#2a2d33] bg-[#12151a]';
const TH_CLASS = 'px-3 py-2.5';
const INPUT_CLASS =
  'rounded border border-[#2a2d33] bg-[#0b0d10] px-2.5 py-1.5 text-sm text-[#e6e1d3] outline-none focus:border-[#ffd100]';
const LABEL_CLASS = 'flex flex-col gap-1 text-xs text-[#a39f93]';
const RESET_BUTTON_CLASS =
  'w-full cursor-pointer rounded border border-[#2a2d33] bg-[#1a1e25] px-3 py-1.5 text-sm text-[#e6e1d3] hover:border-[#ffd100] hover:text-[#ffd100]';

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

  const { data, isPending, isError } = useSounds({
    q: q.trim() || undefined,
    type,
    sort,
    page,
    pageSize: PAGE_SIZE,
  });

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const showPager = !isPending && !isError && data !== undefined && data.items.length > 0;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-xl font-bold text-[#ffd100]">{t('sounds.dbTitle')}</h1>
        {data && (
          <span className="text-xs text-[#a39f93]">
            {tn('sounds.summary', data.total, { page: data.page, pages: totalPages })}
          </span>
        )}
      </div>

      <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className={LABEL_CLASS}>
            <span>{t('sounds.filter.keyword')}</span>
            <input
              type="search"
              value={q}
              onChange={(event) =>
                update({ q: event.target.value, type: typeValue, sort: sortValue }, { sort: 'id' })
              }
              placeholder={t('sounds.filter.keywordPlaceholder')}
              className={INPUT_CLASS}
            />
          </label>
          <label className={LABEL_CLASS}>
            <span>{t('sounds.filter.type')}</span>
            <select
              value={typeValue}
              onChange={(event) =>
                update({ q, type: event.target.value, sort: sortValue }, { sort: 'id' })
              }
              className={INPUT_CLASS}
            >
              <option value="">{t('sounds.filter.typeAny')}</option>
              {TYPE_VALUES.map((value) => (
                <option key={value} value={String(value)}>
                  {getSoundTypeName(value, locale)}
                </option>
              ))}
            </select>
          </label>
          <label className={LABEL_CLASS}>
            <span>{t('sounds.filter.sort')}</span>
            <select
              value={sort}
              onChange={(event) =>
                update({ q, type: typeValue, sort: event.target.value }, { sort: 'id' })
              }
              className={INPUT_CLASS}
            >
              {SOUND_SORT_VALUES.map((value) => (
                <option key={value} value={value}>
                  {t(SORT_LABEL_KEYS[value])}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-end">
            <button type="button" onClick={reset} className={RESET_BUTTON_CLASS}>
              {t('dicts.filter.reset')}
            </button>
          </div>
        </div>
      </div>

      {isPending && <p className="py-6 text-sm text-[#a39f93]">{t('sounds.loading')}</p>}

      {isError && (
        <p className="rounded border border-[#5a2424] bg-[#241212] p-3 text-sm text-[#ff8a8a]">
          {t('sounds.loadFailed')}
        </p>
      )}

      {!isPending && !isError && data && data.items.length === 0 && (
        <p className="rounded border border-[#2a2d33] bg-[#12151a] p-6 text-center text-sm text-[#a39f93]">
          {t('sounds.empty')}
        </p>
      )}

      {showPager && data && (
        <>
          <div className={TABLE_WRAPPER_CLASS}>
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#2a2d33] bg-[#161920] text-left text-xs text-[#a39f93]">
                  <th className={TH_CLASS} scope="col">
                    {t('sounds.col.name')}
                  </th>
                  <th className={TH_CLASS} scope="col">
                    {t('sounds.col.type')}
                  </th>
                  <th className={TH_CLASS} scope="col">
                    {t('sounds.col.directory')}
                  </th>
                  <th className={TH_CLASS} scope="col">
                    {t('sounds.col.files')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((sound) => (
                  <tr
                    key={sound.id}
                    className="border-b border-[#1b1e23] last:border-b-0 hover:bg-[#181c23]"
                  >
                    <td className="px-3 py-2 text-xs text-[#e6e1d3]">
                      <SoundLink id={sound.id} name={sound.name} />
                      <span className="ml-2 font-mono text-[#7d7a70]">#{sound.id}</span>
                    </td>
                    <td className="px-3 py-2 text-xs text-[#a39f93]">
                      {getSoundTypeName(sound.soundType, locale)}
                    </td>
                    <td className="px-3 py-2 font-mono text-xs break-all text-[#a39f93]">
                      {sound.directoryBase || '—'}
                    </td>
                    <td className="px-3 py-2 font-mono text-xs text-[#a39f93]">
                      {sound.files.length}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager page={page} totalPages={totalPages} onChange={setPage} />
        </>
      )}
    </section>
  );
}
