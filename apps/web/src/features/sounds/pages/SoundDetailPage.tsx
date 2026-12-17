import {
  getCreatureSoundActivityName,
  getCreatureSoundSourceName,
  getItemSoundActivityName,
  getSpellSoundActivityName,
  getSoundTypeName,
  type SoundDetail,
} from '@acore-wowdb/shared';
import { Copy } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useParams } from 'react-router';

import { SoundPlayer } from '../../../components/SoundPlayer';
import { ItemLink } from '../../../components/tooltip/ItemLink';
import { NpcLink } from '../../../components/tooltip/NpcLink';
import { SpellLink } from '../../../components/tooltip/SpellLink';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { DetailLoading, DetailStatus } from '../../../components/ui/DetailStatus';
import { SubHead } from '../../../components/ui/Detail';
import { PageHeader } from '../../../components/ui/PageHeader';
import { Section } from '../../../components/ui/Section';
import { ApiError } from '../../../lib/api';
import { type MessageKey, useLocale } from '../../../lib/i18n';
import { usePageTitle } from '../../../lib/use-page-title';
import { useSoundDetail } from '../hooks';

type Fact = readonly [labelKey: MessageKey, value: ReactNode];

function playSoundFileCode(path: string): string {
  return `PlaySoundFile("${path}", "master")`;
}

function RelatedNpcs({ sound }: { readonly sound: SoundDetail }) {
  const { locale, t } = useLocale();
  if (sound.npcs.length === 0) return null;
  return (
    <div>
      <SubHead>{t('sounds.detail.npcs')}</SubHead>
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
                <span className="text-xs text-gold">&lt;{npc.subNameZh}&gt;</span>
              )}
              {activity !== '' && <Badge>{activity}</Badge>}
              {source !== '' && <span className="text-xs text-ink-muted">{source}</span>}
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
      <SubHead>{t('sounds.detail.spells')}</SubHead>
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
              {activity !== '' && <Badge>{activity}</Badge>}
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
      <SubHead>{t('sounds.detail.items')}</SubHead>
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
              {activity !== '' && <Badge>{activity}</Badge>}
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
      <DetailStatus
        variant="invalid"
        id={id}
        listTo="/sounds"
        backLabelKey="sounds.detail.back"
        invalidKey="sounds.detail.invalidId"
        notFoundKey="sounds.detail.notFound"
        loadFailedKey="sounds.detail.loadFailed"
      />
    );
  }

  if (isPending) {
    return <DetailLoading loadingKey="sounds.detail.loading" />;
  }

  if (isError || !sound) {
    const isNotFound = error instanceof ApiError && error.status === 404;
    return (
      <DetailStatus
        variant={isNotFound ? 'notFound' : 'error'}
        id={id}
        listTo="/sounds"
        backLabelKey="sounds.detail.back"
        invalidKey="sounds.detail.invalidId"
        notFoundKey="sounds.detail.notFound"
        loadFailedKey="sounds.detail.loadFailed"
      />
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
      <PageHeader
        breadcrumbs={[{ label: t('sounds.dbTitle'), to: '/sounds' }, { label: `#${sound.id}` }]}
        title={<span className="break-all">{sound.name}</span>}
      />

      <Section title={t('sounds.detail.basicInfo')}>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-2.5 text-sm sm:grid-cols-3">
          {facts.map(([labelKey, value]) => (
            <div key={labelKey} className="flex min-w-0 flex-col gap-0.5">
              <dt className="text-xs text-ink-muted">{t(labelKey)}</dt>
              <dd className="break-all text-ink">{value}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section
        title={t('sounds.detail.files')}
        count={t('sounds.detail.filesTotal', { count: sound.files.length })}
      >
        {sound.files.length === 0 ? (
          <p className="text-sm text-ink-muted">{t('sounds.detail.filesEmpty')}</p>
        ) : (
          <ul className="space-y-3">
            {sound.files.map((file) => {
              const code = playSoundFileCode(file.path);
              const copied = copiedSlot === file.slot;
              return (
                <li key={file.slot} className="rounded-md border border-edge-subtle bg-canvas p-3">
                  <p className="mb-2 text-xs text-ink-muted">
                    {t('sounds.detail.slot', { slot: file.slot })}
                  </p>
                  <SoundPlayer file={file} name={sound.name} />
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <code className="min-w-0 flex-1 rounded-md border border-edge-subtle bg-panel px-2 py-1 font-mono text-xs break-all text-ink">
                      {code}
                    </code>
                    <Button variant="secondary" onClick={() => void copy(file.slot, code)}>
                      <Copy size={13} aria-hidden="true" />
                      {copyFailed
                        ? t('common.copyFailed')
                        : copied
                          ? t('common.copied')
                          : t('common.copy')}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      <Section title={t('sounds.detail.related')}>
        {hasRelated ? (
          <div className="space-y-4">
            <RelatedNpcs sound={sound} />
            <RelatedSpells sound={sound} />
            <RelatedItems sound={sound} />
          </div>
        ) : (
          <p className="text-sm text-ink-muted">{t('sounds.detail.relatedEmpty')}</p>
        )}
      </Section>
    </section>
  );
}
