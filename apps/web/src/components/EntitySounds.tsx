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
    <section className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-bold text-[#ffd100]">{t('sounds.entity.title')}</h2>
        <span className="text-xs text-[#a39f93]">
          {t('sounds.entity.total', { count: sounds.length })}
        </span>
      </div>
      <ul className="space-y-2">
        {sounds.map((sound, idx) => {
          const activity = activityName(kind, sound.activity, locale);
          const source = kind === 'npc' ? getCreatureSoundSourceName(sound.source, locale) : '';
          return (
            <li
              key={`${sound.soundId}-${sound.activity}-${sound.source}-${idx}`}
              className="rounded border border-[#2a2d33] bg-[#0b0d10] p-3"
            >
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <SoundLink id={sound.soundId} name={sound.name} />
                <span className="font-mono text-xs text-[#7d7a70]">#{sound.soundId}</span>
                <span className="rounded border border-[#4a4d55] bg-[#1e2127] px-1.5 py-0.5 text-[10px] text-[#a39f93]">
                  {getSoundTypeName(sound.soundType, locale)}
                </span>
                {activity !== '' && (
                  <span className="rounded border border-[#4a4d55] bg-[#1e2127] px-1.5 py-0.5 text-[10px] text-[#a39f93]">
                    {activity}
                  </span>
                )}
                {source !== '' && (
                  <span className="text-xs text-[#7d7a70]">
                    {t('sounds.entity.source', { name: source })}
                  </span>
                )}
              </div>
              {sound.files.length === 0 ? (
                <p className="mt-1 text-xs text-[#7d7a70]">{t('sounds.player.unavailable')}</p>
              ) : (
                <div className="mt-2 space-y-1">
                  {sound.files.map((file) => (
                    <SoundPlayer key={file.slot} file={file} name={sound.name} />
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
