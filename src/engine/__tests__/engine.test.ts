import { useGameStore } from '../../store/gameStore';
import { describe, expect, it, vi } from 'vitest';
import { createInitialGameState, SCENARIOS } from '../../data/scenarios';
import { ALL_FACTIONS } from '../../types/game';
import {
  advanceBattlePhase,
  applyBattleResult,
  canEnterLandPhase,
  initiateBattle,
} from '../battle';
import { findSeaRoute, getDistance } from '../pathfinding';
import { advanceOneDay } from '../simulation';

describe('IRON RESOLVE Global World Engine', () => {
  it('initializes all 4 scenarios for all 8 global powers with 70 world bases (49 ports + 21 inland)', () => {
    for (const sc of SCENARIOS) {
      for (const fac of ALL_FACTIONS) {
        const state = createInitialGameState(sc.id, fac);
        expect(Object.keys(state.bases)).toHaveLength(70);
        expect(Object.keys(state.fleets).length).toBeGreaterThanOrEqual(15);
        expect(Object.keys(state.ships).length).toBeGreaterThanOrEqual(60);
        expect(state.factions[fac].resources.funds).toBeGreaterThan(0);
      }
    }
  });

  it('connects every coastal port through bidirectional sea lanes', () => {
    const { bases } = createInitialGameState('tora_1941', 'USN');
    const coastalPorts = Object.values(bases).filter((b) => b.portLevel > 0);
    const reached = new Set(['pearl_harbor']);
    for (const id of reached) {
      const { neighbors } = bases[id];
      expect(new Set(neighbors).size).toBe(neighbors.length);
      for (const neighbor of neighbors) {
        expect(bases[neighbor]?.neighbors, neighbor).toContain(id);
        reached.add(neighbor);
      }
    }
    expect(reached.size).toBe(coastalPorts.length);
  });

  it('finds global sea-lane routes including Suez/Panama and Atlantic wrap-around', () => {
    const state = createInitialGameState('tora_1941', 'KMS');
    const route = findSeaRoute(state.bases, 'kiel', 'new_york');
    expect(route.length).toBeGreaterThan(1);
    expect(route[route.length - 1]).toBe('new_york');

    // The shortest Atlantic crossing uses the horizontal wrap.
    const ny = state.bases['new_york'];
    const scapa = state.bases['scapa_flow'];
    expect(getDistance(ny.x, ny.y, scapa.x, scapa.y)).toBeLessThan(600);
  });

  it('advances daily simulation, accrues full national resources, burns fuel at sea, and does not pause on day 91', () => {
    let state = createInitialGameState('tora_1941', 'IJN');
    const initialFunds = state.factions.IJN.resources.funds;

    // Dispatch fleet to Yokosuka
    const f1 = state.fleets['ijn_f1'];
    const ship0 = state.ships[f1.shipIds[0]];
    const initialFuel = ship0.fuel;
    state = {
      ...state,
      speed: 1,
      fleets: {
        ...state.fleets,
        ijn_f1: {
          ...f1,
          baseId: null,
          targetBaseId: 'yokosuka',
          route: ['yokosuka'],
          mission: 'MOVE',
        },
      },
    };

    const day2 = advanceOneDay(state);
    expect(day2.dayCount).toBe(2);
    expect(day2.factions.IJN.resources.funds).toBeGreaterThan(initialFunds);
    expect(day2.ships[ship0.id].fuel).toBeLessThan(initialFuel);

    // Jump to day 90 and verify day 91 continues smoothly without a quarterly council modal
    const day90State = { ...day2, dayCount: 90, activeBattle: null, speed: 1 as const };
    const day91 = advanceOneDay(day90State);
    expect(day91.dayCount).toBe(91);
    expect(day91.speed).toBe(1);
  });

  it('runs a full 4-phase naval battle and applies damage back to GameState', () => {
    let state = createInitialGameState('iron_ocean_1943', 'IJN');
    const battle = initiateBattle(state, 'ijn_f1', 'usn_f1', null);
    expect(battle.phase).toBe('RECON');
    state = { ...state, activeBattle: battle };

    // RECON -> AIR
    state = { ...state, activeBattle: advanceBattlePhase(state) };
    expect(state.activeBattle!.phase).toBe('AIR');

    // AIR -> SURFACE (Night Torpedo Charge)
    state = { ...state, activeBattle: advanceBattlePhase(state, 'NIGHT_TORPEDO') };
    expect(state.activeBattle!.phase).toBe('SURFACE');
    expect(state.activeBattle!.isNight).toBe(true);

    // SURFACE -> RESULT
    state = { ...state, activeBattle: advanceBattlePhase(state) };
    expect(state.activeBattle!.phase).toBe('RESULT');

    // Apply result back to GameState
    const after = applyBattleResult(state);
    expect(after.activeBattle).toBeNull();
    // Verify logs recorded events
    expect(state.activeBattle!.logs.length).toBeGreaterThanOrEqual(4);
  });

  it('supports free open-ocean navigation to arbitrary sea coordinates and sea patrol', () => {
    let state = createInitialGameState('tora_1941', 'IJN');
    const f1 = state.fleets['ijn_f1'];
    state = {
      ...state,
      speed: 1,
      fleets: {
        ...state.fleets,
        ijn_f1: {
          ...f1,
          baseId: null,
          targetBaseId: null,
          route: [],
          targetX: f1.x + 30,
          targetY: f1.y + 10,
          mission: 'PATROL',
        },
      },
    };

    // Advance 2 days until arrival at open-sea coordinate
    state = advanceOneDay(state);
    state = advanceOneDay(state);
    const arrived = state.fleets['ijn_f1'];
    expect(arrived.baseId).toBeNull();
    expect(arrived.targetX).toBeNull();
    expect(arrived.mission).toBe('PATROL');
    expect(arrived.x).toBe(f1.x + 30);
    expect(arrived.y).toBe(f1.y + 10);
  });
});

describe('Soviet campaigns', () => {
  it.each(SCENARIOS)('applies naval relations in $id', (scenario) => {
    const state = createInitialGameState(scenario.id, 'USSR');
    expect(state.selectedBaseId).toBe('murmansk');
    expect(state.factions.USSR.currentOperation?.targetBaseId).toBe(
      scenario.id === 'marco_polo_1937' ? 'kiel' : 'narvik'
    );
    expect(Object.values(state.ships).some((ship) => ship.blueprintId === 'ussr_sovetsky'))
      .toBe(scenario.isAltHistory);
    useGameStore.setState(state);
    useGameStore.getState().dispatchFleet('ussr_f3', 'hakodate', 'INVADE');
    expect(useGameStore.getState().fleets.ussr_f3.targetBaseId)
      .toBe(scenario.isAltHistory ? 'hakodate' : null);

    for (const id of ['ussr_f3', 'ijn_f1']) {
      Object.assign(state.fleets[id], { baseId: null, mission: 'PATROL', x: 500, y: 500 });
    }
    const next = advanceOneDay({ ...state, speed: 1 });
    expect(Boolean(next.activeBattle)).toBe(scenario.isAltHistory);
  });

  it('requires Murmansk, Chongqing, and Noumea for Axis victory, and Taranto for Allied victory', () => {
    const state = createInitialGameState('tora_1941', 'USSR');
    state.bases.scapa_flow.faction = 'KMS';
    state.bases.san_francisco.faction = 'IJN';
    state.bases.chongqing.faction = 'IJN';
    state.bases.noumea.faction = 'IJN';
    state.activeBattle = initiateBattle(state, 'kms_f1', 'ussr_f1', 'murmansk');
    expect(applyBattleResult(state).winner).toBeNull();
    state.activeBattle.baseCaptured = true;
    expect(applyBattleResult(state).winner).toBe('AXIS');

    const allies = createInitialGameState('tora_1941', 'USSR');
    allies.bases.kure.faction = 'USN';
    allies.bases.taranto.faction = 'RN';
    allies.activeBattle = initiateBattle(allies, 'ussr_f2', 'kms_f1', 'kiel');
    allies.activeBattle.baseCaptured = true;
    expect(applyBattleResult(allies).winner).toBe('ALLIES');
  });

  it('initializes Italy (RM) and China (ROC) with bases, fleets, divisions, and alt-history super ships', () => {
    for (const sc of SCENARIOS) {
      const rmState = createInitialGameState(sc.id, 'RM');
      expect(rmState.bases.taranto.faction).toBe('RM');
      expect(rmState.bases.rome.faction).toBe('RM');
      expect(rmState.bases.tripoli.faction).toBe('RM');
      expect(rmState.fleets.rm_f1.faction).toBe('RM');
      expect(rmState.divisions.rm_div_rome.faction).toBe('RM');
      expect(Object.values(rmState.ships).some((s) => s.blueprintId === 'rm_up41')).toBe(sc.isAltHistory);

      const rocState = createInitialGameState(sc.id, 'ROC');
      expect(rocState.bases.chongqing.faction).toBe('ROC');
      expect(rocState.bases.kunming.faction).toBe('ROC');
      expect(rocState.bases.changsha.faction).toBe('ROC');
      expect(rocState.bases.xian.faction).toBe('ROC');
      expect(rocState.bases.fuzhou.faction).toBe('ROC');
      expect(rocState.bases.beiping.faction).toBe(sc.id === 'marco_polo_1937' ? 'ROC' : 'IJN');
      expect(rocState.fleets.roc_f1.faction).toBe('ROC');
      expect(rocState.divisions.roc_div_chongqing.faction).toBe('ROC');
      expect(Object.values(rocState.ships).some((s) => s.blueprintId === 'roc_kunlun')).toBe(sc.isAltHistory);

      const fraState = createInitialGameState(sc.id, 'FRA');
      expect(fraState.bases.noumea.faction).toBe('FRA');
      expect(fraState.fleets.fra_f1.faction).toBe('FRA');
      expect(fraState.fleets.fra_f2.faction).toBe('FRA');
      expect(fraState.divisions.fra_gar_noumea.faction).toBe('FRA');
      expect(Object.values(fraState.ships).some((s) => s.blueprintId === 'fra_alsace')).toBe(sc.isAltHistory);
    }
  });

  it('initializes 1937.06 pre-war Marco Polo Bridge scenario with historical territory, zero tech, and pre-war fleets', () => {
    const state = createInitialGameState('marco_polo_1937', 'ROC');
    expect(state.startDate).toEqual({ year: 1937, month: 6, day: 1 });
    expect(state.bases.shanghai.faction).toBe('ROC');
    expect(state.bases.beiping.faction).toBe('ROC');
    expect(state.bases.mukden.faction).toBe('IJN');
    expect(state.bases.harbin.faction).toBe('IJN');
    expect(state.bases.dalian.faction).toBe('IJN');
    expect(state.bases.brest.faction).toBe('FRA');
    expect(state.bases.bergen.faction).toBe('FRA');
    expect(state.bases.narvik.faction).toBe('FRA');
    expect(state.bases.warsaw.faction).toBe('FRA');
    expect(state.bases.dakar.faction).toBe('FRA');
    expect(state.bases.noumea.faction).toBe('FRA');
    expect(state.bases.balikpapan.faction).toBe('FRA');

    for (const fac of ALL_FACTIONS) {
      expect(state.factions[fac].completedTechIds).toEqual([]);
    }
    const blueprints = new Set(Object.values(state.ships).map((s) => s.blueprintId));
    expect(blueprints.has('ijn_yamato')).toBe(false);
    expect(blueprints.has('usn_iowa')).toBe(false);
    expect(blueprints.has('usn_essex')).toBe(false);
    expect(blueprints.has('rm_littorio')).toBe(false);

    for (const fleet of Object.values(state.fleets)) {
      expect(state.bases[fleet.baseId!].faction).toBe(fleet.faction);
    }
    for (const div of Object.values(state.divisions)) {
      expect(state.bases[div.baseId!].faction).toBe(div.faction);
    }
  });

  it('upgrades a four-power save without resetting existing progress', () => {
    const old = createInitialGameState('midway_1942', 'RN');
    old.dayCount = 137;
    old.bases.narvik.faction = 'RN';
    old.bases.narvik.neighbors = ['bergen', 'scapa_flow'];
    const raw = JSON.stringify(old, (key, value) =>
      key === 'USSR' || value?.faction === 'USSR' ? undefined : value);
    vi.stubGlobal('localStorage', { getItem: () => raw });
    try {
      expect(useGameStore.getState().loadGame()).toBe(true);
      const loaded = useGameStore.getState();
      expect(loaded.bases.narvik.faction).toBe('RN');
      expect(loaded.bases.narvik.neighbors).toContain('murmansk');
      expect(loaded.fleets.ussr_f1.shipIds.every((id) => loaded.ships[id]?.faction === 'USSR')).toBe(true);
      expect(advanceOneDay({ ...loaded, speed: 1 }).dayCount).toBe(138);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('Ground combat (Amphibious & Overland)', () => {
  it('transitions an amphibious INVADE battle from SURFACE into multi-round LAND combat only when LST + embarked division are aboard, then disembarks the division on capture', () => {
    let state = createInitialGameState('tora_1941', 'IJN');
    useGameStore.setState(state);
    // Embark Kure garrison division onto ijn_f1 (which has a starter LST)
    useGameStore.getState().embarkDivision('ijn_f1', 'ijn_gar_kure');
    state = useGameStore.getState();
    expect(state.fleets.ijn_f1.embarkedDivisionIds).toContain('ijn_gar_kure');
    expect(state.divisions.ijn_gar_kure.embarkedFleetId).toBe('ijn_f1');

    state.fleets.ijn_f1.mission = 'INVADE';
    state.bases.wake.fortLevel = 1;

    const battle = initiateBattle(state, 'ijn_f1', null, 'wake');
    state = { ...state, activeBattle: battle };
    state = { ...state, activeBattle: advanceBattlePhase(state) }; // RECON -> AIR
    state = { ...state, activeBattle: advanceBattlePhase(state, 'ALL_OUT') }; // AIR -> SURFACE
    expect(state.activeBattle!.phase).toBe('SURFACE');
    expect(canEnterLandPhase(state, state.activeBattle!)).toBe(true);

    // SURFACE -> LAND
    state = { ...state, activeBattle: advanceBattlePhase(state) };
    expect(state.activeBattle!.phase).toBe('LAND');
    expect(state.activeBattle!.landBattle?.mode).toBe('AMPHIBIOUS');
    expect(state.activeBattle!.landBattle!.attackerTroops).toBeGreaterThan(100);

    // Resolve ground combat rounds until RESULT
    let guard = 0;
    while (state.activeBattle!.phase === 'LAND' && guard < 5) {
      state = {
        ...state,
        activeBattle: advanceBattlePhase(
          state,
          undefined,
          guard === 0 ? 'SHORE_BARRAGE' : 'ENCIRCLE'
        ),
      };
      guard += 1;
    }

    expect(state.activeBattle!.phase).toBe('RESULT');
    expect(state.activeBattle!.baseCaptured).toBe(true);

    const after = applyBattleResult(state);
    expect(after.activeBattle).toBeNull();
    expect(after.bases.wake.faction).toBe('IJN');
    // Embarked division physically landed on Wake Island!
    expect(after.divisions.ijn_gar_kure.baseId).toBe('wake');
    expect(after.divisions.ijn_gar_kure.embarkedFleetId).toBeNull();
    expect(after.fleets.ijn_f1.embarkedDivisionIds).toEqual([]);
  });

  it('prevents naval shore bombardment (BOMBARD) from capturing an enemy base without an amphibious INVADE landing', () => {
    let state = createInitialGameState('tora_1941', 'IJN');
    state.fleets.ijn_f1.mission = 'BOMBARD';
    state.bases.wake.fortLevel = 1;

    const battle = initiateBattle(state, 'ijn_f1', null, 'wake');
    state = { ...state, activeBattle: battle };
    state = { ...state, activeBattle: advanceBattlePhase(state) }; // RECON -> AIR
    state = { ...state, activeBattle: advanceBattlePhase(state, 'ALL_OUT') }; // AIR -> SURFACE
    expect(canEnterLandPhase(state, state.activeBattle!)).toBe(false);

    // SURFACE -> RESULT directly (no LAND phase, no capture)
    state = { ...state, activeBattle: advanceBattlePhase(state) };
    expect(state.activeBattle!.phase).toBe('RESULT');
    expect(state.activeBattle!.baseCaptured).toBe(false);

    const after = applyBattleResult(state);
    expect(after.bases.wake.faction).toBe('USN');
  });

  it('allows direct division overland redeployment', () => {
    const state = createInitialGameState('tora_1941', 'IJN');

    // Redeploy IJN division overland from Kure -> Yokosuka
    useGameStore.setState(state);
    useGameStore.getState().dispatchDivision('ijn_gar_kure', 'yokosuka');
    expect(useGameStore.getState().divisions['ijn_gar_kure'].mission).toBe('MARCH');
    expect(useGameStore.getState().divisions['ijn_gar_kure'].targetBaseId).toBe('yokosuka');
  });
});
