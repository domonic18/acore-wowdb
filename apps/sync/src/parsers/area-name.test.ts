import { describe, expect, it } from 'vitest';

import { humanizeAreaName } from './area-name.js';

describe('humanizeAreaName', () => {
  it.each([
    ['单词名保持原样', 'Durotar', 'Durotar'],
    ['驼峰边界拆词', 'DunMorogh', 'Dun Morogh'],
    ['缩写词与首字母大写词边界拆词', 'CoTMountHyjal', 'CoT Mount Hyjal'],
    ['粘连的小写介词拆成独立单词', 'HallsofLightning', 'Halls of Lightning'],
    ['连续粘连的两个介词', 'StrandoftheAncients', 'Strand of the Ancients'],
    ['源串里大写的介词在非首位时转小写', 'SwampOfSorrows', 'Swamp of Sorrows'],
    ['首位的 The 保持大写', 'TheBotanica', 'The Botanica'],
    ['CoT 之后的 The 是实体名开头，保持大写', 'CoTTheBlackMorass', 'CoT The Black Morass'],
    ['单词内部的 the 不拆', 'Stratholme', 'Stratholme'],
    ['多个介词与驼峰混合', 'TheEyeofEternity', 'The Eye of Eternity'],
    ['空串', '', ''],
  ])('当 %s 时应得到 %s', (_case, raw, expected) => {
    expect(humanizeAreaName(raw)).toBe(expected);
  });
});
