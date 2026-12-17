import type { LocaleText } from '@acore-wowdb/shared';

/**
 * 顶栏菜单与筛选下拉用的 3.3.5a 固定分类静态表（对标 nfuwow 菜单树）。
 * 区域 / 分类 / 技能线名称取自当前派生库快照；实体名（物品 / NPC / 法术）仍以接口为准，这里只放分类。
 * 英文名来自客户端 enUS 文本（派生库 `name_en` 尚未回填），中文为基准。
 */

export interface NavRef {
  readonly id: number;
  readonly label: LocaleText;
}

export interface NavIconRef extends NavRef {
  /** 图标库名（`${VITE_ASSET_BASE_URL}/icons/<icon>.webp`），必须在 acore-resouces 图标库中存在 */
  readonly icon: string;
}

type Row = readonly [id: number, zh: string, en: string];
type IconRow = readonly [id: number, zh: string, en: string, icon: string];

const ref = ([id, zh, en]: Row): NavRef => ({ id, label: { 'zh-CN': zh, 'en-US': en } });
const iconRef = ([id, zh, en, icon]: IconRow): NavIconRef => ({
  ...ref([id, zh, en]),
  icon,
});
const refs = (rows: readonly Row[]): readonly NavRef[] => rows.map(ref);
const iconRefs = (rows: readonly IconRow[]): readonly NavIconRef[] => rows.map(iconRef);

const label = (zh: string, en: string): LocaleText => ({ 'zh-CN': zh, 'en-US': en });

// ---------- 玩家职业 ----------

export const PLAYER_CLASSES: readonly NavRef[] = [
  { id: 1, label: label('战士', 'Warrior') },
  { id: 2, label: label('圣骑士', 'Paladin') },
  { id: 3, label: label('猎人', 'Hunter') },
  { id: 4, label: label('潜行者', 'Rogue') },
  { id: 5, label: label('牧师', 'Priest') },
  { id: 6, label: label('死亡骑士', 'Death Knight') },
  { id: 7, label: label('萨满祭司', 'Shaman') },
  { id: 8, label: label('法师', 'Mage') },
  { id: 9, label: label('术士', 'Warlock') },
  { id: 11, label: label('德鲁伊', 'Druid') },
];

// ---------- 区域 ----------

export const CONTINENTS: readonly NavRef[] = [
  { id: 0, label: label('东部王国', 'Eastern Kingdoms') },
  { id: 1, label: label('卡利姆多', 'Kalimdor') },
  { id: 530, label: label('外域', 'Outland') },
  { id: 571, label: label('诺森德', 'Northrend') },
];

/** 有任务数据的顶级区域（主城在前，其余按等级） */
export const EASTERN_KINGDOM_ZONES: readonly NavRef[] = refs([
  [1519, '暴风城', 'Stormwind City'],
  [1537, '铁炉堡', 'Ironforge'],
  [1497, '幽暗城', 'Undercity'],
  [1, '丹莫罗', 'Dun Morogh'],
  [12, '艾尔文森林', 'Elwynn Forest'],
  [85, '提瑞斯法林地', 'Tirisfal Glades'],
  [38, '洛克莫丹', 'Loch Modan'],
  [130, '银松森林', 'Silverpine Forest'],
  [40, '西部荒野', 'Westfall'],
  [44, '赤脊山', 'Redridge Mountains'],
  [11, '湿地', 'Wetlands'],
  [267, '希尔斯布莱德丘陵', 'Hillsbrad Foothills'],
  [36, '奥特兰克山脉', 'Alterac Mountains'],
  [10, '暮色森林', 'Duskwood'],
  [45, '阿拉希高地', 'Arathi Highlands'],
  [3, '荒芜之地', 'Badlands'],
  [33, '荆棘谷', 'Stranglethorn Vale'],
  [41, '逆风小径', 'Deadwind Pass'],
  [8, '悲伤沼泽', 'Swamp of Sorrows'],
  [46, '燃烧平原', 'Burning Steppes'],
  [47, '辛特兰', 'The Hinterlands'],
  [51, '灼热峡谷', 'Searing Gorge'],
  [28, '西瘟疫之地', 'Western Plaguelands'],
  [4, '诅咒之地', 'Blasted Lands'],
  [139, '东瘟疫之地', 'Eastern Plaguelands'],
  [25, '黑石山', 'Blackrock Mountain'],
]);

export const KALIMDOR_ZONES: readonly NavRef[] = refs([
  [1637, '奥格瑞玛', 'Orgrimmar'],
  [1638, '雷霆崖', 'Thunder Bluff'],
  [1657, '达纳苏斯', 'Darnassus'],
  [141, '泰达希尔', 'Teldrassil'],
  [14, '杜隆塔尔', 'Durotar'],
  [215, '莫高雷', 'Mulgore'],
  [148, '黑海岸', 'Darkshore'],
  [17, '贫瘠之地', 'The Barrens'],
  [405, '凄凉之地', 'Desolace'],
  [406, '石爪山脉', 'Stonetalon Mountains'],
  [331, '灰谷', 'Ashenvale'],
  [400, '千针石林', 'Thousand Needles'],
  [15, '尘泥沼泽', 'Dustwallow Marsh'],
  [361, '费伍德森林', 'Felwood'],
  [357, '菲拉斯', 'Feralas'],
  [440, '塔纳利斯', 'Tanaris'],
  [490, '安戈洛环形山', "Un'Goro Crater"],
  [16, '艾萨拉', 'Azshara'],
  [493, '月光林地', 'Moonglade'],
  [1377, '希利苏斯', 'Silithus'],
  [618, '冬泉谷', 'Winterspring'],
  [1941, '时光之穴', 'Caverns of Time'],
]);

export const OUTLAND_ZONES: readonly NavRef[] = refs([
  [3487, '银月城', 'Silvermoon City'],
  [3430, '永歌森林', 'Eversong Woods'],
  [3433, '幽魂之地', 'Ghostlands'],
  [3557, '埃索达', 'The Exodar'],
  [3524, '秘蓝岛', 'Azuremyst Isle'],
  [3525, '秘血岛', 'Bloodmyst Isle'],
  [3483, '地狱火半岛', 'Hellfire Peninsula'],
  [3521, '赞加沼泽', 'Zangarmarsh'],
  [3519, '泰罗卡森林', 'Terokkar Forest'],
  [3518, '纳格兰', 'Nagrand'],
  [3522, '刀锋山', "Blade's Edge Mountains"],
  [3523, '虚空风暴', 'Netherstorm'],
  [3520, '影月谷', 'Shadowmoon Valley'],
  [3703, '沙塔斯城', 'Shattrath City'],
  [4080, '奎尔丹纳斯岛', "Isle of Quel'Danas"],
]);

export const NORTHREND_ZONES: readonly NavRef[] = refs([
  [4395, '达拉然', 'Dalaran'],
  [495, '嚎风峡湾', 'Howling Fjord'],
  [3537, '北风苔原', 'Borean Tundra'],
  [394, '灰熊丘陵', 'Grizzly Hills'],
  [65, '龙骨荒野', 'Dragonblight'],
  [4197, '冬拥湖', 'Lake Wintergrasp'],
  [66, '祖达克', "Zul'Drak"],
  [3711, '索拉查盆地', 'Sholazar Basin'],
  [67, '风暴峭壁', 'The Storm Peaks'],
  [210, '冰冠冰川', 'Icecrown'],
  [4742, '洛斯加尔登陆点', "Hrothgar's Landing"],
]);

export const CLASSIC_DUNGEONS: readonly NavRef[] = refs([
  [2437, '怒焰裂谷', 'Ragefire Chasm'],
  [1581, '死亡矿井', 'The Deadmines'],
  [718, '哀嚎洞穴', 'Wailing Caverns'],
  [209, '影牙城堡', 'Shadowfang Keep'],
  [719, '黑暗深渊', 'Blackfathom Deeps'],
  [717, '监狱', 'The Stockade'],
  [721, '诺莫瑞根', 'Gnomeregan'],
  [491, '剃刀沼泽', 'Razorfen Kraul'],
  [796, '血色修道院', 'Scarlet Monastery'],
  [722, '剃刀高地', 'Razorfen Downs'],
  [1337, '奥达曼', 'Uldaman'],
  [1176, '祖尔法拉克', "Zul'Farrak"],
  [2100, '玛拉顿', 'Maraudon'],
  [1417, '沉没的神庙', 'The Sunken Temple'],
  [2557, '厄运之槌', 'Dire Maul'],
  [1584, '黑石深渊', 'Blackrock Depths'],
  [1583, '黑石塔', 'Blackrock Spire'],
  [2017, '斯坦索姆', 'Stratholme'],
  [2057, '通灵学院', 'Scholomance'],
]);

export const TBC_DUNGEONS: readonly NavRef[] = refs([
  [3562, '地狱火城墙', 'Hellfire Ramparts'],
  [3713, '鲜血熔炉', 'The Blood Furnace'],
  [3714, '破碎大厅', 'The Shattered Halls'],
  [3717, '奴隶围栏', 'The Slave Pens'],
  [3716, '幽暗沼泽', 'The Underbog'],
  [3715, '蒸汽地窟', 'The Steamvault'],
  [3792, '法力陵墓', 'Mana-Tombs'],
  [3790, '奥金尼地穴', 'Auchenai Crypts'],
  [3791, '塞泰克大厅', 'Sethekk Halls'],
  [3789, '暗影迷宫', 'Shadow Labyrinth'],
  [2367, '旧希尔斯布莱德丘陵', 'Old Hillsbrad Foothills'],
  [2366, '黑色沼泽', 'The Black Morass'],
  [3847, '生态船', 'The Botanica'],
  [3849, '能源舰', 'The Mechanar'],
  [3848, '禁魔监狱', 'The Arcatraz'],
  [4131, '魔导师平台', "Magisters' Terrace"],
]);

export const WOTLK_DUNGEONS: readonly NavRef[] = refs([
  [206, '乌特加德城堡', 'Utgarde Keep'],
  [4265, '魔枢', 'The Nexus'],
  [4277, '艾卓-尼鲁布', 'Azjol-Nerub'],
  [4494, '安卡赫特', "Ahn'kahet"],
  [4196, '达克萨隆要塞', "Drak'Tharon Keep"],
  [4415, '紫罗兰监狱', 'Violet Hold'],
  [4416, '古达克', 'Gundrak'],
  [4264, '岩石大厅', 'Halls of Stone'],
  [4272, '闪电大厅', 'Halls of Lightning'],
  [4100, '净化斯坦索姆', 'The Culling of Stratholme'],
  [1196, '乌特加德之巅', 'Utgarde Pinnacle'],
  [4228, '魔环', 'The Oculus'],
  [4723, '冠军的试炼', 'Trial of the Champion'],
  [4809, '灵魂洪炉', 'Forge of Souls'],
  [4813, '萨隆矿坑', 'Pit of Saron'],
  [4820, '映像大厅', 'Halls of Reflection'],
]);

export const CLASSIC_RAIDS: readonly NavRef[] = refs([
  [2717, '熔火之心', 'Molten Core'],
  [2677, '黑翼之巢', 'Blackwing Lair'],
  [2159, '奥妮克希亚的巢穴', "Onyxia's Lair"],
  [1977, '祖尔格拉布', "Zul'Gurub"],
  [3429, '安其拉废墟', "Ruins of Ahn'Qiraj"],
  [3428, '安其拉', "Temple of Ahn'Qiraj"],
]);

export const TBC_RAIDS: readonly NavRef[] = refs([
  [3923, '格鲁尔的巢穴', "Gruul's Lair"],
  [3836, '玛瑟里顿的巢穴', "Magtheridon's Lair"],
  [3457, '卡拉赞', 'Karazhan'],
  [3845, '风暴要塞', 'Tempest Keep'],
  [3607, '毒蛇神殿', 'Serpentshrine Cavern'],
  [3606, '海加尔峰', 'Mount Hyjal'],
  [3959, '黑暗神殿', 'Black Temple'],
  [4075, '太阳之井高地', 'Sunwell Plateau'],
  [3805, '祖阿曼', "Zul'Aman"],
]);

export const WOTLK_RAIDS: readonly NavRef[] = refs([
  [3456, '纳克萨玛斯', 'Naxxramas'],
  [4493, '黑曜石圣殿', 'The Obsidian Sanctum'],
  [4500, '永恒之眼', 'The Eye of Eternity'],
  [4273, '奥杜尔', 'Ulduar'],
  [4603, '阿尔卡冯的宝库', 'Vault of Archavon'],
  [4722, '十字军的试炼', 'Trial of the Crusader'],
  [4812, '冰冠堡垒', 'Icecrown Citadel'],
  [4987, '红玉圣殿', 'The Ruby Sanctum'],
]);

export const BATTLEGROUNDS: readonly NavRef[] = refs([
  [2597, '奥特兰克山谷', 'Alterac Valley'],
  [3277, '战歌峡谷', 'Warsong Gulch'],
  [3358, '阿拉希盆地', 'Arathi Basin'],
  [3820, '风暴之眼', 'Eye of the Storm'],
  [4384, '远古海滩', 'Strand of the Ancients'],
  [4710, '征服之岛', 'Isle of Conquest'],
]);

export const ARENAS: readonly NavRef[] = refs([
  [3698, '纳格兰竞技场', 'Nagrand Arena'],
  [3702, '刀锋山竞技场', "Blade's Edge Arena"],
  [4378, '达拉然竞技场', 'Dalaran Arena'],
  [4406, '勇气竞技场', 'Ring of Valor'],
  [3968, '洛丹伦废墟', 'Ruins of Lordaeron'],
]);

/** 派生库里没有任务记录的副本（任务菜单不列） */
export const ZONES_WITHOUT_QUESTS: ReadonlySet<number> = new Set([
  3714, 2367, 2366, 3847, 3849, 3848, 3923, 3959, 4603,
]);

// ---------- 任务分类（QuestSort，category = -zone_or_sort） ----------

export const QUEST_CLASS_SORTS: readonly NavRef[] = refs([
  [61, '术士任务', 'Warlock quests'],
  [81, '战士任务', 'Warrior quests'],
  [82, '萨满祭司任务', 'Shaman quests'],
  [141, '圣骑士任务', 'Paladin quests'],
  [161, '法师任务', 'Mage quests'],
  [162, '潜行者任务', 'Rogue quests'],
  [261, '猎人任务', 'Hunter quests'],
  [262, '牧师任务', 'Priest quests'],
  [263, '德鲁伊任务', 'Druid quests'],
  [372, '死亡骑士任务', 'Death Knight quests'],
]);

export const QUEST_PROFESSION_SORTS: readonly NavRef[] = refs([
  [24, '草药学任务', 'Herbalism quests'],
  [121, '锻造任务', 'Blacksmithing quests'],
  [181, '炼金术任务', 'Alchemy quests'],
  [182, '制皮任务', 'Leatherworking quests'],
  [201, '工程学任务', 'Engineering quests'],
  [264, '裁缝任务', 'Tailoring quests'],
  [304, '烹饪任务', 'Cooking quests'],
  [324, '急救任务', 'First Aid quests'],
  [371, '铭文任务', 'Inscription quests'],
  [373, '珠宝加工任务', 'Jewelcrafting quests'],
  [101, '钓鱼任务', 'Fishing quests'],
]);

export const QUEST_EVENT_SORTS: readonly NavRef[] = refs([
  [22, '季节性', 'Seasonal'],
  [41, '悼念日', 'Day of the Dead'],
  [364, '暗月马戏团', 'Darkmoon Faire'],
  [366, '新年', 'Lunar Festival'],
  [369, '仲夏', 'Midsummer Fire Festival'],
  [370, '美酒节', 'Brewfest'],
  [374, '复活节', 'Noblegarden'],
  [375, '感恩节', "Pilgrim's Bounty"],
  [376, '情人节', 'Love is in the Air'],
  [365, '安其拉战争', "Ahn'Qiraj War"],
  [368, '天灾入侵', 'Scourge Invasion'],
]);

export const QUEST_MISC_SORTS: readonly NavRef[] = refs([
  [1, '史诗', 'Epic'],
  [25, '战场', 'Battleground'],
  [221, '藏宝图', 'Treasure Map'],
  [241, '锦标赛', 'Tournament'],
  [284, '特殊', 'Special'],
  [344, '传说', 'Legendary'],
  [367, '声望', 'Reputation'],
]);

// ---------- 技能线（Spell.dbc skillLine） ----------

export interface SkillLineRef extends NavRef {
  readonly icon: string;
}

const skillLine = ([id, zh, en, icon]: IconRow): SkillLineRef => ({
  ...iconRef([id, zh, en, icon]),
});

/** 职业天赋树技能线：职业技能（category 1）与天赋（category 2）都按这三条线过滤 */
export const SPEC_LINES: Readonly<Record<number, readonly SkillLineRef[]>> = {
  1: [
    skillLine([26, '武器', 'Arms', 'ability_rogue_eviscerate']),
    skillLine([256, '狂怒', 'Fury', 'ability_warrior_innerrage']),
    skillLine([257, '防护', 'Protection', 'ability_warrior_defensivestance']),
  ],
  2: [
    skillLine([594, '神圣', 'Holy', 'spell_holy_holybolt']),
    skillLine([267, '防护', 'Protection', 'spell_holy_devotionaura']),
    skillLine([184, '惩戒', 'Retribution', 'spell_holy_auraoflight']),
  ],
  3: [
    skillLine([50, '野兽控制', 'Beast Mastery', 'ability_hunter_beasttaming']),
    skillLine([163, '射击', 'Marksmanship', 'ability_marksmanship']),
    skillLine([51, '生存技能', 'Survival', 'ability_hunter_swiftstrike']),
  ],
  4: [
    skillLine([253, '刺杀', 'Assassination', 'ability_rogue_eviscerate']),
    skillLine([38, '战斗', 'Combat', 'ability_backstab']),
    skillLine([39, '敏锐', 'Subtlety', 'ability_stealth']),
  ],
  5: [
    skillLine([613, '戒律', 'Discipline', 'spell_holy_wordfortitude']),
    skillLine([56, '神圣', 'Holy', 'spell_holy_holybolt']),
    skillLine([78, '暗影魔法', 'Shadow', 'spell_shadow_shadowwordpain']),
  ],
  6: [
    skillLine([770, '鲜血', 'Blood', 'spell_deathknight_bloodpresence']),
    skillLine([771, '冰霜', 'Frost', 'spell_deathknight_frostpresence']),
    skillLine([772, '邪恶', 'Unholy', 'spell_deathknight_unholypresence']),
    skillLine([776, '符文熔铸', 'Runeforging', 'spell_deathknight_frozenruneweapon']),
  ],
  7: [
    skillLine([375, '元素战斗', 'Elemental', 'spell_nature_lightning']),
    skillLine([373, '增强', 'Enhancement', 'spell_nature_lightningshield']),
    skillLine([374, '恢复', 'Restoration', 'spell_nature_magicimmunity']),
  ],
  8: [
    skillLine([237, '奥术', 'Arcane', 'spell_holy_magicalsentry']),
    skillLine([8, '火焰', 'Fire', 'spell_fire_firebolt02']),
    skillLine([6, '冰霜', 'Frost', 'spell_frost_frostbolt02']),
  ],
  9: [
    skillLine([355, '痛苦', 'Affliction', 'spell_shadow_deathcoil']),
    skillLine([354, '恶魔学识', 'Demonology', 'spell_shadow_metamorphosis']),
    skillLine([593, '毁灭', 'Destruction', 'spell_shadow_rainoffire']),
  ],
  11: [
    skillLine([574, '平衡', 'Balance', 'spell_nature_starfall']),
    skillLine([134, '野性战斗', 'Feral Combat', 'ability_racial_bearform']),
    skillLine([573, '恢复', 'Restoration', 'spell_nature_healingtouch']),
  ],
};

/** 种族特长技能线（category 4） */
export const RACIAL_LINES: readonly NavRef[] = refs([
  [101, '矮人', 'Dwarf'],
  [733, '巨魔', 'Troll'],
  [126, '暗夜精灵', 'Night Elf'],
  [125, '兽人', 'Orc'],
  [753, '侏儒', 'Gnome'],
  [220, '亡灵', 'Undead'],
  [754, '人类', 'Human'],
  [124, '牛头人', 'Tauren'],
  [756, '血精灵', 'Blood Elf'],
  [760, '德莱尼', 'Draenei'],
]);

/** 猎人宠物技能线（category 1） */
export const HUNTER_PET_LINES: readonly NavIconRef[] = iconRefs([
  [208, '狼', 'Wolf', 'ability_hunter_pet_wolf'],
  [209, '豹', 'Cat', 'ability_hunter_pet_cat'],
  [210, '熊', 'Bear', 'ability_hunter_pet_bear'],
  [211, '野猪', 'Boar', 'ability_hunter_pet_boar'],
  [212, '鳄鱼', 'Crocolisk', 'ability_hunter_pet_crocolisk'],
  [213, '食腐鸟', 'Carrion Bird', 'ability_hunter_pet_vulture'],
  [214, '螃蟹', 'Crab', 'ability_hunter_pet_crab'],
  [215, '猩猩', 'Gorilla', 'ability_hunter_pet_gorilla'],
  [217, '迅猛龙', 'Raptor', 'ability_hunter_pet_raptor'],
  [218, '陆行鸟', 'Tallstrider', 'ability_hunter_pet_tallstrider'],
  [236, '蝎子', 'Scorpid', 'ability_hunter_pet_scorpid'],
  [251, '海龟', 'Turtle', 'ability_hunter_pet_turtle'],
  [653, '蝙蝠', 'Bat', 'ability_hunter_pet_bat'],
  [654, '土狼', 'Hyena', 'ability_hunter_pet_hyena'],
  [655, '猛禽', 'Bird of Prey', 'ability_hunter_pet_owl'],
  [656, '风蛇', 'Wind Serpent', 'ability_hunter_pet_windserpent'],
  [763, '龙鹰', 'Dragonhawk', 'ability_hunter_pet_dragonhawk'],
  [764, '虚空鳐', 'Nether Ray', 'ability_hunter_pet_netherray'],
  [765, '孢子蝠', 'Sporebat', 'ability_hunter_pet_sporebat'],
  [766, '迁跃跟踪者', 'Warp Stalker', 'ability_hunter_pet_warpstalker'],
  [767, '掠食者', 'Ravager', 'ability_hunter_pet_ravager'],
  [768, '蛇', 'Serpent', 'ability_hunter_pet_windserpent'],
  [775, '蛾子', 'Moth', 'ability_hunter_pet_moth'],
  [780, '奇美拉', 'Chimera', 'ability_hunter_pet_chimera'],
  [781, '魔暴龙', 'Devilsaur', 'ability_hunter_pet_devilsaur'],
  [783, '异种虫', 'Silithid', 'ability_hunter_pet_silithid'],
  [784, '蠕虫', 'Worm', 'ability_hunter_pet_worm'],
  [785, '巨蜂', 'Wasp', 'ability_hunter_pet_wasp'],
  [786, '犀牛', 'Rhino', 'ability_hunter_pet_rhino'],
  [787, '熔火犬', 'Core Hound', 'ability_hunter_pet_corehound'],
  [788, '灵魂兽', 'Spirit Beast', 'ability_druid_primalprecision'],
]);

/** 术士 / 死亡骑士宠物技能线（category 1） */
export const WARLOCK_PET_LINES: readonly NavRef[] = refs([
  [188, '小鬼', 'Imp'],
  [189, '地狱猎犬', 'Felhunter'],
  [203, '蜘蛛', 'Spider'],
  [204, '虚空行者', 'Voidwalker'],
  [205, '魅魔', 'Succubus'],
  [206, '地狱火', 'Infernal'],
  [207, '末日守卫', 'Doomguard'],
  [761, '恶魔卫士', 'Felguard'],
]);

export const DK_PET_LINES: readonly NavRef[] = refs([[782, '食尸鬼', 'Ghoul']]);

/** 专业（技能线分类 11） */
export const PROFESSION_LINES: readonly NavIconRef[] = iconRefs([
  [164, '锻造', 'Blacksmithing', 'trade_blacksmithing'],
  [165, '制皮', 'Leatherworking', 'trade_leatherworking'],
  [171, '炼金术', 'Alchemy', 'trade_alchemy'],
  [182, '草药学', 'Herbalism', 'trade_herbalism'],
  [186, '采矿', 'Mining', 'inv_pick_02'],
  [197, '裁缝', 'Tailoring', 'trade_tailoring'],
  [202, '工程学', 'Engineering', 'trade_engineering'],
  [333, '附魔', 'Enchanting', 'trade_engraving'],
  [393, '剥皮', 'Skinning', 'inv_misc_pelt_wolf_01'],
  [755, '珠宝加工', 'Jewelcrafting', 'inv_misc_gem_01'],
  [773, '铭文', 'Inscription', 'inv_inscription_tradeskill01'],
]);

/** 辅助技能（技能线分类 9 里玩家会查的四条） */
export const SECONDARY_LINES: readonly NavIconRef[] = iconRefs([
  [185, '烹饪', 'Cooking', 'trade_cooking_2'],
  [356, '钓鱼', 'Fishing', 'trade_fishing'],
  [129, '急救', 'First Aid', 'spell_holy_sealofsacrifice'],
  [762, '骑术', 'Riding', 'ability_mount_ridinghorse'],
]);

/** 所有带 ID 的技能线（供筛选条回显名称） */
export const ALL_SKILL_LINES: readonly NavRef[] = [
  ...PROFESSION_LINES,
  ...SECONDARY_LINES,
  ...RACIAL_LINES,
  ...HUNTER_PET_LINES,
  ...WARLOCK_PET_LINES,
  ...DK_PET_LINES,
  ...Object.values(SPEC_LINES).flat(),
];

// ---------- 生物类型 / 家族（CreatureTypeFamily.dbc） ----------

export const CREATURE_TYPES: readonly NavRef[] = refs([
  [1, '野兽', 'Beast'],
  [2, '龙类', 'Dragonkin'],
  [3, '恶魔', 'Demon'],
  [4, '元素生物', 'Elemental'],
  [5, '巨人', 'Giant'],
  [6, '亡灵', 'Undead'],
  [7, '人型生物', 'Humanoid'],
  [8, '小动物', 'Critter'],
  [9, '机械', 'Mechanical'],
  [10, '未指定', 'Not specified'],
  [11, '图腾', 'Totem'],
  [12, '非战斗宠物', 'Non-combat Pet'],
  [13, '气体云雾', 'Gas Cloud'],
]);

/** 野兽家族（type=1 下的 family），图标用猎人宠物技能线同名图 */
export const CREATURE_FAMILIES: readonly NavIconRef[] = iconRefs([
  [1, '狼', 'Wolf', 'ability_hunter_pet_wolf'],
  [2, '豹', 'Cat', 'ability_hunter_pet_cat'],
  [3, '蜘蛛', 'Spider', 'ability_hunter_pet_spider'],
  [4, '熊', 'Bear', 'ability_hunter_pet_bear'],
  [5, '野猪', 'Boar', 'ability_hunter_pet_boar'],
  [6, '鳄鱼', 'Crocolisk', 'ability_hunter_pet_crocolisk'],
  [7, '食腐鸟', 'Carrion Bird', 'ability_hunter_pet_vulture'],
  [8, '螃蟹', 'Crab', 'ability_hunter_pet_crab'],
  [9, '猩猩', 'Gorilla', 'ability_hunter_pet_gorilla'],
  [11, '迅猛龙', 'Raptor', 'ability_hunter_pet_raptor'],
  [12, '陆行鸟', 'Tallstrider', 'ability_hunter_pet_tallstrider'],
  [20, '蝎子', 'Scorpid', 'ability_hunter_pet_scorpid'],
  [21, '海龟', 'Turtle', 'ability_hunter_pet_turtle'],
  [24, '蝙蝠', 'Bat', 'ability_hunter_pet_bat'],
  [25, '土狼', 'Hyena', 'ability_hunter_pet_hyena'],
  [26, '猛禽', 'Bird of Prey', 'ability_hunter_pet_owl'],
  [27, '风蛇', 'Wind Serpent', 'ability_hunter_pet_windserpent'],
  [30, '龙鹰', 'Dragonhawk', 'ability_hunter_pet_dragonhawk'],
  [31, '掠食者', 'Ravager', 'ability_hunter_pet_ravager'],
  [32, '迁跃捕猎者', 'Warp Stalker', 'ability_hunter_pet_warpstalker'],
  [33, '孢子蝠', 'Sporebat', 'ability_hunter_pet_sporebat'],
  [34, '虚空鳐', 'Nether Ray', 'ability_hunter_pet_netherray'],
  [35, '蛇', 'Serpent', 'ability_hunter_pet_windserpent'],
  [37, '蛾子', 'Moth', 'ability_hunter_pet_moth'],
  [38, '奇美拉', 'Chimera', 'ability_hunter_pet_chimera'],
  [39, '魔暴龙', 'Devilsaur', 'ability_hunter_pet_devilsaur'],
  [41, '异种虫', 'Silithid', 'ability_hunter_pet_silithid'],
  [42, '蠕虫', 'Worm', 'ability_hunter_pet_worm'],
  [43, '犀牛', 'Rhino', 'ability_hunter_pet_rhino'],
  [44, '巨蜂', 'Wasp', 'ability_hunter_pet_wasp'],
  [45, '熔岩犬', 'Core Hound', 'ability_hunter_pet_corehound'],
  [46, '灵魂兽', 'Spirit Beast', 'ability_druid_primalprecision'],
]);

// ---------- 阵营 / 成就 ----------

/** 阵营列表的资料片父阵营（Faction.dbc parent faction） */
export const FACTION_PARENTS: readonly NavRef[] = [
  { id: 1118, label: label('经典旧世', 'Classic') },
  { id: 980, label: label('燃烧的远征', 'The Burning Crusade') },
  { id: 1097, label: label('巫妖王之怒', 'Wrath of the Lich King') },
];

export interface AchievementCategoryRef extends NavRef {
  readonly children?: readonly NavRef[];
}

export const ACHIEVEMENT_CATEGORIES: readonly AchievementCategoryRef[] = [
  { id: 92, label: label('综合', 'General') },
  {
    id: 96,
    label: label('任务', 'Quests'),
    children: refs([
      [14861, '经典旧世', 'Classic'],
      [14862, '燃烧的远征', 'The Burning Crusade'],
      [14863, '巫妖王之怒', 'Wrath of the Lich King'],
    ]),
  },
  {
    id: 97,
    label: label('探索', 'Exploration'),
    children: refs([
      [14777, '东部王国', 'Eastern Kingdoms'],
      [14778, '卡利姆多', 'Kalimdor'],
      [14779, '外域', 'Outland'],
      [14780, '诺森德', 'Northrend'],
    ]),
  },
  {
    id: 95,
    label: label('PvP', 'Player vs. Player'),
    children: refs([
      [165, '竞技场', 'Arena'],
      [14801, '奥特兰克山谷', 'Alterac Valley'],
      [14802, '阿拉希盆地', 'Arathi Basin'],
      [14803, '风暴之眼', 'Eye of the Storm'],
      [14804, '战歌峡谷', 'Warsong Gulch'],
      [14881, '远古海滩', 'Strand of the Ancients'],
      [14901, '冬拥湖', 'Wintergrasp'],
      [15003, '征服之岛', 'Isle of Conquest'],
    ]),
  },
  {
    id: 168,
    label: label('地下城和团队', 'Dungeons & Raids'),
    children: refs([
      [14808, '经典旧世', 'Classic'],
      [14805, '燃烧的远征', 'The Burning Crusade'],
      [14806, '巫妖王之怒 - 地下城', 'WotLK Dungeons'],
      [14921, '巫妖王之怒 - 英雄地下城', 'WotLK Heroic Dungeons'],
      [14922, '巫妖王之怒 - 10 人团队', 'WotLK 10-player Raids'],
      [14923, '巫妖王之怒 - 25 人团队', 'WotLK 25-player Raids'],
      [14961, '奥杜尔的秘密（10 人）', 'Secrets of Ulduar (10 player)'],
      [14962, '奥杜尔的秘密（25 人）', 'Secrets of Ulduar (25 player)'],
      [15001, '北伐的召唤（10 人）', 'Call of the Crusade (10 player)'],
      [15002, '北伐的召唤（25 人）', 'Call of the Crusade (25 player)'],
      [15041, '巫妖王的陨落（10 人）', 'Fall of the Lich King (10 player)'],
      [15042, '巫妖王的陨落（25 人）', 'Fall of the Lich King (25 player)'],
    ]),
  },
  {
    id: 169,
    label: label('专业', 'Professions'),
    children: refs([
      [170, '烹饪', 'Cooking'],
      [171, '钓鱼', 'Fishing'],
      [172, '急救', 'First Aid'],
    ]),
  },
  {
    id: 201,
    label: label('声望', 'Reputation'),
    children: refs([
      [14864, '经典旧世', 'Classic'],
      [14865, '燃烧的远征', 'The Burning Crusade'],
      [14866, '巫妖王之怒', 'Wrath of the Lich King'],
    ]),
  },
  {
    id: 155,
    label: label('世界事件', 'World Events'),
    children: refs([
      [160, '春节', 'Lunar Festival'],
      [187, '情人节', 'Love is in the Air'],
      [159, '复活节', 'Noblegarden'],
      [163, '儿童周', "Children's Week"],
      [161, '仲夏节', 'Midsummer Fire Festival'],
      [162, '美酒节', 'Brewfest'],
      [158, '万圣节', "Hallow's End"],
      [14981, '感恩节', "Pilgrim's Bounty"],
      [156, '冬幕节', 'Feast of Winter Veil'],
      [14941, '银色锦标赛', 'Argent Tournament'],
    ]),
  },
  { id: 81, label: label('光辉事迹', 'Feats of Strength') },
  {
    id: 1,
    label: label('属性', 'Statistics'),
    children: refs([
      [130, '角色', 'Character'],
      [141, '战斗', 'Combat'],
      [128, '杀敌', 'Kills'],
      [122, '死亡', 'Deaths'],
      [133, '任务', 'Quests'],
      [14807, '地下城与团队', 'Dungeons & Raids'],
      [132, '技能', 'Skills'],
      [134, '旅行', 'Travel'],
      [131, '社交', 'Social'],
      [21, 'PvP', 'Player vs. Player'],
    ]),
  },
];

// ---------- 物体筛选（GameObject type + 所需技能） ----------

export const OBJECT_SKILL_FILTERS: readonly NavRef[] = [
  { id: 0, label: label('无技能要求', 'No skill required') },
  { id: 182, label: label('草药学', 'Herbalism') },
  { id: 186, label: label('采矿', 'Mining') },
  { id: 633, label: label('开锁', 'Lockpicking') },
];

// ---------- 查找辅助（列表筛选条回显菜单带入的静态名） ----------

const NAV_ZONE_INDEX: ReadonlyMap<number, NavRef> = new Map(
  [
    EASTERN_KINGDOM_ZONES,
    KALIMDOR_ZONES,
    OUTLAND_ZONES,
    NORTHREND_ZONES,
    CLASSIC_DUNGEONS,
    TBC_DUNGEONS,
    WOTLK_DUNGEONS,
    CLASSIC_RAIDS,
    TBC_RAIDS,
    WOTLK_RAIDS,
    BATTLEGROUNDS,
    ARENAS,
  ]
    .flat()
    .map((zone): [number, NavRef] => [zone.id, zone]),
);

const SKILL_LINE_INDEX: ReadonlyMap<number, NavRef> = new Map(
  ALL_SKILL_LINES.map((line): [number, NavRef] => [line.id, line]),
);

/** 菜单静态区域表里的区域（不含子区域）；不在表内返回 undefined */
export function findNavZone(zoneId: number): NavRef | undefined {
  return NAV_ZONE_INDEX.get(zoneId);
}

/** 菜单静态技能线表里的技能线；不在表内返回 undefined */
export function findNavSkillLine(skillLineId: number): NavRef | undefined {
  return SKILL_LINE_INDEX.get(skillLineId);
}
