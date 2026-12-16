import { describe, expect, it } from 'vitest';
import {
  AIRCRAFT_MODELS,
  getBaseAirGroupInfo,
  getBaseAirstrikeEligibleAircraft,
  getBaseFerryRangeInfo,
  getFleetAirGroupInfo,
} from '../../data/aircraft';
import { kmToMapPx } from '../../data/landmasses';
import { createInitialGameState } from '../../data/scenarios';
import { useGameStore } from '../../store/gameStore';
import {
  autoResolveAirstrikeTactical,
  createAirstrikeTacticalState,
} from '../airstrikeBattle';
import {
  autoResolveAmphibiousTactical,
  commitAmphibiousTacticalToBattle,
  createAmphibiousTacticalState,
} from '../amphibiousBattle';
import { applyBattleResult } from '../battle';
import {
  BASE_AIRSTRIKE_AMMO_COST,
  BASE_AIRSTRIKE_FUEL_COST,
  checkAirstrikeReadiness,
  checkBaseAirstrikeReadiness,
  checkBombardReadiness,
  executeBaseAirstrike,
  executeDirectAirstrike,
  executeDirectBombardment,
  getFleetBombardRange,
  initiateDirectShoreBombardmentBattle,
} from '../tacticalStrike';

describe('Tactical Bombardment & Carrier Airstrike (Direct Orders)', () => {
  it('computes bombardment radius by ship class and fire-control radar tech', () => {
    const state = createInitialGameState('tora_1941', 'IJN');
    const bbFleet = state.fleets['ijn_f2']; // Combined Fleet with Yamato/Nagato (BB)
    const ssFleet = state.fleets['ijn_f4']; // Submarines

    const bbRange = getFleetBombardRange(bbFleet, state.ships, []);
    const ssRange = getFleetBombardRange(ssFleet, state.ships, []);
    const bbRangeWithRadar = getFleetBombardRange(bbFleet, state.ships, ['radar_1', 'radar_2']);

    expect(bbRange.radiusPx).toBe(36);
    expect(bbRange.radiusKm).toBe(40);
    expect(ssRange.radiusPx).toBe(22);
    expect(ssRange.radiusKm).toBe(20);
    expect(bbRange.radiusPx).toBeGreaterThan(ssRange.radiusPx);
    expect(bbRangeWithRadar.radiusPx).toBe(bbRange.radiusPx + 6);
    expect(bbRangeWithRadar.radiusKm).toBe(bbRange.radiusKm + 5);
  });

  it('computes airstrike combat radius from aircraft models, strike mode, and aviation tech', () => {
    const state = createInitialGameState('tora_1941', 'IJN');
    const cvFleet = state.fleets['ijn_f1']; // 1st Carrier Strike Force

    const allInfo = getFleetAirGroupInfo(cvFleet, state.ships, [], 'ALL');
    const dbInfo = getFleetAirGroupInfo(cvFleet, state.ships, [], 'DIVE_BOMBER');
    const tbInfo = getFleetAirGroupInfo(cvFleet, state.ships, [], 'TORPEDO_BOMBER');

    // Early IJN: D3A Val (740km / 165px) vs B5N Kate (980km / 215px)
    expect(dbInfo.diveBomberModel.id).toBe('ijn_d3a');
    expect(tbInfo.torpedoBomberModel.id).toBe('ijn_b5n');
    expect(tbInfo.radiusPx).toBeGreaterThan(dbInfo.radiusPx);
    // Combined wave is bounded by shortest-range participating bomber (D3A)
    expect(allInfo.radiusPx).toBe(dbInfo.radiusPx);
    expect(allInfo.radiusKm).toBe(740);

    // Researching air_1 unlocks D4Y Suisei & B6N Tenzan, but carriers keep old D3A/B5N until re-equipped!
    const beforeReequipDb = getFleetAirGroupInfo(cvFleet, state.ships, ['air_1'], 'DIVE_BOMBER');
    expect(beforeReequipDb.diveBomberModel.id).toBe('ijn_d4y');
    expect(beforeReequipDb.radiusPx).toBe(dbInfo.radiusPx);

    // Re-equip carriers in cvFleet with D4Y & B6N -> combat radius visibly expands
    for (const sid of cvFleet.shipIds) {
      const sh = state.ships[sid];
      if (sh.airWing.maxCapacity > 0) {
        sh.airWing.stock = { ijn_a7m: 20, ijn_d4y: 20, ijn_b6n: 20 };
      }
    }
    const upgradedDb = getFleetAirGroupInfo(cvFleet, state.ships, ['air_1'], 'DIVE_BOMBER');
    const upgradedTb = getFleetAirGroupInfo(cvFleet, state.ships, ['air_1'], 'TORPEDO_BOMBER');
    expect(upgradedDb.diveBomberModel.id).toBe('ijn_d4y');
    expect(upgradedTb.torpedoBomberModel.id).toBe('ijn_b6n');
    expect(upgradedDb.radiusPx).toBeGreaterThan(dbInfo.radiusPx);
    expect(upgradedTb.radiusPx).toBeGreaterThan(tbInfo.radiusPx);
  });

  it('executes direct bombardment only within range and enforces daily cooldown', () => {
    const state = createInitialGameState('tora_1941', 'IJN');
    const fleet = state.fleets['ijn_f2'];
    const targetBase = state.bases['pearl_harbor'];

    // Out of range initially (and also out of range at 55px offshore)
    expect(executeDirectBombardment(state, fleet.id, 'BASE', targetBase.id)).toBeNull();
    fleet.baseId = null;
    fleet.x = targetBase.x - 55;
    fleet.y = targetBase.y;
    expect(executeDirectBombardment(state, fleet.id, 'BASE', targetBase.id)).toBeNull();

    // Move fleet within coastal bombardment circle of Pearl Harbor (~25px offshore)
    fleet.x = targetBase.x - 24;
    fleet.y = targetBase.y + 8;

    expect(checkBombardReadiness(state, fleet.id)).toEqual({ ok: true });
    const ammoBefore = state.ships[fleet.shipIds[0]].ammo;
    const fuelBefore = targetBase.fuel;

    const outcome = executeDirectBombardment(state, fleet.id, 'BASE', targetBase.id);
    expect(outcome).not.toBeNull();
    expect(outcome!.effect.type).toBe('SHORE_BOMBARD');
    expect(outcome!.nextState.bases[targetBase.id].fuel).toBeLessThan(fuelBefore);
    expect(outcome!.nextState.ships[fleet.shipIds[0]].ammo).toBeLessThan(ammoBefore);
    expect(outcome!.nextState.fleets[fleet.id].lastBombardDay).toBe(state.dayCount);

    // Cannot bombard again on the same day
    expect(checkBombardReadiness(outcome!.nextState, fleet.id)).toEqual({
      ok: false,
      reason: 'ALREADY_USED_TODAY',
    });
    expect(executeDirectBombardment(outcome!.nextState, fleet.id, 'BASE', targetBase.id)).toBeNull();
  });

  it('prevents shore bombardment on inland cities (portLevel === 0) and distinguishes fleet shelling', () => {
    const state = createInitialGameState('tora_1941', 'IJN');
    const fleet = state.fleets['ijn_f2'];
    const inlandBase = state.bases['chicago']; // USN inland city, portLevel 0
    const enemyFleet = state.fleets['usn_f1'];

    fleet.baseId = null;
    fleet.x = inlandBase.x - 10;
    fleet.y = inlandBase.y;
    expect(executeDirectBombardment(state, fleet.id, 'BASE', inlandBase.id)).toBeNull();

    // Shelling an enemy fleet within gunnery range produces SHELL effect
    fleet.x = enemyFleet.x - 20;
    fleet.y = enemyFleet.y;
    const shellOutcome = executeDirectBombardment(state, fleet.id, 'FLEET', enemyFleet.id);
    expect(shellOutcome).not.toBeNull();
    expect(shellOutcome!.effect.type).toBe('SHELL');
  });

  it('respects aircraft model combat radius when executing direct airstrike on enemy fleet', () => {
    const state = createInitialGameState('tora_1941', 'IJN');
    const cvFleet = state.fleets['ijn_f1'];
    const enemyFleet = state.fleets['usn_f1'];

    // Place enemy fleet at distance 60px (~870km):
    // Outside D3A Val radius (740km = 51px), but INSIDE B5N Kate torpedo bomber radius (980km = 68px)!
    cvFleet.baseId = null;
    cvFleet.x = 1200;
    cvFleet.y = 450;
    enemyFleet.baseId = null;
    enemyFleet.x = 1260;
    enemyFleet.y = 450;

    expect(checkAirstrikeReadiness(state, cvFleet.id, 'ALL')).toEqual({ ok: true });
    // Mixed wave (limited by D3A 51px) and Dive Bomber only cannot reach 60px
    expect(executeDirectAirstrike(state, cvFleet.id, 'FLEET', enemyFleet.id, 'ALL')).toBeNull();
    expect(executeDirectAirstrike(state, cvFleet.id, 'FLEET', enemyFleet.id, 'DIVE_BOMBER')).toBeNull();

    // Torpedo Bomber only (B5N Kate 68px) CAN reach 60px!
    const enemyHpBefore = enemyFleet.shipIds.reduce((acc, sid) => acc + state.ships[sid].hp, 0);
    const outcome = executeDirectAirstrike(state, cvFleet.id, 'FLEET', enemyFleet.id, 'TORPEDO_BOMBER');
    expect(outcome).not.toBeNull();
    expect(outcome!.effect.type).toBe('AIRSTRIKE');

    const enemyHpAfter = enemyFleet.shipIds.reduce(
      (acc, sid) => acc + (outcome!.nextState.ships[sid]?.hp ?? 0),
      0
    );
    expect(enemyHpAfter).toBeLessThan(enemyHpBefore);
    expect(outcome!.nextState.fleets[cvFleet.id].lastAirstrikeDay).toBe(state.dayCount);
  });

  it('launches a Teitoku II style top-land/bottom-sea shore bombardment battle and applies results', () => {
    const state = createInitialGameState('tora_1941', 'IJN');
    const fleet = state.fleets['ijn_f2'];
    const targetBase = state.bases['pearl_harbor'];

    // Position fleet within shore bombardment range (~25px offshore)
    fleet.baseId = null;
    fleet.x = targetBase.x - 24;
    fleet.y = targetBase.y + 8;

    const battleState = initiateDirectShoreBombardmentBattle(state, fleet.id, targetBase.id);
    expect(battleState).not.toBeNull();
    expect(battleState!.activeBattle).not.toBeNull();
    expect(battleState!.activeBattle!.battleType).toBe('SHORE_BOMBARD');
    expect(battleState!.activeBattle!.phase).toBe('LAND');
    expect(battleState!.activeBattle!.landBattle?.mode).toBe('SHORE_BOMBARD');
    expect(battleState!.fleets[fleet.id].lastBombardDay).toBe(state.dayCount);

    // Tactical stage runs cleanly with 0 landing troops (bombardOnly: true)
    const tactical = createAmphibiousTacticalState(battleState!, battleState!.activeBattle!);
    expect(tactical.bombardOnly).toBe(true);
    expect(tactical.attackerTotalTroopsStart).toBe(0);

    const resolved = autoResolveAmphibiousTactical(tactical, () => 0.4);
    expect(resolved.outcome).toBe('BOMBARD_COMPLETE');
    expect(resolved.baseDamageDealt).toBeGreaterThan(0);

    const committedBattle = commitAmphibiousTacticalToBattle(battleState!.activeBattle!, resolved);
    expect(committedBattle.baseCaptured).toBe(false);
    expect(committedBattle.phase).toBe('RESULT');

    const fuelBefore = battleState!.bases[targetBase.id].fuel;
    const afterState = applyBattleResult({ ...battleState!, activeBattle: committedBattle });
    expect(afterState.activeBattle).toBeNull();
    expect(afterState.bases[targetBase.id].faction).toBe(targetBase.faction);
    expect(afterState.bases[targetBase.id].fuel).toBeLessThan(fuelBefore);
  });

  it('executes land-based air corps airstrike on surrounding hostile base within combat radius and enforces daily cooldown', () => {
    const state = createInitialGameState('tora_1941', 'IJN');
    const origin = state.bases['takao'];
    const target = state.bases['manila']; // Hostile USN base nearby Takao

    // Place Manila at 60px (~870km) from Takao: outside D3A Val (51px) but inside B5N Kate (68px)
    target.x = origin.x;
    target.y = origin.y + 60;
    origin.airfieldLevel = 3;
    origin.fuel = 500;
    origin.ammo = 500;
    origin.aircraftStock = { ijn_a6m2: 18, ijn_d3a: 15, ijn_b5n: 15 };
    origin.landFighters = 18;
    origin.landBombers = 30;

    const allInfo = getBaseAirGroupInfo(origin, [], 'ALL');
    const tbInfo = getBaseAirGroupInfo(origin, [], 'TORPEDO_BOMBER');
    expect(allInfo.radiusPx).toBe(kmToMapPx(740));
    expect(tbInfo.radiusPx).toBe(kmToMapPx(980));

    expect(checkBaseAirstrikeReadiness(state, origin.id, 'ALL')).toEqual({ ok: true });
    // Combined wave (51px) cannot reach 60px; Torpedo bomber wave (68px) CAN
    expect(executeBaseAirstrike(state, origin.id, 'BASE', target.id, 'ALL')).toBeNull();

    const targetFuelBefore = target.fuel;
    const originFuelBefore = origin.fuel;
    const originAmmoBefore = origin.ammo;

    const outcome = executeBaseAirstrike(state, origin.id, 'BASE', target.id, 'TORPEDO_BOMBER');
    expect(outcome).not.toBeNull();
    expect(outcome!.effect.type).toBe('BASE_AIRSTRIKE');
    expect(outcome!.nextState.bases[target.id].fuel).toBeLessThan(targetFuelBefore);
    expect(outcome!.nextState.bases[origin.id].fuel).toBe(
      originFuelBefore - BASE_AIRSTRIKE_FUEL_COST
    );
    expect(outcome!.nextState.bases[origin.id].ammo).toBe(
      originAmmoBefore - BASE_AIRSTRIKE_AMMO_COST
    );
    expect(outcome!.nextState.bases[origin.id].lastAirstrikeDay).toBe(state.dayCount);

    // Daily cooldown prevents a second base airstrike on the same day
    expect(checkBaseAirstrikeReadiness(outcome!.nextState, origin.id, 'TORPEDO_BOMBER')).toEqual({
      ok: false,
      reason: 'ALREADY_USED_TODAY',
    });
    expect(
      executeBaseAirstrike(outcome!.nextState, origin.id, 'BASE', target.id, 'TORPEDO_BOMBER')
    ).toBeNull();
  });

  it('supports map-based BASE_FERRY targeting through gameStore within aircraft radius', () => {
    const init = createInitialGameState('tora_1941', 'IJN');
    const origin = {
      ...init.bases['kure'],
      airfieldLevel: 3,
      fuel: 500,
      aircraftStock: { ijn_a6m2: 20, ijn_b5n: 12 },
      landFighters: 20,
      landBombers: 12,
    };
    const dest = {
      ...init.bases['yokosuka'],
      x: origin.x + 50,
      y: origin.y,
      airfieldLevel: 3,
      aircraftStock: { ijn_a6m2: 5 },
      landFighters: 5,
      landBombers: 0,
    };

    useGameStore.setState({
      ...init,
      bases: {
        ...init.bases,
        [origin.id]: origin,
        [dest.id]: dest,
      },
      tacticalTargeting: null,
      lastStrikeEffect: null,
    });

    useGameStore.getState().startBaseFerryTargeting(origin.id, 'ijn_a6m2', 10);
    expect(useGameStore.getState().tacticalTargeting?.type).toBe('BASE_FERRY');

    const ok = useGameStore.getState().executeTacticalStrike('BASE', dest.id);
    expect(ok).toBe(true);
    expect(useGameStore.getState().tacticalTargeting).toBeNull();
    expect(useGameStore.getState().bases[origin.id].aircraftStock?.['ijn_a6m2']).toBe(10);
    expect(useGameStore.getState().bases[dest.id].aircraftStock?.['ijn_a6m2']).toBe(15);
    expect(useGameStore.getState().lastStrikeEffect?.type).toBe('BASE_FERRY');
  });

  it('uses longest-range base aircraft first for airstrike/ferry radii and filters eligible aircraft by target distance', () => {
    const init = createInitialGameState('tora_1941', 'IJN');
    const origin = {
      ...init.bases['takao'],
      airfieldLevel: 3,
      fuel: 500,
      ammo: 500,
      // D3A: 740km (51px), A6M2: 920km (63px), B5N: 980km (68px), Ki-57 transport: 1350km (93px)
      aircraftStock: { ijn_d3a: 12, ijn_a6m2: 18, ijn_b5n: 15, ijn_ki57: 6 },
      landFighters: 18,
      landBombers: 27,
      landTransports: 6,
    };
    const enemyTarget = {
      ...init.bases['manila'],
      x: origin.x,
      y: origin.y + 60, // beyond D3A (51px), within A6M2 (63px) & B5N (68px)
    };
    const friendlyTarget = {
      ...init.bases['kure'],
      x: origin.x + 66, // beyond D3A (51px) & A6M2 (63px), within B5N (68px) & Ki-57 (93px)
      y: origin.y,
      airfieldLevel: 3,
      aircraftStock: {},
      landFighters: 0,
      landBombers: 0,
      landTransports: 0,
    };

    // Every built-in aircraft model's combatRadiusPx must strictly match kmToMapPx(combatRadiusKm)
    for (const m of AIRCRAFT_MODELS) {
      expect(m.combatRadiusPx).toBe(kmToMapPx(m.combatRadiusKm));
    }

    // 1. Base airstrike max radius uses longest-range bomber (B5N = 980km / 68px)
    const airInfo = getBaseAirGroupInfo(origin, ['air_1'], 'ALL');
    expect(airInfo.maxRadiusPx).toBe(kmToMapPx(980));
    expect(airInfo.maxRadiusKm).toBe(980);
    expect(airInfo.longestRangeBomberModel?.id).toBe('ijn_b5n');

    // Only in-range combat aircraft (excluding D3A and Ki-57 transport) are eligible at 60px
    const strikeEligible = getBaseAirstrikeEligibleAircraft(origin, ['air_1'], 60);
    const strikeIds = strikeEligible.map((e) => e.model.id);
    expect(strikeIds).toContain('ijn_b5n');
    expect(strikeIds).toContain('ijn_a6m2');
    expect(strikeIds).not.toContain('ijn_d3a');
    expect(strikeIds).not.toContain('ijn_ki57');

    // 2. Base ferry max radius uses longest-range aircraft (Ki-57 = 1350km / 93px)
    const ferryInfo = getBaseFerryRangeInfo(origin, ['air_1']);
    expect(ferryInfo.maxRadiusPx).toBe(kmToMapPx(1350));
    expect(ferryInfo.maxRadiusKm).toBe(1350);
    expect(ferryInfo.longestRangeModel?.id).toBe('ijn_ki57');

    // At 66px, only B5N (68px) and Ki-57 (93px) have sufficient range
    const ferryEligible = getBaseFerryRangeInfo(origin, ['air_1'], undefined, undefined, 66);
    expect(ferryEligible.entries.map((e) => e.model.id)).toEqual(['ijn_ki57', 'ijn_b5n']);

    // 3. Execute range-first BASE_AIRSTRIKE with post-click selected aircraft
    useGameStore.setState({
      ...init,
      bases: {
        ...init.bases,
        [origin.id]: origin,
        [enemyTarget.id]: enemyTarget,
        [friendlyTarget.id]: friendlyTarget,
      },
      tacticalTargeting: null,
      lastStrikeEffect: null,
    });

    useGameStore.getState().startBaseAirstrikeTargeting(origin.id, 'ALL');
    const strikeOk = useGameStore
      .getState()
      .executeTacticalStrike('BASE', enemyTarget.id, { ijn_b5n: 10, ijn_a6m2: 10 });
    expect(strikeOk).toBe(true);
    expect(useGameStore.getState().tacticalTargeting).toBeNull();
    expect(useGameStore.getState().activeBattle?.battleType).toBe('AIRSTRIKE');
    expect(useGameStore.getState().activeBattle?.alreadyApplied).toBe(false);
    expect(useGameStore.getState().activeBattle?.airstrikeVisual?.sourceKind).toBe('BASE');
    expect(useGameStore.getState().speed).toBe(0);

    // Resolve the interactive tactical airstrike, commit, and finish battle
    const fuelBeforeCommit = useGameStore.getState().bases[enemyTarget.id].fuel;
    const airSim = createAirstrikeTacticalState(
      useGameStore.getState(),
      useGameStore.getState().activeBattle!
    );
    const resolvedAir = autoResolveAirstrikeTactical(airSim, () => 0.45);
    useGameStore.getState().commitAirstrikeBattle(resolvedAir);
    expect(useGameStore.getState().activeBattle?.phase).toBe('RESULT');
    expect(useGameStore.getState().lastStrikeEffect?.type).toBe('BASE_AIRSTRIKE');
    useGameStore.getState().finishBattle();
    expect(useGameStore.getState().activeBattle).toBeNull();
    expect(useGameStore.getState().bases[enemyTarget.id].fuel).toBeLessThan(fuelBeforeCommit);

    // 4. Execute range-first BASE_FERRY (no pre-selected model) with post-click batch selection
    useGameStore.getState().startBaseFerryTargeting(origin.id);
    expect(useGameStore.getState().tacticalTargeting?.type).toBe('BASE_FERRY');
    expect(useGameStore.getState().tacticalTargeting?.ferryModelId).toBeUndefined();

    // Passing out-of-range ijn_d3a alongside in-range ijn_ki57 & ijn_b5n: only in-range planes move
    const ferryOk = useGameStore
      .getState()
      .executeTacticalStrike('BASE', friendlyTarget.id, { ijn_d3a: 5, ijn_ki57: 4, ijn_b5n: 5 });
    expect(ferryOk).toBe(true);
    expect(useGameStore.getState().tacticalTargeting).toBeNull();
    expect(useGameStore.getState().bases[friendlyTarget.id].aircraftStock?.['ijn_ki57']).toBe(4);
    expect(useGameStore.getState().bases[friendlyTarget.id].aircraftStock?.['ijn_b5n']).toBe(5);
    expect(useGameStore.getState().bases[friendlyTarget.id].aircraftStock?.['ijn_d3a']).toBeUndefined();
    expect(useGameStore.getState().bases[origin.id].aircraftStock?.['ijn_d3a']).toBe(12);
  });
});
