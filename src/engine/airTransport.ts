import {
  applyLossesToBaseAircraft,
  applyTransportLossesToBase,
  getBaseTransportInfo,
  hydrateBaseAircraftStock,
} from '../data/aircraft';
import { kmToMapPx } from '../data/landmasses';
import { formatGameDate } from '../data/scenarios';
import i18n from '../i18n';
import { getBaseName } from '../i18n/helpers';
import {
  AirBridge,
  Base,
  CargoResourceKey,
  GameState,
  getAlliance,
  isHostile,
  StrikeVisualEffect,
  TelegramMessage,
} from '../types/game';
import { getDivisionStats, resolveDivisionBattle } from './army';
import { initiateOverlandBattle } from './battle';
import { getBaseMaxFood, getBaseMaxStockpile, syncFactionResourceTotals } from './economy';
import { getDistance } from './pathfinding';

export interface AirliftRiskAssessment {
  riskPct: number;
  enemyFighters: number;
  effectiveEscort: number;
  weatherPenaltyPct: number;
  aaPenaltyPct: number;
}

export interface AirliftPlan {
  distPx: number;
  inRangeTransports: number;
  usedTransports: number;
  totalCapacity: number;
  fuelCost: number;
}

export interface AirliftResult {
  ok: boolean;
  reason?:
    | 'INVALID_BASE'
    | 'NOT_FRIENDLY'
    | 'NO_AIRFIELD'
    | 'NO_TRANSPORTS_IN_RANGE'
    | 'NO_FUEL'
    | 'NOTHING_TO_DELIVER';
  nextState: GameState;
  deliveredTotal: number;
  deliveredByKey: Partial<Record<CargoResourceKey, number>>;
  planesUsed: number;
  transportLosses: number;
  escortLosses: number;
  fuelSpent: number;
  riskPct: number;
  effect?: StrikeVisualEffect;
}

export interface AirborneOperationResult {
  ok: boolean;
  reason?:
    | 'INVALID_DIVISION'
    | 'NOT_AIRBORNE_CAPABLE'
    | 'NOT_STATIONED'
    | 'NO_AIRFIELD'
    | 'INVALID_TARGET'
    | 'INSUFFICIENT_TRANSPORTS'
    | 'NO_FUEL';
  mode?: 'DEPLOY' | 'ASSAULT';
  captured?: boolean;
  nextState: GameState;
  planesUsed: number;
  transportLosses: number;
  escortLosses: number;
  fuelSpent: number;
  riskPct: number;
  effect?: StrikeVisualEffect;
}

const HOSTILE_INTERCEPT_RADIUS_PX = kmToMapPx(1050);

/**
 * Estimates interception + weather + AA risk (0..65%) for an airlift or airborne sortie.
 */
export function estimateAirliftRisk(
  state: GameState,
  fromBase: Base,
  toBase: Base,
  escortFighters = 0,
  isHostileDrop = false
): AirliftRiskAssessment {
  const midX = (fromBase.x + toBase.x) / 2;
  const midY = (fromBase.y + toBase.y) / 2;

  let enemyFighters = 0;
  for (const b of Object.values(state.bases)) {
    if (!isHostile(b.faction, fromBase.faction, state.scenarioId, state.warPairs)) continue;
    if (b.landFighters <= 0) continue;
    const dMid = getDistance(b.x, b.y, midX, midY);
    const dTo = getDistance(b.x, b.y, toBase.x, toBase.y);
    if (Math.min(dMid, dTo) <= HOSTILE_INTERCEPT_RADIUS_PX) {
      enemyFighters += b.landFighters;
    }
  }

  const effectiveEscort = Math.max(0, Math.min(Math.floor(escortFighters), fromBase.landFighters));
  const netEnemyFighters = Math.max(0, enemyFighters - effectiveEscort * 1.25);
  const fighterRiskPct = Math.min(40, Math.round(netEnemyFighters * 0.45));

  const weatherPenaltyPct =
    state.weatherGlobal === 'TYPHOON' ? 14 : state.weatherGlobal === 'MONSOON' ? 6 : 0;
  const aaPenaltyPct = isHostileDrop ? Math.min(20, toBase.fortLevel * 4) : 0;

  const riskPct = Math.max(0, Math.min(65, fighterRiskPct + weatherPenaltyPct + aaPenaltyPct));
  return {
    riskPct,
    enemyFighters,
    effectiveEscort,
    weatherPenaltyPct,
    aaPenaltyPct,
  };
}

/**
 * Computes transport aircraft availability, lift capacity, and fuel cost for a route.
 */
export function getAirliftPlan(
  state: GameState,
  fromBaseId: string,
  toBaseId: string,
  maxTransports = 0
): AirliftPlan {
  const from = state.bases[fromBaseId];
  const to = state.bases[toBaseId];
  if (!from || !to || from.id === to.id) {
    return { distPx: 0, inRangeTransports: 0, usedTransports: 0, totalCapacity: 0, fuelCost: 0 };
  }

  const distPx = getDistance(from.x, from.y, to.x, to.y);
  const customModels = state.factions[from.faction]?.customAircraftModels;
  const info = getBaseTransportInfo(from, customModels, distPx);

  const desired =
    maxTransports > 0 ? Math.min(Math.floor(maxTransports), info.totalTransports) : info.totalTransports;

  let rem = desired;
  let totalCapacity = 0;
  for (const entry of info.entries) {
    if (rem <= 0) break;
    const take = Math.min(entry.count, rem);
    totalCapacity += take * entry.cargoPerPlane;
    rem -= take;
  }

  const usedTransports = desired - rem;
  const fuelCost =
    usedTransports > 0
      ? Math.max(8, Math.round(usedTransports * (0.9 + distPx / 85)))
      : 0;

  return {
    distPx,
    inRangeTransports: info.totalTransports,
    usedTransports,
    totalCapacity,
    fuelCost,
  };
}

function getBaseResourceAvailable(base: Base, key: CargoResourceKey): number {
  if (key === 'fuel') return Math.max(0, Math.floor(base.fuel - Math.min(120, base.maxFuel * 0.08)));
  if (key === 'ammo') return Math.max(0, Math.floor(base.ammo - Math.min(80, base.maxAmmo * 0.05)));
  if (key === 'food') return Math.max(0, Math.floor((base.food ?? 0) - 80));
  const st = base.stockpile;
  if (!st) return 0;
  return Math.max(0, Math.floor(st[key] ?? 0));
}

function getBaseResourceRoom(base: Base, key: CargoResourceKey): number {
  if (key === 'fuel') return Math.max(0, Math.floor(base.maxFuel - base.fuel));
  if (key === 'ammo') return Math.max(0, Math.floor(base.maxAmmo - base.ammo));
  if (key === 'food') {
    const maxFood = base.maxFood ?? getBaseMaxFood(base);
    return Math.max(0, Math.floor(maxFood - (base.food ?? 0)));
  }
  const st = base.stockpile ?? { steel: 0, oil: 0, aluminum: 0 };
  const cap = base.maxStockpile ?? getBaseMaxStockpile(base);
  return Math.max(0, Math.floor((cap[key] ?? 0) - (st[key] ?? 0)));
}

function adjustBaseResource(base: Base, key: CargoResourceKey, delta: number): Base {
  if (delta === 0) return base;
  if (key === 'fuel') {
    return { ...base, fuel: Math.max(0, Math.min(base.maxFuel, Math.round(base.fuel + delta))) };
  }
  if (key === 'ammo') {
    return { ...base, ammo: Math.max(0, Math.min(base.maxAmmo, Math.round(base.ammo + delta))) };
  }
  if (key === 'food') {
    const maxFood = base.maxFood ?? getBaseMaxFood(base);
    return {
      ...base,
      food: Math.max(0, Math.min(maxFood, Math.round((base.food ?? 0) + delta))),
      maxFood,
    };
  }
  const st = base.stockpile ?? { steel: 0, oil: 0, aluminum: 0 };
  const cap = base.maxStockpile ?? getBaseMaxStockpile(base);
  return {
    ...base,
    stockpile: {
      ...st,
      [key]: Math.max(0, Math.min(cap[key] ?? 0, Math.round((st[key] ?? 0) + delta))),
    },
    maxStockpile: cap,
  };
}

/**
 * Executes a single base-to-base airlift sortie (used by both manual airlift and daily Air Bridges).
 */
export function executeManualAirlift(
  state: GameState,
  fromBaseId: string,
  toBaseId: string,
  cargoFilter: CargoResourceKey[],
  maxTransports = 0,
  escortFighters = 0,
  rng: () => number = Math.random
): AirliftResult {
  const rawFrom = state.bases[fromBaseId];
  const rawTo = state.bases[toBaseId];
  const fail = (reason: AirliftResult['reason']): AirliftResult => ({
    ok: false,
    reason,
    nextState: state,
    deliveredTotal: 0,
    deliveredByKey: {},
    planesUsed: 0,
    transportLosses: 0,
    escortLosses: 0,
    fuelSpent: 0,
    riskPct: 0,
  });

  if (!rawFrom || !rawTo || rawFrom.id === rawTo.id) return fail('INVALID_BASE');
  if (getAlliance(rawFrom.faction) !== getAlliance(rawTo.faction)) return fail('NOT_FRIENDLY');
  if (rawFrom.airfieldLevel < 1) return fail('NO_AIRFIELD');

  const fState = state.factions[rawFrom.faction];
  const customModels = fState?.customAircraftModels;
  const from = hydrateBaseAircraftStock(
    rawFrom,
    fState?.completedTechIds ?? [],
    customModels,
    fState?.activeCustomAircraftIds
  );

  const plan = getAirliftPlan(
    { ...state, bases: { ...state.bases, [from.id]: from } },
    fromBaseId,
    toBaseId,
    maxTransports
  );
  if (plan.usedTransports <= 0 || plan.totalCapacity <= 0) {
    return fail('NO_TRANSPORTS_IN_RANGE');
  }
  if (from.fuel < plan.fuelCost) {
    return fail('NO_FUEL');
  }

  const keys: CargoResourceKey[] =
    cargoFilter.length > 0 ? cargoFilter : ['fuel', 'ammo', 'food'];

  // Check if there is actually anything transferable before spending fuel
  let totalPotential = 0;
  for (const key of keys) {
    const avail =
      key === 'fuel'
        ? Math.max(0, getBaseResourceAvailable({ ...from, fuel: from.fuel - plan.fuelCost }, 'fuel'))
        : getBaseResourceAvailable(from, key);
    const room = getBaseResourceRoom(rawTo, key);
    totalPotential += Math.min(avail, room);
  }
  if (totalPotential <= 0) {
    return fail('NOTHING_TO_DELIVER');
  }

  const risk = estimateAirliftRisk(state, from, rawTo, escortFighters, false);

  // Roll transport and escort losses
  let transportLosses = 0;
  let escortLosses = 0;
  if (risk.riskPct > 0) {
    const expectedLoss = (plan.usedTransports * risk.riskPct) / 260;
    const baseLoss = Math.floor(expectedLoss);
    const frac = expectedLoss - baseLoss;
    transportLosses = Math.min(
      plan.usedTransports,
      baseLoss + (rng() < frac ? 1 : 0)
    );
    if (risk.enemyFighters > 0 && risk.effectiveEscort > 0) {
      const expEscort = (risk.effectiveEscort * Math.min(30, risk.enemyFighters * 0.25)) / 300;
      escortLosses = Math.min(
        risk.effectiveEscort,
        Math.floor(expEscort) + (rng() < expEscort - Math.floor(expEscort) ? 1 : 0)
      );
    }
  }

  const survivingRatio =
    plan.usedTransports > 0
      ? Math.max(0, (plan.usedTransports - transportLosses) / plan.usedTransports)
      : 0;
  const effectiveCapacity = Math.round(plan.totalCapacity * survivingRatio);

  let nextFrom: Base = { ...from, fuel: Math.max(0, from.fuel - plan.fuelCost) };
  let nextTo: Base = { ...rawTo };

  // Distribute effectiveCapacity fairly across requested resources
  const deliveredByKey: Partial<Record<CargoResourceKey, number>> = {};
  let deliveredTotal = 0;
  let remainingCap = effectiveCapacity;

  // Two-pass allocation: equal share first, then fill leftover capacity
  for (let pass = 0; pass < 2 && remainingCap > 0; pass++) {
    const activeKeys = keys.filter((k) => {
      const avail = getBaseResourceAvailable(nextFrom, k);
      const room = getBaseResourceRoom(nextTo, k);
      return avail > 0 && room > 0;
    });
    if (activeKeys.length === 0) break;
    const share = pass === 0 ? Math.max(1, Math.floor(remainingCap / activeKeys.length)) : remainingCap;
    for (const k of activeKeys) {
      if (remainingCap <= 0) break;
      const avail = getBaseResourceAvailable(nextFrom, k);
      const room = getBaseResourceRoom(nextTo, k);
      const amt = Math.min(avail, room, pass === 0 ? share : remainingCap);
      if (amt <= 0) continue;
      nextFrom = adjustBaseResource(nextFrom, k, -amt);
      nextTo = adjustBaseResource(nextTo, k, amt);
      deliveredByKey[k] = (deliveredByKey[k] ?? 0) + amt;
      deliveredTotal += amt;
      remainingCap -= amt;
    }
  }

  if (transportLosses > 0) {
    nextFrom = applyTransportLossesToBase(nextFrom, transportLosses, customModels, plan.distPx);
  }
  if (escortLosses > 0) {
    nextFrom = applyLossesToBaseAircraft(nextFrom, escortLosses, 0, customModels);
  }

  const nextBases = {
    ...state.bases,
    [nextFrom.id]: nextFrom,
    [nextTo.id]: nextTo,
  };

  const effect: StrikeVisualEffect = {
    id: Date.now() + Math.floor(rng() * 1000),
    type: 'BASE_AIRLIFT',
    fromX: nextFrom.x,
    fromY: nextFrom.y,
    toX: nextTo.x,
    toY: nextTo.y,
    label: i18n.t('airlift.effectLabel', { amount: deliveredTotal }),
    timestamp: Date.now(),
  };

  return {
    ok: true,
    nextState: {
      ...state,
      bases: nextBases,
      factions: syncFactionResourceTotals(state.factions, nextBases),
    },
    deliveredTotal,
    deliveredByKey,
    planesUsed: plan.usedTransports,
    transportLosses,
    escortLosses,
    fuelSpent: plan.fuelCost,
    riskPct: risk.riskPct,
    effect,
  };
}

/**
 * Steps all enabled automated Air Bridges once per day during simulation.
 */
export function stepAirBridgesDaily(
  state: GameState,
  nextDay: number,
  dateStr: string,
  rng: () => number = Math.random
): GameState {
  const bridges = state.airBridges ?? [];
  if (bridges.length === 0) return state;

  let curState = state;
  const updatedBridges: AirBridge[] = [];
  let nextTelegrams: TelegramMessage[] = [...state.telegrams];

  for (const bridge of bridges) {
    if (!bridge.enabled) {
      updatedBridges.push(bridge);
      continue;
    }

    const from = curState.bases[bridge.fromBaseId];
    const to = curState.bases[bridge.toBaseId];
    if (
      !from ||
      !to ||
      from.faction !== bridge.faction ||
      getAlliance(from.faction) !== getAlliance(to.faction) ||
      from.airfieldLevel < 1
    ) {
      updatedBridges.push({ ...bridge, enabled: false });
      continue;
    }

    const risk = estimateAirliftRisk(curState, from, to, bridge.escortFighters, false);
    if (bridge.pauseOnDanger && risk.riskPct >= 25) {
      updatedBridges.push({
        ...bridge,
        lastRunDay: nextDay,
        lastDelivered: 0,
        lastLosses: 0,
      });
      continue;
    }

    const res = executeManualAirlift(
      curState,
      bridge.fromBaseId,
      bridge.toBaseId,
      bridge.cargoFilter,
      bridge.allocatedTransports,
      bridge.escortFighters,
      rng
    );

    if (res.ok) {
      curState = res.nextState;
      updatedBridges.push({
        ...bridge,
        lastRunDay: nextDay,
        lastDelivered: res.deliveredTotal,
        lastLosses: res.transportLosses,
      });

      if (bridge.faction === state.playerFaction && res.transportLosses > 0) {
        nextTelegrams = [
          {
            id: `tg_airbridge_${nextDay}_${bridge.id}`,
            day: nextDay,
            dateStr,
            title: i18n.t('airlift.telegramInterceptTitle', {
              from: getBaseName(from),
              to: getBaseName(to),
            }),
            body: i18n.t('airlift.telegramInterceptBody', {
              from: getBaseName(from),
              to: getBaseName(to),
              delivered: res.deliveredTotal,
              losses: res.transportLosses,
              escortLosses: res.escortLosses,
            }),
            category: 'LOGISTICS' as const,
            read: false,
          },
          ...nextTelegrams,
        ].slice(0, 60);
      }
    } else {
      updatedBridges.push({
        ...bridge,
        lastRunDay: nextDay,
        lastDelivered: 0,
        lastLosses: 0,
      });
    }
  }

  return {
    ...curState,
    airBridges: updatedBridges,
    telegrams: nextTelegrams,
  };
}

/**
 * Executes an Airborne Deployment (friendly base) or Airborne Assault (hostile base)
 * for a pure-PARATROOPER division using transport aircraft at its current base.
 */
export function executeAirborneOperation(
  state: GameState,
  divisionId: string,
  targetBaseId: string,
  escortFighters = 0,
  rng: () => number = Math.random
): AirborneOperationResult {
  const fail = (reason: AirborneOperationResult['reason']): AirborneOperationResult => ({
    ok: false,
    reason,
    nextState: state,
    planesUsed: 0,
    transportLosses: 0,
    escortLosses: 0,
    fuelSpent: 0,
    riskPct: 0,
  });

  const div = state.divisions?.[divisionId];
  if (!div) return fail('INVALID_DIVISION');
  if (!div.baseId || div.mission !== 'IDLE' || div.embarkedFleetId) return fail('NOT_STATIONED');

  const stats = getDivisionStats(div, state.regiments ?? {});
  if (!stats.isAirborneCapable || stats.requiredTransportsForAirdrop <= 0) {
    return fail('NOT_AIRBORNE_CAPABLE');
  }

  const rawFrom = state.bases[div.baseId];
  const rawTo = state.bases[targetBaseId];
  if (!rawFrom || !rawTo || rawFrom.id === rawTo.id) return fail('INVALID_TARGET');
  if (rawFrom.airfieldLevel < 1) return fail('NO_AIRFIELD');

  const isFriendlyTarget = rawTo.faction === div.faction;
  const isHostileTarget = isHostile(rawTo.faction, div.faction, state.scenarioId, state.warPairs);
  if (!isFriendlyTarget && !isHostileTarget) return fail('INVALID_TARGET');

  const fState = state.factions[div.faction];
  const customModels = fState?.customAircraftModels;
  const from = hydrateBaseAircraftStock(
    rawFrom,
    fState?.completedTechIds ?? [],
    customModels,
    fState?.activeCustomAircraftIds
  );

  const distPx = getDistance(from.x, from.y, rawTo.x, rawTo.y);
  const transportInfo = getBaseTransportInfo(from, customModels, distPx);
  const reqTransports = stats.requiredTransportsForAirdrop;
  if (transportInfo.totalTransports < reqTransports) {
    return fail('INSUFFICIENT_TRANSPORTS');
  }

  const fuelCost = Math.max(20, Math.round(stats.activeCount * 22 + distPx * 0.38));
  if (from.fuel < fuelCost) {
    return fail('NO_FUEL');
  }

  const risk = estimateAirliftRisk(state, from, rawTo, escortFighters, isHostileTarget);

  let transportLosses = 0;
  let escortLosses = 0;
  if (risk.riskPct > 0) {
    const expectedLoss = (reqTransports * risk.riskPct) / (isHostileTarget ? 180 : 280);
    const baseLoss = Math.floor(expectedLoss);
    transportLosses = Math.min(
      reqTransports,
      baseLoss + (rng() < expectedLoss - baseLoss ? 1 : 0)
    );
    if (risk.enemyFighters > 0 && risk.effectiveEscort > 0) {
      const expEscort = (risk.effectiveEscort * Math.min(35, risk.enemyFighters * 0.3)) / 240;
      escortLosses = Math.min(
        risk.effectiveEscort,
        Math.floor(expEscort) + (rng() < expEscort - Math.floor(expEscort) ? 1 : 0)
      );
    }
  }

  let nextFrom: Base = { ...from, fuel: Math.max(0, from.fuel - fuelCost) };
  if (transportLosses > 0) {
    nextFrom = applyTransportLossesToBase(nextFrom, transportLosses, customModels, distPx);
  }
  if (escortLosses > 0) {
    nextFrom = applyLossesToBaseAircraft(nextFrom, escortLosses, 0, customModels);
  }

  const nextBases: Record<string, Base> = {
    ...state.bases,
    [nextFrom.id]: nextFrom,
    [rawTo.id]: { ...rawTo },
  };
  const nextRegiments = { ...state.regiments };
  const nextDivisions = { ...state.divisions };
  const nextDiv = { ...div };
  nextDivisions[div.id] = nextDiv;

  // Apply drop/interception attrition to paratrooper regiments
  const dropAttrition = isHostileTarget
    ? Math.min(0.25, risk.riskPct / 240)
    : Math.min(0.1, risk.riskPct / 400);
  if (dropAttrition > 0) {
    for (const rid of nextDiv.regimentIds) {
      const reg = nextRegiments[rid];
      if (!reg || reg.status !== 'ACTIVE') continue;
      nextRegiments[rid] = {
        ...reg,
        hp: Math.max(10, Math.round(reg.hp * (1 - dropAttrition))),
        org: Math.max(10, Math.round(reg.org * (1 - dropAttrition * 0.8))),
      };
    }
  }

  const dateStr = formatGameDate(state.startDate, state.dayCount);
  let nextTelegrams = [...state.telegrams];

  if (isFriendlyTarget) {
    // Instant rapid air deployment to friendly base
    nextDiv.baseId = rawTo.id;
    nextDiv.originBaseId = rawTo.id;
    nextDiv.targetBaseId = null;
    nextDiv.activeLineId = null;
    nextDiv.route = [];
    nextDiv.mission = 'IDLE';
    for (const rid of nextDiv.regimentIds) {
      if (nextRegiments[rid]) {
        nextRegiments[rid] = { ...nextRegiments[rid], baseId: rawTo.id };
      }
    }

    const effect: StrikeVisualEffect = {
      id: Date.now() + Math.floor(rng() * 1000),
      type: 'BASE_AIRLIFT',
      fromX: nextFrom.x,
      fromY: nextFrom.y,
      toX: rawTo.x,
      toY: rawTo.y,
      label: i18n.t('airlift.deployEffectLabel', { name: nextDiv.name }),
      timestamp: Date.now(),
    };

    return {
      ok: true,
      mode: 'DEPLOY',
      nextState: {
        ...state,
        bases: nextBases,
        regiments: nextRegiments,
        divisions: nextDivisions,
        factions: syncFactionResourceTotals(state.factions, nextBases),
      },
      planesUsed: reqTransports,
      transportLosses,
      escortLosses,
      fuelSpent: fuelCost,
      riskPct: risk.riskPct,
      effect,
    };
  }

  // Hostile target: Airborne Assault!
  const targetBase = nextBases[rawTo.id];
  const hasDefenders = Object.values(nextDivisions).some(
    (d) =>
      d.baseId === targetBase.id &&
      isHostile(d.faction, nextDiv.faction, state.scenarioId, state.warPairs) &&
      d.regimentIds.some((id) => nextRegiments[id]?.status === 'ACTIVE')
  );

  if (hasDefenders && (div.faction === state.playerFaction || rawTo.faction === state.playerFaction)) {
    const intermediateState: GameState = {
      ...state,
      bases: nextBases,
      regiments: nextRegiments,
      divisions: nextDivisions,
      factions: syncFactionResourceTotals(state.factions, nextBases),
    };
    const airborneBattle = initiateOverlandBattle(
      intermediateState,
      nextDiv.id,
      targetBase.id,
      nextFrom.id
    );
    const effect: StrikeVisualEffect = {
      id: Date.now() + Math.floor(rng() * 1000),
      type: 'AIRBORNE_ASSAULT',
      fromX: nextFrom.x,
      fromY: nextFrom.y,
      toX: rawTo.x,
      toY: rawTo.y,
      label: i18n.t('airlift.assaultEffectWin', { base: getBaseName(rawTo) }),
      timestamp: Date.now(),
    };
    return {
      ok: true,
      mode: 'ASSAULT',
      captured: false,
      nextState: {
        ...intermediateState,
        speed: 0,
        activeBattle: airborneBattle,
      },
      planesUsed: reqTransports,
      transportLosses,
      escortLosses,
      fuelSpent: fuelCost,
      riskPct: risk.riskPct,
      effect,
    };
  }

  const outcome = resolveDivisionBattle(
    nextDiv,
    targetBase,
    'PLAINS',
    nextBases,
    nextDivisions,
    nextRegiments,
    state.scenarioId,
    state.warPairs
  );

  if (!outcome.captured) {
    // Repulsed airborne assault: surviving paratroopers extract back to origin base with heavy org loss
    const survivingRegs = nextDiv.regimentIds.filter(
      (rid) => nextRegiments[rid]?.status === 'ACTIVE'
    );
    if (survivingRegs.length > 0) {
      nextDiv.baseId = nextFrom.id;
      nextDiv.originBaseId = nextFrom.id;
      nextDiv.targetBaseId = null;
      nextDiv.activeLineId = null;
      nextDiv.route = [];
      nextDiv.mission = 'IDLE';
      for (const rid of survivingRegs) {
        const reg = nextRegiments[rid];
        nextRegiments[rid] = {
          ...reg,
          baseId: nextFrom.id,
          org: Math.max(5, Math.round(reg.org * 0.5)),
        };
      }
    }
  }

  if (div.faction === state.playerFaction || rawTo.faction === state.playerFaction) {
    nextTelegrams = [
      {
        id: `tg_airborne_${state.dayCount}_${div.id}_${rawTo.id}`,
        day: state.dayCount,
        dateStr,
        title: outcome.captured
          ? i18n.t('airlift.telegramAssaultWinTitle', { target: getBaseName(rawTo) })
          : i18n.t('airlift.telegramAssaultFailTitle', { target: getBaseName(rawTo) }),
        body: outcome.captured
          ? i18n.t('airlift.telegramAssaultWinBody', {
              division: nextDiv.name,
              target: getBaseName(rawTo),
              planes: reqTransports,
              losses: transportLosses,
            })
          : i18n.t('airlift.telegramAssaultFailBody', {
              division: nextDiv.name,
              target: getBaseName(rawTo),
              planes: reqTransports,
              losses: transportLosses,
            }),
        category: 'BATTLE' as const,
        read: false,
      },
      ...nextTelegrams,
    ].slice(0, 60);
  }

  const effect: StrikeVisualEffect = {
    id: Date.now() + Math.floor(rng() * 1000),
    type: 'AIRBORNE_ASSAULT',
    fromX: nextFrom.x,
    fromY: nextFrom.y,
    toX: rawTo.x,
    toY: rawTo.y,
    label: outcome.captured
      ? i18n.t('airlift.assaultCapturedLabel', { target: getBaseName(rawTo) })
      : i18n.t('airlift.assaultRepulsedLabel', { target: getBaseName(rawTo) }),
    timestamp: Date.now(),
  };

  return {
    ok: true,
    mode: 'ASSAULT',
    captured: outcome.captured,
    nextState: {
      ...state,
      bases: nextBases,
      regiments: nextRegiments,
      divisions: nextDivisions,
      telegrams: nextTelegrams,
      factions: syncFactionResourceTotals(state.factions, nextBases),
    },
    planesUsed: reqTransports,
    transportLosses,
    escortLosses,
    fuelSpent: fuelCost,
    riskPct: risk.riskPct,
    effect,
  };
}
