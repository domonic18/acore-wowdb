import { describe, expect, it } from 'vitest';

import {
  getCreatureSoundActivityName,
  getCreatureSoundSourceName,
  getItemSoundActivityName,
  getSoundTypeName,
  getSpellSoundActivityName,
} from '../constants/sound.js';
import { soundDetailSchema, soundListQuerySchema } from './sound.js';

const FILE = { slot: 1, path: 'Sound\\Item\\Test.wav', key: 'sound/item/test' };

describe('soundListQuerySchema', () => {
  it('当未传参数时应给出默认分页与 id 升序', () => {
    expect(soundListQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20, sort: 'id' });
  });

  it('当传入 q / type / sort 时应解析并去掉 q 两侧空白', () => {
    expect(
      soundListQuerySchema.parse({ q: '  fire  ', type: '9', sort: '-name', page: '2' }),
    ).toEqual({ q: 'fire', type: 9, sort: '-name', page: 2, pageSize: 20 });
  });

  it('当 sort 不在枚举内时应校验失败', () => {
    expect(() => soundListQuerySchema.parse({ sort: 'level' })).toThrow();
  });
});

describe('soundDetailSchema', () => {
  const base = {
    id: 129,
    soundType: 1,
    name: 'Fireball',
    directoryBase: 'Sound\\Spells',
    files: [FILE],
    volume: 0.5,
    flags: 0,
    minDistance: 5,
    distanceCutoff: 50,
  };

  it('当关联列表为空时应解析出完整详情', () => {
    expect(soundDetailSchema.parse({ ...base, npcs: [], spells: [], items: [] })).toMatchObject({
      id: 129,
      files: [FILE],
      npcs: [],
      spells: [],
      items: [],
    });
  });

  it('当缺少关联列表时应校验失败', () => {
    expect(() => soundDetailSchema.parse(base)).toThrow();
  });
});

describe('声音静态名', () => {
  it('应返回已知 SoundType 的中英文标签并对未知值回退 #N', () => {
    expect(getSoundTypeName(1, 'zh-CN')).toBe('法术');
    expect(getSoundTypeName(9, 'en-US')).toBe('Item Pickup');
    expect(getSoundTypeName(99, 'zh-CN')).toBe('#99');
  });

  it('应返回三类活动标签并对空活动返回空串', () => {
    expect(getCreatureSoundActivityName('aggro', 'zh-CN')).toBe('仇恨');
    expect(getCreatureSoundActivityName('', 'en-US')).toBe('');
    expect(getSpellSoundActivityName('impact', 'en-US')).toBe('Impact');
    expect(getItemSoundActivityName('pickup', 'zh-CN')).toBe('拾取');
    expect(getItemSoundActivityName('unknown', 'zh-CN')).toBe('unknown');
  });

  it('应返回生物音效来源标签', () => {
    expect(getCreatureSoundSourceName('creature_text', 'zh-CN')).toBe('台词音效');
    expect(getCreatureSoundSourceName('npc_sounds', 'en-US')).toBe('NPC Voice');
  });
});
