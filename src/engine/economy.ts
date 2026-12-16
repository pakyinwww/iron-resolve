import {
  ALL_FACTIONS,
  Base,
  BaseFacilityKey,
  Faction,
  FactionState,
  LocalStockpile,
  Resources,
  ShipClass,
} from '../types/game';

/**
 * Plan B: Minimum portLevel required to construct each ship class at a base.
 */
export function getRequiredPortLevel(shipClass: ShipClass): number {
  switch (shipClass) {
    case 'AO':
    case 'DD':
    case 'SS':
      return 2;
    case 'CL':
    case 'CA':
    case 'CVL':
      return 3;
    case 'BB':
    case 'CV':
      return 5;
  }
}

/**
 * Minimum industryLevel required to construct each ship class at a base.
 */
export function getRequiredIndustryLevelForShip(shipClass: ShipClass): number {
  switch (shipClass) {
    case 'AO':
    case 'DD':
    case 'SS':
      return 1;
    case 'CL':
    case 'CA':
    case 'CVL':
      return 2;
    case 'BB':
    case 'CV':
      return 3;
  }
}

export const BASE_AIRCRAFT_PRODUCTION = {
  fighters: {
    count: 10,
    requiredAirfieldLevel: 1,
    requiredIndustryLevel: 1,
    funds: 450,
    aluminum: 180,
  },
  bombers: {
    count: 10,
    requiredAirfieldLevel: 1,
    requiredIndustryLevel: 2,
    funds: 450,
    aluminum: 180,
  },
} as const;

export const BASE_SUPPLY_PRODUCTION = {
  ammo: {
    amount: 500,
    requiredIndustryLevel: 1,
    funds: 200,
    steel: 180,
    oil: 0,
  },
  fuel: {
    amount: 500,
    requiredIndustryLevel: 2,
    funds: 200,
    steel: 0,
    oil: 220,
  },
} as const;

/**
 * Production multiplier from base's industryLevel (1..5).
 */
export function getIndustryMultiplier(industryLevel: number): number {
  return 1 + Math.max(0, industryLevel - 1) * 0.3;
}

/**
 * Effective daily resource output of a base after industryLevel scaling.
 */
export function getBaseEffectiveDailyOutput(
  base: Pick<Base, 'dailyOutput' | 'industryLevel'>
): Resources {
  const mult = getIndustryMultiplier(base.industryLevel ?? 1);
  return {
    funds: Math.round(base.dailyOutput.funds * mult),
    steel: Math.round(base.dailyOutput.steel * mult),
    oil: Math.round(base.dailyOutput.oil * mult),
    aluminum: Math.round(base.dailyOutput.aluminum * mult),
  };
}

/**
 * Storage capacity for local strategic stockpiles scaled by depotLevel (1..5).
 */
export function getBaseMaxStockpile(
  base: Pick<Base, 'isHQ' | 'portLevel' | 'depotLevel' | 'dailyOutput' | 'baseType'>
): LocalStockpile {
  const depotLv = Math.max(1, base.depotLevel ?? 1);
  const depotMult = 1 + (depotLv - 1) * 0.5;
  const isCity = base.baseType === 'INLAND_CITY';
  const baseScale = base.isHQ ? 3.5 : isCity ? 2.2 : base.portLevel >= 4 ? 1.8 : 1.0;

  return {
    steel: Math.round((3000 * baseScale + base.dailyOutput.steel * 18) * depotMult),
    oil: Math.round((2800 * baseScale + base.dailyOutput.oil * 18) * depotMult),
    aluminum: Math.round((1600 * baseScale + base.dailyOutput.aluminum * 18) * depotMult),
  };
}

/**
 * Upgrade cost (national funds + local steel) for any base facility.
 * Returns null if already at max level (5) or cannot be upgraded (e.g. port on inland base).
 */
export function getFacilityUpgradeCost(
  base: Base,
  facility: BaseFacilityKey
): { funds: number; steel: number } | null {
  if (facility === 'portLevel' && (base.baseType === 'INLAND_CITY' || base.baseType === 'STRONGPOINT')) {
    return null;
  }
  const currentLevel = base[facility] ?? 0;
  if (currentLevel >= 5) return null;
  const targetLevel = currentLevel + 1;

  switch (facility) {
    case 'industryLevel':
      return { funds: 600 * targetLevel, steel: 250 * targetLevel };
    case 'depotLevel':
      return { funds: 450 * targetLevel, steel: 200 * targetLevel };
    case 'factoryLevel':
      return { funds: 750 * targetLevel, steel: 350 * targetLevel };
    case 'portLevel':
    case 'airfieldLevel':
    case 'fortLevel': {
      const lvl = Math.max(1, currentLevel);
      return { funds: 900 * lvl, steel: 650 * lvl };
    }
  }
}

const BREADBASKET_BASE_IDS = new Set([
  'chicago',
  'moscow',
  'stalingrad',
  'mukden',
  'cairo',
  'berlin',
  'novosibirsk',
  'shanghai',
  'sydney',
  'san_francisco',
  'new_york',
  'bombay',
  'rio',
  'chongqing',
  'changsha',
  'beiping',
  'rome',
]);

export function getBaseDailyFoodOutput(base: Pick<Base, 'id' | 'isHQ' | 'baseType' | 'portLevel' | 'industryLevel' | 'dailyFood'>): number {
  const baseFood =
    base.dailyFood ??
    (BREADBASKET_BASE_IDS.has(base.id)
      ? 240
      : base.isHQ
      ? 180
      : base.baseType === 'INLAND_CITY'
      ? 150
      : base.baseType === 'STRONGPOINT'
      ? 25
      : base.portLevel >= 4
      ? 95
      : 20);
  return Math.round(baseFood * getIndustryMultiplier(base.industryLevel ?? 1));
}

export function getBaseMaxFood(base: Pick<Base, 'id' | 'isHQ' | 'baseType' | 'portLevel' | 'depotLevel'>): number {
  const depotLv = Math.max(1, base.depotLevel ?? 1);
  const depotMult = 1 + (depotLv - 1) * 0.5;
  const scale = base.isHQ || BREADBASKET_BASE_IDS.has(base.id) ? 2.5 : base.baseType === 'INLAND_CITY' ? 1.8 : 1.0;
  return Math.round(4000 * scale * depotMult);
}

/**
 * Computes default initial local fields for a Base template (also used when hydrating legacy saves).
 */
export function hydrateBaseEconomy(base: Base, isAltHistory = false): Base {
  const baseType = base.baseType ?? 'PORT';
  const industryLevel =
    base.industryLevel ?? (base.isHQ ? 3 : base.portLevel >= 4 || baseType === 'INLAND_CITY' ? 2 : 1);
  const depotLevel =
    base.depotLevel ?? (base.isHQ ? 3 : base.portLevel >= 4 || baseType === 'INLAND_CITY' ? 2 : 1);
  const factoryLevel =
    base.factoryLevel ??
    (base.isHQ ? 4 : baseType === 'INLAND_CITY' ? 3 : base.portLevel >= 4 ? 2 : baseType === 'STRONGPOINT' ? 0 : 1);

  const hydrated: Base = {
    ...base,
    baseType,
    industryLevel,
    depotLevel,
    factoryLevel,
    maxStockpile: base.maxStockpile ?? { steel: 0, oil: 0, aluminum: 0 },
    stockpile: base.stockpile ?? { steel: 0, oil: 0, aluminum: 0 },
  };

  const maxStockpile = getBaseMaxStockpile(hydrated);
  hydrated.maxStockpile = maxStockpile;

  const maxFood = getBaseMaxFood(hydrated);
  hydrated.maxFood = base.maxFood ?? maxFood;
  hydrated.food = base.food ?? Math.round(hydrated.maxFood * 0.65);

  if (!base.stockpile) {
    const startMult = isAltHistory ? 1.5 : 1.0;
    const hqBonus = base.isHQ ? { steel: 5500, oil: 6000, aluminum: 2400 } : { steel: 0, oil: 0, aluminum: 0 };
    hydrated.stockpile = {
      steel: Math.min(
        maxStockpile.steel,
        Math.round((hqBonus.steel + base.dailyOutput.steel * 10 + (base.portLevel >= 4 ? 900 : 350)) * startMult)
      ),
      oil: Math.min(
        maxStockpile.oil,
        Math.round((hqBonus.oil + base.dailyOutput.oil * 10 + (base.portLevel >= 4 ? 600 : 250)) * startMult)
      ),
      aluminum: Math.min(
        maxStockpile.aluminum,
        Math.round((hqBonus.aluminum + base.dailyOutput.aluminum * 10 + (base.portLevel >= 4 ? 350 : 120)) * startMult)
      ),
    };
  }

  return hydrated;
}

/**
 * Syncs each faction's national steel/oil/aluminum totals from the sum of its bases' local stockpiles.
 * National `funds` remains untouched (central treasury).
 */
export function syncFactionResourceTotals(
  factions: Record<Faction, FactionState>,
  bases: Record<string, Base>
): Record<Faction, FactionState> {
  const totals: Record<Faction, LocalStockpile> = {
    IJN: { steel: 0, oil: 0, aluminum: 0 },
    KMS: { steel: 0, oil: 0, aluminum: 0 },
    RM: { steel: 0, oil: 0, aluminum: 0 },
    USN: { steel: 0, oil: 0, aluminum: 0 },
    RN: { steel: 0, oil: 0, aluminum: 0 },
    USSR: { steel: 0, oil: 0, aluminum: 0 },
    ROC: { steel: 0, oil: 0, aluminum: 0 },
    FRA: { steel: 0, oil: 0, aluminum: 0 },
  };

  for (const base of Object.values(bases)) {
    const t = totals[base.faction];
    if (!t || !base.stockpile) continue;
    t.steel += base.stockpile.steel;
    t.oil += base.stockpile.oil;
    t.aluminum += base.stockpile.aluminum;
  }

  const next = { ...factions };
  for (const fac of ALL_FACTIONS) {
    next[fac] = {
      ...factions[fac],
      resources: {
        funds: factions[fac].resources.funds,
        steel: totals[fac].steel,
        oil: totals[fac].oil,
        aluminum: totals[fac].aluminum,
      },
    };
  }
  return next;
}
