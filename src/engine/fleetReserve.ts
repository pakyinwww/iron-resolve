import {
  getAircraftStockTotal,
  hydrateBaseAircraftStock,
  normalizeAircraftStock,
  syncBaseAircraftCounts,
} from '../data/aircraft';
import { syncFactionResourceTotals } from './economy';
import { getFleetCargoCapacity, getFleetLstCapacity } from './simulation';
import { getFleetTransportAircraftCapacity } from '../data/aircraft';
import { ALL_CARGO_RESOURCES, getTotalCargoAmount } from './standingOrders';
import { Base, CargoResourceKey, Fleet, GameState, Ship } from '../types/game';

/**
 * Adds a cargo resource amount directly to a cloned base, allowing temporary overflow
 * so supplies unloaded from disbanded/reserve fleets are never silently lost.
 */
function depositCargoToBase(base: Base, key: CargoResourceKey, amount: number): void {
  if (amount <= 0) return;
  if (key === 'fuel') {
    base.fuel = Math.round(base.fuel + amount);
  } else if (key === 'ammo') {
    base.ammo = Math.round(base.ammo + amount);
  } else if (key === 'food') {
    base.food = Math.round((base.food ?? 0) + amount);
  } else {
    if (!base.stockpile) {
      base.stockpile = { steel: 0, oil: 0, aluminum: 0 };
    }
    base.stockpile = {
      ...base.stockpile,
      [key]: Math.round((base.stockpile[key] ?? 0) + amount),
    };
  }
}

interface UnloadResult {
  nextFleet: Fleet;
  nextBase: Base;
  nextDivisions: GameState['divisions'];
  nextRegiments: GameState['regiments'];
  changedBase: boolean;
  changedDivisions: boolean;
}

/**
 * Unloads fleet-level assets (cargo supplies, crated transport aircraft, embarked divisions)
 * to `base`. Ship-level assets (`ship.airWing`, `ship.fuel`, `ship.ammo`) stay on the ships.
 *
 * - mode `'ALL'`: unloads everything from the fleet (used when disbanding a fleet to reserve).
 * - mode `'EXCESS'`: unloads only whatever exceeds the fleet's remaining capacity after a ship leaves.
 */
function unloadFleetAssetsToBase(
  state: GameState,
  fleet: Fleet,
  rawBase: Base,
  nextShips: Record<string, Ship>,
  mode: 'ALL' | 'EXCESS'
): UnloadResult {
  const fState = state.factions[fleet.faction];
  let nextBase: Base = {
    ...rawBase,
    ...(rawBase.stockpile ? { stockpile: { ...rawBase.stockpile } } : {}),
    ...(rawBase.aircraftStock ? { aircraftStock: { ...rawBase.aircraftStock } } : {}),
  };
  const nextFleet: Fleet = {
    ...fleet,
    ...(fleet.cargo ? { cargo: { ...fleet.cargo } } : {}),
    ...(fleet.cargoAircraft ? { cargoAircraft: { ...fleet.cargoAircraft } } : {}),
    ...(fleet.embarkedDivisionIds ? { embarkedDivisionIds: [...fleet.embarkedDivisionIds] } : {}),
  };

  let changedBase = false;
  let changedDivisions = false;
  let nextDivisions = state.divisions;
  let nextRegiments = state.regiments;

  // 1. Cargo supplies (cargoFuel, cargoAmmo, cargo map)
  const cargoMap: Partial<Record<CargoResourceKey, number>> = { ...(nextFleet.cargo ?? {}) };
  const totalCargo =
    (nextFleet.cargoFuel ?? 0) + (nextFleet.cargoAmmo ?? 0) + getTotalCargoAmount(cargoMap);

  if (totalCargo > 0) {
    const allowedCargo = mode === 'ALL' ? 0 : getFleetCargoCapacity(nextFleet, nextShips);
    let excess = Math.max(0, totalCargo - allowedCargo);

    if (excess > 0) {
      changedBase = true;

      if (nextFleet.cargoFuel > 0 && excess > 0) {
        const take = Math.min(nextFleet.cargoFuel, excess);
        depositCargoToBase(nextBase, 'fuel', take);
        nextFleet.cargoFuel -= take;
        excess -= take;
      }

      if (nextFleet.cargoAmmo > 0 && excess > 0) {
        const take = Math.min(nextFleet.cargoAmmo, excess);
        depositCargoToBase(nextBase, 'ammo', take);
        nextFleet.cargoAmmo -= take;
        excess -= take;
      }

      for (const key of ALL_CARGO_RESOURCES) {
        if (excess <= 0) break;
        const amt = cargoMap[key] ?? 0;
        if (amt <= 0) continue;
        const take = Math.min(amt, excess);
        depositCargoToBase(nextBase, key, take);
        const rem = amt - take;
        if (rem > 0) {
          cargoMap[key] = rem;
        } else {
          delete cargoMap[key];
        }
        excess -= take;
      }

      nextFleet.cargo = getTotalCargoAmount(cargoMap) > 0 ? cargoMap : undefined;
    }
  } else if (mode === 'ALL') {
    nextFleet.cargoFuel = 0;
    nextFleet.cargoAmmo = 0;
    nextFleet.cargo = undefined;
  }

  // 2. Crated transport aircraft (fleet.cargoAircraft)
  const cargoAircraft = normalizeAircraftStock(nextFleet.cargoAircraft);
  const totalTransportPlanes = getAircraftStockTotal(cargoAircraft);
  if (totalTransportPlanes > 0) {
    const allowedPlanes =
      mode === 'ALL' ? 0 : getFleetTransportAircraftCapacity(nextFleet, nextShips);
    let excessPlanes = Math.max(0, totalTransportPlanes - allowedPlanes);

    if (excessPlanes > 0) {
      changedBase = true;
      nextBase = hydrateBaseAircraftStock(
        nextBase,
        fState?.completedTechIds ?? [],
        fState?.customAircraftModels,
        fState?.activeCustomAircraftIds
      );
      const baseStock = { ...(nextBase.aircraftStock ?? {}) };

      for (const [modelId, count] of Object.entries(cargoAircraft)) {
        if (excessPlanes <= 0) break;
        if (count <= 0) continue;
        const take = Math.min(count, excessPlanes);
        baseStock[modelId] = (baseStock[modelId] ?? 0) + take;
        cargoAircraft[modelId] = count - take;
        excessPlanes -= take;
      }

      nextBase = syncBaseAircraftCounts(
        { ...nextBase, aircraftStock: baseStock },
        fState?.customAircraftModels
      );
      const normalized = normalizeAircraftStock(cargoAircraft);
      nextFleet.cargoAircraft =
        getAircraftStockTotal(normalized) > 0 ? normalized : undefined;
    }
  } else if (mode === 'ALL') {
    nextFleet.cargoAircraft = undefined;
  }

  // 3. Embarked army divisions
  const embarked = nextFleet.embarkedDivisionIds ?? [];
  if (embarked.length > 0) {
    const allowedDivs = mode === 'ALL' ? 0 : getFleetLstCapacity(nextFleet, nextShips);
    if (embarked.length > allowedDivs) {
      const keepIds = embarked.slice(0, allowedDivs);
      const unloadIds = embarked.slice(allowedDivs);
      nextFleet.embarkedDivisionIds = keepIds;
      changedDivisions = true;
      nextDivisions = { ...state.divisions };
      nextRegiments = { ...state.regiments };

      for (const divId of unloadIds) {
        const div = nextDivisions[divId];
        if (!div) continue;
        nextDivisions[divId] = {
          ...div,
          baseId: nextBase.id,
          embarkedFleetId: null,
          mission: 'IDLE',
          route: [],
          activeLineId: null,
          standingOrderLeg: null,
        };
        for (const rid of div.regimentIds) {
          if (nextRegiments[rid]) {
            nextRegiments[rid] = { ...nextRegiments[rid], baseId: nextBase.id };
          }
        }
      }
    }
  }

  return {
    nextFleet,
    nextBase,
    nextDivisions,
    nextRegiments,
    changedBase,
    changedDivisions,
  };
}

/**
 * Disbands a docked friendly fleet:
 * - Unloads all fleet-level cargo supplies, crated transport aircraft, and embarked divisions to the base.
 * - Moves all ships in the fleet into base reserve (`fleetId: null`, `baseId: base.id`) while preserving
 *   each ship's own `airWing`, `fuel`, and `ammo`.
 * - Releases the assigned admiral back to the faction pool.
 * - Deletes the fleet completely.
 */
export function disbandFleetToReserve(
  state: GameState,
  fleetId: string
): Partial<GameState> | null {
  const fleet = state.fleets[fleetId];
  if (!fleet || fleet.faction !== state.playerFaction) return null;
  if (!fleet.baseId) return null;

  const base = state.bases[fleet.baseId];
  if (!base || base.faction !== state.playerFaction) return null;

  const nextShips = { ...state.ships };
  for (const sid of fleet.shipIds) {
    const ship = nextShips[sid];
    if (!ship) continue;
    nextShips[sid] = {
      ...ship,
      fleetId: null,
      baseId: base.id,
    };
  }

  const unloaded = unloadFleetAssetsToBase(state, fleet, base, nextShips, 'ALL');

  const nextFleets = { ...state.fleets };
  delete nextFleets[fleetId];

  let nextAdmirals = state.admirals;
  if (fleet.admiralId && state.admirals[fleet.admiralId]) {
    nextAdmirals = {
      ...state.admirals,
      [fleet.admiralId]: {
        ...state.admirals[fleet.admiralId],
        assignedFleetId: null,
      },
    };
  }

  const nextBases = unloaded.changedBase
    ? { ...state.bases, [base.id]: unloaded.nextBase }
    : state.bases;

  const nextFactions = unloaded.changedBase
    ? syncFactionResourceTotals(state.factions, nextBases)
    : state.factions;

  const patch: Partial<GameState> = {
    fleets: nextFleets,
    ships: nextShips,
    admirals: nextAdmirals,
    bases: nextBases,
    factions: nextFactions,
    ...(unloaded.changedDivisions
      ? { divisions: unloaded.nextDivisions, regiments: unloaded.nextRegiments }
      : {}),
  };

  if (state.selectedFleetId === fleetId) {
    patch.selectedFleetId = null;
    patch.selectedBaseId = base.id;
    patch.activePanel = 'BASE';
  }

  return patch;
}

/**
 * Transfers a single active friendly ship between a docked fleet and base reserve (`targetFleetId = null`),
 * or between two friendly fleets docked at the same base.
 * If removing a ship reduces the source fleet's capacity below its current fleet-level cargo / transport
 * aircraft / embarked divisions, the excess is automatically unloaded to the docked base.
 * Ship-level `airWing`, `fuel`, and `ammo` remain with the ship.
 */
export function transferShipToFleetState(
  state: GameState,
  shipId: string,
  targetFleetId: string | null
): Partial<GameState> | null {
  const ship = state.ships[shipId];
  if (!ship || ship.status !== 'ACTIVE' || ship.faction !== state.playerFaction) return null;
  if (ship.fleetId === targetFleetId) return null;

  const sourceFleet = ship.fleetId ? state.fleets[ship.fleetId] : null;
  const targetFleet = targetFleetId ? state.fleets[targetFleetId] : null;

  if (targetFleetId && (!targetFleet || targetFleet.faction !== state.playerFaction)) return null;

  // Source fleet must be docked at a friendly base to remove a ship
  if (sourceFleet) {
    if (sourceFleet.faction !== state.playerFaction || !sourceFleet.baseId) return null;
    const srcBase = state.bases[sourceFleet.baseId];
    if (!srcBase || srcBase.faction !== state.playerFaction) return null;
  }

  const currentBaseId = sourceFleet ? sourceFleet.baseId : ship.baseId;
  if (!currentBaseId) return null;
  const currentBase = state.bases[currentBaseId];
  if (!currentBase || currentBase.faction !== state.playerFaction) return null;

  // Target fleet must be docked at the same base
  if (targetFleet) {
    if (!targetFleet.baseId || targetFleet.baseId !== currentBaseId) return null;
  }

  const nextFleets = { ...state.fleets };
  const nextShips = {
    ...state.ships,
    [shipId]: {
      ...ship,
      fleetId: targetFleetId,
      baseId: currentBaseId,
    },
  };

  let nextBases = state.bases;
  let nextFactions = state.factions;
  let nextDivisions = state.divisions;
  let nextRegiments = state.regiments;
  let changedDivisions = false;

  if (sourceFleet) {
    const shrunkFleet: Fleet = {
      ...sourceFleet,
      shipIds: sourceFleet.shipIds.filter((id) => id !== shipId),
    };
    const srcBase = state.bases[sourceFleet.baseId!];
    const unloaded = unloadFleetAssetsToBase(state, shrunkFleet, srcBase, nextShips, 'EXCESS');
    nextFleets[sourceFleet.id] = unloaded.nextFleet;
    if (unloaded.changedBase) {
      nextBases = { ...state.bases, [srcBase.id]: unloaded.nextBase };
      nextFactions = syncFactionResourceTotals(state.factions, nextBases);
    }
    if (unloaded.changedDivisions) {
      nextDivisions = unloaded.nextDivisions;
      nextRegiments = unloaded.nextRegiments;
      changedDivisions = true;
    }
  }

  if (targetFleet) {
    nextFleets[targetFleet.id] = {
      ...nextFleets[targetFleet.id],
      shipIds: [...nextFleets[targetFleet.id].shipIds, shipId],
    };
  }

  return {
    fleets: nextFleets,
    ships: nextShips,
    bases: nextBases,
    factions: nextFactions,
    ...(changedDivisions ? { divisions: nextDivisions, regiments: nextRegiments } : {}),
  };
}
