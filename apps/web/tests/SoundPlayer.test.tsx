import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

const ASSET_BASE = 'https://assets.example.test/wowdb';

vi.mock('../src/lib/env', () => ({
  env: { apiBaseUrl: '/api/v1', assetBaseUrl: ASSET_BASE, appVersion: 'test' },
}));

const { SoundPlayer } = await import('../src/components/SoundPlayer');
const { LocaleProvider } = await import('../src/lib/i18n');

const FILE = { slot: 0, key: 'npc/a_sound', path: 'Sound\\NPC\\A_Sound.wav' };

function renderPlayer() {
  return render(
    <MemoryRouter>
      <LocaleProvider>
        <SoundPlayer file={FILE} name="SwordImpact" />
      </LocaleProvider>
    </MemoryRouter>,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('SoundPlayer（已配置资产域）', () => {
  it('当渲染播放器时应挂载隐藏 audio 并展示自绘播放 / 静音 / 进度控件', () => {
    const { container } = renderPlayer();

    const audio = container.querySelector('audio');
    expect(audio).not.toBeNull();
    expect(audio!.getAttribute('src')).toBe(`${ASSET_BASE}/sounds/npc/a_sound.ogg`);
    expect(audio!.getAttribute('preload')).toBe('none');
    expect(audio!.getAttribute('aria-label')).toBe('声音播放器：SwordImpact');
    expect(audio!.getAttribute('controls')).toBeNull();

    expect(screen.getByText('Sound\\NPC\\A_Sound.wav')).toBeTruthy();
    expect(screen.getByRole('button', { name: '播放' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '静音' }).getAttribute('aria-pressed')).toBe('false');
    expect((screen.getByRole('slider', { name: '播放进度' }) as HTMLInputElement).disabled).toBe(
      true,
    );
    expect(screen.getByText('0:00 / 0:00')).toBeTruthy();
  });

  it('当点击播放 / 静音时应切换按钮语义并驱动 audio', () => {
    const playSpy = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockImplementation(() => Promise.resolve());
    const pauseSpy = vi
      .spyOn(HTMLMediaElement.prototype, 'pause')
      .mockImplementation(() => undefined);
    const { container } = renderPlayer();
    const audio = container.querySelector('audio')!;

    fireEvent.click(screen.getByRole('button', { name: '播放' }));
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: '暂停' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '暂停' }));
    expect(pauseSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: '播放' })).toBeTruthy();

    const muteButton = screen.getByRole('button', { name: '静音' });
    fireEvent.click(muteButton);
    expect(audio.muted).toBe(true);
    expect(screen.getByRole('button', { name: '取消静音' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('当元数据加载后应更新时长并允许拖动进度', () => {
    const { container } = renderPlayer();
    const audio = container.querySelector('audio')!;
    Object.defineProperty(audio, 'duration', { value: 12, configurable: true });

    fireEvent.loadedMetadata(audio);
    const slider = screen.getByRole('slider', { name: '播放进度' }) as HTMLInputElement;
    expect(slider.disabled).toBe(false);
    expect(slider.max).toBe('12');
    expect(screen.getByText('0:00 / 0:12')).toBeTruthy();

    fireEvent.change(slider, { target: { value: '5' } });
    expect(slider.value).toBe('5');

    Object.defineProperty(audio, 'currentTime', { value: 5, configurable: true });
    fireEvent.timeUpdate(audio);
    expect(screen.getByText('0:05 / 0:12')).toBeTruthy();
  });

  it('当音频加载失败时应展示路径与「音频暂缺」徽章', () => {
    const { container } = renderPlayer();

    fireEvent.error(container.querySelector('audio')!);

    expect(container.querySelector('audio')).toBeNull();
    expect(screen.getByText('Sound\\NPC\\A_Sound.wav')).toBeTruthy();
    expect(screen.getByText('音频暂缺')).toBeTruthy();
  });
});

describe('SoundPlayer（未配置资产域）', () => {
  it('当资产域为空时应仅降级为路径文本且不渲染 audio', async () => {
    vi.resetModules();
    vi.doMock('../src/lib/env', () => ({
      env: { apiBaseUrl: '/api/v1', assetBaseUrl: '', appVersion: 'test' },
    }));
    const { SoundPlayer: DegradedPlayer } = await import('../src/components/SoundPlayer');
    const { LocaleProvider: Provider } = await import('../src/lib/i18n');

    const { container } = render(
      <MemoryRouter>
        <Provider>
          <DegradedPlayer file={FILE} name="SwordImpact" />
        </Provider>
      </MemoryRouter>,
    );

    expect(screen.getByText('Sound\\NPC\\A_Sound.wav')).toBeTruthy();
    expect(container.querySelector('audio')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    vi.doUnmock('../src/lib/env');
  });
});
