import { AircraftModel, AircraftRole, AirstrikeMode, Faction, Fleet, Ship } from '../types/game';

/**
 * Historical WWII carrier aircraft catalog with combat radii (km & map px).
 * Newer generations unlock via Aviation tech (air_1, air_2, air_3),
 * visibly expanding the fleet's airstrike operational circle on the chart.
 */
export const AIRCRAFT_MODELS: AircraftModel[] = [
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
];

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

  if (mode === 'DIVE_BOMBER') {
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
