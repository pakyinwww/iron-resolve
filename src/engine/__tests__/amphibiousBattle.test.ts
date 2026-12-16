import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '../../data/scenarios';
import { useGameStore } from '../../store/gameStore';
import {
  autoResolveAmphibiousTactical,
  BEACH_ZONE_Y,
  COASTLINE_Y,
  commitAmphibiousTacticalToBattle,
  createAmphibiousTacticalState,
  stepAmphibiousTactical,
  WAVE_DURATION_SEC,
} from '../amphibiousBattle';
import { advanceBattlePhase, applyBattleResult, initiateBattle } from '../battle';

function setupAmphibiousScenario() {
  let state = createInitialGameState('tora_1941', 'IJN');
  useGameStore.setState(state);
  useGameStore.getState().embarkDivision('ijn_f1', 'ijn_gar_kure');
  state = useGameStore.getState();
  state.fleets.ijn_f1.mission = 'INVADE';

  // Ensure Wake Island has an airfield, land aircraft, and forts
  state.bases.wake.fortLevel = 2;
  state.bases.wake.airfieldLevel = 2;
  state.bases.wake.landFighters = 18;
  state.bases.wake.landBombers = 14;

  const battle = initiateBattle(state, 'ijn_f1', null, 'wake');
  state = { ...state, activeBattle: battle };
  state = { ...state, activeBattle: advanceBattlePhase(state) }; // RECON -> AIR
  state = { ...state, activeBattle: advanceBattlePhase(state, 'ALL_OUT') }; // AIR -> SURFACE
  state = { ...state, activeBattle: advanceBattlePhase(state) }; // SURFACE -> LAND (AMPHIBIOUS)

  return { state, battle: state.activeBattle! };
}

describe('Amphibious Tactical Bombardment & Air-Sea-Land Engine', () => {
  it('places land installations in the top half and ships in the bottom half, starting paused for WEGO orders', () => {
    const { state, battle } = setupAmphibiousScenario();
    const tac = createAmphibiousTacticalState(state, battle);

    expect(tac.paused).toBe(true);
    expect(tac.autoPausePerWave).toBe(true);
    expect(tac.installations.length).toBeGreaterThanOrEqual(4);
    for (const inst of tac.installations) {
      expect(inst.y).toBeLessThan(COASTLINE_Y);
    }
    for (const ship of tac.ships) {
      expect(ship.y).toBeGreaterThan(COASTLINE_Y);
    }
    expect(tac.installations.some((i) => i.kind === 'AIRFIELD')).toBe(true);
    expect(tac.installations.some((i) => i.kind === 'BATTERY')).toBe(true);
    expect(tac.fleetFighters + tac.fleetBombers).toBeGreaterThan(0);
    expect(tac.landFighters + tac.landBombers).toBeGreaterThan(0);
  });

  it('fires mutual sea-land shells, launches both carrier and land aircraft, and rushes transports to beach', () => {
    const { state, battle } = setupAmphibiousScenario();
    let tac = createAmphibiousTacticalState(state, battle);
    tac.paused = false;
    tac.autoPausePerWave = false;
    tac.carrierAirMission = 'STRIKE_AIRFIELD';
    tac.transportOrder = 'RUSH_BEACH';

    const rng = () => 0.4;
    let sawSeaToLandShell = false;
    let sawLandToSeaShell = false;
    let sawFleetAir = false;
    let sawLandAir = false;

    for (let i = 0; i < 90; i++) {
      tac = stepAmphibiousTactical(tac, 0.1, rng);
      if (tac.shells.some((s) => s.side === 'SEA_TO_LAND')) sawSeaToLandShell = true;
      if (tac.shells.some((s) => s.side === 'LAND_TO_SEA')) sawLandToSeaShell = true;
      if (tac.squadrons.some((sq) => sq.side === 'FLEET')) sawFleetAir = true;
      if (tac.squadrons.some((sq) => sq.side === 'LAND')) sawLandAir = true;
    }

    expect(sawSeaToLandShell).toBe(true);
    expect(sawLandToSeaShell).toBe(true);
    expect(sawFleetAir).toBe(true);
    expect(sawLandAir).toBe(true);

    // Transport rushed into beach zone and disembarked troops
    const ao = tac.ships.find((s) => s.shipClass === 'AO')!;
    expect(ao.y).toBeLessThanOrEqual(BEACH_ZONE_Y + 4);
    expect(tac.landedTroops).toBeGreaterThan(0);
  });

  it('auto-pauses at wave boundaries when autoPausePerWave is enabled', () => {
    const { state, battle } = setupAmphibiousScenario();
    let tac = createAmphibiousTacticalState(state, battle);
    tac.paused = false;
    tac.autoPausePerWave = true;

    const rng = () => 0.5;
    for (let i = 0; i < 120 && !tac.paused; i++) {
      tac = stepAmphibiousTactical(tac, 0.1, rng);
    }

    expect(tac.paused).toBe(true);
    expect(tac.wave).toBe(2);
    expect(tac.elapsed).toBeGreaterThanOrEqual(WAVE_DURATION_SEC);
  });

  it('auto-resolves and commits tactical results cleanly back into GameState', () => {
    const { state, battle } = setupAmphibiousScenario();
    const initial = createAmphibiousTacticalState(state, battle);
    const resolved = autoResolveAmphibiousTactical(initial, () => 0.45);

    expect(resolved.outcome).not.toBe('ONGOING');

    const committedBattle = commitAmphibiousTacticalToBattle(battle, resolved);
    expect(committedBattle.phase).toBe('RESULT');
    expect(committedBattle.baseCaptured).toBe(resolved.outcome === 'CAPTURED');

    const finalState = applyBattleResult({ ...state, activeBattle: committedBattle });
    expect(finalState.activeBattle).toBeNull();
    if (resolved.outcome === 'CAPTURED') {
      expect(finalState.bases.wake.faction).toBe('IJN');
    }
  });
});
