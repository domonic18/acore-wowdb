import { describe, expect, it } from 'vitest';

import {
  parseSoundFiles,
  toEntitySound,
  toSoundSummary,
  type EntitySoundRow,
} from './sound.repo.js';

const SOUND_ROW = {
  id: 133,
  sound_type: 3,
  name: 'Step',
  directory_base: 'Sound\\Foot\\',
  volume: 0.5,
  flags: 1,
  min_distance: 1,
  distance_cutoff: 10,
  files_json: [{ slot: 1, path: 'Sound\\Foot\\Step.wav', key: 'sound/foot/step' }],
};

describe('parseSoundFiles', () => {
  it('当 files_json 为数组或 JSON 字符串时应解析为文件列表', () => {
    expect(parseSoundFiles(SOUND_ROW.files_json)).toEqual([
      { slot: 1, path: 'Sound\\Foot\\Step.wav', key: 'sound/foot/step' },
    ]);
    expect(parseSoundFiles(JSON.stringify(SOUND_ROW.files_json))).toEqual([
      { slot: 1, path: 'Sound\\Foot\\Step.wav', key: 'sound/foot/step' },
    ]);
  });

  it('当 files_json 为 null 时应回落为空列表', () => {
    expect(parseSoundFiles(null)).toEqual([]);
  });
});

describe('toSoundSummary', () => {
  it('当数据库行齐全时应映射为 camelCase 摘要', () => {
    expect(toSoundSummary(SOUND_ROW)).toEqual({
      id: 133,
      soundType: 3,
      name: 'Step',
      directoryBase: 'Sound\\Foot\\',
      files: [{ slot: 1, path: 'Sound\\Foot\\Step.wav', key: 'sound/foot/step' }],
    });
  });
});

describe('toEntitySound', () => {
  it('当关联行带来源时应保留 activity 与 source', () => {
    const row: EntitySoundRow = {
      id: 133,
      name: 'Step',
      sound_type: 3,
      files_json: SOUND_ROW.files_json,
      activity: 'aggro',
      source: 'sound_data',
    };
    expect(toEntitySound(row)).toEqual({
      soundId: 133,
      name: 'Step',
      soundType: 3,
      activity: 'aggro',
      source: 'sound_data',
      files: [{ slot: 1, path: 'Sound\\Foot\\Step.wav', key: 'sound/foot/step' }],
    });
  });
});
