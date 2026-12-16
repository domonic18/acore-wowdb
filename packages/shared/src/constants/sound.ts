/**
 * 声音域的客户端静态名（3.3.5a）：SoundEntries.SoundType 标签、三类实体关联的 activity 标签与
 * 生物关联来源（source）标签。数据库存英文小写键，展示时按 Locale 查表。
 */

import type { Locale } from './locale.js';

/** 3.3.5a SoundEntries.dbc SoundType 已观测值（26 种）及展示标签 */
export const SOUND_TYPE_NAMES_ZH: Readonly<Record<number, string>> = {
  1: '法术',
  2: '界面',
  3: '脚步',
  4: '武器命中',
  6: '武器挥击',
  9: '物品拾取',
  10: '角色语音',
  12: 'NPC 语音',
  14: '场景物件',
  16: '倒地',
  17: 'NPC 问候',
  19: '护甲摩挲',
  20: '涉水脚步',
  21: '入水',
  22: '水体环境',
  23: '专业动作',
  25: '可交互物体',
  26: '法术失败',
  27: '循环音效',
  28: '区域环境',
  29: '区域人声',
  30: '音乐',
  31: '飞行旁白',
  50: '区域音乐',
  52: '流水',
  53: '载具',
};

export const SOUND_TYPE_NAMES_EN: Readonly<Record<number, string>> = {
  1: 'Spell',
  2: 'UI',
  3: 'Footsteps',
  4: 'Weapon Impact',
  6: 'Weapon Swing',
  9: 'Item Pickup',
  10: 'Character Vocals',
  12: 'NPC Vocals',
  14: 'Doodad',
  16: 'Death Thud',
  17: 'NPC Greetings',
  19: 'Foley',
  20: 'Footstep Splash',
  21: 'Inwater',
  22: 'Water Ambience',
  23: 'Profession',
  25: 'GameObject',
  26: 'Spell Fizzle',
  27: 'Loops',
  28: 'Zone Ambience',
  29: 'Zone Vocals',
  30: 'Music',
  31: 'Flyby Narration',
  50: 'Zone Music',
  52: 'Water',
  53: 'Vehicle',
};

/** 生物音效活动键（CreatureSoundData.dbc 字段名去 Sound 前缀小写 + NPCSounds 的 greeting/farewell/angry） */
export const CREATURE_SOUND_ACTIVITIES = [
  'exertion',
  'exertioncritical',
  'injury',
  'injurycritical',
  'injurycrushingblow',
  'death',
  'stun',
  'stand',
  'aggro',
  'wingflap',
  'wingglide',
  'alert',
  'fidget',
  'customattack',
  'npcsound',
  'loop',
  'jumpstart',
  'jumpend',
  'petattack',
  'petorder',
  'petdismiss',
  'birth',
  'spellcastdirected',
  'submerge',
  'submerged',
  'greeting',
  'farewell',
  'angry',
] as const;
export type CreatureSoundActivity = (typeof CREATURE_SOUND_ACTIVITIES)[number];

export const CREATURE_SOUND_ACTIVITY_NAMES_ZH: Readonly<Record<string, string>> = {
  exertion: '发力',
  exertioncritical: '发力（暴击）',
  injury: '受伤',
  injurycritical: '受伤（暴击）',
  injurycrushingblow: '受伤（碾压）',
  death: '死亡',
  stun: '昏迷',
  stand: '站立',
  aggro: '仇恨',
  wingflap: '振翅',
  wingglide: '滑翔',
  alert: '警觉',
  fidget: '待机小动作',
  customattack: '特殊攻击',
  npcsound: 'NPC 音效',
  loop: '循环',
  jumpstart: '起跳',
  jumpend: '落地',
  petattack: '宠物攻击',
  petorder: '宠物指令',
  petdismiss: '宠物消失',
  birth: '出生',
  spellcastdirected: '施法',
  submerge: '潜入',
  submerged: '水下',
  greeting: '问候',
  farewell: '告别',
  angry: '愤怒',
};

export const CREATURE_SOUND_ACTIVITY_NAMES_EN: Readonly<Record<string, string>> = {
  exertion: 'Exertion',
  exertioncritical: 'Exertion (Critical)',
  injury: 'Injury',
  injurycritical: 'Injury (Critical)',
  injurycrushingblow: 'Injury (Crushing Blow)',
  death: 'Death',
  stun: 'Stun',
  stand: 'Stand',
  aggro: 'Aggro',
  wingflap: 'Wing Flap',
  wingglide: 'Wing Glide',
  alert: 'Alert',
  fidget: 'Fidget',
  customattack: 'Custom Attack',
  npcsound: 'NPC Sound',
  loop: 'Loop',
  jumpstart: 'Jump Start',
  jumpend: 'Jump End',
  petattack: 'Pet Attack',
  petorder: 'Pet Order',
  petdismiss: 'Pet Dismiss',
  birth: 'Birth',
  spellcastdirected: 'Spell Cast Directed',
  submerge: 'Submerge',
  submerged: 'Submerged',
  greeting: 'Greeting',
  farewell: 'Farewell',
  angry: 'Angry',
};

/** 生物音效来源（wowdb_creature_sounds.source） */
export const CREATURE_SOUND_SOURCE_NAMES_ZH: Readonly<Record<string, string>> = {
  sound_data: '生物音效',
  npc_sounds: 'NPC 语音',
  creature_text: '台词音效',
};

export const CREATURE_SOUND_SOURCE_NAMES_EN: Readonly<Record<string, string>> = {
  sound_data: 'Creature Sounds',
  npc_sounds: 'NPC Voice',
  creature_text: 'Dialogue',
};

/** 法术音效活动键（SpellVisual 的 kit 槽位 + 直接声音字段） */
export const SPELL_SOUND_ACTIVITIES = [
  'precast',
  'cast',
  'impact',
  'state',
  'statedone',
  'channel',
  'casterimpact',
  'targetimpact',
  'missiletargeting',
  'instantarea',
  'impactarea',
  'persistentarea',
  'missile',
  'animation',
] as const;
export type SpellSoundActivity = (typeof SPELL_SOUND_ACTIVITIES)[number];

export const SPELL_SOUND_ACTIVITY_NAMES_ZH: Readonly<Record<string, string>> = {
  precast: '预施法',
  cast: '施法',
  impact: '命中',
  state: '引导状态',
  statedone: '状态结束',
  channel: '持续引导',
  casterimpact: '施法者命中',
  targetimpact: '目标命中',
  missiletargeting: '弹道目标',
  instantarea: '瞬发范围',
  impactarea: '命中范围',
  persistentarea: '持续范围',
  missile: '弹道',
  animation: '动作音效',
};

export const SPELL_SOUND_ACTIVITY_NAMES_EN: Readonly<Record<string, string>> = {
  precast: 'Precast',
  cast: 'Cast',
  impact: 'Impact',
  state: 'State',
  statedone: 'State Done',
  channel: 'Channel',
  casterimpact: 'Caster Impact',
  targetimpact: 'Target Impact',
  missiletargeting: 'Missile Targeting',
  instantarea: 'Instant Area',
  impactarea: 'Impact Area',
  persistentarea: 'Persistent Area',
  missile: 'Missile',
  animation: 'Animation',
};

/** 物品音效活动键（WeaponImpactSounds / WeaponSwingSounds2 / SheatheSoundLookups / SoundType 9 启发式） */
export const ITEM_SOUND_ACTIVITIES = [
  'impact',
  'swing',
  'sheath',
  'unsheathe',
  'pickup',
  'putdown',
] as const;
export type ItemSoundActivity = (typeof ITEM_SOUND_ACTIVITIES)[number];

export const ITEM_SOUND_ACTIVITY_NAMES_ZH: Readonly<Record<string, string>> = {
  impact: '命中',
  swing: '挥击',
  sheath: '入鞘',
  unsheathe: '出鞘',
  pickup: '拾取',
  putdown: '放下',
};

export const ITEM_SOUND_ACTIVITY_NAMES_EN: Readonly<Record<string, string>> = {
  impact: 'Impact',
  swing: 'Swing',
  sheath: 'Sheathe',
  unsheathe: 'Unsheathe',
  pickup: 'Pick Up',
  putdown: 'Put Down',
};

export function getSoundTypeName(soundType: number, locale: Locale): string {
  const table = locale === 'en-US' ? SOUND_TYPE_NAMES_EN : SOUND_TYPE_NAMES_ZH;
  return table[soundType] ?? `#${soundType}`;
}

export function getCreatureSoundActivityName(activity: string, locale: Locale): string {
  if (activity === '') return '';
  const table =
    locale === 'en-US' ? CREATURE_SOUND_ACTIVITY_NAMES_EN : CREATURE_SOUND_ACTIVITY_NAMES_ZH;
  return table[activity] ?? activity;
}

export function getCreatureSoundSourceName(source: string, locale: Locale): string {
  const table =
    locale === 'en-US' ? CREATURE_SOUND_SOURCE_NAMES_EN : CREATURE_SOUND_SOURCE_NAMES_ZH;
  return table[source] ?? source;
}

export function getSpellSoundActivityName(activity: string, locale: Locale): string {
  if (activity === '') return '';
  const table = locale === 'en-US' ? SPELL_SOUND_ACTIVITY_NAMES_EN : SPELL_SOUND_ACTIVITY_NAMES_ZH;
  return table[activity] ?? activity;
}

export function getItemSoundActivityName(activity: string, locale: Locale): string {
  if (activity === '') return '';
  const table = locale === 'en-US' ? ITEM_SOUND_ACTIVITY_NAMES_EN : ITEM_SOUND_ACTIVITY_NAMES_ZH;
  return table[activity] ?? activity;
}
