import {
  getCreatureSoundActivityName,
  getCreatureSoundSourceName,
  getItemSoundActivityName,
  getSpellSoundActivityName,
  getSoundTypeName,
  type EntitySound,
  type Locale,
} from '@acore-wowdb/shared';

import { useLocale } from '../lib/i18n';
import { SoundLink } from './SoundLink';
import { SoundPlayer } from './SoundPlayer';
import { Badge } from './ui/Badge';
import { Section } from './ui/Section';

export type SoundEntityKind = 'npc' | 'spell' | 'item';

function activityName(kind: SoundEntityKind, activity: string, locale: Locale): string {
  if (kind === 'npc') return getCreatureSoundActivityName(activity, locale);
  if (kind === 'spell') return getSpellSoundActivityName(activity, locale);
  return getItemSoundActivityName(activity, locale);
}

/** 实体详情页「声音」区：NPC / 法术 / 物品关联的声音列表（空列表不渲染） */
export function EntitySoundsPanel({
  kind,
  sounds,
}: {
  readonly kind: SoundEntityKind;
  readonly sounds: readonly EntitySound[];
}) {
  const { locale, t } = useLocale();
  if (sounds.length === 0) return null;

  return (
    <Section
      title={t('sounds.entity.title')}
      count={t('sounds.entity.total', { count: sounds.length })}
    >
      <ul className="space-y-2">
        {sounds.map((sound, idx) => {
          const activity = activityName(kind, sound.activity, locale);
          const source = kind === 'npc' ? getCreatureSoundSourceName(sound.source, locale) : '';
          return (
            <li
              key={`${sound.soundId}-${sound.activity}-${sound.source}-${idx}`}
              className="rounded-md border border-edge-subtle bg-canvas p-3"
            >
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <SoundLink id={sound.soundId} name={sound.name} />
                <span className="font-mono text-xs text-ink-muted">#{sound.soundId}</span>
                <Badge>{getSoundTypeName(sound.soundType, locale)}</Badge>
                {activity !== '' && <Badge>{activity}</Badge>}
                {source !== '' && (
                  <span className="text-xs text-ink-muted">
                    {t('sounds.entity.source', { name: source })}
                  </span>
                )}
              </div>
              {sound.files.length === 0 ? (
                <p className="mt-1 text-xs text-ink-muted">{t('sounds.player.unavailable')}</p>
              ) : (
                <div className="mt-2 space-y-2">
                  {sound.files.map((file) => (
                    <SoundPlayer key={file.slot} file={file} name={sound.name} />
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
