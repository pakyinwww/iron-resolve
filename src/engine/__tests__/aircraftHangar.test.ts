import { describe, expect, it } from 'vitest';
import {
  AIRCRAFT_MODELS,
  composeBaseSortiePackage,
  composeSortiePackage,
  findAircraftModel,
  getAircraftStockTotal,
  getAircraftUnitCost,
  getBaseAirGroupInfo,
  getBaseAirstrikeEligibleAircraft,
  getBaseMaxAircraft,
  getFleetTransportAircraftCapacity,
  hydrateBaseAircraftStock,
  hydrateShipAirWingStock,
  isCarrierCapableRole,
  refillCarrierFromBaseHangar,
} from '../../data/aircraft';
import { createInitialGameState } from '../../data/scenarios';
import { createShipFromBlueprint } from '../../data/ships';
import { previewAircraftDesign } from '../designer';
import { ALL_FACTIONS, AircraftRole } from '../../types/game';
import { advanceOneDay } from '../simulation';
import { executeDirectAirstrike } from '../tacticalStrike';
import { useGameStore } from '../../store/gameStore';

describe('Unified Aircraft Hangar, Ferry, AO Transport & Sortie Composition', () => {
  it('hydrates scenario bases and carriers with per-model aircraft stock', () => {
    const state = createInitialGameState('tora_1941', 'IJN');
    const kure = state.bases['kure'];
    expect(kure.aircraftStock).toBeDefined();
    expect(getAircraftStockTotal(kure.aircraftStock)).toBe(
      kure.landFighters + kure.landBombers + (kure.landTransports ?? 0)
    );

    const carriers = Object.values(state.ships).filter((s) => s.airWing.maxCapacity > 0);
    expect(carriers.length).toBeGreaterThan(0);
    for (const cv of carriers) {
      expect(cv.airWing.stock).toBeDefined();
      const total = getAircraftStockTotal(cv.airWing.stock);
      expect(total).toBe(
        cv.airWing.fighters + cv.airWing.diveBombers + cv.airWing.torpedoBombers
      );
    }
  });

  it('prices newer generation aircraft higher than early models', () => {
    const zero = findAircraftModel('ijn_a6m2')!;
    const reppu = findAircraftModel('ijn_a7m')!;
    const kikka = findAircraftModel('ijn_kikka')!;
    expect(getAircraftUnitCost(reppu).aluminum).toBeGreaterThan(getAircraftUnitCost(zero).aluminum);
    expect(getAircraftUnitCost(kikka).aluminum).toBeGreaterThan(getAircraftUnitCost(reppu).aluminum);
    expect(getAircraftUnitCost(kikka).funds).toBeGreaterThan(getAircraftUnitCost(zero).funds);
  });

  it('produces chosen aircraft model into base hangar using local aluminum and funds', () => {
    const init = createInitialGameState('tora_1941', 'IJN');
    useGameStore.setState({ ...init });

    const beforeBase = useGameStore.getState().bases['kure'];
    const beforeAlum = beforeBase.stockpile!.aluminum;
    const beforeFunds = useGameStore.getState().factions.IJN.resources.funds;
    const beforeZero = beforeBase.aircraftStock?.['ijn_a6m2'] ?? 0;

    useGameStore.getState().produceBaseAircraftModel('kure', 'ijn_a6m2', 10);

    const afterBase = useGameStore.getState().bases['kure'];
    const afterFunds = useGameStore.getState().factions.IJN.resources.funds;
    expect(afterBase.aircraftStock?.['ijn_a6m2']).toBe(beforeZero + 10);
    expect(afterBase.stockpile!.aluminum).toBeLessThan(beforeAlum);
    expect(afterFunds).toBeLessThan(beforeFunds);
    expect(afterBase.landFighters).toBe(beforeBase.landFighters + 10);
  });

  it('auto-refills carrier from base hangar, upgrades to newer models, returns old models to base, and dilutes exp', () => {
    const state = createInitialGameState('tora_1941', 'IJN');
    const base = hydrateBaseAircraftStock(
      {
        ...state.bases['kure'],
        aircraftStock: {
          ijn_a7m: 35,
          ijn_d4y: 30,
          ijn_b6n: 30,
        },
      },
      ['air_1']
    );
    const cv = hydrateShipAirWingStock(
      {
        ...createShipFromBlueprint('ijn_shokaku', 'Test CV', { exp: 80 }),
        airWing: {
          fighters: 10,
          diveBombers: 10,
          torpedoBombers: 0,
          maxCapacity: 72,
          stock: { ijn_a6m2: 10, ijn_d3a: 10 },
        },
      },
      []
    );

    const res = refillCarrierFromBaseHangar(cv, base);
    expect(getAircraftStockTotal(res.ship.airWing.stock)).toBe(72);
    // Upgraded to newer models
    expect(res.ship.airWing.stock?.['ijn_a7m']).toBeGreaterThan(0);
    expect(res.ship.airWing.stock?.['ijn_d4y']).toBeGreaterThan(0);
    expect(res.ship.airWing.stock?.['ijn_b6n']).toBeGreaterThan(0);
    // Old models returned to base hangar
    expect(res.base.aircraftStock?.['ijn_a6m2']).toBe(10);
    expect(res.base.aircraftStock?.['ijn_d3a']).toBe(10);
    // Experience diluted because 52 new aircraft were added
    expect(res.ship.exp).toBeLessThan(80);
    expect(res.ship.exp).toBeGreaterThanOrEqual(10);
  });

  it('does NOT auto-replenish carrier combat aircraft from national aluminum on daily tick', () => {
    const state = createInitialGameState('tora_1941', 'IJN');
    const playerFleet = Object.values(state.fleets).find(
      (f) => f.faction === 'IJN' && f.baseId && f.shipIds.some((id) => state.ships[id].airWing.maxCapacity > 0)
    );
    expect(playerFleet).toBeDefined();
    const cvId = playerFleet!.shipIds.find((id) => state.ships[id].airWing.maxCapacity > 0)!;
    state.ships[cvId] = {
      ...state.ships[cvId],
      airWing: {
        ...state.ships[cvId].airWing,
        fighters: 5,
        diveBombers: 0,
        torpedoBombers: 0,
        stock: { ijn_a6m2: 5 },
      },
    };

    const next = advanceOneDay(state);
    expect(getAircraftStockTotal(next.ships[cvId].airWing.stock)).toBe(5);
  });

  it('allows base-to-base ferry within combat radius and blocks ferry beyond radius', () => {
    const init = createInitialGameState('tora_1941', 'IJN');
    const zero = findAircraftModel('ijn_a6m2')!;
    // Find a friendly base within zero's combatRadiusPx and one outside
    const kure = init.bases['kure'];
    const nearBase = Object.values(init.bases).find(
      (b) =>
        b.id !== 'kure' &&
        b.faction === 'IJN' &&
        b.airfieldLevel >= 1 &&
        Math.hypot(b.x - kure.x, b.y - kure.y) <= zero.combatRadiusPx
    );
    const farBase = Object.values(init.bases).find(
      (b) =>
        b.id !== 'kure' &&
        b.faction === 'IJN' &&
        Math.hypot(b.x - kure.x, b.y - kure.y) > zero.combatRadiusPx
    );

    useGameStore.setState({
      ...init,
      bases: {
        ...init.bases,
        kure: {
          ...kure,
          fuel: 500,
          aircraftStock: { ...(kure.aircraftStock ?? {}), ijn_a6m2: 20 },
        },
        ...(nearBase
          ? {
              [nearBase.id]: {
                ...nearBase,
                airfieldLevel: Math.max(2, nearBase.airfieldLevel),
                aircraftStock: {},
                landFighters: 0,
                landBombers: 0,
              },
            }
          : {}),
      },
    });

    if (nearBase) {
      const ok = useGameStore.getState().ferryBaseAircraft('kure', nearBase.id, 'ijn_a6m2', 10);
      expect(ok).toBe(true);
      expect(useGameStore.getState().bases[nearBase.id].aircraftStock?.['ijn_a6m2']).toBe(10);
      expect(useGameStore.getState().bases['kure'].fuel).toBe(480);
    }

    if (farBase) {
      const fail = useGameStore.getState().ferryBaseAircraft('kure', farBase.id, 'ijn_a6m2', 5);
      expect(fail).toBe(false);
    }
  });

  it('allows AO transport ships to carry crated aircraft but never launch airstrikes with them', () => {
    const init = createInitialGameState('tora_1941', 'IJN');
    const aoShip = createShipFromBlueprint('ijn_ao', 'Transport 1', {
      baseId: 'kure',
      fleetId: 'fleet_ao_test',
    });
    const aoFleet = {
      id: 'fleet_ao_test',
      name: 'AO Test Fleet',
      faction: 'IJN' as const,
      admiralId: null,
      shipIds: [aoShip.id],
      mission: 'IDLE' as const,
      baseId: 'kure',
      originBaseId: 'kure',
      targetBaseId: null,
      x: init.bases['kure'].x,
      y: init.bases['kure'].y,
      progress: 0,
      route: [],
      cargoFuel: 0,
      cargoAmmo: 0,
      detected: false,
    };

    const kure = {
      ...init.bases['kure'],
      aircraftStock: { ijn_d3a: 25 },
      landFighters: 0,
      landBombers: 25,
    };

    useGameStore.setState({
      ...init,
      bases: { ...init.bases, kure },
      ships: { ...init.ships, [aoShip.id]: aoShip },
      fleets: { ...init.fleets, [aoFleet.id]: aoFleet },
    });

    const cap = getFleetTransportAircraftCapacity(aoFleet, useGameStore.getState().ships);
    expect(cap).toBeGreaterThan(0);

    // Load 10 dive bombers onto AO transport
    useGameStore.getState().transferTransportAircraft(aoFleet.id, 'kure', 'ijn_d3a', 10);
    const loadedFleet = useGameStore.getState().fleets[aoFleet.id];
    expect(loadedFleet.cargoAircraft?.['ijn_d3a']).toBe(10);
    expect(useGameStore.getState().bases['kure'].aircraftStock?.['ijn_d3a']).toBe(15);

    // Verify AO cargoAircraft CANNOT compose a combat sortie
    const sortie = composeSortiePackage(loadedFleet, useGameStore.getState().ships, [], 'ALL');
    expect(sortie.strikeBombers).toBe(0);

    // Unload 5 back to base
    useGameStore.getState().transferTransportAircraft(aoFleet.id, 'kure', 'ijn_d3a', -5);
    expect(useGameStore.getState().fleets[aoFleet.id].cargoAircraft?.['ijn_d3a']).toBe(5);
    expect(useGameStore.getState().bases['kure'].aircraftStock?.['ijn_d3a']).toBe(20);
  });

  it('auto-composes sortie excluding short-range models and supports custom sortie stock in airstrikes', () => {
    const state = createInitialGameState('tora_1941', 'IJN');
    const cv = createShipFromBlueprint('ijn_shokaku', 'Mixed CV', {
      fleetId: 'fleet_mix',
      baseId: null,
    });
    // Mix short-range D3A (740km = 51px) + long-range D4Y (920km = 63px)
    cv.airWing = {
      fighters: 15,
      diveBombers: 25,
      torpedoBombers: 0,
      maxCapacity: 72,
      stock: {
        ijn_a6m2: 15, // 920km = 63px
        ijn_d3a: 15, // 740km = 51px
        ijn_d4y: 10, // 920km = 63px
      },
    };
    const enemyBase = Object.values(state.bases).find((b) => b.faction === 'USN')!;
    const mixFleet = {
      id: 'fleet_mix',
      name: 'Mixed Carrier Group',
      faction: 'IJN' as const,
      admiralId: null,
      shipIds: [cv.id],
      mission: 'PATROL' as const,
      baseId: null,
      originBaseId: 'kure',
      targetBaseId: null,
      // Place 58px (~840km) away: beyond D3A (51px), within D4Y (63px) and A6M2 (63px)
      x: enemyBase.x - 58,
      y: enemyBase.y,
      progress: 0,
      route: [],
      cargoFuel: 0,
      cargoAmmo: 0,
      detected: false,
    };

    const nextState = {
      ...state,
      ships: { ...state.ships, [cv.id]: cv },
      fleets: { ...state.fleets, [mixFleet.id]: mixFleet },
    };

    const autoSortie = composeSortiePackage(mixFleet, nextState.ships, ['air_1'], 'ALL', {
      targetDistPx: 58,
    });
    // D3A excluded, D4Y + A6M2 included!
    expect(autoSortie.stock['ijn_d3a']).toBeUndefined();
    expect(autoSortie.stock['ijn_d4y']).toBe(10);
    expect(autoSortie.stock['ijn_a6m2']).toBe(15);

    // Execute airstrike with custom sortie sending only 5 D4Y (no fighters)
    const outcome = executeDirectAirstrike(nextState, mixFleet.id, 'BASE', enemyBase.id, 'ALL', {
      ijn_d4y: 5,
    });
    expect(outcome).not.toBeNull();
    // Un-sortied D3A and A6M2 must remain completely untouched
    const cvAfter = outcome!.nextState.ships[cv.id];
    expect(cvAfter.airWing.stock?.['ijn_d3a']).toBe(15);
    expect(cvAfter.airWing.stock?.['ijn_a6m2']).toBe(15);
    // Base max aircraft helper sanity check
    expect(getBaseMaxAircraft(state.bases['kure'])).toBeGreaterThan(0);
  });

  it('provides Land-based and Army fighters/bombers for all 8 factions and supports designing them', () => {
    const newRoles: AircraftRole[] = ['LAND_FIGHTER', 'LAND_BOMBER', 'ARMY_FIGHTER', 'ARMY_BOMBER'];
    for (const faction of ALL_FACTIONS) {
      for (const role of newRoles) {
        const models = AIRCRAFT_MODELS.filter((m) => m.faction === faction && m.role === role);
        expect(models.length).toBeGreaterThanOrEqual(3);
        expect(isCarrierCapableRole(role)).toBe(false);
      }
    }

    for (const role of newRoles) {
      const design = previewAircraftDesign('IJN', {
        name: `Test ${role}`,
        role,
        firepowerPts: 4,
        rangePts: 4,
        airframePts: 4,
      }, ['air_1']);
      expect(design.valid).toBe(true);
      expect(design.model.role).toBe(role);
      expect(design.model.combatRadiusKm).toBeGreaterThan(700);
    }
  });

  it('hydrates inland bases with Army aircraft and prevents land/army aircraft from embarking on carriers', () => {
    const init = createInitialGameState('tora_1941', 'IJN');
    const inlandBase = Object.values(init.bases).find(
      (b) => b.portLevel === 0 && (b.landFighters > 0 || b.landBombers > 0)
    );
    expect(inlandBase).toBeDefined();
    if (inlandBase) {
      const stockModels = Object.keys(inlandBase.aircraftStock ?? {})
        .map((id) => findAircraftModel(id))
        .filter(Boolean);
      expect(
        stockModels.some((m) => m!.role === 'ARMY_FIGHTER' || m!.role === 'ARMY_BOMBER')
      ).toBe(true);
    }

    // Carrier auto-refill MUST NOT pick LAND_FIGHTER / LAND_BOMBER / ARMY_FIGHTER / ARMY_BOMBER
    const baseWithLandOnly = hydrateBaseAircraftStock(
      {
        ...init.bases['kure'],
        aircraftStock: {
          ijn_j2m: 20,
          ijn_g4m: 20,
          ijn_ki84: 20,
          ijn_ki67: 20,
        },
      },
      ['air_1']
    );
    const emptyCv = hydrateShipAirWingStock(
      {
        ...createShipFromBlueprint('ijn_shokaku', 'Empty CV', { baseId: 'kure' }),
        airWing: {
          fighters: 0,
          diveBombers: 0,
          torpedoBombers: 0,
          maxCapacity: 72,
          stock: {},
        },
      },
      []
    );
    const refillRes = refillCarrierFromBaseHangar(emptyCv, baseWithLandOnly);
    expect(getAircraftStockTotal(refillRes.ship.airWing.stock)).toBe(0);
    expect(getAircraftStockTotal(refillRes.base.aircraftStock)).toBe(80);

    // Manual transfer to carrier MUST also reject land-only & army aircraft
    useGameStore.setState({
      ...init,
      bases: { ...init.bases, kure: baseWithLandOnly },
      ships: { ...init.ships, [emptyCv.id]: emptyCv },
    });
    useGameStore.getState().transferShipAircraft(emptyCv.id, 'kure', 'ijn_g4m', 10);
    useGameStore.getState().transferShipAircraft(emptyCv.id, 'kure', 'ijn_ki84', 10);
    expect(getAircraftStockTotal(useGameStore.getState().ships[emptyCv.id].airWing.stock)).toBe(0);

    // Base airstrike & eligible aircraft MUST include land-based & army fighters/bombers
    const baseAirInfo = getBaseAirGroupInfo(baseWithLandOnly, ['air_1'], 'ALL');
    expect(baseAirInfo.fighters).toBe(40);
    expect(baseAirInfo.strikeBombers).toBe(40);
    expect(baseAirInfo.maxRadiusKm).toBeGreaterThanOrEqual(1580);

    const eligible = getBaseAirstrikeEligibleAircraft(baseWithLandOnly, ['air_1'], 10);
    expect(eligible.map((e) => e.model.id)).toEqual(
      expect.arrayContaining(['ijn_j2m', 'ijn_g4m', 'ijn_ki84', 'ijn_ki67'])
    );

    const baseSortie = composeBaseSortiePackage(baseWithLandOnly, ['air_1'], 'ALL');
    expect(baseSortie.fighters).toBe(40);
    expect(baseSortie.strikeBombers).toBe(40);
  });
});
