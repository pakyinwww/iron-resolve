import { describe, expect, it, vi } from 'vitest';
import { useGameStore } from '../../store/gameStore';
import { createInitialGameState } from '../../data/scenarios';
import { dispatchLand, settleLand } from '../landTransport';
import { advanceOneDay } from '../simulation';

describe('land transport', () => {
  it('restores shipments and supports saves made before land transport', () => {
    let saved = '';
    const previous = useGameStore.getState();
    vi.stubGlobal('localStorage', {
      getItem: () => saved,
      setItem: (_key: string, value: string) => { saved = value; },
    });
    try {
      previous.startScenario('tora_1941', 'IJN');
      previous.sendLand('honshu', false);
      expect(previous.saveGame()).toBe(true);
      previous.startScenario('midway_1942', 'USN');
      expect(previous.loadGame()).toBe(true);
      expect(useGameStore.getState().landShipments[0].arrival).toBe(4);
      const old = JSON.parse(saved);
      delete old.landShipments;
      saved = JSON.stringify(old);
      expect(previous.loadGame()).toBe(true);
      expect(useGameStore.getState().landShipments).toEqual([]);
    } finally {
      useGameStore.setState(previous, true);
      vi.unstubAllGlobals();
    }
  });

  it('debits once, blocks counter-traffic and delivers after three days', () => {
    const state = createInitialGameState('tora_1941', 'IJN');
    const sent = { ...state, ...dispatchLand(state, 'honshu', false) };
    expect(sent.bases.kure.fuel).toBe(state.bases.kure.fuel - 600);
    expect(sent.bases.kure.ammo).toBe(state.bases.kure.ammo - 400);
    expect(dispatchLand(sent, 'honshu', true)).toEqual({});
    expect(dispatchLand(sent, 'continental', false)).toEqual({});
    const before = advanceOneDay(advanceOneDay(sent));
    expect(before.landShipments).toHaveLength(1);
    const delivered = advanceOneDay(before);
    expect(delivered.landShipments).toEqual([]);
    expect(delivered.bases.yokosuka.fuel).toBe(before.bases.yokosuka.fuel + 600);
    expect(delivered.telegrams.some(msg => msg.category === 'LOGISTICS')).toBe(true);
    expect(before.landShipments).toHaveLength(1);
  });

  it('limits reverse shipments by space and returns overflow', () => {
    const state = createInitialGameState('tora_1941', 'IJN');
    const { kure, yokosuka } = state.bases;
    kure.fuel = kure.maxFuel;
    kure.ammo = kure.maxAmmo;
    expect(dispatchLand(state, 'honshu', true)).toEqual({});
    kure.ammo -= 100;
    const sent = { ...state, ...dispatchLand(state, 'honshu', true) };
    expect(sent.landShipments[0]).toMatchObject({ fuel: 0, ammo: 100 });
    sent.dayCount += 3;
    sent.bases.kure.ammo += 25;
    expect(settleLand(sent, () => {})).toEqual([]);
    expect(sent.bases.kure.ammo).toBe(kure.maxAmmo);
    expect(sent.bases.yokosuka.ammo).toBe(yokosuka.ammo - 75);
  });

  it('refunds depot resources if a port falls and never supplies the captor', () => {
    const state = createInitialGameState('tora_1941', 'RN');
    const original = state.factions.RN.resources;
    expect(dispatchLand(state, 'australia', true)).toEqual({});
    const sent = { ...state, ...dispatchLand(state, 'australia', false) };
    expect(sent.factions.RN.resources.oil).toBe(original.oil - 600);
    expect(sent.factions.RN.resources.steel).toBe(original.steel - 400);
    const port = sent.bases.sydney;
    const fuel = port.fuel;
    port.faction = 'IJN';
    expect(settleLand(sent, (_, cut) => expect(cut).toBe(true))).toEqual([]);
    expect(sent.factions.RN.resources).toEqual(original);
    expect(port.fuel).toBe(fuel);
  });

  it('supports railway upgrades that accelerate travel and overland Dijkstra routing across inland cities', async () => {
    const { findLandRoute, getEffectiveLineDays, getRailUpgradeCost, LAND_LINES } = await import('../landTransport');
    const initial = createInitialGameState('tora_1941', 'USN');
    useGameStore.setState(initial);

    // Pathfinding from San Francisco -> Denver -> Chicago -> New York
    const route = findLandRoute(initial.bases, 'san_francisco', 'new_york', 'USN', initial.landLineStates);
    expect(route).toEqual(['san_francisco', 'denver', 'chicago', 'new_york']);

    // Pathfinding in East Asia: Mukden -> Beiping -> Shanghai (1941 IJN) & Xi'an -> Beiping -> Shanghai (1937 ROC)
    const ijnRoute = findLandRoute(initial.bases, 'mukden', 'shanghai', 'IJN', initial.landLineStates);
    expect(ijnRoute).toEqual(['mukden', 'beiping', 'shanghai']);
    const preWar = createInitialGameState('marco_polo_1937', 'ROC');
    const rocRoute = findLandRoute(preWar.bases, 'xian', 'shanghai', 'ROC', preWar.landLineStates);
    expect(rocRoute).toEqual(['xian', 'beiping', 'shanghai']);

    // Middle East overland corridor: Bombay -> Baghdad -> Beirut -> Cairo (1941 RN)
    const rnRoute = findLandRoute(initial.bases, 'bombay', 'cairo', 'RN', initial.landLineStates);
    expect(rnRoute).toEqual(['bombay', 'baghdad', 'beirut', 'cairo']);

    // Upgrade railway on sf_denver (PLATEAU, initial Lv.1 -> Lv.2)
    const line = LAND_LINES.find((l) => l.id === 'sf_denver')!;
    const daysBefore = getEffectiveLineDays(line, 1);
    const cost = getRailUpgradeCost(line, 1)!;
    expect(cost.nextLevel).toBe(2);

    useGameStore.getState().upgradeLandLineRail('sf_denver');
    let st: ReturnType<typeof createInitialGameState> = useGameStore.getState();
    expect(st.landLineStates.sf_denver.upgradingDaysLeft).toBe(cost.buildDays);

    for (let i = 0; i < cost.buildDays; i++) {
      st = advanceOneDay(st);
    }
    expect(st.landLineStates.sf_denver.railLevel).toBe(2);
    expect(st.landLineStates.sf_denver.upgradingDaysLeft).toBe(0);
    expect(getEffectiveLineDays(line, 2)).toBeLessThan(daysBefore);
  });
});
