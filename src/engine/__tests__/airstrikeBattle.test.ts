import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '../../data/scenarios';
import {
  autoResolveAirstrikeTactical,
  commitAirstrikeTacticalToBattle,
  createAirstrikeTacticalState,
  focusAllBombersOnKey,
  setAllocationMode,
  setManualAllocation,
  setManualEscortCount,
  splitAllocationsEvenly,
  stepAirstrikeTactical,
} from '../airstrikeBattle';
import { applyBattleResult } from '../battle';
import { initiateDirectAirstrikeBattle } from '../tacticalStrike';

describe('Interactive Tactical Airstrike Battle (Auto & Manual Allocation)', () => {
  it('supports manual bomber allocation across Army, Docked Ships, Depot, Airfield, and AA Battery', () => {
    const state = createInitialGameState('tora_1941', 'IJN');
    const cvFleet = state.fleets['ijn_f1'];
    const targetBase = state.bases['pearl_harbor'];
    const enemyFleet = state.fleets['usn_f1'];

    // Dock enemy fleet inside Pearl Harbor and position carrier strike force in range
    enemyFleet.baseId = targetBase.id;
    enemyFleet.x = targetBase.x;
    enemyFleet.y = targetBase.y;
    cvFleet.baseId = null;
    cvFleet.x = targetBase.x - 35;
    cvFleet.y = targetBase.y + 10;

    const initiated = initiateDirectAirstrikeBattle(state, cvFleet.id, 'BASE', targetBase.id, 'ALL');
    expect(initiated).not.toBeNull();
    expect(initiated!.activeBattle?.battleType).toBe('AIRSTRIKE');
    expect(initiated!.activeBattle?.phase).toBe('AIR');
    expect(initiated!.activeBattle?.alreadyApplied).toBe(false);
    expect(initiated!.activeBattle?.defenderShips.length).toBeGreaterThan(0);

    const sim0 = createAirstrikeTacticalState(initiated!, initiated!.activeBattle!);
    expect(sim0.targetKind).toBe('BASE');
    expect(sim0.allocationMode).toBe('AUTO');
    expect(sim0.allocationKeys).toEqual(
      expect.arrayContaining(['SHIPS', 'AIRFIELD', 'BATTERY', 'DEPOT', 'ARMY'])
    );

    // Sum of auto-allocated bombers equals total bombers
    const autoSum = Object.values(sim0.allocations).reduce((a, b) => a + b, 0);
    expect(autoSum).toBe(sim0.bombers);

    // Switch to manual: focus ALL bombers on DEPOT (warehouses)
    const focusedDepot = focusAllBombersOnKey(sim0, 'DEPOT');
    expect(focusedDepot.allocationMode).toBe('MANUAL');
    expect(focusedDepot.allocations['DEPOT']).toBe(sim0.bombers);
    expect(focusedDepot.allocations['ARMY']).toBe(0);

    const resolvedDepot = autoResolveAirstrikeTactical(focusedDepot, () => 0.4);
    expect(resolvedDepot.outcome).not.toBe('ONGOING');
    expect(resolvedDepot.fuelBurned).toBeGreaterThan(0);
    expect(resolvedDepot.ammoBurned).toBeGreaterThan(0);

    // Commit and apply to GameState
    const committed = commitAirstrikeTacticalToBattle(initiated!.activeBattle!, resolvedDepot);
    expect(committed.phase).toBe('RESULT');
    const fuelBefore = initiated!.bases[targetBase.id].fuel;
    const afterState = applyBattleResult({ ...initiated!, activeBattle: committed });
    expect(afterState.activeBattle).toBeNull();
    expect(afterState.bases[targetBase.id].fuel).toBeLessThan(fuelBefore);
    expect(afterState.telegrams.length).toBeGreaterThan(initiated!.telegrams.length);
  });

  it('respects manual bomber count limits and even split, and damages ships in fleet airstrikes', () => {
    const state = createInitialGameState('tora_1941', 'IJN');
    const cvFleet = state.fleets['ijn_f1'];
    const enemyFleet = state.fleets['usn_f1'];

    cvFleet.baseId = null;
    cvFleet.x = 1200;
    cvFleet.y = 450;
    enemyFleet.baseId = null;
    enemyFleet.x = 1235;
    enemyFleet.y = 450;

    const initiated = initiateDirectAirstrikeBattle(state, cvFleet.id, 'FLEET', enemyFleet.id, 'ALL');
    expect(initiated).not.toBeNull();

    let sim = createAirstrikeTacticalState(initiated!, initiated!.activeBattle!);
    expect(sim.targetKind).toBe('FLEET');
    expect(sim.allocationKeys.length).toBeGreaterThan(0);

    // Even split assigns all bombers across ships
    sim = splitAllocationsEvenly(sim);
    expect(sim.allocationMode).toBe('MANUAL');
    expect(Object.values(sim.allocations).reduce((a, b) => a + b, 0)).toBe(sim.bombers);

    // Manual clamping never exceeds available bombers
    const firstShipKey = sim.allocationKeys[0];
    sim = setManualAllocation(sim, firstShipKey, 9999);
    const totalAfterClamp = Object.values(sim.allocations).reduce((a, b) => a + b, 0);
    expect(totalAfterClamp).toBeLessThanOrEqual(sim.bombers);

    // Switch back to AUTO
    sim = setAllocationMode(sim, 'AUTO');
    expect(sim.allocationMode).toBe('AUTO');

    const resolved = autoResolveAirstrikeTactical(sim, () => 0.45);
    expect(resolved.totalDamageDealt).toBeGreaterThan(0);

    const committed = commitAirstrikeTacticalToBattle(initiated!.activeBattle!, resolved);
    const hpBefore = enemyFleet.shipIds.reduce((sum, sid) => sum + initiated!.ships[sid].hp, 0);
    const afterState = applyBattleResult({ ...initiated!, activeBattle: committed });
    const hpAfter = enemyFleet.shipIds.reduce(
      (sum, sid) => sum + (afterState.ships[sid]?.hp ?? 0),
      0
    );
    expect(hpAfter).toBeLessThan(hpBefore);
  });

  it('scrambles enemy CAP earlier when defender has radar early warning, and lets player assign escort fighters', () => {
    const stateNoRadar = createInitialGameState('tora_1941', 'IJN');
    const stateWithRadar = createInitialGameState('tora_1941', 'IJN');
    stateNoRadar.factions['USN'].completedTechIds = [];
    stateWithRadar.factions['USN'].completedTechIds = ['radar_1', 'radar_2'];

    for (const st of [stateNoRadar, stateWithRadar]) {
      const cv = st.fleets['ijn_f1'];
      const ph = st.bases['pearl_harbor'];
      ph.landFighters = 24;
      cv.baseId = null;
      cv.x = ph.x - 35;
      cv.y = ph.y + 10;
    }

    const battleNoRadar = initiateDirectAirstrikeBattle(
      stateNoRadar,
      'ijn_f1',
      'BASE',
      'pearl_harbor',
      'ALL'
    )!;
    const battleWithRadar = initiateDirectAirstrikeBattle(
      stateWithRadar,
      'ijn_f1',
      'BASE',
      'pearl_harbor',
      'ALL'
    )!;

    let simNoRadar = createAirstrikeTacticalState(battleNoRadar, battleNoRadar.activeBattle!);
    let simWithRadar = createAirstrikeTacticalState(battleWithRadar, battleWithRadar.activeBattle!);

    expect(simNoRadar.defenderRadarLevel).toBe(0);
    expect(simWithRadar.defenderRadarLevel).toBe(2);
    expect(simWithRadar.capScrambleDelaySec).toBeLessThan(simNoRadar.capScrambleDelaySec);

    // After 0.6s of wave 1: radar-equipped defender has ALREADY scrambled CAP, no-radar defender has NOT
    simNoRadar = { ...simNoRadar, paused: false };
    simWithRadar = { ...simWithRadar, paused: false };
    for (let i = 0; i < 3; i++) {
      simNoRadar = stepAirstrikeTactical(simNoRadar, 0.2, () => 0.4);
      simWithRadar = stepAirstrikeTactical(simWithRadar, 0.2, () => 0.4);
    }
    expect(simWithRadar.capScrambledThisWave).toBe(true);
    expect(simNoRadar.capScrambledThisWave).toBe(false);

    // Manual escort fighter control: setting escort count to 0 launches 0 attacker fighters,
    // while assigning 15 launches 15 escort fighters to protect bombers
    let simEscort = createAirstrikeTacticalState(battleWithRadar, battleWithRadar.activeBattle!);
    expect(simEscort.fighters).toBeGreaterThan(0);
    simEscort = setManualEscortCount(simEscort, 0);
    expect(simEscort.escortAssigned).toBe(0);
    const launchedZero = stepAirstrikeTactical({ ...simEscort, paused: false }, 0.2, () => 0.4);
    expect(
      launchedZero.squadrons.filter((sq) => sq.side === 'ATTACKER' && sq.role === 'FIGHTER').length
    ).toBe(0);

    simEscort = setManualEscortCount(simEscort, Math.min(15, simEscort.fighters));
    const expectedEscorts = simEscort.escortAssigned;
    const launchedEscorts = stepAirstrikeTactical({ ...simEscort, paused: false }, 0.2, () => 0.4);
    const airborneEscorts = launchedEscorts.squadrons
      .filter((sq) => sq.side === 'ATTACKER' && sq.role === 'FIGHTER')
      .reduce((s, sq) => s + sq.planes, 0);
    expect(airborneEscorts).toBe(expectedEscorts);
  });
});
