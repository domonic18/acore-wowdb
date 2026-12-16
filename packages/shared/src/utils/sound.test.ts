import { describe, expect, it } from 'vitest';

import { resolveSoundPath, soundAudioKey } from './sound.js';

describe('resolveSoundPath', () => {
  it.each([
    ['Sound\\Creature\\Wolf', 'WolfAttackA.wav', 'Sound\\Creature\\Wolf\\WolfAttackA.wav'],
    ['Sound\\Creature\\Wolf\\', '\\WolfAttackA.wav', 'Sound\\Creature\\Wolf\\WolfAttackA.wav'],
    ['', 'Sound/Item/Test.wav', 'Sound\\Item\\Test.wav'],
    ['Sound\\Item', 'Sub//Test.wav', 'Sound\\Item\\Sub\\Test.wav'],
    ['Sound\\Item', '', 'Sound\\Item'],
    ['\\Sound\\Item\\', '//Test.wav', 'Sound\\Item\\Test.wav'],
  ])('当目录为 %s 文件为 %s 时应拼出 %s', (dir, file, expected) => {
    expect(resolveSoundPath(dir, file)).toBe(expected);
  });
});

describe('soundAudioKey', () => {
  it.each([
    [
      'Sound\\Item\\Weapons\\Axe1H\\m1hAxeHitWood1A.wav',
      'sound/item/weapons/axe1h/m1haxehitwood1a',
    ],
    ['Sound\\Spells\\Fireball.mp3', 'sound/spells/fireball'],
    ['  Sound/Spells//Fireball.WAV  ', 'sound/spells/fireball'],
    ['\\Sound\\Item\\', 'sound/item'],
    ['Sound\\Item\\NoExt', 'sound/item/noext'],
  ])('当路径为 %s 时应推导出 %s', (path, expected) => {
    expect(soundAudioKey(path)).toBe(expected);
  });
});
