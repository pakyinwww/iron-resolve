import { TECH_TREE } from '../data/tech';
import { kmToMapPx } from '../data/landmasses';
import {
  AircraftModel,
  AircraftRole,
  Faction,
  Resources,
  ShipBlueprint,
  ShipClass,
  TankBlueprint,
  TankChassisClass,
} from '../types/game';

/* ==================== SHARED HELPERS ==================== */

function countCompletedByCategory(completedTechIds: string[], category: string): number {
  let count = 0;
  for (const id of completedTechIds) {
    const node = TECH_TREE.find((t) => t.id === id);
    if (node && node.category === category) count += 1;
  }
  return count;
}

/* ==================== 1. SHIP DESIGNER ==================== */

export interface ShipDesignInput {
  name: string;
  className: string;
  shipClass: ShipClass;
  firepowerPts: number; // 0..10
  armorPts: number; // 0..10
  torpedoPts: number; // 0..10
  aaPts: number; // 0..10
  speedPts: number; // 0..10
  specialPts: number; // 0..10 (Air capacity for CV/CVL/SS, Seaplanes for BB/CA/CL, Cargo for AO)
}

interface ShipClassBaseSpec {
  maxHp: number;
  armor: number;
  firepower: number;
  torpedo: number;
  aa: number;
  speed: number;
  maxFuel: number;
  maxAmmo: number;
  airCapacity: number;
  seaplaneCapacity: number;
  cargoCapacity: number;
  baseCost: Resources;
  baseDays: number;
  designFeeBase: number;
  hasTorpedo: boolean;
  specialKind: 'AIR' | 'SEAPLANE' | 'CARGO' | 'NONE';
}

export const SHIP_CLASS_BASE_SPECS: Record<ShipClass, ShipClassBaseSpec> = {
  BB: {
    maxHp: 820,
    armor: 74,
    firepower: 105,
    torpedo: 0,
    aa: 45,
    speed: 25,
    maxFuel: 540,
    maxAmmo: 340,
    airCapacity: 0,
    seaplaneCapacity: 2,
    cargoCapacity: 0,
    baseCost: { funds: 2700, steel: 2300, oil: 400, aluminum: 140 },
    baseDays: 52,
    designFeeBase: 900,
    hasTorpedo: false,
    specialKind: 'SEAPLANE',
  },
  CV: {
    maxHp: 620,
    armor: 42,
    firepower: 18,
    torpedo: 0,
    aa: 56,
    speed: 30,
    maxFuel: 560,
    maxAmmo: 320,
    airCapacity: 60,
    seaplaneCapacity: 0,
    cargoCapacity: 0,
    baseCost: { funds: 2900, steel: 1950, oil: 400, aluminum: 780 },
    baseDays: 50,
    designFeeBase: 950,
    hasTorpedo: false,
    specialKind: 'AIR',
  },
  CVL: {
    maxHp: 390,
    armor: 26,
    firepower: 14,
    torpedo: 0,
    aa: 38,
    speed: 28,
    maxFuel: 420,
    maxAmmo: 210,
    airCapacity: 30,
    seaplaneCapacity: 0,
    cargoCapacity: 0,
    baseCost: { funds: 1700, steel: 1100, oil: 240, aluminum: 450 },
    baseDays: 34,
    designFeeBase: 650,
    hasTorpedo: false,
    specialKind: 'AIR',
  },
  CA: {
    maxHp: 430,
    armor: 42,
    firepower: 62,
    torpedo: 32,
    aa: 40,
    speed: 31,
    maxFuel: 400,
    maxAmmo: 220,
    airCapacity: 0,
    seaplaneCapacity: 2,
    cargoCapacity: 0,
    baseCost: { funds: 1350, steel: 1000, oil: 200, aluminum: 110 },
    baseDays: 30,
    designFeeBase: 550,
    hasTorpedo: true,
    specialKind: 'SEAPLANE',
  },
  CL: {
    maxHp: 290,
    armor: 28,
    firepower: 42,
    torpedo: 28,
    aa: 44,
    speed: 32,
    maxFuel: 360,
    maxAmmo: 190,
    airCapacity: 0,
    seaplaneCapacity: 1,
    cargoCapacity: 0,
    baseCost: { funds: 880, steel: 660, oil: 150, aluminum: 80 },
    baseDays: 22,
    designFeeBase: 450,
    hasTorpedo: true,
    specialKind: 'SEAPLANE',
  },
  DD: {
    maxHp: 175,
    armor: 14,
    firepower: 24,
    torpedo: 48,
    aa: 34,
    speed: 34,
    maxFuel: 300,
    maxAmmo: 160,
    airCapacity: 0,
    seaplaneCapacity: 0,
    cargoCapacity: 0,
    baseCost: { funds: 460, steel: 340, oil: 85, aluminum: 40 },
    baseDays: 14,
    designFeeBase: 350,
    hasTorpedo: true,
    specialKind: 'NONE',
  },
  SS: {
    maxHp: 165,
    armor: 16,
    firepower: 12,
    torpedo: 66,
    aa: 12,
    speed: 20,
    maxFuel: 480,
    maxAmmo: 180,
    airCapacity: 0,
    seaplaneCapacity: 0,
    cargoCapacity: 0,
    baseCost: { funds: 600, steel: 420, oil: 100, aluminum: 55 },
    baseDays: 18,
    designFeeBase: 420,
    hasTorpedo: true,
    specialKind: 'AIR',
  },
  AO: {
    maxHp: 210,
    armor: 12,
    firepower: 10,
    torpedo: 0,
    aa: 20,
    speed: 18,
    maxFuel: 560,
    maxAmmo: 90,
    airCapacity: 0,
    seaplaneCapacity: 0,
    cargoCapacity: 3200,
    baseCost: { funds: 420, steel: 310, oil: 75, aluminum: 20 },
    baseDays: 13,
    designFeeBase: 300,
    hasTorpedo: false,
    specialKind: 'CARGO',
  },
};

export function getShipDesignBudget(shipClass: ShipClass, completedTechIds: string[]): number {
  const ordLv = countCompletedByCategory(completedTechIds, 'ORDNANCE');
  const radLv = countCompletedByCategory(completedTechIds, 'RADAR');
  const indLv = countCompletedByCategory(completedTechIds, 'INDUSTRY');
  const airLv = countCompletedByCategory(completedTechIds, 'AVIATION');
  const carrierBonus = shipClass === 'CV' || shipClass === 'CVL' ? airLv * 3 : 0;
  return 18 + ordLv * 5 + radLv * 2 + indLv * 2 + carrierBonus;
}

export interface ShipDesignPreview {
  blueprint: ShipBlueprint;
  designFee: number;
  usedPoints: number;
  maxPoints: number;
  valid: boolean;
}

function clampPts(val: number): number {
  return Math.max(0, Math.min(10, Math.round(val)));
}

export function previewShipDesign(
  faction: Faction,
  rawInput: ShipDesignInput,
  completedTechIds: string[],
  customId?: string
): ShipDesignPreview {
  const base = SHIP_CLASS_BASE_SPECS[rawInput.shipClass];
  const fpPts = clampPts(rawInput.firepowerPts);
  const armPts = clampPts(rawInput.armorPts);
  const torpPts = base.hasTorpedo ? clampPts(rawInput.torpedoPts) : 0;
  const aaPts = clampPts(rawInput.aaPts);
  const spdPts = clampPts(rawInput.speedPts);
  const spcPts = base.specialKind !== 'NONE' ? clampPts(rawInput.specialPts) : 0;

  const usedPoints = fpPts + armPts + torpPts + aaPts + spdPts + spcPts;
  const maxPoints = getShipDesignBudget(rawInput.shipClass, completedTechIds);

  // Class scaling factors
  const isCapital = rawInput.shipClass === 'BB' || rawInput.shipClass === 'CV';
  const hpPerArm = isCapital ? 62 : rawInput.shipClass === 'CA' || rawInput.shipClass === 'CVL' ? 32 : 16;
  const armPerArm = isCapital ? 4.5 : rawInput.shipClass === 'CA' || rawInput.shipClass === 'CVL' ? 3 : 1.8;
  const fpPerPt = rawInput.shipClass === 'BB' ? 9.5 : rawInput.shipClass === 'CA' ? 4.5 : rawInput.shipClass === 'CL' ? 3.5 : 2;
  const torpPerPt = rawInput.shipClass === 'SS' ? 5.5 : rawInput.shipClass === 'DD' ? 5 : 4.2;
  const aaPerPt = isCapital ? 8.5 : 5.5;
  const spdPerPt = rawInput.shipClass === 'SS' || rawInput.shipClass === 'AO' ? 0.8 : 0.9;

  const maxHp = Math.round(base.maxHp + armPts * hpPerArm);
  const armor = Math.round(base.armor + armPts * armPerArm);
  const firepower = Math.round(base.firepower + fpPts * fpPerPt);
  const torpedo = base.hasTorpedo ? Math.round(base.torpedo + torpPts * torpPerPt) : 0;
  const aa = Math.round(base.aa + aaPts * aaPerPt);
  const speed = Math.round(base.speed + spdPts * spdPerPt);
  const maxFuel = Math.round(base.maxFuel + spdPts * 18 + armPts * 10);
  const maxAmmo = Math.round(base.maxAmmo + fpPts * 16 + torpPts * 10);

  let airCapacity = base.airCapacity;
  let seaplaneCapacity = base.seaplaneCapacity;
  let cargoCapacity = base.cargoCapacity;

  if (base.specialKind === 'AIR') {
    if (rawInput.shipClass === 'CV') airCapacity = Math.round(base.airCapacity + spcPts * 5);
    else if (rawInput.shipClass === 'CVL') airCapacity = Math.round(base.airCapacity + spcPts * 3);
    else if (rawInput.shipClass === 'SS') airCapacity = Math.round(spcPts * 2); // Submarine aircraft carrier!
  } else if (base.specialKind === 'SEAPLANE') {
    seaplaneCapacity = Math.round(base.seaplaneCapacity + Math.floor(spcPts * 0.8));
  } else if (base.specialKind === 'CARGO') {
    cargoCapacity = Math.round(base.cargoCapacity + spcPts * 350);
  }

  // Cost calculation scales with allocated points
  const costScale = 1 + usedPoints * 0.032;
  const buildCost: Resources = {
    funds: Math.round(base.baseCost.funds * costScale + fpPts * 45 + spcPts * 35),
    steel: Math.round(base.baseCost.steel * (1 + (armPts * 0.045 + fpPts * 0.035 + usedPoints * 0.012))),
    oil: Math.round(base.baseCost.oil * (1 + spdPts * 0.05 + usedPoints * 0.015)),
    aluminum: Math.round(
      base.baseCost.aluminum * (1 + aaPts * 0.03) +
        (base.specialKind === 'AIR' ? spcPts * 55 : base.specialKind === 'SEAPLANE' ? spcPts * 25 : 0)
    ),
  };
  const buildDays = Math.round(base.baseDays + usedPoints * (isCapital ? 1.1 : 0.65));
  const designFee = Math.round(base.designFeeBase + usedPoints * 35);

  const cleanName = rawInput.name.trim() || `${rawInput.shipClass} 改型`;
  const cleanClassName = rawInput.className.trim() || cleanName;

  const blueprint: ShipBlueprint = {
    id: customId ?? `custom_ship_${faction.toLowerCase()}_${Date.now()}`,
    name: cleanName,
    className: cleanClassName,
    shipClass: rawInput.shipClass,
    faction,
    maxHp,
    armor,
    firepower,
    torpedo,
    aa,
    speed,
    maxFuel,
    maxAmmo,
    airCapacity,
    ...(seaplaneCapacity > 0 ? { seaplaneCapacity } : {}),
    cargoCapacity,
    buildCost,
    buildDays,
    isCustom: true,
    isAltHistory: usedPoints >= 26,
  };

  return {
    blueprint,
    designFee,
    usedPoints,
    maxPoints,
    valid: usedPoints <= maxPoints && cleanName.length > 0,
  };
}

/* ==================== 2. AIRCRAFT DESIGNER ==================== */

export interface AircraftDesignInput {
  name: string;
  role: AircraftRole;
  firepowerPts: number; // 0..10 (attackPower)
  rangePts: number; // 0..10 (combatRadiusKm & Px)
  airframePts: number; // 0..10 (engine speed & armor -> balanced attack + radius)
}

interface AircraftRoleBaseSpec {
  combatRadiusKm: number;
  combatRadiusPx: number;
  attackPower: number;
  designFeeBase: number;
}

export const AIRCRAFT_ROLE_BASE_SPECS: Record<AircraftRole, AircraftRoleBaseSpec> = {
  FIGHTER: {
    combatRadiusKm: 660,
    combatRadiusPx: kmToMapPx(660),
    attackPower: 0.96,
    designFeeBase: 650,
  },
  DIVE_BOMBER: {
    combatRadiusKm: 620,
    combatRadiusPx: kmToMapPx(620),
    attackPower: 0.98,
    designFeeBase: 700,
  },
  TORPEDO_BOMBER: {
    combatRadiusKm: 640,
    combatRadiusPx: kmToMapPx(640),
    attackPower: 1.0,
    designFeeBase: 720,
  },
  LAND_FIGHTER: {
    combatRadiusKm: 760,
    combatRadiusPx: kmToMapPx(760),
    attackPower: 1.02,
    designFeeBase: 680,
  },
  LAND_BOMBER: {
    combatRadiusKm: 1320,
    combatRadiusPx: kmToMapPx(1320),
    attackPower: 1.08,
    designFeeBase: 820,
  },
  ARMY_FIGHTER: {
    combatRadiusKm: 800,
    combatRadiusPx: kmToMapPx(800),
    attackPower: 1.02,
    designFeeBase: 660,
  },
  ARMY_BOMBER: {
    combatRadiusKm: 1480,
    combatRadiusPx: kmToMapPx(1480),
    attackPower: 1.12,
    designFeeBase: 860,
  },
  SEAPLANE: {
    combatRadiusKm: 600,
    combatRadiusPx: kmToMapPx(600),
    attackPower: 0.96,
    designFeeBase: 550,
  },
  TRANSPORT: {
    combatRadiusKm: 1100,
    combatRadiusPx: kmToMapPx(1100),
    attackPower: 0.25,
    designFeeBase: 620,
  },
};

export function getAircraftDesignBudget(completedTechIds: string[]): number {
  const airLv = countCompletedByCategory(completedTechIds, 'AVIATION');
  const radLv = countCompletedByCategory(completedTechIds, 'RADAR');
  const indLv = countCompletedByCategory(completedTechIds, 'INDUSTRY');
  return 12 + airLv * 5 + radLv * 2 + indLv * 1;
}

export interface AircraftDesignPreview {
  model: AircraftModel;
  designFee: number;
  usedPoints: number;
  maxPoints: number;
  valid: boolean;
}

export function previewAircraftDesign(
  faction: Faction,
  rawInput: AircraftDesignInput,
  completedTechIds: string[],
  customId?: string
): AircraftDesignPreview {
  const base = AIRCRAFT_ROLE_BASE_SPECS[rawInput.role];
  const fpPts = clampPts(rawInput.firepowerPts);
  const rngPts = clampPts(rawInput.rangePts);
  const framePts = clampPts(rawInput.airframePts);

  const usedPoints = fpPts + rngPts + framePts;
  const maxPoints = getAircraftDesignBudget(completedTechIds);

  const combatRadiusKm = Math.round(base.combatRadiusKm + rngPts * 62 + framePts * 18);
  const combatRadiusPx = kmToMapPx(combatRadiusKm);
  const attackPower = Number(
    (base.attackPower + fpPts * 0.055 + framePts * 0.028).toFixed(2)
  );
  const designFee = Math.round(base.designFeeBase + usedPoints * 40);

  const cleanName = rawInput.name.trim() || `試製 ${rawInput.role}`;
  const model: AircraftModel = {
    id: customId ?? `custom_air_${faction.toLowerCase()}_${Date.now()}`,
    name: cleanName,
    englishName: cleanName,
    faction,
    role: rawInput.role,
    combatRadiusKm,
    combatRadiusPx,
    attackPower,
    ...(rawInput.role === 'TRANSPORT'
      ? { cargoCapacity: Math.round(35 + framePts * 7 + fpPts * 4) }
      : {}),
    isCustom: true,
  };

  return {
    model,
    designFee,
    usedPoints,
    maxPoints,
    valid: usedPoints <= maxPoints && cleanName.length > 0,
  };
}

/* ==================== 3. TANK DESIGNER ==================== */

export interface TankDesignInput {
  name: string;
  chassis: TankChassisClass;
  hardAttackPts: number; // 0..10 (anti-armor main gun)
  softAttackPts: number; // 0..10 (HE / MG anti-infantry)
  armorPts: number; // 0..10 (armor & HP)
  speedPts: number; // 0..10 (mobility)
  siegePts: number; // 0..10 (bunker buster / artillery support)
}

interface TankChassisBaseSpec {
  requiredFactoryLevel: number;
  requiredTechId?: string;
  maxHp: number;
  maxOrg: number;
  softAttack: number;
  hardAttack: number;
  armor: number;
  siege: number;
  speed: number;
  cargoCapacity: number;
  dailyFuel: number;
  dailyAmmo: number;
  baseCost: Resources;
  baseDays: number;
  designFeeBase: number;
}

export const TANK_CHASSIS_BASE_SPECS: Record<TankChassisClass, TankChassisBaseSpec> = {
  LIGHT: {
    requiredFactoryLevel: 2,
    maxHp: 90,
    maxOrg: 85,
    softAttack: 26,
    hardAttack: 22,
    armor: 24,
    siege: 10,
    speed: 1.9,
    cargoCapacity: 50,
    dailyFuel: 18,
    dailyAmmo: 16,
    baseCost: { funds: 620, steel: 380, oil: 150, aluminum: 25 },
    baseDays: 12,
    designFeeBase: 450,
  },
  MEDIUM: {
    requiredFactoryLevel: 3,
    maxHp: 115,
    maxOrg: 90,
    softAttack: 34,
    hardAttack: 36,
    armor: 40,
    siege: 16,
    speed: 1.6,
    cargoCapacity: 40,
    dailyFuel: 25,
    dailyAmmo: 22,
    baseCost: { funds: 880, steel: 580, oil: 200, aluminum: 35 },
    baseDays: 16,
    designFeeBase: 600,
  },
  HEAVY: {
    requiredFactoryLevel: 4,
    maxHp: 150,
    maxOrg: 95,
    softAttack: 42,
    hardAttack: 52,
    armor: 62,
    siege: 26,
    speed: 1.25,
    cargoCapacity: 35,
    dailyFuel: 34,
    dailyAmmo: 28,
    baseCost: { funds: 1280, steel: 860, oil: 280, aluminum: 55 },
    baseDays: 22,
    designFeeBase: 850,
  },
  SUPER_HEAVY: {
    requiredFactoryLevel: 5,
    requiredTechId: 'armor_2',
    maxHp: 210,
    maxOrg: 105,
    softAttack: 56,
    hardAttack: 74,
    armor: 90,
    siege: 42,
    speed: 0.95,
    cargoCapacity: 30,
    dailyFuel: 48,
    dailyAmmo: 38,
    baseCost: { funds: 1950, steel: 1380, oil: 380, aluminum: 90 },
    baseDays: 30,
    designFeeBase: 1200,
  },
};

export function getTankDesignBudget(completedTechIds: string[]): number {
  const armLv = countCompletedByCategory(completedTechIds, 'ARMOR');
  const commsLv = countCompletedByCategory(completedTechIds, 'COMMS');
  const indLv = countCompletedByCategory(completedTechIds, 'INDUSTRY');
  return 16 + armLv * 5 + commsLv * 2 + indLv * 2;
}

export interface TankDesignPreview {
  blueprint: TankBlueprint;
  designFee: number;
  usedPoints: number;
  maxPoints: number;
  valid: boolean;
  requiresTechId?: string;
}

export function previewTankDesign(
  faction: Faction,
  rawInput: TankDesignInput,
  completedTechIds: string[],
  customId?: string
): TankDesignPreview {
  const base = TANK_CHASSIS_BASE_SPECS[rawInput.chassis];
  const hardPts = clampPts(rawInput.hardAttackPts);
  const softPts = clampPts(rawInput.softAttackPts);
  const armPts = clampPts(rawInput.armorPts);
  const spdPts = clampPts(rawInput.speedPts);
  const siegePts = clampPts(rawInput.siegePts);

  const usedPoints = hardPts + softPts + armPts + spdPts + siegePts;
  const maxPoints = getTankDesignBudget(completedTechIds);

  const techLocked = Boolean(
    base.requiredTechId && !completedTechIds.includes(base.requiredTechId)
  );

  const maxHp = Math.round(base.maxHp + armPts * 8);
  const maxOrg = Math.round(base.maxOrg + Math.floor(usedPoints * 0.5));
  const hardAttack = Math.round(base.hardAttack + hardPts * 4.5);
  const softAttack = Math.round(base.softAttack + softPts * 4.0);
  const armor = Math.round(base.armor + armPts * 5.2);
  const siege = Math.round(base.siege + siegePts * 3.8);
  const speed = Number(Math.min(2.4, Math.max(0.7, base.speed + spdPts * 0.08 - armPts * 0.02)).toFixed(2));
  const dailyFuel = Math.round(base.dailyFuel + spdPts * 1.4 + armPts * 0.8);
  const dailyAmmo = Math.round(base.dailyAmmo + hardPts * 1.0 + softPts * 0.8 + siegePts * 1.0);

  const costScale = 1 + usedPoints * 0.028;
  const buildCost: Resources = {
    funds: Math.round(base.baseCost.funds * costScale),
    steel: Math.round(base.baseCost.steel * (1 + armPts * 0.04 + hardPts * 0.03 + usedPoints * 0.01)),
    oil: Math.round(base.baseCost.oil * (1 + spdPts * 0.04 + usedPoints * 0.01)),
    aluminum: Math.round(base.baseCost.aluminum + spdPts * 4 + hardPts * 2),
  };
  const buildDays = Math.round(base.baseDays + usedPoints * 0.45);
  const designFee = Math.round(base.designFeeBase + usedPoints * 30);

  const cleanName = rawInput.name.trim() || `試製戰車 (${rawInput.chassis})`;

  const blueprint: TankBlueprint = {
    id: customId ?? `custom_tank_${faction.toLowerCase()}_${Date.now()}`,
    name: cleanName,
    faction,
    chassis: rawInput.chassis,
    requiredFactoryLevel: base.requiredFactoryLevel,
    buildCost,
    buildDays,
    maxHp,
    maxOrg,
    softAttack,
    hardAttack,
    armor,
    siege,
    speed,
    cargoCapacity: base.cargoCapacity,
    dailyFuel,
    dailyAmmo,
    isCustom: true,
  };

  return {
    blueprint,
    designFee,
    usedPoints,
    maxPoints,
    valid: !techLocked && usedPoints <= maxPoints && cleanName.length > 0,
    ...(techLocked ? { requiresTechId: base.requiredTechId } : {}),
  };
}
