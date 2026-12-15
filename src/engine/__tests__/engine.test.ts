import { useGameStore } from '../../store/gameStore';
import { describe, expect, it, vi } from 'vitest';
import { createInitialGameState, SCENARIOS } from '../../data/scenarios';
import { ALL_FACTIONS } from '../../types/game';
import {
  advanceBattlePhase,
  applyBattleResult,
  canEnterLandPhase,
  initiateBattle,
  initiateOverlandBattle,
} from '../battle';
import { getOverlandAssaultOptions } from '../landTransport';
import {
  createCouncilSession,
  finalizeCouncil,
  negotiateCouncil,
  setCouncilBudgetShare,
} from '../council';
import { findSeaRoute, getDistance } from '../pathfinding';
import { advanceOneDay } from '../simulation';

describe('IRON RESOLVE Global World Engine', () => {
  it('initializes all 3 scenarios for all 5 global naval powers with 47 world bases', () => {
    for (const sc of SCENARIOS) {
      for (const fac of ALL_FACTIONS) {
        const state = createInitialGameState(sc.id, fac);
        expect(Object.keys(state.bases)).toHaveLength(47);
        expect(Object.keys(state.fleets).length).toBeGreaterThanOrEqual(12);
        expect(Object.keys(state.ships).length).toBeGreaterThanOrEqual(50);
        expect(state.factions[fac].resources.funds).toBeGreaterThan(0);
      }
    }
  });

  it('connects every port through bidirectional sea lanes', () => {
    const { bases } = createInitialGameState('tora_1941', 'USN');
    const reached = new Set(['pearl_harbor']);
    for (const id of reached) {
      const { neighbors } = bases[id];
      expect(new Set(neighbors).size).toBe(neighbors.length);
      for (const neighbor of neighbors) {
        expect(bases[neighbor]?.neighbors, neighbor).toContain(id);
        reached.add(neighbor);
      }
    }
    expect(reached.size).toBe(Object.keys(bases).length);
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

  it('advances daily simulation, accrues resources, burns fuel at sea, and triggers council on day 91', () => {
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

    // Jump to day 90 and verify day 91 triggers quarterly council
    const day90State = { ...day2, dayCount: 90, activeBattle: null, council: null };
    const day91 = advanceOneDay(day90State);
    expect(day91.dayCount).toBe(91);
    expect(day91.council).not.toBeNull();
    expect(day91.speed).toBe(0);
  });

  it('negotiates and finalizes Imperial HQ Council budget allocation', () => {
    let state = createInitialGameState('midway_1942', 'IJN');
    state = { ...state, council: createCouncilSession(state) };
    const beforeFunds = state.factions.IJN.resources.funds;
    const beforeShare = state.council!.navyShare;

    // Use political pressure (+10% share, -15 political capital)
    state = negotiateCouncil(state, 'POLITICAL_PRESSURE');
    expect(state.council!.navyShare).toBe(Math.min(72, beforeShare + 10));

    state = finalizeCouncil(state, 'midway');
    expect(state.council).toBeNull();
    expect(state.factions.IJN.resources.funds).toBeGreaterThan(beforeFunds);
    expect(state.factions.IJN.currentOperation?.targetBaseId).toBe('midway');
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
    expect(state.factions.USSR.currentOperation?.targetBaseId).toBe('narvik');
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

  it('requires Murmansk for Axis victory and credits Soviet captures', () => {
    const state = createInitialGameState('tora_1941', 'USSR');
    state.bases.scapa_flow.faction = 'KMS';
    state.bases.san_francisco.faction = 'IJN';
    state.activeBattle = initiateBattle(state, 'kms_f1', 'ussr_f1', 'murmansk');
    expect(applyBattleResult(state).winner).toBeNull();
    state.activeBattle.baseCaptured = true;
    expect(applyBattleResult(state).winner).toBe('AXIS');

    const allies = createInitialGameState('tora_1941', 'USSR');
    allies.bases.kure.faction = 'USN';
    allies.activeBattle = initiateBattle(allies, 'ussr_f2', 'kms_f1', 'kiel');
    allies.activeBattle.baseCaptured = true;
    expect(applyBattleResult(allies).winner).toBe('ALLIES');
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
  it('transitions an amphibious INVADE battle from SURFACE into multi-round LAND combat and captures the base', () => {
    let state = createInitialGameState('tora_1941', 'IJN');
    state.fleets.ijn_f1.mission = 'INVADE';
    state.bases.wake.garrison = 140;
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
    expect(after.bases.wake.garrison).toBeGreaterThan(0);
  });

  it('supports overland assaults across contested corridors and respects Soviet-Japanese neutrality', () => {
    const tora = createInitialGameState('tora_1941', 'IJN');
    expect(getOverlandAssaultOptions(tora, 'dalian')).toEqual([]);

    const alt = createInitialGameState('iron_ocean_1943', 'IJN');
    const manchuriaOpts = getOverlandAssaultOptions(alt, 'dalian');
    expect(manchuriaOpts).toHaveLength(1);
    expect(manchuriaOpts[0].toBaseId).toBe('vladivostok');

    // Launch overland offensive in North Africa (KMS Tripoli -> RN Alexandria)
    let state = createInitialGameState('tora_1941', 'KMS');
    const tripoliBefore = state.bases.tripoli.garrison;
    state.bases.alexandria.garrison = 110;
    state.bases.alexandria.fortLevel = 1;

    useGameStore.setState(state);
    useGameStore.getState().launchOverlandAssault('tripoli', 'alexandria');
    let active = useGameStore.getState().activeBattle;
    expect(active).not.toBeNull();
    expect(active!.battleType).toBe('OVERLAND');
    expect(active!.phase).toBe('LAND');
    expect(active!.landBattle?.mode).toBe('OVERLAND');

    // Test WITHDRAW ends immediately without capturing
    const withdrawn = advanceBattlePhase(useGameStore.getState(), undefined, 'WITHDRAW');
    expect(withdrawn.phase).toBe('RESULT');
    expect(withdrawn.baseCaptured).toBe(false);
    expect(withdrawn.landBattle?.outcome).toBe('WITHDRAWN');

    // Run actual offensive to capture
    state = { ...state, activeBattle: initiateOverlandBattle(state, 'tripoli', 'alexandria') };
    let guard = 0;
    while (state.activeBattle!.phase === 'LAND' && guard < 5) {
      state = {
        ...state,
        activeBattle: advanceBattlePhase(state, undefined, 'AIR_SUPPORT'),
      };
      guard += 1;
    }
    expect(state.activeBattle!.phase).toBe('RESULT');
    expect(state.activeBattle!.baseCaptured).toBe(true);

    const after = applyBattleResult(state);
    expect(after.bases.alexandria.faction).toBe('KMS');
    expect(after.bases.tripoli.garrison).toBeLessThan(tripoliBefore);
  });

  it('allows High Command direct Army/Navy budget allocation, garrison recruitment, and overland troop redeployment', () => {
    let state = createInitialGameState('tora_1941', 'IJN');
    state.bases.yokosuka.garrison = 400;
    state = { ...state, council: createCouncilSession(state) };
    state = setCouncilBudgetShare(state, 35);
    expect(state.council!.navyShare).toBe(35);
    expect(state.council!.armyShare).toBe(65);

    const beforeYokosuka = state.bases.yokosuka.garrison;
    state = finalizeCouncil(state, 'manila');
    expect(state.bases.yokosuka.garrison).toBeGreaterThan(beforeYokosuka);

    useGameStore.setState(state);
    const beforeFunds = useGameStore.getState().factions.IJN.resources.funds;
    const beforeGarrison = useGameStore.getState().bases.yokosuka.garrison;
    useGameStore.getState().recruitBaseGarrison('yokosuka', 100);
    expect(useGameStore.getState().bases.yokosuka.garrison).toBe(beforeGarrison + 100);
    expect(useGameStore.getState().factions.IJN.resources.funds).toBe(beforeFunds - 350);

    const kureBefore = useGameStore.getState().bases.kure.garrison;
    const yokoBefore = useGameStore.getState().bases.yokosuka.garrison;
    useGameStore.getState().redeployGarrisonOverland('kure', 'yokosuka', 100);
    expect(useGameStore.getState().bases.kure.garrison).toBe(kureBefore - 100);
    expect(useGameStore.getState().bases.yokosuka.garrison).toBe(yokoBefore + 100);
  });
});
