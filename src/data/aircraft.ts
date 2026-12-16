import {
  AircraftModel,
  AircraftRole,
  AircraftStock,
  AirstrikeMode,
  AirWing,
  Base,
  Faction,
  Fleet,
  Ship,
} from '../types/game';
import { kmToMapPx } from './landmasses';

/**
 * Historical WWII carrier aircraft catalog with combat radii (km & map px).
 * Newer generations unlock via Aviation tech (air_1, air_2, air_3),
 * visibly expanding the fleet's airstrike operational circle on the chart.
 * `combatRadiusPx` is derived from `combatRadiusKm` via `kmToMapPx` so that
 * on-map circles strictly match the 2800x1100 world chart scale (~14.5 km/px).
 */
const RAW_AIRCRAFT_MODELS: AircraftModel[] = [
  // ================= IJN =================
  {
    id: 'ijn_a6m2',
    name: '零式艦戰二一型 (A6M2)',
    englishName: 'A6M2 Zero',
    faction: 'IJN',
    role: 'FIGHTER',
    combatRadiusKm: 920,
    combatRadiusPx: 200,
    attackPower: 1.0,
  },
  {
    id: 'ijn_a7m',
    name: '烈風艦戰 (A7M2)',
    englishName: 'A7M2 Reppu',
    faction: 'IJN',
    role: 'FIGHTER',
    combatRadiusKm: 1050,
    combatRadiusPx: 230,
    attackPower: 1.2,
    requiredTechId: 'air_1',
  },
  {
    id: 'ijn_kikka',
    name: '橘花改噴射艦戰',
    englishName: 'Kikka-Kai Jet',
    faction: 'IJN',
    role: 'FIGHTER',
    combatRadiusKm: 1250,
    combatRadiusPx: 275,
    attackPower: 1.45,
    requiredTechId: 'air_3',
  },
  {
    id: 'ijn_d3a',
    name: '九九式艦爆 (D3A)',
    englishName: 'D3A Val',
    faction: 'IJN',
    role: 'DIVE_BOMBER',
    combatRadiusKm: 740,
    combatRadiusPx: 165,
    attackPower: 1.0,
  },
  {
    id: 'ijn_d4y',
    name: '彗星艦爆 (D4Y)',
    englishName: 'D4Y Suisei',
    faction: 'IJN',
    role: 'DIVE_BOMBER',
    combatRadiusKm: 920,
    combatRadiusPx: 202,
    attackPower: 1.2,
    requiredTechId: 'air_1',
  },
  {
    id: 'ijn_b7a_db',
    name: '流星改艦爆 (B7A)',
    englishName: 'B7A Ryusei (DB)',
    faction: 'IJN',
    role: 'DIVE_BOMBER',
    combatRadiusKm: 1150,
    combatRadiusPx: 252,
    attackPower: 1.4,
    requiredTechId: 'air_2',
  },
  {
    id: 'ijn_b5n',
    name: '九七式艦攻 (B5N)',
    englishName: 'B5N Kate',
    faction: 'IJN',
    role: 'TORPEDO_BOMBER',
    combatRadiusKm: 980,
    combatRadiusPx: 215,
    attackPower: 1.05,
  },
  {
    id: 'ijn_b6n',
    name: '天山艦攻 (B6N)',
    englishName: 'B6N Tenzan',
    faction: 'IJN',
    role: 'TORPEDO_BOMBER',
    combatRadiusKm: 1080,
    combatRadiusPx: 238,
    attackPower: 1.25,
    requiredTechId: 'air_1',
  },
  {
    id: 'ijn_b7a_tb',
    name: '流星艦攻 (B7A)',
    englishName: 'B7A Ryusei (TB)',
    faction: 'IJN',
    role: 'TORPEDO_BOMBER',
    combatRadiusKm: 1180,
    combatRadiusPx: 260,
    attackPower: 1.45,
    requiredTechId: 'air_2',
  },

  // ================= USN =================
  {
    id: 'usn_f4f',
    name: 'F4F 野貓式',
    englishName: 'F4F Wildcat',
    faction: 'USN',
    role: 'FIGHTER',
    combatRadiusKm: 680,
    combatRadiusPx: 150,
    attackPower: 1.0,
  },
  {
    id: 'usn_f6f',
    name: 'F6F 地獄貓',
    englishName: 'F6F Hellcat',
    faction: 'USN',
    role: 'FIGHTER',
    combatRadiusKm: 880,
    combatRadiusPx: 194,
    attackPower: 1.22,
    requiredTechId: 'air_1',
  },
  {
    id: 'usn_f80',
    name: 'F-80 艦載噴射機',
    englishName: 'F-80 Naval Jet',
    faction: 'USN',
    role: 'FIGHTER',
    combatRadiusKm: 1250,
    combatRadiusPx: 275,
    attackPower: 1.48,
    requiredTechId: 'air_3',
  },
  {
    id: 'usn_sbd',
    name: 'SBD 無畏式俯衝轟炸機',
    englishName: 'SBD Dauntless',
    faction: 'USN',
    role: 'DIVE_BOMBER',
    combatRadiusKm: 730,
    combatRadiusPx: 162,
    attackPower: 1.05,
  },
  {
    id: 'usn_sb2c',
    name: 'SB2C 地獄俯衝者',
    englishName: 'SB2C Helldiver',
    faction: 'USN',
    role: 'DIVE_BOMBER',
    combatRadiusKm: 900,
    combatRadiusPx: 198,
    attackPower: 1.24,
    requiredTechId: 'air_1',
  },
  {
    id: 'usn_btd',
    name: 'BTD 毀滅者II',
    englishName: 'BTD Destroyer',
    faction: 'USN',
    role: 'DIVE_BOMBER',
    combatRadiusKm: 1080,
    combatRadiusPx: 238,
    attackPower: 1.42,
    requiredTechId: 'air_2',
  },
  {
    id: 'usn_tbd',
    name: 'TBD 毀滅者魚雷機',
    englishName: 'TBD Devastator',
    faction: 'USN',
    role: 'TORPEDO_BOMBER',
    combatRadiusKm: 580,
    combatRadiusPx: 130,
    attackPower: 0.95,
  },
  {
    id: 'usn_tbf',
    name: 'TBF 復仇者魚雷機',
    englishName: 'TBF Avenger',
    faction: 'USN',
    role: 'TORPEDO_BOMBER',
    combatRadiusKm: 820,
    combatRadiusPx: 182,
    attackPower: 1.22,
    requiredTechId: 'air_1',
  },
  {
    id: 'usn_tby',
    name: 'TBY 海狼式魚雷機',
    englishName: 'TBY Sea Wolf',
    faction: 'USN',
    role: 'TORPEDO_BOMBER',
    combatRadiusKm: 1020,
    combatRadiusPx: 225,
    attackPower: 1.4,
    requiredTechId: 'air_2',
  },

  // ================= RN =================
  {
    id: 'rn_martlet',
    name: '燕雀式艦戰 (Martlet)',
    englishName: 'Martlet',
    faction: 'RN',
    role: 'FIGHTER',
    combatRadiusKm: 620,
    combatRadiusPx: 138,
    attackPower: 1.0,
  },
  {
    id: 'rn_seafire',
    name: '海火式艦戰 (Seafire)',
    englishName: 'Seafire',
    faction: 'RN',
    role: 'FIGHTER',
    combatRadiusKm: 760,
    combatRadiusPx: 168,
    attackPower: 1.2,
    requiredTechId: 'air_1',
  },
  {
    id: 'rn_vampire',
    name: '海吸血鬼噴射戰機',
    englishName: 'Sea Vampire',
    faction: 'RN',
    role: 'FIGHTER',
    combatRadiusKm: 1180,
    combatRadiusPx: 260,
    attackPower: 1.44,
    requiredTechId: 'air_3',
  },
  {
    id: 'rn_skua',
    name: '賊鷗式艦爆 (Skua)',
    englishName: 'Blackburn Skua',
    faction: 'RN',
    role: 'DIVE_BOMBER',
    combatRadiusKm: 600,
    combatRadiusPx: 134,
    attackPower: 0.96,
  },
  {
    id: 'rn_barracuda',
    name: '梭魚式艦爆 (Barracuda)',
    englishName: 'Fairey Barracuda',
    faction: 'RN',
    role: 'DIVE_BOMBER',
    combatRadiusKm: 780,
    combatRadiusPx: 172,
    attackPower: 1.18,
    requiredTechId: 'air_1',
  },
  {
    id: 'rn_firebrand',
    name: '火把式攻擊機 (Firebrand)',
    englishName: 'Blackburn Firebrand',
    faction: 'RN',
    role: 'DIVE_BOMBER',
    combatRadiusKm: 960,
    combatRadiusPx: 212,
    attackPower: 1.38,
    requiredTechId: 'air_2',
  },
  {
    id: 'rn_swordfish',
    name: '劍魚式魚雷機 (Swordfish)',
    englishName: 'Fairey Swordfish',
    faction: 'RN',
    role: 'TORPEDO_BOMBER',
    combatRadiusKm: 460,
    combatRadiusPx: 105,
    attackPower: 0.95,
  },
  {
    id: 'rn_albacore',
    name: '青花魚魚雷機 (Albacore)',
    englishName: 'Fairey Albacore',
    faction: 'RN',
    role: 'TORPEDO_BOMBER',
    combatRadiusKm: 690,
    combatRadiusPx: 152,
    attackPower: 1.15,
    requiredTechId: 'air_1',
  },
  {
    id: 'rn_firecrest',
    name: '火冠式魚雷機 (Firecrest)',
    englishName: 'Blackburn Firecrest',
    faction: 'RN',
    role: 'TORPEDO_BOMBER',
    combatRadiusKm: 940,
    combatRadiusPx: 208,
    attackPower: 1.38,
    requiredTechId: 'air_2',
  },

  // ================= KMS =================
  {
    id: 'kms_bf109t',
    name: 'Bf 109T 艦載戰機',
    englishName: 'Bf 109T',
    faction: 'KMS',
    role: 'FIGHTER',
    combatRadiusKm: 660,
    combatRadiusPx: 146,
    attackPower: 1.02,
  },
  {
    id: 'kms_fw190t',
    name: 'Fw 190T 艦載戰機',
    englishName: 'Fw 190T',
    faction: 'KMS',
    role: 'FIGHTER',
    combatRadiusKm: 840,
    combatRadiusPx: 186,
    attackPower: 1.24,
    requiredTechId: 'air_1',
  },
  {
    id: 'kms_me262t',
    name: 'Me 262T 噴射艦戰',
    englishName: 'Me 262T Jet',
    faction: 'KMS',
    role: 'FIGHTER',
    combatRadiusKm: 1200,
    combatRadiusPx: 265,
    attackPower: 1.48,
    requiredTechId: 'air_3',
  },
  {
    id: 'kms_ju87c',
    name: 'Ju 87C 艦載斯圖卡',
    englishName: 'Ju 87C Stuka',
    faction: 'KMS',
    role: 'DIVE_BOMBER',
    combatRadiusKm: 500,
    combatRadiusPx: 115,
    attackPower: 1.05,
  },
  {
    id: 'kms_ju87e',
    name: 'Ju 87E 改良艦爆',
    englishName: 'Ju 87E Stuka',
    faction: 'KMS',
    role: 'DIVE_BOMBER',
    combatRadiusKm: 720,
    combatRadiusPx: 160,
    attackPower: 1.22,
    requiredTechId: 'air_1',
  },
  {
    id: 'kms_me155',
    name: 'Me 155 艦載轟炸機',
    englishName: 'Me 155B',
    faction: 'KMS',
    role: 'DIVE_BOMBER',
    combatRadiusKm: 950,
    combatRadiusPx: 210,
    attackPower: 1.4,
    requiredTechId: 'air_2',
  },
  {
    id: 'kms_fi167',
    name: 'Fi 167 艦載魚雷機',
    englishName: 'Fi 167',
    faction: 'KMS',
    role: 'TORPEDO_BOMBER',
    combatRadiusKm: 680,
    combatRadiusPx: 150,
    attackPower: 1.0,
  },
  {
    id: 'kms_ju87d4',
    name: 'Ju 87D-4 魚雷攻擊機',
    englishName: 'Ju 87D-4 Torpedo',
    faction: 'KMS',
    role: 'TORPEDO_BOMBER',
    combatRadiusKm: 820,
    combatRadiusPx: 182,
    attackPower: 1.22,
    requiredTechId: 'air_1',
  },
  {
    id: 'kms_ta152t',
    name: 'Ta 152T 遠程雷擊機',
    englishName: 'Ta 152T',
    faction: 'KMS',
    role: 'TORPEDO_BOMBER',
    combatRadiusKm: 1040,
    combatRadiusPx: 230,
    attackPower: 1.42,
    requiredTechId: 'air_2',
  },

  // ================= USSR =================
  {
    id: 'ussr_yak9m',
    name: 'Yak-9M 艦載戰機',
    englishName: 'Yak-9M Naval',
    faction: 'USSR',
    role: 'FIGHTER',
    combatRadiusKm: 640,
    combatRadiusPx: 142,
    attackPower: 1.0,
  },
  {
    id: 'ussr_la7m',
    name: 'La-7M 艦載戰機',
    englishName: 'La-7M Naval',
    faction: 'USSR',
    role: 'FIGHTER',
    combatRadiusKm: 820,
    combatRadiusPx: 182,
    attackPower: 1.2,
    requiredTechId: 'air_1',
  },
  {
    id: 'ussr_mig9m',
    name: 'MiG-9M 噴射艦戰',
    englishName: 'MiG-9M Jet',
    faction: 'USSR',
    role: 'FIGHTER',
    combatRadiusKm: 1180,
    combatRadiusPx: 260,
    attackPower: 1.44,
    requiredTechId: 'air_3',
  },
  {
    id: 'ussr_pe2m',
    name: 'Pe-2M 艦載俯衝轟炸機',
    englishName: 'Pe-2M Naval',
    faction: 'USSR',
    role: 'DIVE_BOMBER',
    combatRadiusKm: 660,
    combatRadiusPx: 146,
    attackPower: 1.02,
  },
  {
    id: 'ussr_tu2m',
    name: 'Tu-2M 艦載轟炸機',
    englishName: 'Tu-2M Naval',
    faction: 'USSR',
    role: 'DIVE_BOMBER',
    combatRadiusKm: 880,
    combatRadiusPx: 194,
    attackPower: 1.22,
    requiredTechId: 'air_1',
  },
  {
    id: 'ussr_su8m',
    name: 'Su-8M 艦載強擊機',
    englishName: 'Su-8M Naval',
    faction: 'USSR',
    role: 'DIVE_BOMBER',
    combatRadiusKm: 1020,
    combatRadiusPx: 225,
    attackPower: 1.4,
    requiredTechId: 'air_2',
  },
  {
    id: 'ussr_il4t',
    name: 'Il-4T 魚雷轟炸機',
    englishName: 'Il-4T Torpedo',
    faction: 'USSR',
    role: 'TORPEDO_BOMBER',
    combatRadiusKm: 760,
    combatRadiusPx: 168,
    attackPower: 1.02,
  },
  {
    id: 'ussr_tu2t',
    name: 'Tu-2T 遠程雷擊機',
    englishName: 'Tu-2T Torpedo',
    faction: 'USSR',
    role: 'TORPEDO_BOMBER',
    combatRadiusKm: 960,
    combatRadiusPx: 212,
    attackPower: 1.24,
    requiredTechId: 'air_1',
  },
  {
    id: 'ussr_il10t',
    name: 'Il-10T 改良雷擊機',
    englishName: 'Il-10T Torpedo',
    faction: 'USSR',
    role: 'TORPEDO_BOMBER',
    combatRadiusKm: 1080,
    combatRadiusPx: 238,
    attackPower: 1.42,
    requiredTechId: 'air_2',
  },

  // ================= RM (ITALY) =================
  {
    id: 'rm_mc202',
    name: 'MC.202 閃電戰機',
    englishName: 'Macchi MC.202 Folgore',
    faction: 'RM',
    role: 'FIGHTER',
    combatRadiusKm: 765,
    combatRadiusPx: 170,
    attackPower: 1.0,
  },
  {
    id: 'rm_mc205',
    name: 'MC.205 獵犬戰機',
    englishName: 'Macchi MC.205 Veltro',
    faction: 'RM',
    role: 'FIGHTER',
    combatRadiusKm: 950,
    combatRadiusPx: 210,
    attackPower: 1.24,
    requiredTechId: 'air_1',
  },
  {
    id: 'rm_re2007',
    name: 'Re.2007 噴射戰機',
    englishName: 'Reggiane Re.2007 Jet',
    faction: 'RM',
    role: 'FIGHTER',
    combatRadiusKm: 1200,
    combatRadiusPx: 265,
    attackPower: 1.48,
    requiredTechId: 'air_3',
  },
  {
    id: 'rm_re2001',
    name: 'Re.2001 艦爆型',
    englishName: 'Reggiane Re.2001 CB',
    faction: 'RM',
    role: 'DIVE_BOMBER',
    combatRadiusKm: 700,
    combatRadiusPx: 155,
    attackPower: 1.0,
  },
  {
    id: 'rm_picchiatello',
    name: 'Ju 87 義軍俯衝轟炸機',
    englishName: 'Ju 87 Picchiatello',
    faction: 'RM',
    role: 'DIVE_BOMBER',
    combatRadiusKm: 880,
    combatRadiusPx: 194,
    attackPower: 1.2,
    requiredTechId: 'air_1',
  },
  {
    id: 'rm_sm91',
    name: 'SM.91 重型俯衝轟炸機',
    englishName: 'Savoia-Marchetti SM.91',
    faction: 'RM',
    role: 'DIVE_BOMBER',
    combatRadiusKm: 1080,
    combatRadiusPx: 238,
    attackPower: 1.4,
    requiredTechId: 'air_2',
  },
  {
    id: 'rm_sm79',
    name: 'SM.79 食雀鷹魚雷機',
    englishName: 'Savoia-Marchetti SM.79',
    faction: 'RM',
    role: 'TORPEDO_BOMBER',
    combatRadiusKm: 920,
    combatRadiusPx: 202,
    attackPower: 1.06,
  },
  {
    id: 'rm_sm84',
    name: 'SM.84 魚雷轟炸機',
    englishName: 'Savoia-Marchetti SM.84',
    faction: 'RM',
    role: 'TORPEDO_BOMBER',
    combatRadiusKm: 1040,
    combatRadiusPx: 228,
    attackPower: 1.25,
    requiredTechId: 'air_1',
  },
  {
    id: 'rm_p108t',
    name: 'P.108T 遠程魚雷機',
    englishName: 'Piaggio P.108T',
    faction: 'RM',
    role: 'TORPEDO_BOMBER',
    combatRadiusKm: 1200,
    combatRadiusPx: 262,
    attackPower: 1.44,
    requiredTechId: 'air_2',
  },

  // ================= ROC (CHINA) =================
  {
    id: 'roc_p40',
    name: 'P-40 飛虎戰鷹',
    englishName: 'P-40 Warhawk AVG',
    faction: 'ROC',
    role: 'FIGHTER',
    combatRadiusKm: 820,
    combatRadiusPx: 182,
    attackPower: 1.02,
  },
  {
    id: 'roc_p51',
    name: 'P-51 野馬式 (國軍)',
    englishName: 'P-51 Mustang ROCAF',
    faction: 'ROC',
    role: 'FIGHTER',
    combatRadiusKm: 1080,
    combatRadiusPx: 238,
    attackPower: 1.26,
    requiredTechId: 'air_1',
  },
  {
    id: 'roc_p80',
    name: 'P-80 流星噴射戰機',
    englishName: 'P-80 Shooting Star ROCAF',
    faction: 'ROC',
    role: 'FIGHTER',
    combatRadiusKm: 1240,
    combatRadiusPx: 272,
    attackPower: 1.48,
    requiredTechId: 'air_3',
  },
  {
    id: 'roc_v11',
    name: 'V-11 攻擊轟炸機',
    englishName: 'Vultee V-11',
    faction: 'ROC',
    role: 'DIVE_BOMBER',
    combatRadiusKm: 720,
    combatRadiusPx: 160,
    attackPower: 1.0,
  },
  {
    id: 'roc_a24',
    name: 'A-24 女妖式俯衝轟炸機',
    englishName: 'A-24 Banshee',
    faction: 'ROC',
    role: 'DIVE_BOMBER',
    combatRadiusKm: 910,
    combatRadiusPx: 200,
    attackPower: 1.22,
    requiredTechId: 'air_1',
  },
  {
    id: 'roc_sb2c',
    name: 'SB2C 地獄俯衝者 (國軍)',
    englishName: 'SB2C Helldiver ROCAF',
    faction: 'ROC',
    role: 'DIVE_BOMBER',
    combatRadiusKm: 1120,
    combatRadiusPx: 246,
    attackPower: 1.42,
    requiredTechId: 'air_2',
  },
  {
    id: 'roc_sb2',
    name: 'SB-2 快速轟炸機',
    englishName: 'Tupolev SB-2',
    faction: 'ROC',
    role: 'TORPEDO_BOMBER',
    combatRadiusKm: 850,
    combatRadiusPx: 188,
    attackPower: 1.0,
  },
  {
    id: 'roc_b25',
    name: 'B-25 米切爾反艦機',
    englishName: 'B-25 Mitchell ROCAF',
    faction: 'ROC',
    role: 'TORPEDO_BOMBER',
    combatRadiusKm: 1060,
    combatRadiusPx: 232,
    attackPower: 1.26,
    requiredTechId: 'air_1',
  },
  {
    id: 'roc_tbf',
    name: 'TBF 復仇者魚雷機 (國軍)',
    englishName: 'TBF Avenger ROCAF',
    faction: 'ROC',
    role: 'TORPEDO_BOMBER',
    combatRadiusKm: 1160,
    combatRadiusPx: 256,
    attackPower: 1.44,
    requiredTechId: 'air_2',
  },
  // FRA (France & European Allies)
  {
    id: 'fra_d520',
    name: 'D.520 戰鬥機',
    englishName: 'Dewoitine D.520',
    faction: 'FRA',
    role: 'FIGHTER',
    combatRadiusKm: 830,
    combatRadiusPx: 184,
    attackPower: 1.04,
  },
  {
    id: 'fra_p47_ff',
    name: 'P-47 雷霆式 (自由法國)',
    englishName: 'P-47 Thunderbolt FAFL',
    faction: 'FRA',
    role: 'FIGHTER',
    combatRadiusKm: 1060,
    combatRadiusPx: 234,
    attackPower: 1.26,
    requiredTechId: 'air_1',
  },
  {
    id: 'fra_ouragan',
    name: 'MD.450 暴風噴射戰機',
    englishName: 'Dassault Ouragan',
    faction: 'FRA',
    role: 'FIGHTER',
    combatRadiusKm: 1260,
    combatRadiusPx: 276,
    attackPower: 1.5,
    requiredTechId: 'air_3',
  },
  {
    id: 'fra_ln401',
    name: 'LN.401 俯衝轟炸機',
    englishName: 'Loire-Nieuport LN.401',
    faction: 'FRA',
    role: 'DIVE_BOMBER',
    combatRadiusKm: 740,
    combatRadiusPx: 164,
    attackPower: 1.0,
  },
  {
    id: 'fra_sbd_ff',
    name: 'SBD 無畏式 (自由法國)',
    englishName: 'SBD Dauntless FAFL',
    faction: 'FRA',
    role: 'DIVE_BOMBER',
    combatRadiusKm: 930,
    combatRadiusPx: 204,
    attackPower: 1.24,
    requiredTechId: 'air_1',
  },
  {
    id: 'fra_sb2c_ff',
    name: 'SB2C 地獄俯衝者 (歐盟)',
    englishName: 'SB2C Helldiver Allied Europe',
    faction: 'FRA',
    role: 'DIVE_BOMBER',
    combatRadiusKm: 1130,
    combatRadiusPx: 248,
    attackPower: 1.44,
    requiredTechId: 'air_2',
  },
  {
    id: 'fra_late298',
    name: 'Laté 298 魚雷攻擊機',
    englishName: 'Latécoère 298',
    faction: 'FRA',
    role: 'TORPEDO_BOMBER',
    combatRadiusKm: 840,
    combatRadiusPx: 186,
    attackPower: 1.02,
  },
  {
    id: 'fra_a20_ff',
    name: 'A-20 浩劫攻擊機 (歐盟)',
    englishName: 'A-20 Havoc FAFL',
    faction: 'FRA',
    role: 'TORPEDO_BOMBER',
    combatRadiusKm: 1050,
    combatRadiusPx: 230,
    attackPower: 1.26,
    requiredTechId: 'air_1',
  },
  {
    id: 'fra_tbf_ff',
    name: 'TBF 復仇者魚雷機 (自由法國)',
    englishName: 'TBF Avenger FAFL',
    faction: 'FRA',
    role: 'TORPEDO_BOMBER',
    combatRadiusKm: 1160,
    combatRadiusPx: 256,
    attackPower: 1.44,
    requiredTechId: 'air_2',
  },

  // ================= SEAPLANES (RECON & ASW ONLY) =================
  {
    id: 'ijn_e13a',
    name: '零式水上偵察機 (E13A)',
    englishName: 'E13A Jake',
    faction: 'IJN',
    role: 'SEAPLANE',
    combatRadiusKm: 750,
    combatRadiusPx: 165,
    attackPower: 1.0,
  },
  {
    id: 'ijn_e16a',
    name: '瑞雲水上偵察機 (E16A)',
    englishName: 'E16A Zuiun',
    faction: 'IJN',
    role: 'SEAPLANE',
    combatRadiusKm: 920,
    combatRadiusPx: 200,
    attackPower: 1.25,
    requiredTechId: 'air_1',
  },
  {
    id: 'usn_os2u',
    name: 'OS2U 翠鳥水上偵察機',
    englishName: 'OS2U Kingfisher',
    faction: 'USN',
    role: 'SEAPLANE',
    combatRadiusKm: 650,
    combatRadiusPx: 145,
    attackPower: 1.0,
  },
  {
    id: 'usn_sc1',
    name: 'SC-1 海鷹水上偵察機',
    englishName: 'SC-1 Seahawk',
    faction: 'USN',
    role: 'SEAPLANE',
    combatRadiusKm: 880,
    combatRadiusPx: 192,
    attackPower: 1.25,
    requiredTechId: 'air_1',
  },
  {
    id: 'rn_walrus',
    name: '海象式水上偵察機',
    englishName: 'Supermarine Walrus',
    faction: 'RN',
    role: 'SEAPLANE',
    combatRadiusKm: 600,
    combatRadiusPx: 135,
    attackPower: 1.0,
  },
  {
    id: 'rn_seaotter',
    name: '海獺式水上偵察機',
    englishName: 'Sea Otter',
    faction: 'RN',
    role: 'SEAPLANE',
    combatRadiusKm: 820,
    combatRadiusPx: 180,
    attackPower: 1.25,
    requiredTechId: 'air_1',
  },
  {
    id: 'kms_ar196',
    name: 'Ar 196 水上偵察機',
    englishName: 'Arado Ar 196',
    faction: 'KMS',
    role: 'SEAPLANE',
    combatRadiusKm: 680,
    combatRadiusPx: 150,
    attackPower: 1.0,
  },
  {
    id: 'kms_ar196_a5',
    name: 'Ar 196A-5 改良水偵',
    englishName: 'Arado Ar 196A-5',
    faction: 'KMS',
    role: 'SEAPLANE',
    combatRadiusKm: 860,
    combatRadiusPx: 188,
    attackPower: 1.25,
    requiredTechId: 'air_1',
  },
  {
    id: 'ussr_kor1',
    name: 'KOR-1 水上偵察機',
    englishName: 'Beriev KOR-1',
    faction: 'USSR',
    role: 'SEAPLANE',
    combatRadiusKm: 580,
    combatRadiusPx: 130,
    attackPower: 1.0,
  },
  {
    id: 'ussr_kor2',
    name: 'KOR-2 水上偵察機',
    englishName: 'Beriev KOR-2',
    faction: 'USSR',
    role: 'SEAPLANE',
    combatRadiusKm: 780,
    combatRadiusPx: 172,
    attackPower: 1.25,
    requiredTechId: 'air_1',
  },
  {
    id: 'rm_ro43',
    name: 'Ro.43 水上偵察機',
    englishName: 'IMAM Ro.43',
    faction: 'RM',
    role: 'SEAPLANE',
    combatRadiusKm: 620,
    combatRadiusPx: 138,
    attackPower: 1.0,
  },
  {
    id: 'rm_cant_z506',
    name: 'Cant Z.506 水上偵察機',
    englishName: 'Cant Z.506 Airone',
    faction: 'RM',
    role: 'SEAPLANE',
    combatRadiusKm: 860,
    combatRadiusPx: 188,
    attackPower: 1.25,
    requiredTechId: 'air_1',
  },
  {
    id: 'roc_ninghai_sp',
    name: '寧海式水上偵察機',
    englishName: 'Ning Hai Floatplane',
    faction: 'ROC',
    role: 'SEAPLANE',
    combatRadiusKm: 580,
    combatRadiusPx: 130,
    attackPower: 1.0,
  },
  {
    id: 'roc_os2u',
    name: 'OS2U 翠鳥援華水偵',
    englishName: 'OS2U Kingfisher ROCN',
    faction: 'ROC',
    role: 'SEAPLANE',
    combatRadiusKm: 820,
    combatRadiusPx: 180,
    attackPower: 1.25,
    requiredTechId: 'air_1',
  },
  {
    id: 'fra_loire130',
    name: 'Loire 130 水上偵察機',
    englishName: 'Loire 130',
    faction: 'FRA',
    role: 'SEAPLANE',
    combatRadiusKm: 610,
    combatRadiusPx: 136,
    attackPower: 1.02,
  },
  {
    id: 'fra_os2u_ff',
    name: 'OS2U 翠鳥水偵 (自由法國)',
    englishName: 'OS2U Kingfisher FNFL',
    faction: 'FRA',
    role: 'SEAPLANE',
    combatRadiusKm: 830,
    combatRadiusPx: 182,
    attackPower: 1.25,
    requiredTechId: 'air_1',
  },

  // ================= TRANSPORT AIRCRAFT (WWII Historical) =================
  // USN
  {
    id: 'usn_c47',
    name: 'C-47 空中火車運輸機',
    englishName: 'C-47 Skytrain',
    faction: 'USN',
    role: 'TRANSPORT',
    combatRadiusKm: 1200,
    combatRadiusPx: 260,
    attackPower: 0.2,
    cargoCapacity: 40,
  },
  {
    id: 'usn_c46',
    name: 'C-46 突擊隊運輸機',
    englishName: 'C-46 Commando',
    faction: 'USN',
    role: 'TRANSPORT',
    combatRadiusKm: 1450,
    combatRadiusPx: 310,
    attackPower: 0.25,
    cargoCapacity: 65,
    requiredTechId: 'air_1',
  },
  {
    id: 'usn_c54',
    name: 'C-54 空中霸王重型運輸機',
    englishName: 'C-54 Skymaster',
    faction: 'USN',
    role: 'TRANSPORT',
    combatRadiusKm: 1900,
    combatRadiusPx: 400,
    attackPower: 0.3,
    cargoCapacity: 105,
    requiredTechId: 'air_2',
  },
  // RN
  {
    id: 'rn_dakota',
    name: '達科他運輸機 (Dakota)',
    englishName: 'Dakota C-47',
    faction: 'RN',
    role: 'TRANSPORT',
    combatRadiusKm: 1200,
    combatRadiusPx: 260,
    attackPower: 0.2,
    cargoCapacity: 40,
  },
  {
    id: 'rn_york',
    name: '約克式重型運輸機',
    englishName: 'Avro York',
    faction: 'RN',
    role: 'TRANSPORT',
    combatRadiusKm: 1750,
    combatRadiusPx: 370,
    attackPower: 0.28,
    cargoCapacity: 90,
    requiredTechId: 'air_2',
  },
  // ROC
  {
    id: 'roc_c47',
    name: 'C-47 駝峰運輸機',
    englishName: 'C-47 Skytrain (CNAC)',
    faction: 'ROC',
    role: 'TRANSPORT',
    combatRadiusKm: 1200,
    combatRadiusPx: 260,
    attackPower: 0.2,
    cargoCapacity: 40,
  },
  {
    id: 'roc_c46',
    name: 'C-46 駝峰重運機',
    englishName: 'C-46 Commando (CNAC)',
    faction: 'ROC',
    role: 'TRANSPORT',
    combatRadiusKm: 1450,
    combatRadiusPx: 310,
    attackPower: 0.25,
    cargoCapacity: 65,
    requiredTechId: 'air_1',
  },
  // FRA
  {
    id: 'fra_potez650',
    name: 'Potez 650 運輸機',
    englishName: 'Potez 650',
    faction: 'FRA',
    role: 'TRANSPORT',
    combatRadiusKm: 1150,
    combatRadiusPx: 250,
    attackPower: 0.2,
    cargoCapacity: 38,
  },
  {
    id: 'fra_c47_ff',
    name: 'C-47 自由法國運輸機',
    englishName: 'C-47 Skytrain (FAFL)',
    faction: 'FRA',
    role: 'TRANSPORT',
    combatRadiusKm: 1400,
    combatRadiusPx: 300,
    attackPower: 0.25,
    cargoCapacity: 60,
    requiredTechId: 'air_1',
  },
  // USSR
  {
    id: 'ussr_li2',
    name: 'Li-2 運輸機',
    englishName: 'Lisunov Li-2',
    faction: 'USSR',
    role: 'TRANSPORT',
    combatRadiusKm: 1150,
    combatRadiusPx: 250,
    attackPower: 0.22,
    cargoCapacity: 38,
  },
  {
    id: 'ussr_il12',
    name: 'Il-12 運輸機',
    englishName: 'Ilyushin Il-12',
    faction: 'USSR',
    role: 'TRANSPORT',
    combatRadiusKm: 1550,
    combatRadiusPx: 330,
    attackPower: 0.26,
    cargoCapacity: 70,
    requiredTechId: 'air_2',
  },
  // KMS
  {
    id: 'kms_ju52',
    name: 'Ju 52 運輸機',
    englishName: 'Junkers Ju 52/3m',
    faction: 'KMS',
    role: 'TRANSPORT',
    combatRadiusKm: 1000,
    combatRadiusPx: 220,
    attackPower: 0.22,
    cargoCapacity: 32,
  },
  {
    id: 'kms_me323',
    name: 'Me 323 巨人重型運輸機',
    englishName: 'Me 323 Gigant',
    faction: 'KMS',
    role: 'TRANSPORT',
    combatRadiusKm: 1200,
    combatRadiusPx: 260,
    attackPower: 0.3,
    cargoCapacity: 90,
    requiredTechId: 'air_1',
  },
  // IJN
  {
    id: 'ijn_l2d',
    name: '零式運輸機 (L2D)',
    englishName: 'L2D Tabby',
    faction: 'IJN',
    role: 'TRANSPORT',
    combatRadiusKm: 1150,
    combatRadiusPx: 250,
    attackPower: 0.2,
    cargoCapacity: 36,
  },
  {
    id: 'ijn_ki57',
    name: '百式運輸機 (Ki-57)',
    englishName: 'Ki-57 Topsy',
    faction: 'IJN',
    role: 'TRANSPORT',
    combatRadiusKm: 1350,
    combatRadiusPx: 290,
    attackPower: 0.24,
    cargoCapacity: 52,
    requiredTechId: 'air_1',
  },
  // RM
  {
    id: 'rm_sm82',
    name: 'SM.82 袋鼠運輸機',
    englishName: 'SM.82 Canguru',
    faction: 'RM',
    role: 'TRANSPORT',
    combatRadiusKm: 1150,
    combatRadiusPx: 250,
    attackPower: 0.24,
    cargoCapacity: 42,
  },
];

export const AIRCRAFT_MODELS: AircraftModel[] = RAW_AIRCRAFT_MODELS.map((m) => ({
  ...m,
  combatRadiusPx: kmToMapPx(m.combatRadiusKm),
}));

/**
 * Returns the latest unlocked (or player-adopted custom) aircraft model for a faction & role.
 */
export function getActiveAircraftModel(
  faction: Faction,
  role: AircraftRole,
  completedTechIds: string[],
  customModels?: AircraftModel[],
  activeCustomIds?: Partial<Record<AircraftRole, string>>
): AircraftModel {
  const chosenCustomId = activeCustomIds?.[role];
  if (chosenCustomId && customModels) {
    const found = customModels.find(
      (m) => m.id === chosenCustomId && m.faction === faction && m.role === role
    );
    if (found) return found;
  }
  const candidates = AIRCRAFT_MODELS.filter(
    (m) =>
      m.faction === faction &&
      m.role === role &&
      (!m.requiredTechId || completedTechIds.includes(m.requiredTechId))
  );
  // Return the most advanced unlocked model (last in progression order)
  return candidates[candidates.length - 1] ?? AIRCRAFT_MODELS.find((m) => m.faction === faction && m.role === role)!;
}

export interface FleetAirGroupInfo {
  fighterModel: AircraftModel;
  diveBomberModel: AircraftModel;
  torpedoBomberModel: AircraftModel;
  seaplaneModel: AircraftModel;
  fighters: number;
  diveBombers: number;
  torpedoBombers: number;
  seaplanes: number;
  /** Effective combat radius in map pixels for the selected airstrike mode. */
  radiusPx: number;
  /** Effective combat radius in km for the selected airstrike mode. */
  radiusKm: number;
  /** Number of strike bombers participating in the selected mode. */
  strikeBombers: number;
  /** Participating bomber models for display. */
  activeBomberModels: AircraftModel[];
}

/**
 * Computes a fleet's embarked aircraft counts, active aircraft models,
 * and effective airstrike combat radius based on the selected strike mode.
 *
 * - 'ALL': Mixed strike wave (dive + torpedo bombers). Combat radius is limited
 *   by the shortest-range participating bomber model (just like Teitoku no Ketsudan II).
 * - 'DIVE_BOMBER': Only dive bombers launch, using the dive bomber model's combat radius.
 * - 'TORPEDO_BOMBER': Only torpedo bombers launch, using the torpedo bomber model's combat radius.
 */
export function getFleetAirGroupInfo(
  fleet: Fleet,
  ships: Record<string, Ship>,
  completedTechIds: string[],
  mode: AirstrikeMode = 'ALL',
  customModels?: AircraftModel[],
  activeCustomIds?: Partial<Record<AircraftRole, string>>
): FleetAirGroupInfo {
  const fighterModel = getActiveAircraftModel(fleet.faction, 'FIGHTER', completedTechIds, customModels, activeCustomIds);
  const diveBomberModel = getActiveAircraftModel(fleet.faction, 'DIVE_BOMBER', completedTechIds, customModels, activeCustomIds);
  const torpedoBomberModel = getActiveAircraftModel(fleet.faction, 'TORPEDO_BOMBER', completedTechIds, customModels, activeCustomIds);
  const seaplaneModel = getActiveAircraftModel(fleet.faction, 'SEAPLANE', completedTechIds, customModels, activeCustomIds);

  let fighters = 0;
  let diveBombers = 0;
  let torpedoBombers = 0;
  let seaplanes = 0;

  for (const sid of fleet.shipIds) {
    const sh = ships[sid];
    if (!sh || sh.status !== 'ACTIVE' || sh.hp <= 0) continue;
    fighters += sh.airWing.fighters;
    diveBombers += sh.airWing.diveBombers;
    torpedoBombers += sh.airWing.torpedoBombers;
    seaplanes += sh.airWing.seaplanes ?? 0;
  }

  const activeBomberModels: AircraftModel[] = [];
  let strikeBombers = 0;

  // Check if any active ship in fleet has per-model stock
  const embarkedStock: AircraftStock = {};
  let hasPerModelStock = false;
  for (const sid of fleet.shipIds) {
    const sh = ships[sid];
    if (!sh || sh.status !== 'ACTIVE' || sh.hp <= 0 || sh.airWing.maxCapacity <= 0) continue;
    if (sh.airWing.stock && Object.keys(sh.airWing.stock).length > 0) {
      hasPerModelStock = true;
      for (const [mid, cnt] of Object.entries(sh.airWing.stock)) {
        if (cnt > 0) embarkedStock[mid] = (embarkedStock[mid] ?? 0) + cnt;
      }
    }
  }

  if (hasPerModelStock) {
    const seen = new Set<string>();
    for (const [mid, cnt] of Object.entries(embarkedStock)) {
      if (cnt <= 0) continue;
      const m = findAircraftModel(mid, customModels);
      if (!m) continue;
      const matchMode =
        (mode === 'DIVE_BOMBER' && m.role === 'DIVE_BOMBER') ||
        (mode === 'TORPEDO_BOMBER' && m.role === 'TORPEDO_BOMBER') ||
        (mode === 'ALL' && (m.role === 'DIVE_BOMBER' || m.role === 'TORPEDO_BOMBER'));
      if (matchMode) {
        strikeBombers += cnt;
        if (!seen.has(m.id)) {
          seen.add(m.id);
          activeBomberModels.push(m);
        }
      }
    }
  } else if (mode === 'DIVE_BOMBER') {
    if (diveBombers > 0) {
      activeBomberModels.push(diveBomberModel);
      strikeBombers = diveBombers;
    }
  } else if (mode === 'TORPEDO_BOMBER') {
    if (torpedoBombers > 0) {
      activeBomberModels.push(torpedoBomberModel);
      strikeBombers = torpedoBombers;
    }
  } else {
    // ALL (mixed strike wave)
    if (diveBombers > 0) {
      activeBomberModels.push(diveBomberModel);
      strikeBombers += diveBombers;
    }
    if (torpedoBombers > 0) {
      activeBomberModels.push(torpedoBomberModel);
      strikeBombers += torpedoBombers;
    }
  }

  let radiusPx = 0;
  let radiusKm = 0;
  if (activeBomberModels.length > 0) {
    radiusPx = Math.min(...activeBomberModels.map((m) => m.combatRadiusPx));
    radiusKm = Math.min(...activeBomberModels.map((m) => m.combatRadiusKm));
  } else {
    // Fallback preview radius if selected mode currently has 0 planes
    const fallbackModel =
      mode === 'TORPEDO_BOMBER'
        ? torpedoBomberModel
        : mode === 'DIVE_BOMBER'
          ? diveBomberModel
          : diveBomberModel;
    radiusPx = fallbackModel.combatRadiusPx;
    radiusKm = fallbackModel.combatRadiusKm;
  }

  return {
    fighterModel,
    diveBomberModel,
    torpedoBomberModel,
    seaplaneModel,
    fighters,
    diveBombers,
    torpedoBombers,
    seaplanes,
    radiusPx,
    radiusKm,
    strikeBombers,
    activeBomberModels,
  };
}

/* ==================== UNIFIED HANGAR & SORTIE HELPERS ==================== */

export const AIRCRAFT_PRODUCTION_BATCH = 10;
export const AIRCRAFT_CARGO_UNIT = 15; // cargoCapacity per crated aircraft on AO transports

export function normalizeAircraftStock(stock?: AircraftStock | null): AircraftStock {
  const out: AircraftStock = {};
  if (!stock) return out;
  for (const [id, count] of Object.entries(stock)) {
    const n = Math.floor(count);
    if (n > 0) out[id] = n;
  }
  return out;
}

export function getAircraftStockTotal(stock?: AircraftStock | null): number {
  if (!stock) return 0;
  let total = 0;
  for (const count of Object.values(stock)) {
    if (count > 0) total += Math.floor(count);
  }
  return total;
}

export function findAircraftModel(
  modelId: string,
  customModels?: AircraftModel[]
): AircraftModel | undefined {
  if (customModels) {
    const found = customModels.find((m) => m.id === modelId);
    if (found) return found;
  }
  return AIRCRAFT_MODELS.find((m) => m.id === modelId);
}

export function getUnlockedAircraftModels(
  faction: Faction,
  completedTechIds: string[],
  customModels?: AircraftModel[]
): AircraftModel[] {
  const baseModels = AIRCRAFT_MODELS.filter(
    (m) =>
      m.faction === faction &&
      m.role !== 'SEAPLANE' &&
      (!m.requiredTechId || completedTechIds.includes(m.requiredTechId))
  );
  const custom = (customModels ?? []).filter(
    (m) => m.faction === faction && m.role !== 'SEAPLANE'
  );
  return [...custom, ...baseModels];
}

/**
 * Per-aircraft production cost (funds + local aluminum).
 * Older models are cheaper & faster to mass-produce; newer/jet/custom models cost more aluminum & funds.
 */
export function getAircraftUnitCost(model: AircraftModel): { funds: number; aluminum: number } {
  if (model.unitCost) return model.unitCost;

  const baseFunds =
    model.role === 'FIGHTER'
      ? 36
      : model.role === 'DIVE_BOMBER'
        ? 42
        : model.role === 'TORPEDO_BOMBER'
          ? 44
          : model.role === 'TRANSPORT'
            ? 48
            : 30;
  const baseAlum =
    model.role === 'FIGHTER'
      ? 14
      : model.role === 'DIVE_BOMBER'
        ? 17
        : model.role === 'TORPEDO_BOMBER'
          ? 18
          : model.role === 'TRANSPORT'
            ? 20
            : 12;

  let mult = 1.0;
  if (model.isCustom) {
    const powerFactor = Math.max(0, (model.attackPower - 0.98) * 1.45);
    const rangeFactor = Math.max(0, (model.combatRadiusKm - 660) / 1400);
    mult = 1.15 + powerFactor + rangeFactor;
  } else if (model.requiredTechId === 'air_3') {
    mult = 2.15;
  } else if (model.requiredTechId === 'air_2') {
    mult = 1.65;
  } else if (model.requiredTechId === 'air_1') {
    mult = 1.3;
  }

  return {
    funds: Math.round(baseFunds * mult),
    aluminum: Math.round(baseAlum * mult),
  };
}

export function getAircraftRequiredIndustryLevel(model: AircraftModel): number {
  if (model.requiredTechId === 'air_3' || model.requiredTechId === 'air_2') return 3;
  if (model.isCustom && model.attackPower >= 1.35) return 3;
  if (model.role === 'TRANSPORT') {
    if (model.requiredTechId === 'air_1' || model.isCustom) return 2;
    return 1;
  }
  if (model.requiredTechId === 'air_1' || model.role !== 'FIGHTER' || model.isCustom) return 2;
  return 1;
}

export function getBaseMaxAircraft(base: Pick<Base, 'airfieldLevel' | 'isHQ'>): number {
  if (base.airfieldLevel <= 0) return 0;
  return base.airfieldLevel * 40 + (base.isHQ ? 40 : 0);
}

export function getFleetTransportAircraftCapacity(
  fleet: Fleet,
  ships: Record<string, Ship>
): number {
  let cap = 0;
  for (const sid of fleet.shipIds) {
    const sh = ships[sid];
    if (!sh || sh.status !== 'ACTIVE' || sh.hp <= 0) continue;
    if (sh.shipClass === 'AO' && sh.cargoCapacity > 0) {
      cap += Math.floor(sh.cargoCapacity / AIRCRAFT_CARGO_UNIT);
    }
  }
  return cap;
}

export function syncAirWingCounts(
  airWing: AirWing,
  customModels?: AircraftModel[]
): AirWing {
  if (!airWing.stock) return airWing;
  const stock = normalizeAircraftStock(airWing.stock);
  let fighters = 0;
  let diveBombers = 0;
  let torpedoBombers = 0;
  for (const [mid, cnt] of Object.entries(stock)) {
    const m = findAircraftModel(mid, customModels);
    if (!m) continue;
    if (m.role === 'FIGHTER') fighters += cnt;
    else if (m.role === 'DIVE_BOMBER') diveBombers += cnt;
    else if (m.role === 'TORPEDO_BOMBER') torpedoBombers += cnt;
  }
  return {
    ...airWing,
    fighters,
    diveBombers,
    torpedoBombers,
    stock,
  };
}

export function syncBaseAircraftCounts(
  base: Base,
  customModels?: AircraftModel[]
): Base {
  if (!base.aircraftStock) return base;
  const stock = normalizeAircraftStock(base.aircraftStock);
  let landFighters = 0;
  let landBombers = 0;
  let landTransports = 0;
  for (const [mid, cnt] of Object.entries(stock)) {
    const m = findAircraftModel(mid, customModels);
    if (!m) continue;
    if (m.role === 'FIGHTER') landFighters += cnt;
    else if (m.role === 'DIVE_BOMBER' || m.role === 'TORPEDO_BOMBER') landBombers += cnt;
    else if (m.role === 'TRANSPORT') landTransports += cnt;
  }
  return {
    ...base,
    landFighters,
    landBombers,
    landTransports,
    aircraftStock: stock,
  };
}

export interface BaseTransportInfo {
  totalTransports: number;
  maxRadiusPx: number;
  maxRadiusKm: number;
  totalCargoCapacity: number;
  entries: Array<{ model: AircraftModel; count: number; cargoPerPlane: number }>;
}

export function getBaseTransportInfo(
  base: Base,
  customModels?: AircraftModel[],
  minRangePx = 0
): BaseTransportInfo {
  const stock = base.aircraftStock ?? {};
  let totalTransports = 0;
  let maxRadiusPx = 0;
  let maxRadiusKm = 0;
  let totalCargoCapacity = 0;
  const entries: Array<{ model: AircraftModel; count: number; cargoPerPlane: number }> = [];

  for (const [mid, cnt] of Object.entries(stock)) {
    if (cnt <= 0) continue;
    const m = findAircraftModel(mid, customModels);
    if (!m || m.role !== 'TRANSPORT') continue;
    if (minRangePx > 0 && m.combatRadiusPx < minRangePx) continue;
    const cargoPerPlane = m.cargoCapacity ?? 35;
    totalTransports += cnt;
    totalCargoCapacity += cnt * cargoPerPlane;
    if (m.combatRadiusPx > maxRadiusPx) maxRadiusPx = m.combatRadiusPx;
    if (m.combatRadiusKm > maxRadiusKm) maxRadiusKm = m.combatRadiusKm;
    entries.push({ model: m, count: cnt, cargoPerPlane });
  }

  entries.sort((a, b) => b.cargoPerPlane - a.cargoPerPlane);

  return {
    totalTransports,
    maxRadiusPx,
    maxRadiusKm,
    totalCargoCapacity,
    entries,
  };
}

export function applyTransportLossesToBase(
  base: Base,
  lossCount: number,
  customModels?: AircraftModel[],
  minRangePx = 0
): Base {
  let rem = Math.max(0, Math.floor(lossCount));
  if (rem <= 0 || !base.aircraftStock) return base;
  const stock = { ...base.aircraftStock };
  const candidates = Object.entries(stock)
    .filter(([, cnt]) => cnt > 0)
    .map(([mid, cnt]) => ({ mid, cnt, model: findAircraftModel(mid, customModels) }))
    .filter((e) => e.model?.role === 'TRANSPORT' && (minRangePx <= 0 || e.model.combatRadiusPx >= minRangePx))
    .sort((a, b) => (a.model?.cargoCapacity ?? 35) - (b.model?.cargoCapacity ?? 35));

  for (const c of candidates) {
    if (rem <= 0) break;
    const take = Math.min(c.cnt, rem);
    stock[c.mid] = c.cnt - take;
    rem -= take;
  }

  return syncBaseAircraftCounts({ ...base, aircraftStock: stock }, customModels);
}

export function hydrateShipAirWingStock(
  ship: Ship,
  completedTechIds: string[],
  customModels?: AircraftModel[],
  activeCustomIds?: Partial<Record<AircraftRole, string>>
): Ship {
  if (ship.airWing.maxCapacity <= 0) return ship;
  if (ship.airWing.stock) {
    return { ...ship, airWing: syncAirWingCounts(ship.airWing, customModels) };
  }
  const stock: AircraftStock = {};
  if (ship.airWing.fighters > 0) {
    const fm = getActiveAircraftModel(ship.faction, 'FIGHTER', completedTechIds, customModels, activeCustomIds);
    stock[fm.id] = ship.airWing.fighters;
  }
  if (ship.airWing.diveBombers > 0) {
    const dm = getActiveAircraftModel(ship.faction, 'DIVE_BOMBER', completedTechIds, customModels, activeCustomIds);
    stock[dm.id] = (stock[dm.id] ?? 0) + ship.airWing.diveBombers;
  }
  if (ship.airWing.torpedoBombers > 0) {
    const tm = getActiveAircraftModel(ship.faction, 'TORPEDO_BOMBER', completedTechIds, customModels, activeCustomIds);
    stock[tm.id] = (stock[tm.id] ?? 0) + ship.airWing.torpedoBombers;
  }
  return {
    ...ship,
    airWing: syncAirWingCounts({ ...ship.airWing, stock }, customModels),
  };
}

export function hydrateBaseAircraftStock(
  base: Base,
  completedTechIds: string[],
  customModels?: AircraftModel[],
  activeCustomIds?: Partial<Record<AircraftRole, string>>
): Base {
  if (base.aircraftStock) {
    return syncBaseAircraftCounts(base, customModels);
  }
  const stock: AircraftStock = {};
  if (base.landFighters > 0) {
    const fm = getActiveAircraftModel(base.faction, 'FIGHTER', completedTechIds, customModels, activeCustomIds);
    stock[fm.id] = base.landFighters;
  }
  if (base.landBombers > 0) {
    const dm = getActiveAircraftModel(base.faction, 'DIVE_BOMBER', completedTechIds, customModels, activeCustomIds);
    const tm = getActiveAircraftModel(base.faction, 'TORPEDO_BOMBER', completedTechIds, customModels, activeCustomIds);
    const diveCnt = Math.ceil(base.landBombers * 0.5);
    const torpCnt = base.landBombers - diveCnt;
    if (diveCnt > 0) stock[dm.id] = (stock[dm.id] ?? 0) + diveCnt;
    if (torpCnt > 0) stock[tm.id] = (stock[tm.id] ?? 0) + torpCnt;
  }
  return syncBaseAircraftCounts({ ...base, aircraftStock: stock }, customModels);
}

/**
 * Aggregates combat-ready carrier aircraft stock for a fleet (excludes AO transport cargoAircraft).
 */
export function getFleetCombatAircraftStock(
  fleet: Fleet,
  ships: Record<string, Ship>,
  completedTechIds: string[],
  customModels?: AircraftModel[],
  activeCustomIds?: Partial<Record<AircraftRole, string>>
): AircraftStock {
  const total: AircraftStock = {};
  for (const sid of fleet.shipIds) {
    const raw = ships[sid];
    if (!raw || raw.status !== 'ACTIVE' || raw.hp <= 0 || raw.airWing.maxCapacity <= 0) continue;
    const sh = raw.airWing.stock
      ? raw
      : hydrateShipAirWingStock(raw, completedTechIds, customModels, activeCustomIds);
    for (const [mid, cnt] of Object.entries(sh.airWing.stock ?? {})) {
      if (cnt > 0) total[mid] = (total[mid] ?? 0) + cnt;
    }
  }
  return total;
}

export interface SortieComposition {
  stock: AircraftStock;
  fighters: number;
  diveBombers: number;
  torpedoBombers: number;
  strikeBombers: number;
  radiusPx: number;
  radiusKm: number;
  avgBomberPower: number;
  avgFighterPower: number;
  models: AircraftModel[];
}

/**
 * Composes an airstrike sortie package from a fleet's embarked combat aircraft.
 * - If `customSortieStock` is provided, clamps it to available fleet stock.
 * - Otherwise auto-composes all eligible models for `mode` (and filters out models whose
 *   `combatRadiusPx < targetDistPx` when a target distance is known).
 */
export function composeSortiePackage(
  fleet: Fleet,
  ships: Record<string, Ship>,
  completedTechIds: string[],
  mode: AirstrikeMode = 'ALL',
  options?: {
    targetDistPx?: number;
    customSortieStock?: AircraftStock | null;
    customModels?: AircraftModel[];
    activeCustomIds?: Partial<Record<AircraftRole, string>>;
  }
): SortieComposition {
  const customModels = options?.customModels;
  const activeCustomIds = options?.activeCustomIds;
  const targetDistPx = options?.targetDistPx ?? 0;

  const available = getFleetCombatAircraftStock(
    fleet,
    ships,
    completedTechIds,
    customModels,
    activeCustomIds
  );

  const chosen: AircraftStock = {};

  if (options?.customSortieStock) {
    for (const [mid, req] of Object.entries(options.customSortieStock)) {
      const avail = available[mid] ?? 0;
      const take = Math.min(avail, Math.max(0, Math.floor(req)));
      if (take <= 0) continue;
      const m = findAircraftModel(mid, customModels);
      if (!m) continue;
      if (targetDistPx > 0 && m.combatRadiusPx < targetDistPx) continue;
      chosen[mid] = take;
    }
  } else {
    for (const [mid, avail] of Object.entries(available)) {
      if (avail <= 0) continue;
      const m = findAircraftModel(mid, customModels);
      if (!m) continue;
      if (targetDistPx > 0 && m.combatRadiusPx < targetDistPx) continue;
      const include =
        m.role === 'FIGHTER' ||
        (mode === 'DIVE_BOMBER' && m.role === 'DIVE_BOMBER') ||
        (mode === 'TORPEDO_BOMBER' && m.role === 'TORPEDO_BOMBER') ||
        (mode === 'ALL' && (m.role === 'DIVE_BOMBER' || m.role === 'TORPEDO_BOMBER'));
      if (include) {
        chosen[mid] = avail;
      }
    }
  }

  let fighters = 0;
  let diveBombers = 0;
  let torpedoBombers = 0;
  let bomberPowerSum = 0;
  let fighterPowerSum = 0;
  const models: AircraftModel[] = [];
  const bomberRadiiPx: number[] = [];
  const bomberRadiiKm: number[] = [];

  for (const [mid, cnt] of Object.entries(chosen)) {
    const m = findAircraftModel(mid, customModels);
    if (!m || cnt <= 0) continue;
    models.push(m);
    if (m.role === 'FIGHTER') {
      fighters += cnt;
      fighterPowerSum += cnt * m.attackPower;
    } else if (m.role === 'DIVE_BOMBER') {
      diveBombers += cnt;
      bomberPowerSum += cnt * m.attackPower;
      bomberRadiiPx.push(m.combatRadiusPx);
      bomberRadiiKm.push(m.combatRadiusKm);
    } else if (m.role === 'TORPEDO_BOMBER') {
      torpedoBombers += cnt;
      bomberPowerSum += cnt * m.attackPower;
      bomberRadiiPx.push(m.combatRadiusPx);
      bomberRadiiKm.push(m.combatRadiusKm);
    }
  }

  const strikeBombers = diveBombers + torpedoBombers;
  const radiusPx = bomberRadiiPx.length > 0 ? Math.min(...bomberRadiiPx) : 0;
  const radiusKm = bomberRadiiKm.length > 0 ? Math.min(...bomberRadiiKm) : 0;

  return {
    stock: chosen,
    fighters,
    diveBombers,
    torpedoBombers,
    strikeBombers,
    radiusPx,
    radiusKm,
    avgBomberPower: strikeBombers > 0 ? bomberPowerSum / strikeBombers : 1.0,
    avgFighterPower: fighters > 0 ? fighterPowerSum / fighters : 1.0,
    models,
  };
}

export interface BaseAirGroupInfo {
  fighterModel: AircraftModel;
  diveBomberModel: AircraftModel;
  torpedoBomberModel: AircraftModel;
  fighters: number;
  diveBombers: number;
  torpedoBombers: number;
  /** Effective combat radius in map pixels for the selected airstrike mode (shortest bomber). */
  radiusPx: number;
  /** Effective combat radius in km for the selected airstrike mode (shortest bomber). */
  radiusKm: number;
  /** Maximum combat radius in map pixels among participating bombers at this base. */
  maxRadiusPx: number;
  /** Maximum combat radius in km among participating bombers at this base. */
  maxRadiusKm: number;
  /** Longest-range participating bomber model at this base (if any). */
  longestRangeBomberModel: AircraftModel | null;
  /** Number of strike bombers participating in the selected mode. */
  strikeBombers: number;
  /** Participating bomber models for display. */
  activeBomberModels: AircraftModel[];
}

/**
 * Computes a base's land-based air corps counts, active aircraft models,
 * and effective airstrike combat radius based on the selected strike mode.
 */
export function getBaseAirGroupInfo(
  base: Base,
  completedTechIds: string[],
  mode: AirstrikeMode = 'ALL',
  customModels?: AircraftModel[],
  activeCustomIds?: Partial<Record<AircraftRole, string>>
): BaseAirGroupInfo {
  const fighterModel = getActiveAircraftModel(
    base.faction,
    'FIGHTER',
    completedTechIds,
    customModels,
    activeCustomIds
  );
  const diveBomberModel = getActiveAircraftModel(
    base.faction,
    'DIVE_BOMBER',
    completedTechIds,
    customModels,
    activeCustomIds
  );
  const torpedoBomberModel = getActiveAircraftModel(
    base.faction,
    'TORPEDO_BOMBER',
    completedTechIds,
    customModels,
    activeCustomIds
  );

  const hydrated = hydrateBaseAircraftStock(base, completedTechIds, customModels, activeCustomIds);
  const stock = hydrated.aircraftStock ?? {};

  let fighters = 0;
  let diveBombers = 0;
  let torpedoBombers = 0;
  let strikeBombers = 0;
  const activeBomberModels: AircraftModel[] = [];
  const seen = new Set<string>();

  for (const [mid, cnt] of Object.entries(stock)) {
    if (cnt <= 0) continue;
    const m = findAircraftModel(mid, customModels);
    if (!m) continue;
    if (m.role === 'FIGHTER') {
      fighters += cnt;
    } else if (m.role === 'DIVE_BOMBER') {
      diveBombers += cnt;
    } else if (m.role === 'TORPEDO_BOMBER') {
      torpedoBombers += cnt;
    }

    const matchMode =
      (mode === 'DIVE_BOMBER' && m.role === 'DIVE_BOMBER') ||
      (mode === 'TORPEDO_BOMBER' && m.role === 'TORPEDO_BOMBER') ||
      (mode === 'ALL' && (m.role === 'DIVE_BOMBER' || m.role === 'TORPEDO_BOMBER'));
    if (matchMode) {
      strikeBombers += cnt;
      if (!seen.has(m.id)) {
        seen.add(m.id);
        activeBomberModels.push(m);
      }
    }
  }

  let radiusPx = 0;
  let radiusKm = 0;
  let maxRadiusPx = 0;
  let maxRadiusKm = 0;
  let longestRangeBomberModel: AircraftModel | null = null;
  if (activeBomberModels.length > 0) {
    radiusPx = Math.min(...activeBomberModels.map((m) => m.combatRadiusPx));
    radiusKm = Math.min(...activeBomberModels.map((m) => m.combatRadiusKm));
    for (const m of activeBomberModels) {
      if (m.combatRadiusPx > maxRadiusPx) {
        maxRadiusPx = m.combatRadiusPx;
        maxRadiusKm = m.combatRadiusKm;
        longestRangeBomberModel = m;
      }
    }
  } else {
    const fallbackModel =
      mode === 'TORPEDO_BOMBER' ? torpedoBomberModel : diveBomberModel;
    radiusPx = fallbackModel.combatRadiusPx;
    radiusKm = fallbackModel.combatRadiusKm;
    maxRadiusPx = fallbackModel.combatRadiusPx;
    maxRadiusKm = fallbackModel.combatRadiusKm;
  }

  return {
    fighterModel,
    diveBomberModel,
    torpedoBomberModel,
    fighters,
    diveBombers,
    torpedoBombers,
    radiusPx,
    radiusKm,
    maxRadiusPx,
    maxRadiusKm,
    longestRangeBomberModel,
    strikeBombers,
    activeBomberModels,
  };
}

export interface BaseFerryRangeInfo {
  maxRadiusPx: number;
  maxRadiusKm: number;
  longestRangeModel: AircraftModel | null;
  totalPlanes: number;
  entries: Array<{ model: AircraftModel; count: number }>;
}

/**
 * Computes a base's maximum ferry range based on the longest-range non-seaplane
 * aircraft currently stationed in its hangar, and optionally filters entries to
 * only those whose combatRadiusPx >= minRangePx.
 */
export function getBaseFerryRangeInfo(
  base: Base,
  completedTechIds: string[],
  customModels?: AircraftModel[],
  activeCustomIds?: Partial<Record<AircraftRole, string>>,
  minRangePx = 0
): BaseFerryRangeInfo {
  const hydrated = hydrateBaseAircraftStock(base, completedTechIds, customModels, activeCustomIds);
  const stock = hydrated.aircraftStock ?? {};

  let maxRadiusPx = 0;
  let maxRadiusKm = 0;
  let longestRangeModel: AircraftModel | null = null;
  let totalPlanes = 0;
  const entries: Array<{ model: AircraftModel; count: number }> = [];

  for (const [mid, cnt] of Object.entries(stock)) {
    if (cnt <= 0) continue;
    const m = findAircraftModel(mid, customModels);
    if (!m || m.role === 'SEAPLANE') continue;
    if (minRangePx > 0 && m.combatRadiusPx < minRangePx) continue;
    totalPlanes += cnt;
    if (m.combatRadiusPx > maxRadiusPx) {
      maxRadiusPx = m.combatRadiusPx;
      maxRadiusKm = m.combatRadiusKm;
      longestRangeModel = m;
    }
    entries.push({ model: m, count: cnt });
  }

  entries.sort((a, b) => {
    const rDiff = b.model.combatRadiusPx - a.model.combatRadiusPx;
    if (rDiff !== 0) return rDiff;
    return b.model.attackPower - a.model.attackPower;
  });

  return {
    maxRadiusPx,
    maxRadiusKm,
    longestRangeModel,
    totalPlanes,
    entries,
  };
}

/**
 * Returns all combat aircraft (bombers + escort fighters, excluding seaplanes & transports)
 * stationed at a base that have sufficient combat radius to reach `targetDistPx`.
 */
export function getBaseAirstrikeEligibleAircraft(
  base: Base,
  completedTechIds: string[],
  targetDistPx: number,
  customModels?: AircraftModel[],
  activeCustomIds?: Partial<Record<AircraftRole, string>>
): Array<{ model: AircraftModel; count: number }> {
  const hydrated = hydrateBaseAircraftStock(base, completedTechIds, customModels, activeCustomIds);
  const stock = hydrated.aircraftStock ?? {};
  const roleOrder: Record<AircraftRole, number> = {
    TORPEDO_BOMBER: 0,
    DIVE_BOMBER: 1,
    FIGHTER: 2,
    TRANSPORT: 3,
    SEAPLANE: 4,
  };

  const entries: Array<{ model: AircraftModel; count: number }> = [];
  for (const [mid, cnt] of Object.entries(stock)) {
    if (cnt <= 0) continue;
    const m = findAircraftModel(mid, customModels);
    if (!m) continue;
    if (m.role !== 'FIGHTER' && m.role !== 'DIVE_BOMBER' && m.role !== 'TORPEDO_BOMBER') continue;
    if (targetDistPx > 0 && m.combatRadiusPx < targetDistPx) continue;
    entries.push({ model: m, count: cnt });
  }

  entries.sort((a, b) => {
    const ro = roleOrder[a.model.role] - roleOrder[b.model.role];
    if (ro !== 0) return ro;
    const rDiff = b.model.combatRadiusPx - a.model.combatRadiusPx;
    if (rDiff !== 0) return rDiff;
    return b.model.attackPower - a.model.attackPower;
  });

  return entries;
}

/**
 * Composes an airstrike sortie package from a base's land-based air corps hangar stock.
 */
export function composeBaseSortiePackage(
  base: Base,
  completedTechIds: string[],
  mode: AirstrikeMode = 'ALL',
  options?: {
    targetDistPx?: number;
    customSortieStock?: AircraftStock | null;
    customModels?: AircraftModel[];
    activeCustomIds?: Partial<Record<AircraftRole, string>>;
  }
): SortieComposition {
  const customModels = options?.customModels;
  const activeCustomIds = options?.activeCustomIds;
  const targetDistPx = options?.targetDistPx ?? 0;

  const hydrated = hydrateBaseAircraftStock(base, completedTechIds, customModels, activeCustomIds);
  const available = hydrated.aircraftStock ?? {};

  const chosen: AircraftStock = {};

  if (options?.customSortieStock) {
    for (const [mid, req] of Object.entries(options.customSortieStock)) {
      const avail = available[mid] ?? 0;
      const take = Math.min(avail, Math.max(0, Math.floor(req)));
      if (take <= 0) continue;
      const m = findAircraftModel(mid, customModels);
      if (!m) continue;
      if (targetDistPx > 0 && m.combatRadiusPx < targetDistPx) continue;
      chosen[mid] = take;
    }
  } else {
    for (const [mid, avail] of Object.entries(available)) {
      if (avail <= 0) continue;
      const m = findAircraftModel(mid, customModels);
      if (!m) continue;
      if (targetDistPx > 0 && m.combatRadiusPx < targetDistPx) continue;
      const include =
        m.role === 'FIGHTER' ||
        (mode === 'DIVE_BOMBER' && m.role === 'DIVE_BOMBER') ||
        (mode === 'TORPEDO_BOMBER' && m.role === 'TORPEDO_BOMBER') ||
        (mode === 'ALL' && (m.role === 'DIVE_BOMBER' || m.role === 'TORPEDO_BOMBER'));
      if (include) {
        chosen[mid] = avail;
      }
    }
  }

  let fighters = 0;
  let diveBombers = 0;
  let torpedoBombers = 0;
  let bomberPowerSum = 0;
  let fighterPowerSum = 0;
  const models: AircraftModel[] = [];
  const bomberRadiiPx: number[] = [];
  const bomberRadiiKm: number[] = [];

  for (const [mid, cnt] of Object.entries(chosen)) {
    const m = findAircraftModel(mid, customModels);
    if (!m || cnt <= 0) continue;
    models.push(m);
    if (m.role === 'FIGHTER') {
      fighters += cnt;
      fighterPowerSum += cnt * m.attackPower;
    } else if (m.role === 'DIVE_BOMBER') {
      diveBombers += cnt;
      bomberPowerSum += cnt * m.attackPower;
      bomberRadiiPx.push(m.combatRadiusPx);
      bomberRadiiKm.push(m.combatRadiusKm);
    } else if (m.role === 'TORPEDO_BOMBER') {
      torpedoBombers += cnt;
      bomberPowerSum += cnt * m.attackPower;
      bomberRadiiPx.push(m.combatRadiusPx);
      bomberRadiiKm.push(m.combatRadiusKm);
    }
  }

  const strikeBombers = diveBombers + torpedoBombers;
  const radiusPx = bomberRadiiPx.length > 0 ? Math.min(...bomberRadiiPx) : 0;
  const radiusKm = bomberRadiiKm.length > 0 ? Math.min(...bomberRadiiKm) : 0;

  return {
    stock: chosen,
    fighters,
    diveBombers,
    torpedoBombers,
    strikeBombers,
    radiusPx,
    radiusKm,
    avgBomberPower: strikeBombers > 0 ? bomberPowerSum / strikeBombers : 1.0,
    avgFighterPower: fighters > 0 ? fighterPowerSum / fighters : 1.0,
    models,
  };
}

/**
 * Deducts aircraft losses from a ship's per-model stock proportionally by role, and resyncs counts.
 */
export function applyRoleLossesToShip(
  ship: Ship,
  fighterLoss: number,
  diveLoss: number,
  torpLoss: number,
  customModels?: AircraftModel[]
): Ship {
  if (!ship.airWing.stock) {
    return {
      ...ship,
      airWing: {
        ...ship.airWing,
        fighters: Math.max(0, ship.airWing.fighters - fighterLoss),
        diveBombers: Math.max(0, ship.airWing.diveBombers - diveLoss),
        torpedoBombers: Math.max(0, ship.airWing.torpedoBombers - torpLoss),
      },
    };
  }

  const stock = { ...ship.airWing.stock };
  const deductRole = (role: AircraftRole, loss: number) => {
    let rem = Math.max(0, Math.floor(loss));
    if (rem <= 0) return;
    // Deduct weaker/older models first (higher vulnerability)
    const entries = Object.entries(stock)
      .filter(([, cnt]) => cnt > 0)
      .map(([mid, cnt]) => ({ mid, cnt, model: findAircraftModel(mid, customModels) }))
      .filter((e) => e.model?.role === role)
      .sort((a, b) => (a.model?.attackPower ?? 1) - (b.model?.attackPower ?? 1));

    for (const e of entries) {
      if (rem <= 0) break;
      const take = Math.min(e.cnt, rem);
      stock[e.mid] = e.cnt - take;
      rem -= take;
    }
  };

  deductRole('FIGHTER', fighterLoss);
  deductRole('DIVE_BOMBER', diveLoss);
  deductRole('TORPEDO_BOMBER', torpLoss);

  return {
    ...ship,
    airWing: syncAirWingCounts({ ...ship.airWing, stock }, customModels),
  };
}

/**
 * Deducts aircraft losses from a base's per-model hangar stock and resyncs landFighters / landBombers.
 */
export function applyLossesToBaseAircraft(
  base: Base,
  fighterLoss: number,
  bomberLoss: number,
  customModels?: AircraftModel[]
): Base {
  if (!base.aircraftStock) {
    return {
      ...base,
      landFighters: Math.max(0, base.landFighters - fighterLoss),
      landBombers: Math.max(0, base.landBombers - bomberLoss),
    };
  }

  const stock = { ...base.aircraftStock };
  const deductRoles = (roles: AircraftRole[], loss: number) => {
    let rem = Math.max(0, Math.floor(loss));
    if (rem <= 0) return;
    const entries = Object.entries(stock)
      .filter(([, cnt]) => cnt > 0)
      .map(([mid, cnt]) => ({ mid, cnt, model: findAircraftModel(mid, customModels) }))
      .filter((e) => e.model && roles.includes(e.model.role))
      .sort((a, b) => (a.model?.attackPower ?? 1) - (b.model?.attackPower ?? 1));

    for (const e of entries) {
      if (rem <= 0) break;
      const take = Math.min(e.cnt, rem);
      stock[e.mid] = e.cnt - take;
      rem -= take;
    }
  };

  deductRoles(['FIGHTER'], fighterLoss);
  deductRoles(['DIVE_BOMBER', 'TORPEDO_BOMBER'], bomberLoss);

  return syncBaseAircraftCounts({ ...base, aircraftStock: stock }, customModels);
}

/**
 * Auto-refills a carrier's airWing from a docked base's hangar stock, prioritizing the
 * strongest/newest models in a balanced 40% Fighter / 30% Dive Bomber / 30% Torpedo Bomber ratio.
 * Older models swapped off the carrier are returned to the base hangar.
 * Adding new aircraft dilutes `ship.exp` slightly to reflect newly assigned pilots.
 */
export function refillCarrierFromBaseHangar(
  ship: Ship,
  base: Base,
  customModels?: AircraftModel[]
): { ship: Ship; base: Base; addedCount: number; swappedCount: number } {
  const cap = ship.airWing.maxCapacity;
  if (cap <= 0) return { ship, base, addedCount: 0, swappedCount: 0 };

  const prevShipStock = normalizeAircraftStock(ship.airWing.stock);
  const prevShipTotal = getAircraftStockTotal(prevShipStock);
  const pool: AircraftStock = normalizeAircraftStock(base.aircraftStock);

  // Merge current ship aircraft + base hangar into a temporary pool so newer models in base
  // can upgrade older models on the carrier (old ones automatically return to base hangar!)
  for (const [mid, cnt] of Object.entries(prevShipStock)) {
    pool[mid] = (pool[mid] ?? 0) + cnt;
  }

  const nextShipStock: AircraftStock = {};
  const targetFighters = Math.round(cap * 0.4);
  const targetDive = Math.round(cap * 0.3);
  const targetTorp = Math.max(0, cap - targetFighters - targetDive);

  const pickBest = (roles: AircraftRole[], desired: number): number => {
    let left = desired;
    const candidates = Object.entries(pool)
      .filter(([, cnt]) => cnt > 0)
      .map(([mid, cnt]) => ({ mid, cnt, model: findAircraftModel(mid, customModels) }))
      .filter((e) => e.model && roles.includes(e.model.role))
      .sort((a, b) => {
        const pDiff = (b.model?.attackPower ?? 1) - (a.model?.attackPower ?? 1);
        if (Math.abs(pDiff) > 0.001) return pDiff;
        return (b.model?.combatRadiusKm ?? 0) - (a.model?.combatRadiusKm ?? 0);
      });

    for (const c of candidates) {
      if (left <= 0) break;
      const take = Math.min(c.cnt, left);
      if (take <= 0) continue;
      nextShipStock[c.mid] = (nextShipStock[c.mid] ?? 0) + take;
      pool[c.mid] = c.cnt - take;
      left -= take;
    }
    return desired - left;
  };

  let filled = 0;
  filled += pickBest(['FIGHTER'], targetFighters);
  filled += pickBest(['DIVE_BOMBER'], targetDive);
  filled += pickBest(['TORPEDO_BOMBER'], targetTorp);

  // Fill any remaining empty slots with whatever combat aircraft remain in hangar
  if (filled < cap) {
    filled += pickBest(['FIGHTER', 'DIVE_BOMBER', 'TORPEDO_BOMBER'], cap - filled);
  }

  // Compute how many truly new planes were added vs swapped
  let unchanged = 0;
  for (const [mid, cnt] of Object.entries(nextShipStock)) {
    unchanged += Math.min(cnt, prevShipStock[mid] ?? 0);
  }
  const addedCount = Math.max(0, filled - prevShipTotal);
  const swappedCount = Math.max(0, filled - unchanged - addedCount);

  // Dilute Ship.exp slightly proportional to newly added replacement aircraft (not upgrades of existing crews)
  let nextExp = ship.exp;
  if (addedCount > 0 && filled > 0 && ship.exp > 10) {
    const newRatio = addedCount / filled;
    // New rookies bring baseline exp ~10; blend with existing veteran exp
    nextExp = Math.max(10, Math.round(ship.exp * (1 - newRatio * 0.55) + 10 * (newRatio * 0.55)));
  }

  const updatedShip: Ship = {
    ...ship,
    exp: nextExp,
    airWing: syncAirWingCounts({ ...ship.airWing, stock: nextShipStock }, customModels),
  };
  const updatedBase = syncBaseAircraftCounts({ ...base, aircraftStock: pool }, customModels);

  return { ship: updatedShip, base: updatedBase, addedCount, swappedCount };
}
