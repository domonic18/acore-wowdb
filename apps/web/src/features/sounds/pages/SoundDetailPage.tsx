import {
  getCreatureSoundActivityName,
  getCreatureSoundSourceName,
  getItemSoundActivityName,
  getSpellSoundActivityName,
  getSoundTypeName,
  type SoundDetail,
} from '@acore-wowdb/shared';
import { type ReactNode, useState } from 'react';
import { Link, useParams } from 'react-router';

import { SoundPlayer } from '../../../components/SoundPlayer';
import { ItemLink } from '../../../components/tooltip/ItemLink';
import { NpcLink } from '../../../components/tooltip/NpcLink';
import { SpellLink } from '../../../components/tooltip/SpellLink';
import { ApiError } from '../../../lib/api';
import { type MessageKey, useLocale } from '../../../lib/i18n';
import { usePageTitle } from '../../../lib/use-page-title';
import { useSoundDetail } from '../hooks';

const SECTION_CLASS = 'rounded border border-[#2a2d33] bg-[#12151a] p-4';
const SUBHEAD_CLASS = 'mb-1.5 text-xs font-bold tracking-wider text-[#a39f93] uppercase';
const BADGE_CLASS =
  'rounded border border-[#4a4d55] bg-[#1e2127] px-1.5 py-0.5 text-[10px] text-[#a39f93]';
const COPY_BUTTON_CLASS =
  'shrink-0 cursor-pointer rounded border border-[#2a2d33] px-2.5 py-1 text-xs text-[#e6e1d3] hover:border-[#ffd100] hover:text-[#ffd100]';

type Fact = readonly [labelKey: MessageKey, value: ReactNode];

function playSoundFileCode(path: string): string {
  return `PlaySoundFile("${path}", "master")`;
}

function SectionHeader({ title, aside }: { readonly title: string; readonly aside?: ReactNode }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-2">
      <h2 className="text-sm font-bold text-[#ffd100]">{title}</h2>
      {aside !== undefined && <span className="text-xs text-[#a39f93]">{aside}</span>}
    </div>
  );
}

function RelatedNpcs({ sound }: { readonly sound: SoundDetail }) {
  const { locale, t } = useLocale();
  if (sound.npcs.length === 0) return null;
  return (
    <div>
      <h3 className={SUBHEAD_CLASS}>{t('sounds.detail.npcs')}</h3>
      <ul className="flex flex-col gap-2 text-sm">
        {sound.npcs.map((npc, idx) => {
          const activity = getCreatureSoundActivityName(npc.activity, locale);
          const source = getCreatureSoundSourceName(npc.source, locale);
          return (
            <li
              key={`${npc.id}-${npc.activity}-${npc.source}-${idx}`}
              className="flex flex-wrap items-center gap-2"
            >
              <NpcLink
                id={npc.id}
                nameZh={npc.nameZh}
                nameEn={npc.nameEn}
                rankType={npc.rankType}
              />
              {npc.subNameZh !== '' && (
                <span className="text-xs text-[#ffd100]">&lt;{npc.subNameZh}&gt;</span>
              )}
              {activity !== '' && <span className={BADGE_CLASS}>{activity}</span>}
              {source !== '' && <span className="text-xs text-[#7d7a70]">{source}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function RelatedSpells({ sound }: { readonly sound: SoundDetail }) {
  const { locale, t } = useLocale();
  if (sound.spells.length === 0) return null;
  return (
    <div>
      <h3 className={SUBHEAD_CLASS}>{t('sounds.detail.spells')}</h3>
      <ul className="flex flex-col gap-2 text-sm">
        {sound.spells.map((spell, idx) => {
          const activity = getSpellSoundActivityName(spell.activity, locale);
          return (
            <li
              key={`${spell.id}-${spell.activity}-${idx}`}
              className="flex flex-wrap items-center gap-2"
            >
              <SpellLink
                id={spell.id}
                nameZh={spell.nameZh}
                nameEn={spell.nameEn}
                rankZh={spell.rankZh}
                schoolMask={spell.schoolMask}
                icon={spell.icon}
                showIcon
              />
              {activity !== '' && <span className={BADGE_CLASS}>{activity}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function RelatedItems({ sound }: { readonly sound: SoundDetail }) {
  const { locale, t } = useLocale();
  if (sound.items.length === 0) return null;
  return (
    <div>
      <h3 className={SUBHEAD_CLASS}>{t('sounds.detail.items')}</h3>
      <ul className="flex flex-col gap-2 text-sm">
        {sound.items.map((item, idx) => {
          const activity = getItemSoundActivityName(item.activity, locale);
          return (
            <li
              key={`${item.id}-${item.activity}-${idx}`}
              className="flex flex-wrap items-center gap-2"
            >
              <ItemLink
                id={item.id}
                nameZh={item.nameZh}
                nameEn={item.nameEn}
                quality={item.quality}
                icon={item.icon}
                showIcon
              />
              {activity !== '' && <span className={BADGE_CLASS}>{activity}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function SoundDetailPage() {
  const { locale, t } = useLocale();
  const { id: rawId } = useParams();
  const id = rawId && /^[1-9]\d*$/.test(rawId) ? Number(rawId) : 0;
  const { data: sound, isPending, isError, error } = useSoundDetail(id);
  const [copiedSlot, setCopiedSlot] = useState<number | null>(null);
  const [copyFailed, setCopyFailed] = useState(false);
  usePageTitle(sound ? t('sounds.detail.pageTitle', { name: sound.name }) : t('sounds.title'));

  if (id <= 0) {
    return (
      <section className="space-y-3">
        <p className="text-sm text-[#ff8a8a]">{t('sounds.detail.invalidId')}</p>
        <Link to="/sounds" className="text-sm text-[#ffd100] hover:underline">
          {t('sounds.detail.back')}
        </Link>
      </section>
    );
  }

  if (isPending) {
    return <p className="py-6 text-sm text-[#a39f93]">{t('sounds.detail.loading')}</p>;
  }

  if (isError || !sound) {
    const isNotFound = error instanceof ApiError && error.status === 404;
    return (
      <section className="space-y-3">
        <p className="text-sm text-[#ff8a8a]">
          {isNotFound ? t('sounds.detail.notFound', { id }) : t('sounds.detail.loadFailed')}
        </p>
        <Link to="/sounds" className="text-sm text-[#ffd100] hover:underline">
          {t('sounds.detail.back')}
        </Link>
      </section>
    );
  }

  const copy = async (slot: number, value: string) => {
    setCopyFailed(false);
    if (!navigator.clipboard) {
      setCopyFailed(true);
      return;
    }
    try {
      await navigator.clipboard.writeText(value);
      setCopiedSlot(slot);
    } catch {
      setCopyFailed(true);
    }
  };

  const facts: readonly Fact[] = [
    ['sounds.detail.fact.id', `#${sound.id}`],
    ['sounds.detail.fact.type', getSoundTypeName(sound.soundType, locale)],
    ['sounds.detail.fact.directory', sound.directoryBase !== '' ? sound.directoryBase : '—'],
    ['sounds.detail.fact.volume', String(sound.volume)],
    ['sounds.detail.fact.flags', String(sound.flags)],
    ['sounds.detail.fact.minDistance', String(sound.minDistance)],
    ['sounds.detail.fact.distanceCutoff', String(sound.distanceCutoff)],
  ];

  const hasRelated = sound.npcs.length > 0 || sound.spells.length > 0 || sound.items.length > 0;

  return (
    <section className="space-y-6">
      <div className="text-xs text-[#a39f93]">
        <Link to="/sounds" className="hover:text-[#ffd100]">
          {t('sounds.dbTitle')}
        </Link>
        <span className="mx-2">/</span>
        <span>#{sound.id}</span>
      </div>

      <header className="flex flex-wrap items-start gap-4">
        <div className="min-w-0 flex-1 space-y-1">
          <h1 className="text-2xl font-bold leading-tight break-all text-[#ffd100]">
            {sound.name}
          </h1>
          <p className="font-mono text-sm text-[#a39f93]">#{sound.id}</p>
        </div>
      </header>

      <div className={SECTION_CLASS}>
        <h2 className="mb-3 text-sm font-bold text-[#ffd100]">{t('sounds.detail.basicInfo')}</h2>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
          {facts.map(([labelKey, value]) => (
            <div key={labelKey} className="flex flex-col">
              <dt className="text-xs text-[#7d7a70]">{t(labelKey)}</dt>
              <dd className="break-all text-[#e6e1d3]">{value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className={SECTION_CLASS}>
        <SectionHeader
          title={t('sounds.detail.files')}
          aside={t('sounds.detail.filesTotal', { count: sound.files.length })}
        />
        {sound.files.length === 0 ? (
          <p className="text-sm text-[#7d7a70]">{t('sounds.detail.filesEmpty')}</p>
        ) : (
          <ul className="space-y-3">
            {sound.files.map((file) => {
              const code = playSoundFileCode(file.path);
              const copied = copiedSlot === file.slot;
              return (
                <li key={file.slot} className="rounded border border-[#2a2d33] bg-[#0b0d10] p-3">
                  <p className="mb-2 text-xs text-[#7d7a70]">
                    {t('sounds.detail.slot', { slot: file.slot })}
                  </p>
                  <SoundPlayer file={file} name={sound.name} />
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <code className="min-w-0 flex-1 rounded border border-[#2a2d33] bg-[#12151a] px-2 py-1 font-mono text-xs break-all text-[#e6e1d3]">
                      {code}
                    </code>
                    <button
                      type="button"
                      onClick={() => void copy(file.slot, code)}
                      className={COPY_BUTTON_CLASS}
                    >
                      {copyFailed
                        ? t('common.copyFailed')
                        : copied
                          ? t('common.copied')
                          : t('common.copy')}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className={SECTION_CLASS}>
        <SectionHeader title={t('sounds.detail.related')} />
        {hasRelated ? (
          <div className="space-y-4">
            <RelatedNpcs sound={sound} />
            <RelatedSpells sound={sound} />
            <RelatedItems sound={sound} />
          </div>
        ) : (
          <p className="text-sm text-[#7d7a70]">{t('sounds.detail.relatedEmpty')}</p>
        )}
      </div>
    </section>
  );
}
