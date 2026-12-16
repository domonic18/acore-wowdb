import type { SoundFile } from '@acore-wowdb/shared';
import { useState } from 'react';

import { env } from '../lib/env';
import { useLocale } from '../lib/i18n';

export interface SoundPlayerProps {
  readonly file: SoundFile;
  readonly name: string;
}

/** 音频播放器：COS 路径 `${assetBaseUrl}/sounds/<key>.ogg`；未配置资产域时降级为路径文本 */
export function SoundPlayer({ file, name }: SoundPlayerProps) {
  const { t } = useLocale();
  const [failed, setFailed] = useState(false);
  const baseUrl = env.assetBaseUrl.replace(/\/+$/, '');
  const src = baseUrl !== '' ? `${baseUrl}/sounds/${file.key}.ogg` : '';

  if (src === '') {
    return <span className="font-mono text-xs break-all text-[#a39f93]">{file.path}</span>;
  }

  if (failed) {
    return (
      <span className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-mono break-all text-[#a39f93]">{file.path}</span>
        <span className="rounded border border-[#4a4d55] bg-[#1e2127] px-1.5 py-0.5 text-[#a39f93]">
          {t('sounds.player.unavailable')}
        </span>
      </span>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="font-mono text-xs break-all text-[#a39f93]">{file.path}</span>
      <audio
        controls
        preload="none"
        src={src}
        aria-label={t('sounds.player.label', { name })}
        onError={() => setFailed(true)}
        className="h-8 max-w-full"
      />
    </div>
  );
}
