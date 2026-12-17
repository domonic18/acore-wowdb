import type { SoundFile } from '@acore-wowdb/shared';
import { Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { useRef, useState } from 'react';

import { env } from '../lib/env';
import { useLocale } from '../lib/i18n';
import { Badge } from './ui/Badge';
import { IconButton } from './ui/Button';

export interface SoundPlayerProps {
  readonly file: SoundFile;
  readonly name: string;
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const total = Math.floor(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** 音频播放器：COS 路径 `${assetBaseUrl}/sounds/<key>.ogg`；未配置资产域时降级为路径文本 */
export function SoundPlayer({ file, name }: SoundPlayerProps) {
  const { t } = useLocale();
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const baseUrl = env.assetBaseUrl.replace(/\/+$/, '');
  const src = baseUrl !== '' ? `${baseUrl}/sounds/${file.key}.ogg` : '';

  if (src === '') {
    return <span className="font-mono text-xs break-all text-ink-muted">{file.path}</span>;
  }

  if (failed) {
    return (
      <span className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-mono break-all text-ink-muted">{file.path}</span>
        <Badge>{t('sounds.player.unavailable')}</Badge>
      </span>
    );
  }

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
      return;
    }
    try {
      const result = audio.play();
      if (result !== undefined && typeof result.catch === 'function') {
        void result.catch(() => setPlaying(false));
      }
      setPlaying(true);
    } catch {
      setPlaying(false);
    }
  };

  const toggleMute = () => {
    const audio = audioRef.current;
    const next = !muted;
    if (audio) audio.muted = next;
    setMuted(next);
  };

  const seek = (next: number) => {
    setCurrentTime(next);
    if (audioRef.current) audioRef.current.currentTime = next;
  };

  return (
    <div className="space-y-1.5">
      <span className="block font-mono text-xs break-all text-ink-muted">{file.path}</span>
      <div className="flex items-center gap-2 rounded-md border border-edge-subtle bg-canvas px-2 py-1.5">
        <IconButton
          variant="primary"
          aria-label={t(playing ? 'sounds.player.pause' : 'sounds.player.play')}
          onClick={togglePlay}
        >
          {playing ? <Pause size={13} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}
        </IconButton>
        <span className="shrink-0 font-mono text-[11px] tabular-nums text-ink-muted">
          {formatTime(currentTime)} / {formatTime(duration)}
        </span>
        <input
          type="range"
          min={0}
          max={duration > 0 ? duration : 1}
          step={0.1}
          value={duration > 0 ? Math.min(currentTime, duration) : 0}
          disabled={duration <= 0}
          aria-label={t('sounds.player.progress')}
          onChange={(event) => seek(Number(event.target.value))}
          className="h-1.5 min-w-0 flex-1 cursor-pointer accent-gold disabled:cursor-not-allowed disabled:opacity-40"
        />
        <IconButton
          aria-label={t(muted ? 'sounds.player.unmute' : 'sounds.player.mute')}
          aria-pressed={muted}
          onClick={toggleMute}
        >
          {muted ? (
            <VolumeX size={14} aria-hidden="true" />
          ) : (
            <Volume2 size={14} aria-hidden="true" />
          )}
        </IconButton>
        <audio
          ref={audioRef}
          preload="none"
          src={src}
          aria-label={t('sounds.player.label', { name })}
          onError={() => setFailed(true)}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => {
            setPlaying(false);
            setCurrentTime(0);
          }}
          onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
          onLoadedMetadata={(event) => setDuration(event.currentTarget.duration || 0)}
          onDurationChange={(event) => setDuration(event.currentTarget.duration || 0)}
          className="hidden"
        />
      </div>
    </div>
  );
}
