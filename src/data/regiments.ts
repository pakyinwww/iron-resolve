import {
  Faction,
  Regiment,
  RegimentStatus,
  RegimentType,
  Resources,
  TankBlueprint,
} from '../types/game';

export interface RegimentSpec {
  type: RegimentType;
  requiredFactoryLevel: number;
  buildCost: Resources;
  buildDays: number;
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
}

export const REGIMENT_SPECS: Record<RegimentType, RegimentSpec> = {
  INFANTRY: {
    type: 'INFANTRY',
    requiredFactoryLevel: 1,
    buildCost: { funds: 300, steel: 120, oil: 20, aluminum: 0 },
    buildDays: 8,
    maxHp: 100,
    maxOrg: 80,
    softAttack: 22,
    hardAttack: 6,
    armor: 5,
    siege: 8,
    speed: 1.0,
    cargoCapacity: 50,
    dailyFuel: 2,
    dailyAmmo: 12,
  },
  ARMOR: {
    type: 'ARMOR',
    requiredFactoryLevel: 4,
    buildCost: { funds: 950, steel: 650, oil: 220, aluminum: 40 },
    buildDays: 18,
    maxHp: 120,
    maxOrg: 90,
    softAttack: 38,
    hardAttack: 42,
    armor: 45,
    siege: 20,
    speed: 1.8,
    cargoCapacity: 40,
    dailyFuel: 28,
    dailyAmmo: 24,
  },
  ARTILLERY: {
    type: 'ARTILLERY',
    requiredFactoryLevel: 3,
    buildCost: { funds: 620, steel: 420, oil: 60, aluminum: 0 },
    buildDays: 14,
    maxHp: 70,
    maxOrg: 60,
    softAttack: 45,
    hardAttack: 18,
    armor: 8,
    siege: 45,
    speed: 0.8,
    cargoCapacity: 30,
    dailyFuel: 8,
    dailyAmmo: 38,
  },
  TRUCK: {
    type: 'TRUCK',
    requiredFactoryLevel: 1,
    buildCost: { funds: 380, steel: 180, oil: 100, aluminum: 20 },
    buildDays: 9,
    maxHp: 50,
    maxOrg: 40,
    softAttack: 4,
    hardAttack: 2,
    armor: 2,
    siege: 0,
    speed: 2.0,
    cargoCapacity: 1200,
    dailyFuel: 14,
    dailyAmmo: 2,
  },
  PARATROOPER: {
    type: 'PARATROOPER',
    requiredFactoryLevel: 2,
    buildCost: { funds: 480, steel: 150, oil: 40, aluminum: 35 },
    buildDays: 11,
    maxHp: 90,
    maxOrg: 105,
    softAttack: 28,
    hardAttack: 10,
    armor: 6,
    siege: 14,
    speed: 1.15,
    cargoCapacity: 35,
    dailyFuel: 2,
    dailyAmmo: 14,
  },
};

export const ALL_REGIMENT_TYPES: RegimentType[] = [
  'INFANTRY',
  'PARATROOPER',
  'ARMOR',
  'ARTILLERY',
  'TRUCK',
];

let regSeq = 1;

export function createRegiment(
  type: RegimentType,
  faction: Faction,
  opts?: {
    id?: string;
    name?: string;
    baseId?: string | null;
    divisionId?: string | null;
    status?: RegimentStatus;
    daysRemaining?: number;
  }
): Regiment {
  const spec = REGIMENT_SPECS[type];
  const id = opts?.id ?? `reg_${faction.toLowerCase()}_${type.toLowerCase()}_${regSeq++}`;
  const defaultNames: Record<RegimentType, string> = {
    INFANTRY: '步兵團',
    PARATROOPER: '傘兵團',
    ARMOR: '坦克團',
    ARTILLERY: '炮兵團',
    TRUCK: '卡車運輸團',
  };
  return {
    id,
    type,
    name: opts?.name ?? `${defaultNames[type]} #${regSeq}`,
    faction,
    hp: spec.maxHp,
    maxHp: spec.maxHp,
    org: spec.maxOrg,
    maxOrg: spec.maxOrg,
    softAttack: spec.softAttack,
    hardAttack: spec.hardAttack,
    armor: spec.armor,
    siege: spec.siege,
    speed: spec.speed,
    cargoCapacity: spec.cargoCapacity,
    dailyFuel: spec.dailyFuel,
    dailyAmmo: spec.dailyAmmo,
    status: opts?.status ?? 'ACTIVE',
    divisionId: opts?.divisionId ?? null,
    baseId: opts?.baseId ?? null,
    daysRemaining: opts?.daysRemaining ?? 0,
  };
}

export function createRegimentFromTankBlueprint(
  bp: TankBlueprint,
  opts?: {
    id?: string;
    name?: string;
    baseId?: string | null;
    divisionId?: string | null;
    status?: RegimentStatus;
    daysRemaining?: number;
  }
): Regiment {
  const seq = regSeq++;
  const id = opts?.id ?? `reg_${bp.faction.toLowerCase()}_tank_${seq}`;
  return {
    id,
    type: 'ARMOR',
    blueprintId: bp.id,
    name: opts?.name ?? `${bp.name} #${seq}`,
    faction: bp.faction,
    hp: bp.maxHp,
    maxHp: bp.maxHp,
    org: bp.maxOrg,
    maxOrg: bp.maxOrg,
    softAttack: bp.softAttack,
    hardAttack: bp.hardAttack,
    armor: bp.armor,
    siege: bp.siege,
    speed: bp.speed,
    cargoCapacity: bp.cargoCapacity,
    dailyFuel: bp.dailyFuel,
    dailyAmmo: bp.dailyAmmo,
    status: opts?.status ?? 'ACTIVE',
    divisionId: opts?.divisionId ?? null,
    baseId: opts?.baseId ?? null,
    daysRemaining: opts?.daysRemaining ?? 0,
  };
}
