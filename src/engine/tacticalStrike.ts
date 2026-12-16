import {
  applyLossesToBaseAircraft,
  applyRoleLossesToShip,
  composeBaseSortiePackage,
  composeSortiePackage,
  findAircraftModel,
  getBaseAirGroupInfo,
  getFleetAirGroupInfo,
  hydrateBaseAircraftStock,
  hydrateShipAirWingStock,
  syncAirWingCounts,
  syncBaseAircraftCounts,
} from '../data/aircraft';
import { formatGameDate } from '../data/scenarios';
import i18n from '../i18n';
import { getBaseName, getFleetName, getShipName } from '../i18n/helpers';
import {
  AircraftStock,
  AirstrikeMode,
  Base,
  BattleShipSnapshot,
  BattleState,
  Fleet,
  GameState,
  isHostile,
  Regiment,
  Ship,
  StrikeVisualEffect,
  TelegramMessage,
} from '../types/game';
import { getFactionTechBonuses } from './battle';
import { getDistance } from './pathfinding';

export interface BombardRangeInfo {
  radiusPx: number;
  radiusKm: number;
  firepower: number;
  hasAmmo: boolean;
}

/**
 * Computes a fleet's direct naval bombardment range (in map pixels & display km)
 * based on its heaviest active surface warship class and fire-control radar tech.
 */
export function getFleetBombardRange(
  fleet: Fleet,
  ships: Record<string, Ship>,
  completedTechIds: string[]
): BombardRangeInfo {
  const activeShips = fleet.shipIds
    .map((id) => ships[id])
    .filter((s) => s && s.status === 'ACTIVE' && s.hp > 0);

  let baseRadiusPx = 0;
  let baseRadiusKm = 0;
  let firepower = 0;
  let hasAmmo = false;

  for (const sh of activeShips) {
    if (sh.firepower > 0) {
      firepower += sh.firepower;
      if (sh.ammo >= 10) hasAmmo = true;
    }
    if (sh.shipClass === 'BB') {
      if (36 > baseRadiusPx) {
        baseRadiusPx = 36;
        baseRadiusKm = 40;
      }
    } else if (sh.shipClass === 'CA' || sh.shipClass === 'CL') {
      if (28 > baseRadiusPx) {
        baseRadiusPx = 28;
        baseRadiusKm = 30;
      }
    } else if (sh.firepower > 0) {
      if (22 > baseRadiusPx) {
        baseRadiusPx = 22;
        baseRadiusKm = 20;
      }
    }
  }

  if (baseRadiusPx > 0 && completedTechIds.includes('radar_2')) {
    const radarBonusPx = baseRadiusPx >= 28 ? 6 : 4;
    const radarBonusKm = baseRadiusKm >= 40 ? 5 : baseRadiusKm >= 30 ? 4 : 3;
    baseRadiusPx += radarBonusPx;
    baseRadiusKm += radarBonusKm;
  }

  return { radiusPx: baseRadiusPx, radiusKm: baseRadiusKm, firepower, hasAmmo };
}

export function isTargetInRange(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  radiusPx: number
): boolean {
  if (radiusPx <= 0) return false;
  return getDistance(fromX, fromY, toX, toY) <= radiusPx;
}

export type TacticalReadiness =
  | { ok: true }
  | {
      ok: false;
      reason:
        | 'NO_SHIPS'
        | 'NO_AMMO'
        | 'NO_FUEL'
        | 'NO_AIRFIELD'
        | 'NO_PLANES'
        | 'ALREADY_USED_TODAY'
        | 'NOT_PLAYER';
    };

export const BASE_AIRSTRIKE_AMMO_COST = 20;
export const BASE_AIRSTRIKE_FUEL_COST = 15;

export function checkBombardReadiness(state: GameState, fleetId: string): TacticalReadiness {
  const fleet = state.fleets[fleetId];
  if (!fleet || fleet.faction !== state.playerFaction) return { ok: false, reason: 'NOT_PLAYER' };
  const techIds = state.factions[fleet.faction]?.completedTechIds ?? [];
  const info = getFleetBombardRange(fleet, state.ships, techIds);
  if (info.firepower <= 0) return { ok: false, reason: 'NO_SHIPS' };
  if (!info.hasAmmo) return { ok: false, reason: 'NO_AMMO' };
  if (fleet.lastBombardDay === state.dayCount) return { ok: false, reason: 'ALREADY_USED_TODAY' };
  return { ok: true };
}

export function checkAirstrikeReadiness(
  state: GameState,
  fleetId: string,
  mode: AirstrikeMode = 'ALL'
): TacticalReadiness {
  const fleet = state.fleets[fleetId];
  if (!fleet || fleet.faction !== state.playerFaction) return { ok: false, reason: 'NOT_PLAYER' };
  const facState = state.factions[fleet.faction];
  const techIds = facState?.completedTechIds ?? [];
  const airInfo = getFleetAirGroupInfo(
    fleet,
    state.ships,
    techIds,
    mode,
    facState?.customAircraftModels,
    facState?.activeCustomAircraftIds
  );
  if (airInfo.strikeBombers <= 0) return { ok: false, reason: 'NO_PLANES' };

  const hasCarrierAmmo = fleet.shipIds.some((sid) => {
    const sh = state.ships[sid];
    if (!sh || sh.status !== 'ACTIVE' || sh.hp <= 0 || sh.ammo < 10) return false;
    if (mode === 'DIVE_BOMBER') return sh.airWing.diveBombers > 0;
    if (mode === 'TORPEDO_BOMBER') return sh.airWing.torpedoBombers > 0;
    return sh.airWing.diveBombers + sh.airWing.torpedoBombers > 0;
  });
  if (!hasCarrierAmmo) return { ok: false, reason: 'NO_AMMO' };
  if (fleet.lastAirstrikeDay === state.dayCount) return { ok: false, reason: 'ALREADY_USED_TODAY' };
  return { ok: true };
}

export function checkBaseAirstrikeReadiness(
  state: GameState,
  baseId: string,
  mode: AirstrikeMode = 'ALL'
): TacticalReadiness {
  const base = state.bases[baseId];
  if (!base || base.faction !== state.playerFaction) return { ok: false, reason: 'NOT_PLAYER' };
  if (base.airfieldLevel < 1) return { ok: false, reason: 'NO_AIRFIELD' };
  const facState = state.factions[base.faction];
  const techIds = facState?.completedTechIds ?? [];
  const airInfo = getBaseAirGroupInfo(
    base,
    techIds,
    mode,
    facState?.customAircraftModels,
    facState?.activeCustomAircraftIds
  );
  if (airInfo.strikeBombers <= 0) return { ok: false, reason: 'NO_PLANES' };
  if (base.ammo < BASE_AIRSTRIKE_AMMO_COST) return { ok: false, reason: 'NO_AMMO' };
  if (base.fuel < BASE_AIRSTRIKE_FUEL_COST) return { ok: false, reason: 'NO_FUEL' };
  if (base.lastAirstrikeDay === state.dayCount) return { ok: false, reason: 'ALREADY_USED_TODAY' };
  return { ok: true };
}

function makeSeededRng(seedInit: number): () => number {
  let seed = seedInit >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function cloneShips(ships: Record<string, Ship>): Record<string, Ship> {
  const out: Record<string, Ship> = {};
  for (const [k, s] of Object.entries(ships)) {
    out[k] = {
      ...s,
      airWing: {
        ...s.airWing,
        ...(s.airWing.stock ? { stock: { ...s.airWing.stock } } : {}),
      },
    };
  }
  return out;
}

function cloneFleets(fleets: Record<string, Fleet>): Record<string, Fleet> {
  const out: Record<string, Fleet> = {};
  for (const [k, f] of Object.entries(fleets)) {
    out[k] = {
      ...f,
      shipIds: [...f.shipIds],
      route: [...f.route],
      ...(f.cargoAircraft ? { cargoAircraft: { ...f.cargoAircraft } } : {}),
    };
  }
  return out;
}

function applyBaseGarrisonDamage(
  state: GameState,
  baseId: string,
  baseFaction: Base['faction'],
  garrisonDmg: number
): { regiments: Record<string, Regiment>; actualDmg: number } {
  const regiments: Record<string, Regiment> = {};
  for (const [k, r] of Object.entries(state.regiments ?? {})) {
    regiments[k] = { ...r };
  }

  let remaining = Math.max(0, Math.round(garrisonDmg));
  let actualDmg = 0;

  for (const div of Object.values(state.divisions ?? {})) {
    if (div.baseId !== baseId || div.faction !== baseFaction) continue;
    for (const rid of div.regimentIds) {
      if (remaining <= 0) break;
      const r = regiments[rid];
      if (!r || r.status !== 'ACTIVE' || r.hp <= 0) continue;
      const take = Math.min(r.hp - 1, remaining);
      if (take > 0) {
        r.hp -= take;
        r.org = Math.max(10, r.org - Math.round(take * 0.25));
        remaining -= take;
        actualDmg += take;
      }
    }
  }

  return { regiments, actualDmg };
}

export interface TacticalStrikeOutcome {
  nextState: GameState;
  effect: StrikeVisualEffect;
  battle?: BattleState;
}

function mapWeatherToBattle(weatherGlobal: GameState['weatherGlobal']): BattleState['weather'] {
  return weatherGlobal === 'TYPHOON'
    ? 'SQUALL'
    : weatherGlobal === 'MONSOON'
      ? 'CLOUDY'
      : 'CLEAR';
}

function buildPostStrikeSnapshots(
  shipIds: string[],
  beforeShips: Record<string, Ship>,
  afterShips: Record<string, Ship>
): BattleShipSnapshot[] {
  const out: BattleShipSnapshot[] = [];
  for (const sid of shipIds) {
    const before = beforeShips[sid];
    if (!before || before.status !== 'ACTIVE' || before.hp <= 0) continue;
    const after = afterShips[sid] ?? before;
    const planesBefore =
      before.airWing.fighters + before.airWing.diveBombers + before.airWing.torpedoBombers;
    const planesAfter =
      after.airWing.fighters + after.airWing.diveBombers + after.airWing.torpedoBombers;
    const sunk = after.status === 'SUNK' || after.hp <= 0;
    out.push({
      shipId: before.id,
      name: before.name,
      shipClass: before.shipClass,
      hp: sunk ? 0 : after.hp,
      maxHp: before.maxHp,
      hpBefore: before.hp,
      planesBefore,
      planesAfter: sunk ? 0 : planesAfter,
      sunk,
      damageDealt: 0,
    });
  }
  return out;
}

/**
 * Executes a direct naval bombardment (炮擊) against a hostile base or fleet
 * within the fleet's gunnery range circle — no delegation required.
 */
export function executeDirectBombardment(
  state: GameState,
  fleetId: string,
  targetKind: 'BASE' | 'FLEET',
  targetId: string
): TacticalStrikeOutcome | null {
  const ready = checkBombardReadiness(state, fleetId);
  if (!ready.ok) return null;

  const fleet = state.fleets[fleetId];
  const techIds = state.factions[fleet.faction]?.completedTechIds ?? [];
  const tech = getFactionTechBonuses(techIds);
  const rangeInfo = getFleetBombardRange(fleet, state.ships, techIds);

  const targetBase = targetKind === 'BASE' ? state.bases[targetId] : null;
  const targetFleet = targetKind === 'FLEET' ? state.fleets[targetId] : null;

  if (targetKind === 'BASE') {
    if (!targetBase || targetBase.portLevel <= 0) return null;
    if (!isHostile(fleet.faction, targetBase.faction, state.scenarioId, state.warPairs)) return null;
    if (!isTargetInRange(fleet.x, fleet.y, targetBase.x, targetBase.y, rangeInfo.radiusPx)) return null;
  } else {
    if (!targetFleet || targetFleet.shipIds.length === 0) return null;
    if (!isHostile(fleet.faction, targetFleet.faction, state.scenarioId, state.warPairs)) return null;
    if (!isTargetInRange(fleet.x, fleet.y, targetFleet.x, targetFleet.y, rangeInfo.radiusPx)) return null;
  }

  const rng = makeSeededRng(state.dayCount * 977 + fleet.shipIds.length * 31 + Math.round(fleet.x));
  const ships = cloneShips(state.ships);
  const fleets = cloneFleets(state.fleets);
  const bases: Record<string, Base> = { ...state.bases };
  let regiments = state.regiments;

  const atkAdmiral = fleet.admiralId ? state.admirals[fleet.admiralId] : null;
  const admMult = atkAdmiral ? 0.88 + atkAdmiral.surface / 220 : 1.0;

  let rawGunPower = 0;
  const firingShips: Ship[] = [];
  for (const sid of fleet.shipIds) {
    const sh = ships[sid];
    if (!sh || sh.status !== 'ACTIVE' || sh.hp <= 0 || sh.firepower <= 0 || sh.ammo < 10) continue;
    const hpFactor = 0.5 + 0.5 * (sh.hp / sh.maxHp);
    rawGunPower += sh.firepower * hpFactor;
    const ammoCost = sh.shipClass === 'BB' ? 28 : sh.shipClass === 'CA' ? 20 : 14;
    sh.ammo = Math.max(0, sh.ammo - ammoCost);
    firingShips.push(sh);
  }

  if (firingShips.length === 0) return null;

  const totalPower = rawGunPower * 1.45 * admMult * (1 + tech.firepower / 100);
  fleets[fleetId].lastBombardDay = state.dayCount;

  const dateStr = formatGameDate(state.startDate, state.dayCount);
  const fleetName = getFleetName(fleet);
  let title = '';
  let body = '';
  let label = '';
  let toX = fleet.x;
  let toY = fleet.y;
  let totalDmg = 0;
  let counterDmg = 0;
  let garrisonDmgDealt = 0;
  let baseDmgDealt = 0;
  const sunkNames: string[] = [];
  let targetLabelName = '';

  if (targetKind === 'BASE' && targetBase) {
    toX = targetBase.x;
    toY = targetBase.y;
    const baseCopy: Base = { ...targetBase };
    const variance = 0.85 + rng() * 0.3;
    const bombardDmg = Math.max(15, Math.round(totalPower * 0.42 * variance));
    totalDmg = bombardDmg;
    baseDmgDealt = bombardDmg;

    // Damage fuel/ammo depots, parked aircraft, and garrison divisions
    const fuelBurn = Math.min(baseCopy.fuel, Math.round(bombardDmg * 2.4));
    const ammoBurn = Math.min(baseCopy.ammo, Math.round(bombardDmg * 1.8));
    baseCopy.fuel -= fuelBurn;
    baseCopy.ammo -= ammoBurn;

    const airDestroyed = Math.min(
      baseCopy.landFighters + baseCopy.landBombers,
      Math.floor(bombardDmg / 38)
    );
    if (airDestroyed > 0) {
      const fLoss = Math.min(baseCopy.landFighters, Math.ceil(airDestroyed * 0.5));
      const bLoss = Math.min(baseCopy.landBombers, airDestroyed - fLoss);
      const defCustom = state.factions[baseCopy.faction]?.customAircraftModels;
      const afterLoss = applyLossesToBaseAircraft(baseCopy, fLoss, bLoss, defCustom);
      baseCopy.landFighters = afterLoss.landFighters;
      baseCopy.landBombers = afterLoss.landBombers;
      if (afterLoss.aircraftStock) baseCopy.aircraftStock = afterLoss.aircraftStock;
    }

    // Heavy bombardment can degrade fortifications
    let fortDegraded = false;
    if (baseCopy.fortLevel > 1 && bombardDmg >= 140 && rng() < 0.45) {
      baseCopy.fortLevel = Math.max(1, baseCopy.fortLevel - 1);
      fortDegraded = true;
    }

    const garrisonRes = applyBaseGarrisonDamage(state, baseCopy.id, baseCopy.faction, Math.round(bombardDmg * 0.45));
    garrisonDmgDealt = garrisonRes.actualDmg;
    regiments = garrisonRes.regiments;
    bases[baseCopy.id] = baseCopy;

    // Coastal battery return fire
    const shoreFire = baseCopy.fortLevel * 28;
    if (shoreFire > 0 && firingShips.length > 0) {
      const hits = Math.min(firingShips.length, Math.max(1, Math.ceil(baseCopy.fortLevel / 2)));
      for (let i = 0; i < hits; i++) {
        const victim = firingShips[Math.floor(rng() * firingShips.length)];
        const mitigation = 1 - Math.min(0.55, victim.armor / 180);
        const d = Math.max(4, Math.round((shoreFire / hits) * mitigation * (0.7 + rng() * 0.5)));
        victim.hp = Math.max(1, victim.hp - d);
        counterDmg += d;
      }
    }

    const baseName = getBaseName(baseCopy);
    targetLabelName = baseName;
    title = i18n.t('tactical.telegrams.bombardBaseTitle', { fleet: fleetName, base: baseName });
    body = i18n.t('tactical.telegrams.bombardBaseBody', {
      fleet: fleetName,
      base: baseName,
      dmg: bombardDmg,
      fuel: fuelBurn,
      ammo: ammoBurn,
      garrison: garrisonRes.actualDmg,
      counterDmg,
      fortNote: fortDegraded ? i18n.t('tactical.telegrams.fortDegraded') : '',
    });
    label = i18n.t('tactical.effects.shoreBombardLabel', { dmg: bombardDmg });
  } else if (targetKind === 'FLEET' && targetFleet) {
    toX = targetFleet.x;
    toY = targetFleet.y;
    const defShips = targetFleet.shipIds
      .map((id) => ships[id])
      .filter((s) => s && s.status === 'ACTIVE' && s.hp > 0);
    if (defShips.length === 0) return null;

    const salvoCount = Math.min(defShips.length, Math.max(1, Math.ceil(firingShips.length * 0.75)));
    const powerPerSalvo = totalPower / salvoCount;

    for (let i = 0; i < salvoCount; i++) {
      const alive = defShips.filter((s) => s.hp > 0 && s.status === 'ACTIVE');
      if (alive.length === 0) break;
      const target = alive[Math.floor(rng() * alive.length)];
      const mitigation = 1 - Math.min(0.55, target.armor / 180);
      const dmg = Math.max(10, Math.round(powerPerSalvo * mitigation * (0.78 + rng() * 0.44)));
      target.hp = Math.max(0, target.hp - dmg);
      totalDmg += dmg;
      if (target.hp <= 0) {
        target.status = 'SUNK';
        target.fleetId = null;
        sunkNames.push(getShipName(target));
      }
    }

    // Remove sunk ships from enemy fleet
    fleets[targetFleet.id].shipIds = fleets[targetFleet.id].shipIds.filter(
      (sid) => ships[sid] && ships[sid].status !== 'SUNK'
    );

    // Light counter-fire from surviving enemy ships
    const survivingDef = defShips.filter((s) => s.status === 'ACTIVE' && s.hp > 0 && s.ammo >= 10);
    if (survivingDef.length > 0) {
      const defPower = survivingDef.reduce((acc, s) => acc + s.firepower * 0.45, 0);
      const counterHits = Math.min(firingShips.length, Math.max(1, Math.ceil(survivingDef.length * 0.4)));
      for (let i = 0; i < counterHits; i++) {
        const victim = firingShips[Math.floor(rng() * firingShips.length)];
        const mitigation = 1 - Math.min(0.55, victim.armor / 180);
        const d = Math.max(4, Math.round((defPower / counterHits) * mitigation * (0.7 + rng() * 0.4)));
        victim.hp = Math.max(1, victim.hp - d);
        counterDmg += d;
      }
    }

    const defFleetName = getFleetName(targetFleet);
    targetLabelName = defFleetName;
    const sunkNote =
      sunkNames.length > 0
        ? i18n.t('tactical.telegrams.sunkNote', { ships: sunkNames.join('、') })
        : '';
    title = i18n.t('tactical.telegrams.bombardFleetTitle', { fleet: fleetName, target: defFleetName });
    body = i18n.t('tactical.telegrams.bombardFleetBody', {
      fleet: fleetName,
      target: defFleetName,
      dmg: totalDmg,
      sunkNote,
      counterDmg,
    });
    label = i18n.t('tactical.effects.bombardLabel', { dmg: totalDmg });
  }

  const telegram: TelegramMessage = {
    id: `tg_bombard_${state.dayCount}_${Date.now()}`,
    day: state.dayCount,
    dateStr,
    title,
    body,
    category: 'BATTLE',
    read: false,
  };

  const shellBattle: BattleState = {
    id: `shell_${state.dayCount}_${Date.now()}`,
    battleType: 'SHELL',
    locationName: targetLabelName || i18n.t('battle.locationOpenSea'),
    locationX: toX,
    locationY: toY,
    baseId: targetBase ? targetBase.id : null,
    attackerFaction: fleet.faction,
    defenderFaction: targetBase ? targetBase.faction : targetFleet!.faction,
    attackerFleetId: fleet.id,
    defenderFleetId: targetFleet ? targetFleet.id : null,
    phase: 'SURFACE',
    stance: 'ALL_OUT',
    isNight: false,
    weather: mapWeatherToBattle(state.weatherGlobal),
    reconWinner: fleet.faction,
    attackerReconScore: 60,
    defenderReconScore: 40,
    attackerShips: buildPostStrikeSnapshots(fleet.shipIds, state.ships, ships),
    defenderShips: targetFleet
      ? buildPostStrikeSnapshots(targetFleet.shipIds, state.ships, ships)
      : [],
    baseDamageDealt: baseDmgDealt,
    garrisonDamageDealt: garrisonDmgDealt,
    baseCaptured: false,
    landBattle: null,
    shellVisual: {
      sourceName: fleetName,
      targetName: targetLabelName,
      totalDamage: totalDmg,
      counterDamage: counterDmg,
      sunkNames,
    },
    alreadyApplied: true,
    logs: [
      {
        phase: 'SURFACE',
        text: title,
        highlight: fleet.faction,
      },
      {
        phase: 'SURFACE',
        text: body,
        highlight: sunkNames.length > 0 ? 'CRITICAL' : 'NEUTRAL',
      },
    ],
    animationSeed: state.dayCount * 151 + Math.round(toX),
  };

  return {
    nextState: {
      ...state,
      ships,
      fleets,
      bases,
      regiments,
      telegrams: [telegram, ...state.telegrams].slice(0, 60),
    },
    effect: {
      id: Date.now(),
      type: targetKind === 'BASE' ? 'SHORE_BOMBARD' : 'SHELL',
      fromX: fleet.x,
      fromY: fleet.y,
      toX,
      toY,
      label,
      timestamp: Date.now(),
    },
    battle: shellBattle,
  };
}

/**
 * Initiates a Teitoku no Ketsudan II style Top-Land / Bottom-Sea tactical shore
 * bombardment battle screen when the player uses the direct Shore Bombardment (岸轟)
 * command on an in-range hostile coastal base.
 */
export function initiateDirectShoreBombardmentBattle(
  state: GameState,
  fleetId: string,
  baseId: string
): GameState | null {
  const ready = checkBombardReadiness(state, fleetId);
  if (!ready.ok) return null;

  const fleet = state.fleets[fleetId];
  const targetBase = state.bases[baseId];
  if (!targetBase || targetBase.portLevel <= 0) return null;
  if (!isHostile(fleet.faction, targetBase.faction, state.scenarioId, state.warPairs)) return null;

  const techIds = state.factions[fleet.faction]?.completedTechIds ?? [];
  const rangeInfo = getFleetBombardRange(fleet, state.ships, techIds);
  if (!isTargetInRange(fleet.x, fleet.y, targetBase.x, targetBase.y, rangeInfo.radiusPx)) {
    return null;
  }

  const activeShips = fleet.shipIds
    .map((id) => state.ships[id])
    .filter((s): s is Ship => Boolean(s && s.status === 'ACTIVE' && s.hp > 0));
  if (activeShips.length === 0) return null;

  const attackerShips: BattleShipSnapshot[] = activeShips.map((s) => ({
    shipId: s.id,
    name: s.name,
    shipClass: s.shipClass,
    hp: s.hp,
    maxHp: s.maxHp,
    hpBefore: s.hp,
    planesBefore: s.airWing.fighters + s.airWing.diveBombers + s.airWing.torpedoBombers,
    planesAfter: s.airWing.fighters + s.airWing.diveBombers + s.airWing.torpedoBombers,
    sunk: false,
    damageDealt: 0,
  }));

  // Compute defending garrison HP from stationed divisions (fallback to fort garrison)
  let defenderTroops = 0;
  for (const div of Object.values(state.divisions ?? {})) {
    if (div.baseId !== targetBase.id || div.faction !== targetBase.faction) continue;
    for (const rid of div.regimentIds) {
      const r = state.regiments?.[rid];
      if (r && r.status === 'ACTIVE' && r.hp > 0) defenderTroops += r.hp;
    }
  }
  if (defenderTroops <= 0) {
    defenderTroops = Math.max(80, targetBase.fortLevel * 45);
  }

  const maxFortHp = Math.max(80, targetBase.fortLevel * 100);
  const navalSupportPower = activeShips.reduce((sum, s) => sum + s.firepower, 0);
  const airSupportPower = activeShips.reduce(
    (sum, s) => sum + s.airWing.diveBombers + s.airWing.torpedoBombers,
    0
  );

  const weather: BattleState['weather'] =
    state.weatherGlobal === 'TYPHOON'
      ? 'SQUALL'
      : state.weatherGlobal === 'MONSOON'
        ? 'CLOUDY'
        : 'CLEAR';

  const baseName = getBaseName(targetBase);
  const fleetName = getFleetName(fleet);
  const battle: BattleState = {
    id: `shore_bombard_${state.dayCount}_${Date.now()}`,
    battleType: 'SHORE_BOMBARD',
    locationName: i18n.t('battle.locationNearBase', { base: baseName }),
    locationX: targetBase.x,
    locationY: targetBase.y,
    baseId: targetBase.id,
    attackerFaction: fleet.faction,
    defenderFaction: targetBase.faction,
    attackerFleetId: fleet.id,
    defenderFleetId: null,
    phase: 'LAND',
    stance: 'ALL_OUT',
    isNight: false,
    weather,
    reconWinner: fleet.faction,
    attackerReconScore: 60,
    defenderReconScore: 40,
    attackerShips,
    defenderShips: [],
    baseDamageDealt: 0,
    garrisonDamageDealt: 0,
    baseCaptured: false,
    landBattle: {
      mode: 'SHORE_BOMBARD',
      round: 1,
      maxRounds: 4,
      attackerTroops: 0,
      attackerMaxTroops: 0,
      defenderTroops,
      defenderMaxTroops: defenderTroops,
      fortHp: maxFortHp,
      maxFortHp,
      navalSupportPower,
      airSupportPower,
      lastTactic: 'SHORE_BARRAGE',
      outcome: 'ONGOING',
    },
    logs: [
      {
        phase: 'LAND',
        text: i18n.t('battle.logs.shoreBombardStart', {
          fleet: fleetName,
          base: baseName,
          defTroops: defenderTroops,
          fortHp: maxFortHp,
        }),
        highlight: fleet.faction,
      },
    ],
    animationSeed: state.dayCount * 131 + Math.round(targetBase.x),
  };

  const fleets = cloneFleets(state.fleets);
  fleets[fleetId].lastBombardDay = state.dayCount;

  return {
    ...state,
    speed: 0,
    fleets,
    activeBattle: battle,
  };
}

/**
 * Executes a direct carrier air strike (空襲) against a hostile base or fleet
 * within the selected aircraft model's combat radius — no delegation required.
 */
export function executeDirectAirstrike(
  state: GameState,
  fleetId: string,
  targetKind: 'BASE' | 'FLEET',
  targetId: string,
  mode: AirstrikeMode = 'ALL',
  customSortieStock?: AircraftStock | null
): TacticalStrikeOutcome | null {
  const ready = checkAirstrikeReadiness(state, fleetId, mode);
  if (!ready.ok) return null;

  const fleet = state.fleets[fleetId];
  const facState = state.factions[fleet.faction];
  const techIds = facState?.completedTechIds ?? [];
  const tech = getFactionTechBonuses(techIds);
  const customModels = facState?.customAircraftModels;
  const activeCustomIds = facState?.activeCustomAircraftIds;

  const targetBase = targetKind === 'BASE' ? state.bases[targetId] : null;
  const targetFleet = targetKind === 'FLEET' ? state.fleets[targetId] : null;

  if (targetKind === 'BASE') {
    if (!targetBase || !isHostile(fleet.faction, targetBase.faction, state.scenarioId, state.warPairs)) return null;
  } else {
    if (!targetFleet || targetFleet.shipIds.length === 0) return null;
    if (!isHostile(fleet.faction, targetFleet.faction, state.scenarioId, state.warPairs)) return null;
  }

  const targetX = targetBase ? targetBase.x : targetFleet!.x;
  const targetY = targetBase ? targetBase.y : targetFleet!.y;
  const targetDist = getDistance(fleet.x, fleet.y, targetX, targetY);

  // If using default auto mode (no customSortieStock), enforce Teitoku II mixed-wave radius
  if (!customSortieStock) {
    const airInfo = getFleetAirGroupInfo(
      fleet,
      state.ships,
      techIds,
      mode,
      customModels,
      activeCustomIds
    );
    if (!isTargetInRange(fleet.x, fleet.y, targetX, targetY, airInfo.radiusPx)) {
      return null;
    }
  }

  // Compose the sortie package from embarked combat carrier stock (excludes AO transport cargoAircraft!)
  const sortie = composeSortiePackage(fleet, state.ships, techIds, mode, {
    targetDistPx: targetDist,
    customSortieStock,
    customModels,
    activeCustomIds,
  });

  if (sortie.strikeBombers <= 0 || sortie.radiusPx <= 0 || targetDist > sortie.radiusPx) {
    return null;
  }

  const rng = makeSeededRng(state.dayCount * 1301 + sortie.strikeBombers * 19 + Math.round(fleet.y));
  const ships = cloneShips(state.ships);
  const fleets = cloneFleets(state.fleets);
  const bases: Record<string, Base> = { ...state.bases };
  let regiments = state.regiments;

  const atkAdmiral = fleet.admiralId ? state.admirals[fleet.admiralId] : null;
  const admMult = atkAdmiral ? 0.88 + atkAdmiral.air / 200 : 1.0;

  const escortFighters = sortie.fighters;
  const totalDiveBombers = sortie.diveBombers;
  const totalTorpBombers = sortie.torpedoBombers;

  // Hydrate participating combat carriers (ammo >= 10, maxCapacity > 0) and consume ammo
  const carrierShips: Ship[] = [];
  for (const sid of fleet.shipIds) {
    const raw = ships[sid];
    if (!raw || raw.status !== 'ACTIVE' || raw.hp <= 0 || raw.ammo < 10 || raw.airWing.maxCapacity <= 0) {
      continue;
    }
    const sh = raw.airWing.stock
      ? raw
      : hydrateShipAirWingStock(raw, techIds, customModels, activeCustomIds);
    ships[sid] = sh;
    const totalBombersOnShip = sh.airWing.diveBombers + sh.airWing.torpedoBombers;
    if (totalBombersOnShip <= 0) continue;
    sh.ammo = Math.max(0, sh.ammo - 22);
    carrierShips.push(sh);
  }

  if (carrierShips.length === 0) return null;

  // Compute strike power from actual sortied per-model aircraft
  let strikePower = 0;
  for (const [mid, cnt] of Object.entries(sortie.stock)) {
    if (cnt <= 0) continue;
    const m = findAircraftModel(mid, customModels);
    if (!m) continue;
    if (m.role === 'DIVE_BOMBER') {
      strikePower += cnt * 6.8 * m.attackPower;
    } else if (m.role === 'TORPEDO_BOMBER') {
      strikePower += cnt * 7.6 * m.attackPower;
    }
  }

  const torpedoRatio = totalTorpBombers / Math.max(1, totalDiveBombers + totalTorpBombers);
  const weatherMult = state.weatherGlobal === 'TYPHOON' ? 0.65 : state.weatherGlobal === 'MONSOON' ? 0.85 : 1.0;
  const rawAttack = strikePower * admMult * (1 + tech.airAttack / 100) * weatherMult;

  fleets[fleetId].lastAirstrikeDay = state.dayCount;

  const dateStr = formatGameDate(state.startDate, state.dayCount);
  const fleetName = getFleetName(fleet);
  const bomberModels = sortie.models.filter(
    (m) => m.role === 'DIVE_BOMBER' || m.role === 'TORPEDO_BOMBER'
  );
  const modelSummary = bomberModels
    .map((m) => (i18n.language === 'en' ? m.englishName : m.name))
    .join(' + ');

  /**
   * Deducts sortie casualties only from the aircraft models that actually participated in the sortie.
   */
  const deductSortieLosses = (lossRatio: number): number => {
    let totalLost = 0;
    for (const [mid, sentCnt] of Object.entries(sortie.stock)) {
      if (sentCnt <= 0) continue;
      const m = findAircraftModel(mid, customModels);
      if (!m) continue;
      const roleMult = m.role === 'FIGHTER' ? 0.65 : 1.0;
      let toLose = Math.min(sentCnt, Math.round(sentCnt * lossRatio * roleMult));
      if (toLose <= 0) continue;
      for (const sh of carrierShips) {
        if (toLose <= 0) break;
        const avail = sh.airWing.stock?.[mid] ?? 0;
        if (avail <= 0) continue;
        const take = Math.min(avail, toLose);
        sh.airWing.stock![mid] = avail - take;
        toLose -= take;
        totalLost += take;
      }
    }
    for (const sh of carrierShips) {
      sh.airWing = syncAirWingCounts(sh.airWing, customModels);
    }
    return totalLost;
  };

  let title = '';
  let body = '';
  let label = '';
  let targetLabelName = '';
  let enemyFighters = 0;
  let planesLostTotal = 0;
  let enemyPlanesLostTotal = 0;
  let totalDamageDealt = 0;
  let garrisonDamageDealt = 0;
  let fuelBurnedTotal = 0;
  let ammoBurnedTotal = 0;
  const sunkShipNames: string[] = [];

  if (targetKind === 'BASE' && targetBase) {
    const defFacState = state.factions[targetBase.faction];
    let baseCopy: Base = hydrateBaseAircraftStock(
      { ...targetBase, ...(targetBase.aircraftStock ? { aircraftStock: { ...targetBase.aircraftStock } } : {}) },
      defFacState?.completedTechIds ?? [],
      defFacState?.customAircraftModels,
      defFacState?.activeCustomAircraftIds
    );
    const defFighters = baseCopy.landFighters;
    enemyFighters = defFighters;
    const defAa = baseCopy.fortLevel * 30 + baseCopy.airfieldLevel * 12;

    const capReduction = Math.min(
      0.58,
      (defFighters / Math.max(20, escortFighters + totalDiveBombers + totalTorpBombers)) * 0.5
    );
    const aaReduction = Math.min(0.4, defAa / 1100);
    const effectivePower = rawAttack * (1 - capReduction) * (1 - aaReduction);

    // Attacker plane losses
    const lossRatio = Math.min(0.38, 0.06 + capReduction * 0.32 + aaReduction * 0.22);
    const planesLost = deductSortieLosses(lossRatio);
    planesLostTotal = planesLost;

    // Defender base damage
    const airDmg = Math.max(15, Math.round(effectivePower * 0.52 * (0.85 + rng() * 0.3)));
    totalDamageDealt = airDmg;
    const defFightersLost = Math.min(
      baseCopy.landFighters,
      Math.round((escortFighters * 0.22 + airDmg * 0.03) * (0.8 + rng() * 0.4))
    );
    const defBombersLost = Math.min(
      baseCopy.landBombers,
      Math.round((airDmg / 28) * (0.7 + rng() * 0.5))
    );
    enemyPlanesLostTotal = defFightersLost + defBombersLost;
    baseCopy = applyLossesToBaseAircraft(
      baseCopy,
      defFightersLost,
      defBombersLost,
      defFacState?.customAircraftModels
    );

    const fuelBurn = Math.min(baseCopy.fuel, Math.round(airDmg * 2.8));
    const ammoBurn = Math.min(baseCopy.ammo, Math.round(airDmg * 2.0));
    fuelBurnedTotal = fuelBurn;
    ammoBurnedTotal = ammoBurn;
    baseCopy.fuel -= fuelBurn;
    baseCopy.ammo -= ammoBurn;

    const garrisonRes = applyBaseGarrisonDamage(state, baseCopy.id, baseCopy.faction, Math.round(airDmg * 0.42));
    garrisonDamageDealt = garrisonRes.actualDmg;
    regiments = garrisonRes.regiments;
    bases[baseCopy.id] = baseCopy;

    const baseName = getBaseName(baseCopy);
    targetLabelName = baseName;
    title = i18n.t('tactical.telegrams.airstrikeBaseTitle', { fleet: fleetName, base: baseName });
    body = i18n.t('tactical.telegrams.airstrikeBaseBody', {
      fleet: fleetName,
      models: modelSummary,
      base: baseName,
      dmg: airDmg,
      enemyAirLost: defFightersLost + defBombersLost,
      garrison: garrisonRes.actualDmg,
      planesLost,
    });
    label = i18n.t('tactical.effects.airstrikeLabel', { dmg: airDmg });
  } else if (targetKind === 'FLEET' && targetFleet) {
    const defShips = targetFleet.shipIds
      .map((id) => ships[id])
      .filter((s) => s && s.status === 'ACTIVE' && s.hp > 0);
    if (defShips.length === 0) return null;

    const defFacState = state.factions[targetFleet.faction];
    const defTech = getFactionTechBonuses(defFacState?.completedTechIds ?? []);
    let defFighters = 0;
    let defAa = 0;
    for (const ds of defShips) {
      defFighters += ds.airWing.fighters;
      defAa += ds.aa;
    }
    enemyFighters = defFighters;
    defAa = defAa * (1 + defTech.aa / 100);

    const capReduction = Math.min(
      0.58,
      (defFighters / Math.max(20, escortFighters + totalDiveBombers + totalTorpBombers)) * 0.52
    );
    const aaReduction = Math.min(0.42, defAa / 1150);
    const effectivePower = rawAttack * (1 - capReduction) * (1 - aaReduction);

    // Attacker plane losses
    const lossRatio = Math.min(0.4, 0.07 + capReduction * 0.32 + aaReduction * 0.24);
    const planesLost = deductSortieLosses(lossRatio);
    planesLostTotal = planesLost;

    // Defender CAP fighter losses
    if (defFighters > 0 && escortFighters > 0) {
      const capLossRatio = Math.min(0.35, 0.1 + (escortFighters / Math.max(15, defFighters)) * 0.12);
      for (const ds of defShips) {
        if (ds.airWing.fighters > 0) {
          const fLoss = Math.round(ds.airWing.fighters * capLossRatio);
          enemyPlanesLostTotal += fLoss;
          const updatedDs = applyRoleLossesToShip(ds, fLoss, 0, 0, defFacState?.customAircraftModels);
          ds.airWing = updatedDs.airWing;
        }
      }
    }

    // Apply bomb & torpedo hits to enemy ships
    const salvoCount = Math.min(defShips.length, Math.max(1, Math.ceil((totalDiveBombers + totalTorpBombers) / 16)));
    const powerPerSalvo = effectivePower / salvoCount;
    let totalDmg = 0;
    const sunkNames: string[] = [];

    for (let i = 0; i < salvoCount; i++) {
      const alive = defShips.filter((s) => s.hp > 0 && s.status === 'ACTIVE');
      if (alive.length === 0) break;
      const target = alive[Math.floor(rng() * alive.length)];
      // Torpedoes penetrate armor better than bombs
      const armorDivisor = 180 + torpedoRatio * 80;
      const mitigation = 1 - Math.min(0.48, target.armor / armorDivisor);
      const dmg = Math.max(12, Math.round(powerPerSalvo * mitigation * (0.78 + rng() * 0.44)));
      target.hp = Math.max(0, target.hp - dmg);
      totalDmg += dmg;
      if (target.hp <= 0) {
        target.status = 'SUNK';
        target.fleetId = null;
        sunkNames.push(getShipName(target));
        sunkShipNames.push(getShipName(target));
      }
    }
    totalDamageDealt = totalDmg;

    fleets[targetFleet.id].shipIds = fleets[targetFleet.id].shipIds.filter(
      (sid) => ships[sid] && ships[sid].status !== 'SUNK'
    );

    const defFleetName = getFleetName(targetFleet);
    targetLabelName = defFleetName;
    const sunkNote =
      sunkNames.length > 0
        ? i18n.t('tactical.telegrams.sunkNote', { ships: sunkNames.join('、') })
        : '';
    title = i18n.t('tactical.telegrams.airstrikeFleetTitle', { fleet: fleetName, target: defFleetName });
    body = i18n.t('tactical.telegrams.airstrikeFleetBody', {
      fleet: fleetName,
      models: modelSummary,
      target: defFleetName,
      dmg: totalDmg,
      sunkNote,
      planesLost,
    });
    label = i18n.t('tactical.effects.airstrikeLabel', { dmg: totalDmg });
  }

  const telegram: TelegramMessage = {
    id: `tg_airstrike_${state.dayCount}_${Date.now()}`,
    day: state.dayCount,
    dateStr,
    title,
    body,
    category: 'BATTLE',
    read: false,
  };

  const airstrikeBattle: BattleState = {
    id: `airstrike_${state.dayCount}_${Date.now()}`,
    battleType: 'AIRSTRIKE',
    locationName: targetLabelName || i18n.t('battle.locationOpenSea'),
    locationX: targetX,
    locationY: targetY,
    baseId: targetBase ? targetBase.id : null,
    attackerFaction: fleet.faction,
    defenderFaction: targetBase ? targetBase.faction : targetFleet!.faction,
    attackerFleetId: fleet.id,
    defenderFleetId: targetFleet ? targetFleet.id : null,
    phase: 'AIR',
    stance: 'CARRIER_STANDOFF',
    isNight: false,
    weather: mapWeatherToBattle(state.weatherGlobal),
    reconWinner: fleet.faction,
    attackerReconScore: 65,
    defenderReconScore: 35,
    attackerShips: buildPostStrikeSnapshots(fleet.shipIds, state.ships, ships),
    defenderShips: targetFleet
      ? buildPostStrikeSnapshots(targetFleet.shipIds, state.ships, ships)
      : [],
    baseDamageDealt: targetKind === 'BASE' ? totalDamageDealt : 0,
    garrisonDamageDealt,
    baseCaptured: false,
    landBattle: null,
    airstrikeVisual: {
      sourceKind: 'CARRIER',
      targetKind,
      sourceName: fleetName,
      targetName: targetLabelName,
      fighters: escortFighters,
      diveBombers: totalDiveBombers,
      torpedoBombers: totalTorpBombers,
      enemyFighters,
      planesLost: planesLostTotal,
      enemyPlanesLost: enemyPlanesLostTotal,
      totalDamage: totalDamageDealt,
      garrisonDamage: garrisonDamageDealt,
      fuelBurned: fuelBurnedTotal,
      ammoBurned: ammoBurnedTotal,
      modelSummary,
      sunkNames: sunkShipNames,
    },
    alreadyApplied: true,
    logs: [
      {
        phase: 'AIR',
        text: title,
        highlight: fleet.faction,
      },
      {
        phase: 'AIR',
        text: body,
        highlight: sunkShipNames.length > 0 ? 'CRITICAL' : 'NEUTRAL',
      },
    ],
    animationSeed: state.dayCount * 173 + Math.round(targetX),
  };

  return {
    nextState: {
      ...state,
      ships,
      fleets,
      bases,
      regiments,
      telegrams: [telegram, ...state.telegrams].slice(0, 60),
    },
    effect: {
      id: Date.now(),
      type: 'AIRSTRIKE',
      fromX: fleet.x,
      fromY: fleet.y,
      toX: targetX,
      toY: targetY,
      label,
      timestamp: Date.now(),
    },
    battle: airstrikeBattle,
  };
}

/**
 * Executes a land-based air corps strike (基地航空隊空襲) from a player base
 * against a hostile base or fleet within the stationed aircraft's combat radius.
 */
export function executeBaseAirstrike(
  state: GameState,
  baseId: string,
  targetKind: 'BASE' | 'FLEET',
  targetId: string,
  mode: AirstrikeMode = 'ALL',
  customSortieStock?: AircraftStock | null
): TacticalStrikeOutcome | null {
  const ready = checkBaseAirstrikeReadiness(state, baseId, mode);
  if (!ready.ok) return null;

  const rawOrigin = state.bases[baseId];
  const facState = state.factions[rawOrigin.faction];
  const techIds = facState?.completedTechIds ?? [];
  const tech = getFactionTechBonuses(techIds);
  const customModels = facState?.customAircraftModels;
  const activeCustomIds = facState?.activeCustomAircraftIds;

  const targetBase = targetKind === 'BASE' ? state.bases[targetId] : null;
  const targetFleet = targetKind === 'FLEET' ? state.fleets[targetId] : null;

  if (targetKind === 'BASE') {
    if (!targetBase || targetBase.id === baseId) return null;
    if (!isHostile(rawOrigin.faction, targetBase.faction, state.scenarioId, state.warPairs)) return null;
  } else {
    if (!targetFleet || targetFleet.shipIds.length === 0) return null;
    if (!isHostile(rawOrigin.faction, targetFleet.faction, state.scenarioId, state.warPairs)) return null;
  }

  const targetX = targetBase ? targetBase.x : targetFleet!.x;
  const targetY = targetBase ? targetBase.y : targetFleet!.y;
  const targetDist = getDistance(rawOrigin.x, rawOrigin.y, targetX, targetY);

  if (!customSortieStock) {
    const airInfo = getBaseAirGroupInfo(
      rawOrigin,
      techIds,
      mode,
      customModels,
      activeCustomIds
    );
    if (!isTargetInRange(rawOrigin.x, rawOrigin.y, targetX, targetY, airInfo.radiusPx)) {
      return null;
    }
  }

  const sortie = composeBaseSortiePackage(rawOrigin, techIds, mode, {
    targetDistPx: targetDist,
    customSortieStock,
    customModels,
    activeCustomIds,
  });

  if (sortie.strikeBombers <= 0 || sortie.radiusPx <= 0 || targetDist > sortie.radiusPx) {
    return null;
  }

  const rng = makeSeededRng(state.dayCount * 1427 + sortie.strikeBombers * 23 + Math.round(rawOrigin.x));
  const ships = cloneShips(state.ships);
  const fleets = cloneFleets(state.fleets);
  const bases: Record<string, Base> = { ...state.bases };
  let regiments = state.regiments;

  let originBase = hydrateBaseAircraftStock(
    {
      ...rawOrigin,
      ...(rawOrigin.aircraftStock ? { aircraftStock: { ...rawOrigin.aircraftStock } } : {}),
    },
    techIds,
    customModels,
    activeCustomIds
  );
  originBase.ammo = Math.max(0, originBase.ammo - BASE_AIRSTRIKE_AMMO_COST);
  originBase.fuel = Math.max(0, originBase.fuel - BASE_AIRSTRIKE_FUEL_COST);
  originBase.lastAirstrikeDay = state.dayCount;

  const escortFighters = sortie.fighters;
  const totalDiveBombers = sortie.diveBombers;
  const totalTorpBombers = sortie.torpedoBombers;

  let strikePower = 0;
  for (const [mid, cnt] of Object.entries(sortie.stock)) {
    if (cnt <= 0) continue;
    const m = findAircraftModel(mid, customModels);
    if (!m) continue;
    if (m.role === 'DIVE_BOMBER') {
      strikePower += cnt * 6.8 * m.attackPower;
    } else if (m.role === 'TORPEDO_BOMBER') {
      strikePower += cnt * 7.6 * m.attackPower;
    }
  }

  const torpedoRatio = totalTorpBombers / Math.max(1, totalDiveBombers + totalTorpBombers);
  const weatherMult =
    state.weatherGlobal === 'TYPHOON' ? 0.65 : state.weatherGlobal === 'MONSOON' ? 0.85 : 1.0;
  const airfieldBonus = 1 + Math.max(0, originBase.airfieldLevel - 1) * 0.04;
  const rawAttack = strikePower * airfieldBonus * (1 + tech.airAttack / 100) * weatherMult;

  const dateStr = formatGameDate(state.startDate, state.dayCount);
  const originName = getBaseName(originBase);
  const bomberModels = sortie.models.filter(
    (m) => m.role === 'DIVE_BOMBER' || m.role === 'TORPEDO_BOMBER'
  );
  const modelSummary = bomberModels
    .map((m) => (i18n.language === 'en' ? m.englishName : m.name))
    .join(' + ');

  const deductBaseSortieLosses = (lossRatio: number): number => {
    let totalLost = 0;
    const stock = { ...(originBase.aircraftStock ?? {}) };
    for (const [mid, sentCnt] of Object.entries(sortie.stock)) {
      if (sentCnt <= 0) continue;
      const m = findAircraftModel(mid, customModels);
      if (!m) continue;
      const roleMult = m.role === 'FIGHTER' ? 0.65 : 1.0;
      const avail = stock[mid] ?? 0;
      const take = Math.min(avail, Math.min(sentCnt, Math.round(sentCnt * lossRatio * roleMult)));
      if (take > 0) {
        stock[mid] = avail - take;
        totalLost += take;
      }
    }
    originBase = syncBaseAircraftCounts({ ...originBase, aircraftStock: stock }, customModels);
    return totalLost;
  };

  let title = '';
  let body = '';
  let label = '';
  let targetLabelName = '';
  let enemyFighters = 0;
  let planesLostTotal = 0;
  let enemyPlanesLostTotal = 0;
  let totalDamageDealt = 0;
  let garrisonDamageDealt = 0;
  let fuelBurnedTotal = 0;
  let ammoBurnedTotal = 0;
  const sunkShipNames: string[] = [];

  if (targetKind === 'BASE' && targetBase) {
    const defFacState = state.factions[targetBase.faction];
    let baseCopy: Base = hydrateBaseAircraftStock(
      {
        ...targetBase,
        ...(targetBase.aircraftStock ? { aircraftStock: { ...targetBase.aircraftStock } } : {}),
      },
      defFacState?.completedTechIds ?? [],
      defFacState?.customAircraftModels,
      defFacState?.activeCustomAircraftIds
    );
    const defFighters = baseCopy.landFighters;
    enemyFighters = defFighters;
    const defAa = baseCopy.fortLevel * 30 + baseCopy.airfieldLevel * 12;

    const capReduction = Math.min(
      0.58,
      (defFighters / Math.max(20, escortFighters + totalDiveBombers + totalTorpBombers)) * 0.5
    );
    const aaReduction = Math.min(0.4, defAa / 1100);
    const effectivePower = rawAttack * (1 - capReduction) * (1 - aaReduction);

    const lossRatio = Math.min(0.38, 0.06 + capReduction * 0.32 + aaReduction * 0.22);
    const planesLost = deductBaseSortieLosses(lossRatio);
    planesLostTotal = planesLost;

    const airDmg = Math.max(15, Math.round(effectivePower * 0.52 * (0.85 + rng() * 0.3)));
    totalDamageDealt = airDmg;
    const defFightersLost = Math.min(
      baseCopy.landFighters,
      Math.round((escortFighters * 0.22 + airDmg * 0.03) * (0.8 + rng() * 0.4))
    );
    const defBombersLost = Math.min(
      baseCopy.landBombers,
      Math.round((airDmg / 28) * (0.7 + rng() * 0.5))
    );
    enemyPlanesLostTotal = defFightersLost + defBombersLost;
    baseCopy = applyLossesToBaseAircraft(
      baseCopy,
      defFightersLost,
      defBombersLost,
      defFacState?.customAircraftModels
    );

    const fuelBurn = Math.min(baseCopy.fuel, Math.round(airDmg * 2.8));
    const ammoBurn = Math.min(baseCopy.ammo, Math.round(airDmg * 2.0));
    fuelBurnedTotal = fuelBurn;
    ammoBurnedTotal = ammoBurn;
    baseCopy.fuel -= fuelBurn;
    baseCopy.ammo -= ammoBurn;

    const garrisonRes = applyBaseGarrisonDamage(
      state,
      baseCopy.id,
      baseCopy.faction,
      Math.round(airDmg * 0.42)
    );
    garrisonDamageDealt = garrisonRes.actualDmg;
    regiments = garrisonRes.regiments;
    bases[baseCopy.id] = baseCopy;

    const targetName = getBaseName(baseCopy);
    targetLabelName = targetName;
    title = i18n.t('tactical.telegrams.baseAirstrikeBaseTitle', {
      origin: originName,
      base: targetName,
    });
    body = i18n.t('tactical.telegrams.baseAirstrikeBaseBody', {
      origin: originName,
      models: modelSummary,
      base: targetName,
      dmg: airDmg,
      enemyAirLost: defFightersLost + defBombersLost,
      garrison: garrisonRes.actualDmg,
      planesLost,
    });
    label = i18n.t('tactical.effects.airstrikeLabel', { dmg: airDmg });
  } else if (targetKind === 'FLEET' && targetFleet) {
    const defShips = targetFleet.shipIds
      .map((id) => ships[id])
      .filter((s) => s && s.status === 'ACTIVE' && s.hp > 0);
    if (defShips.length === 0) return null;

    const defFacState = state.factions[targetFleet.faction];
    const defTech = getFactionTechBonuses(defFacState?.completedTechIds ?? []);
    let defFighters = 0;
    let defAa = 0;
    for (const ds of defShips) {
      defFighters += ds.airWing.fighters;
      defAa += ds.aa;
    }
    enemyFighters = defFighters;
    defAa = defAa * (1 + defTech.aa / 100);

    const capReduction = Math.min(
      0.58,
      (defFighters / Math.max(20, escortFighters + totalDiveBombers + totalTorpBombers)) * 0.52
    );
    const aaReduction = Math.min(0.42, defAa / 1150);
    const effectivePower = rawAttack * (1 - capReduction) * (1 - aaReduction);

    const lossRatio = Math.min(0.4, 0.07 + capReduction * 0.32 + aaReduction * 0.24);
    const planesLost = deductBaseSortieLosses(lossRatio);
    planesLostTotal = planesLost;

    if (defFighters > 0 && escortFighters > 0) {
      const capLossRatio = Math.min(
        0.35,
        0.1 + (escortFighters / Math.max(15, defFighters)) * 0.12
      );
      for (const ds of defShips) {
        if (ds.airWing.fighters > 0) {
          const fLoss = Math.round(ds.airWing.fighters * capLossRatio);
          enemyPlanesLostTotal += fLoss;
          const updatedDs = applyRoleLossesToShip(
            ds,
            fLoss,
            0,
            0,
            defFacState?.customAircraftModels
          );
          ds.airWing = updatedDs.airWing;
        }
      }
    }

    const salvoCount = Math.min(
      defShips.length,
      Math.max(1, Math.ceil((totalDiveBombers + totalTorpBombers) / 16))
    );
    const powerPerSalvo = effectivePower / salvoCount;
    let totalDmg = 0;
    const sunkNames: string[] = [];

    for (let i = 0; i < salvoCount; i++) {
      const alive = defShips.filter((s) => s.hp > 0 && s.status === 'ACTIVE');
      if (alive.length === 0) break;
      const target = alive[Math.floor(rng() * alive.length)];
      const armorDivisor = 180 + torpedoRatio * 80;
      const mitigation = 1 - Math.min(0.48, target.armor / armorDivisor);
      const dmg = Math.max(12, Math.round(powerPerSalvo * mitigation * (0.78 + rng() * 0.44)));
      target.hp = Math.max(0, target.hp - dmg);
      totalDmg += dmg;
      if (target.hp <= 0) {
        target.status = 'SUNK';
        target.fleetId = null;
        sunkNames.push(getShipName(target));
        sunkShipNames.push(getShipName(target));
      }
    }
    totalDamageDealt = totalDmg;

    fleets[targetFleet.id].shipIds = fleets[targetFleet.id].shipIds.filter(
      (sid) => ships[sid] && ships[sid].status !== 'SUNK'
    );

    const defFleetName = getFleetName(targetFleet);
    targetLabelName = defFleetName;
    const sunkNote =
      sunkNames.length > 0
        ? i18n.t('tactical.telegrams.sunkNote', { ships: sunkNames.join('、') })
        : '';
    title = i18n.t('tactical.telegrams.baseAirstrikeFleetTitle', {
      origin: originName,
      target: defFleetName,
    });
    body = i18n.t('tactical.telegrams.baseAirstrikeFleetBody', {
      origin: originName,
      models: modelSummary,
      target: defFleetName,
      dmg: totalDmg,
      sunkNote,
      planesLost,
    });
    label = i18n.t('tactical.effects.airstrikeLabel', { dmg: totalDmg });
  }

  bases[originBase.id] = originBase;

  const telegram: TelegramMessage = {
    id: `tg_base_airstrike_${state.dayCount}_${Date.now()}`,
    day: state.dayCount,
    dateStr,
    title,
    body,
    category: 'BATTLE',
    read: false,
  };

  const baseAirstrikeBattle: BattleState = {
    id: `base_airstrike_${state.dayCount}_${Date.now()}`,
    battleType: 'AIRSTRIKE',
    locationName: targetLabelName || i18n.t('battle.locationOpenSea'),
    locationX: targetX,
    locationY: targetY,
    baseId: targetBase ? targetBase.id : null,
    attackerBaseId: originBase.id,
    attackerFaction: originBase.faction,
    defenderFaction: targetBase ? targetBase.faction : targetFleet!.faction,
    attackerFleetId: null,
    defenderFleetId: targetFleet ? targetFleet.id : null,
    phase: 'AIR',
    stance: 'CARRIER_STANDOFF',
    isNight: false,
    weather: mapWeatherToBattle(state.weatherGlobal),
    reconWinner: originBase.faction,
    attackerReconScore: 65,
    defenderReconScore: 35,
    attackerShips: [],
    defenderShips: targetFleet
      ? buildPostStrikeSnapshots(targetFleet.shipIds, state.ships, ships)
      : [],
    baseDamageDealt: targetKind === 'BASE' ? totalDamageDealt : 0,
    garrisonDamageDealt,
    baseCaptured: false,
    landBattle: null,
    airstrikeVisual: {
      sourceKind: 'BASE',
      targetKind,
      sourceName: originName,
      targetName: targetLabelName,
      fighters: escortFighters,
      diveBombers: totalDiveBombers,
      torpedoBombers: totalTorpBombers,
      enemyFighters,
      planesLost: planesLostTotal,
      enemyPlanesLost: enemyPlanesLostTotal,
      totalDamage: totalDamageDealt,
      garrisonDamage: garrisonDamageDealt,
      fuelBurned: fuelBurnedTotal,
      ammoBurned: ammoBurnedTotal,
      modelSummary,
      sunkNames: sunkShipNames,
    },
    alreadyApplied: true,
    logs: [
      {
        phase: 'AIR',
        text: title,
        highlight: originBase.faction,
      },
      {
        phase: 'AIR',
        text: body,
        highlight: sunkShipNames.length > 0 ? 'CRITICAL' : 'NEUTRAL',
      },
    ],
    animationSeed: state.dayCount * 193 + Math.round(targetX),
  };

  return {
    nextState: {
      ...state,
      ships,
      fleets,
      bases,
      regiments,
      telegrams: [telegram, ...state.telegrams].slice(0, 60),
    },
    effect: {
      id: Date.now(),
      type: 'BASE_AIRSTRIKE',
      fromX: originBase.x,
      fromY: originBase.y,
      toX: targetX,
      toY: targetY,
      label,
      timestamp: Date.now(),
    },
    battle: baseAirstrikeBattle,
  };
}

function computeDefenderRadarLevel(completedTechIds: string[]): number {
  const base = completedTechIds.includes('radar_3')
    ? 3
    : completedTechIds.includes('radar_2')
    ? 2
    : completedTechIds.includes('radar_1')
    ? 1
    : 0;
  const cicBonus = base >= 1 && completedTechIds.includes('comms_2') ? 1 : 0;
  return Math.min(3, base + cicBonus);
}

/**
 * Initiates an interactive Teitoku II style Tactical Airstrike Battle (like Shore Bombardment)
 * for a Carrier Fleet airstrike against a hostile Base or Fleet, allowing Auto or Manual
 * aircraft allocation across Army / Ships / Warehouses / Airfield / AA Batteries.
 */
export function initiateDirectAirstrikeBattle(
  state: GameState,
  fleetId: string,
  targetKind: 'BASE' | 'FLEET',
  targetId: string,
  mode: AirstrikeMode = 'ALL',
  customSortieStock?: AircraftStock | null
): GameState | null {
  const ready = checkAirstrikeReadiness(state, fleetId, mode);
  if (!ready.ok) return null;

  const fleet = state.fleets[fleetId];
  const facState = state.factions[fleet.faction];
  const techIds = facState?.completedTechIds ?? [];
  const tech = getFactionTechBonuses(techIds);
  const customModels = facState?.customAircraftModels;
  const activeCustomIds = facState?.activeCustomAircraftIds;

  const targetBase = targetKind === 'BASE' ? state.bases[targetId] : null;
  const targetFleet = targetKind === 'FLEET' ? state.fleets[targetId] : null;

  if (targetKind === 'BASE') {
    if (!targetBase || !isHostile(fleet.faction, targetBase.faction, state.scenarioId, state.warPairs)) return null;
  } else {
    if (!targetFleet || targetFleet.shipIds.length === 0) return null;
    if (!isHostile(fleet.faction, targetFleet.faction, state.scenarioId, state.warPairs)) return null;
  }

  const targetX = targetBase ? targetBase.x : targetFleet!.x;
  const targetY = targetBase ? targetBase.y : targetFleet!.y;
  const targetDist = getDistance(fleet.x, fleet.y, targetX, targetY);

  if (!customSortieStock) {
    const airInfo = getFleetAirGroupInfo(
      fleet,
      state.ships,
      techIds,
      mode,
      customModels,
      activeCustomIds
    );
    if (!isTargetInRange(fleet.x, fleet.y, targetX, targetY, airInfo.radiusPx)) {
      return null;
    }
  }

  const sortie = composeSortiePackage(fleet, state.ships, techIds, mode, {
    targetDistPx: targetDist,
    customSortieStock,
    customModels,
    activeCustomIds,
  });

  if (sortie.strikeBombers <= 0 || sortie.radiusPx <= 0 || targetDist > sortie.radiusPx) {
    return null;
  }

  // Compute weighted attack power per bomber
  let strikePower = 0;
  for (const [mid, cnt] of Object.entries(sortie.stock)) {
    if (cnt <= 0) continue;
    const m = findAircraftModel(mid, customModels);
    if (!m) continue;
    if (m.role === 'DIVE_BOMBER') strikePower += cnt * 6.8 * m.attackPower;
    else if (m.role === 'TORPEDO_BOMBER') strikePower += cnt * 7.6 * m.attackPower;
  }

  const totalBombers = sortie.diveBombers + sortie.torpedoBombers;
  const attackPowerPerBomber = strikePower / Math.max(1, totalBombers);
  const torpedoRatio = sortie.torpedoBombers / Math.max(1, totalBombers);
  const weatherMult =
    state.weatherGlobal === 'TYPHOON' ? 0.65 : state.weatherGlobal === 'MONSOON' ? 0.85 : 1.0;
  const atkAdmiral = fleet.admiralId ? state.admirals[fleet.admiralId] : null;
  const admMult = atkAdmiral ? 0.88 + atkAdmiral.air / 200 : 1.0;

  const bomberModels = sortie.models.filter(
    (m) => m.role === 'DIVE_BOMBER' || m.role === 'TORPEDO_BOMBER'
  );
  const modelSummary = bomberModels
    .map((m) => (i18n.language === 'en' ? m.englishName : m.name))
    .join(' + ');

  // Collect docked enemy fleets if attacking a base
  const dockedFleets =
    targetKind === 'BASE' && targetBase
      ? Object.values(state.fleets).filter(
          (f) =>
            f.baseId === targetBase.id &&
            f.shipIds.length > 0 &&
            isHostile(fleet.faction, f.faction, state.scenarioId, state.warPairs)
        )
      : [];
  const defenderShipIds =
    targetKind === 'FLEET' && targetFleet
      ? targetFleet.shipIds
      : dockedFleets.flatMap((f) => f.shipIds);

  const fleetName = getFleetName(fleet);
  const targetLabelName = targetBase ? getBaseName(targetBase) : getFleetName(targetFleet!);
  const enemyFighters =
    targetKind === 'BASE' && targetBase
      ? targetBase.landFighters +
        defenderShipIds.reduce((s, sid) => s + (state.ships[sid]?.airWing.fighters ?? 0), 0)
      : defenderShipIds.reduce((s, sid) => s + (state.ships[sid]?.airWing.fighters ?? 0), 0);

  const battle: BattleState = {
    id: `airstrike_${state.dayCount}_${Date.now()}`,
    battleType: 'AIRSTRIKE',
    locationName: targetLabelName || i18n.t('battle.locationOpenSea'),
    locationX: targetX,
    locationY: targetY,
    baseId: targetBase ? targetBase.id : null,
    attackerBaseId: null,
    attackerFaction: fleet.faction,
    defenderFaction: targetBase ? targetBase.faction : targetFleet!.faction,
    attackerFleetId: fleet.id,
    defenderFleetId: targetFleet ? targetFleet.id : null,
    phase: 'AIR',
    stance: 'CARRIER_STANDOFF',
    isNight: false,
    weather: mapWeatherToBattle(state.weatherGlobal),
    reconWinner: fleet.faction,
    attackerReconScore: 65,
    defenderReconScore: 35,
    attackerShips: buildPostStrikeSnapshots(fleet.shipIds, state.ships, state.ships),
    defenderShips: buildPostStrikeSnapshots(defenderShipIds, state.ships, state.ships),
    baseDamageDealt: 0,
    garrisonDamageDealt: 0,
    baseCaptured: false,
    landBattle: null,
    airstrikeConfig: {
      sourceKind: 'CARRIER',
      targetKind,
      sourceName: fleetName,
      targetName: targetLabelName,
      originX: fleet.x,
      originY: fleet.y,
      sortieStock: { ...sortie.stock },
      fighters: sortie.fighters,
      diveBombers: sortie.diveBombers,
      torpedoBombers: sortie.torpedoBombers,
      attackPowerPerBomber,
      torpedoRatio,
      weatherMult,
      admiralMult: admMult,
      techAirAttack: tech.airAttack,
      defenderRadarLevel: computeDefenderRadarLevel(
        state.factions[targetBase ? targetBase.faction : targetFleet!.faction]?.completedTechIds ?? []
      ),
      modelSummary,
      dockedFleetIds: dockedFleets.map((f) => f.id),
    },
    airstrikeVisual: {
      sourceKind: 'CARRIER',
      targetKind,
      sourceName: fleetName,
      targetName: targetLabelName,
      fighters: sortie.fighters,
      diveBombers: sortie.diveBombers,
      torpedoBombers: sortie.torpedoBombers,
      enemyFighters,
      planesLost: 0,
      enemyPlanesLost: 0,
      totalDamage: 0,
      garrisonDamage: 0,
      fuelBurned: 0,
      ammoBurned: 0,
      modelSummary,
      sunkNames: [],
    },
    alreadyApplied: false,
    logs: [
      {
        phase: 'AIR',
        text: i18n.t('battle.logs.airstrikeTacticalStart', {
          source: fleetName,
          target: targetLabelName,
          bombers: totalBombers,
          fighters: sortie.fighters,
        }),
        highlight: fleet.faction,
      },
    ],
    animationSeed: state.dayCount * 173 + Math.round(targetX),
  };

  const fleets = cloneFleets(state.fleets);
  fleets[fleetId].lastAirstrikeDay = state.dayCount;

  return {
    ...state,
    speed: 0,
    fleets,
    activeBattle: battle,
  };
}

/**
 * Initiates an interactive Teitoku II style Tactical Airstrike Battle for a Base Air Corps
 * strike against a hostile Base or Fleet.
 */
export function initiateBaseAirstrikeBattle(
  state: GameState,
  baseId: string,
  targetKind: 'BASE' | 'FLEET',
  targetId: string,
  mode: AirstrikeMode = 'ALL',
  customSortieStock?: AircraftStock | null
): GameState | null {
  const ready = checkBaseAirstrikeReadiness(state, baseId, mode);
  if (!ready.ok) return null;

  const rawOrigin = state.bases[baseId];
  const facState = state.factions[rawOrigin.faction];
  const techIds = facState?.completedTechIds ?? [];
  const tech = getFactionTechBonuses(techIds);
  const customModels = facState?.customAircraftModels;
  const activeCustomIds = facState?.activeCustomAircraftIds;

  const targetBase = targetKind === 'BASE' ? state.bases[targetId] : null;
  const targetFleet = targetKind === 'FLEET' ? state.fleets[targetId] : null;

  if (targetKind === 'BASE') {
    if (!targetBase || targetBase.id === baseId) return null;
    if (!isHostile(rawOrigin.faction, targetBase.faction, state.scenarioId, state.warPairs)) return null;
  } else {
    if (!targetFleet || targetFleet.shipIds.length === 0) return null;
    if (!isHostile(rawOrigin.faction, targetFleet.faction, state.scenarioId, state.warPairs)) return null;
  }

  const targetX = targetBase ? targetBase.x : targetFleet!.x;
  const targetY = targetBase ? targetBase.y : targetFleet!.y;
  const targetDist = getDistance(rawOrigin.x, rawOrigin.y, targetX, targetY);

  if (!customSortieStock) {
    const airInfo = getBaseAirGroupInfo(
      rawOrigin,
      techIds,
      mode,
      customModels,
      activeCustomIds
    );
    if (!isTargetInRange(rawOrigin.x, rawOrigin.y, targetX, targetY, airInfo.radiusPx)) {
      return null;
    }
  }

  const sortie = composeBaseSortiePackage(rawOrigin, techIds, mode, {
    targetDistPx: targetDist,
    customSortieStock,
    customModels,
    activeCustomIds,
  });

  if (sortie.strikeBombers <= 0 || sortie.radiusPx <= 0 || targetDist > sortie.radiusPx) {
    return null;
  }

  let strikePower = 0;
  for (const [mid, cnt] of Object.entries(sortie.stock)) {
    if (cnt <= 0) continue;
    const m = findAircraftModel(mid, customModels);
    if (!m) continue;
    if (m.role === 'DIVE_BOMBER') strikePower += cnt * 6.8 * m.attackPower;
    else if (m.role === 'TORPEDO_BOMBER') strikePower += cnt * 7.6 * m.attackPower;
  }

  const totalBombers = sortie.diveBombers + sortie.torpedoBombers;
  const attackPowerPerBomber = strikePower / Math.max(1, totalBombers);
  const torpedoRatio = sortie.torpedoBombers / Math.max(1, totalBombers);
  const weatherMult =
    state.weatherGlobal === 'TYPHOON' ? 0.65 : state.weatherGlobal === 'MONSOON' ? 0.85 : 1.0;
  const airfieldBonus = 1 + Math.max(0, rawOrigin.airfieldLevel - 1) * 0.04;

  const bomberModels = sortie.models.filter(
    (m) => m.role === 'DIVE_BOMBER' || m.role === 'TORPEDO_BOMBER'
  );
  const modelSummary = bomberModels
    .map((m) => (i18n.language === 'en' ? m.englishName : m.name))
    .join(' + ');

  const dockedFleets =
    targetKind === 'BASE' && targetBase
      ? Object.values(state.fleets).filter(
          (f) =>
            f.baseId === targetBase.id &&
            f.shipIds.length > 0 &&
            isHostile(rawOrigin.faction, f.faction, state.scenarioId, state.warPairs)
        )
      : [];
  const defenderShipIds =
    targetKind === 'FLEET' && targetFleet
      ? targetFleet.shipIds
      : dockedFleets.flatMap((f) => f.shipIds);

  const originName = getBaseName(rawOrigin);
  const targetLabelName = targetBase ? getBaseName(targetBase) : getFleetName(targetFleet!);
  const enemyFighters =
    targetKind === 'BASE' && targetBase
      ? targetBase.landFighters +
        defenderShipIds.reduce((s, sid) => s + (state.ships[sid]?.airWing.fighters ?? 0), 0)
      : defenderShipIds.reduce((s, sid) => s + (state.ships[sid]?.airWing.fighters ?? 0), 0);

  const battle: BattleState = {
    id: `base_airstrike_${state.dayCount}_${Date.now()}`,
    battleType: 'AIRSTRIKE',
    locationName: targetLabelName || i18n.t('battle.locationOpenSea'),
    locationX: targetX,
    locationY: targetY,
    baseId: targetBase ? targetBase.id : null,
    attackerBaseId: rawOrigin.id,
    attackerFaction: rawOrigin.faction,
    defenderFaction: targetBase ? targetBase.faction : targetFleet!.faction,
    attackerFleetId: null,
    defenderFleetId: targetFleet ? targetFleet.id : null,
    phase: 'AIR',
    stance: 'CARRIER_STANDOFF',
    isNight: false,
    weather: mapWeatherToBattle(state.weatherGlobal),
    reconWinner: rawOrigin.faction,
    attackerReconScore: 65,
    defenderReconScore: 35,
    attackerShips: [],
    defenderShips: buildPostStrikeSnapshots(defenderShipIds, state.ships, state.ships),
    baseDamageDealt: 0,
    garrisonDamageDealt: 0,
    baseCaptured: false,
    landBattle: null,
    airstrikeConfig: {
      sourceKind: 'BASE',
      targetKind,
      sourceName: originName,
      targetName: targetLabelName,
      originX: rawOrigin.x,
      originY: rawOrigin.y,
      sortieStock: { ...sortie.stock },
      fighters: sortie.fighters,
      diveBombers: sortie.diveBombers,
      torpedoBombers: sortie.torpedoBombers,
      attackPowerPerBomber,
      torpedoRatio,
      weatherMult,
      admiralMult: airfieldBonus,
      techAirAttack: tech.airAttack,
      defenderRadarLevel: computeDefenderRadarLevel(
        state.factions[targetBase ? targetBase.faction : targetFleet!.faction]?.completedTechIds ?? []
      ),
      modelSummary,
      dockedFleetIds: dockedFleets.map((f) => f.id),
    },
    airstrikeVisual: {
      sourceKind: 'BASE',
      targetKind,
      sourceName: originName,
      targetName: targetLabelName,
      fighters: sortie.fighters,
      diveBombers: sortie.diveBombers,
      torpedoBombers: sortie.torpedoBombers,
      enemyFighters,
      planesLost: 0,
      enemyPlanesLost: 0,
      totalDamage: 0,
      garrisonDamage: 0,
      fuelBurned: 0,
      ammoBurned: 0,
      modelSummary,
      sunkNames: [],
    },
    alreadyApplied: false,
    logs: [
      {
        phase: 'AIR',
        text: i18n.t('battle.logs.airstrikeTacticalStart', {
          source: originName,
          target: targetLabelName,
          bombers: totalBombers,
          fighters: sortie.fighters,
        }),
        highlight: rawOrigin.faction,
      },
    ],
    animationSeed: state.dayCount * 193 + Math.round(targetX),
  };

  const bases = { ...state.bases };
  bases[rawOrigin.id] = {
    ...rawOrigin,
    ammo: Math.max(0, rawOrigin.ammo - BASE_AIRSTRIKE_AMMO_COST),
    fuel: Math.max(0, rawOrigin.fuel - BASE_AIRSTRIKE_FUEL_COST),
    lastAirstrikeDay: state.dayCount,
  };

  return {
    ...state,
    speed: 0,
    bases,
    activeBattle: battle,
  };
}
