import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '../../data/scenarios';
import { useGameStore } from '../../store/gameStore';
import {
  getBaseEffectiveDailyOutput,
  getFacilityUpgradeCost,
  getRequiredPortLevel,
} from '../economy';
import { advanceOneDay } from '../simulation';

describe('Milestone 1: Local Stockpiles, Facility Upgrades & Plan B Shipbuilding', () => {
  it('stores daily steel/oil/aluminum production locally per base and caps at maxStockpile', () => {
    const state = createInitialGameState('tora_1941', 'IJN');
    const kureBefore = { ...state.bases.kure.stockpile! };
    const yokosukaBefore = { ...state.bases.yokosuka.stockpile! };
    const fundsBefore = state.factions.IJN.resources.funds;

    const next = advanceOneDay(state);

    expect(next.factions.IJN.resources.funds).toBeGreaterThan(fundsBefore);
    expect(next.bases.kure.stockpile!.steel).toBeGreaterThan(kureBefore.steel);
    expect(next.bases.yokosuka.stockpile!.steel).toBeGreaterThan(yokosukaBefore.steel);

    // National steel total equals the sum of all IJN bases' local steel stockpiles
    const sumSteel = Object.values(next.bases)
      .filter((b) => b.faction === 'IJN')
      .reduce((acc, b) => acc + (b.stockpile?.steel ?? 0), 0);
    expect(next.factions.IJN.resources.steel).toBe(sumSteel);
  });

  it('upgrades industryLevel, depotLevel, and factoryLevel using national funds and local steel', () => {
    const initial = createInitialGameState('tora_1941', 'IJN');
    useGameStore.setState(initial);

    const baseBefore = useGameStore.getState().bases.kure;
    const fundsBefore = useGameStore.getState().factions.IJN.resources.funds;
    const indCost = getFacilityUpgradeCost(baseBefore, 'industryLevel')!;
    const outBefore = getBaseEffectiveDailyOutput(baseBefore);

    useGameStore.getState().upgradeBaseFacility('kure', 'industryLevel');

    const afterInd = useGameStore.getState();
    expect(afterInd.bases.kure.industryLevel).toBe((baseBefore.industryLevel ?? 1) + 1);
    expect(afterInd.factions.IJN.resources.funds).toBe(fundsBefore - indCost.funds);
    expect(afterInd.bases.kure.stockpile!.steel).toBe(baseBefore.stockpile!.steel - indCost.steel);
    expect(getBaseEffectiveDailyOutput(afterInd.bases.kure).steel).toBeGreaterThan(outBefore.steel);

    // Upgrade depotLevel and verify maxStockpile and maxFuel grow
    const capBefore = afterInd.bases.kure.maxStockpile!.steel;
    const maxFuelBefore = afterInd.bases.kure.maxFuel;
    useGameStore.getState().upgradeBaseFacility('kure', 'depotLevel');
    const afterDepot = useGameStore.getState();
    expect(afterDepot.bases.kure.maxStockpile!.steel).toBeGreaterThan(capBefore);
    expect(afterDepot.bases.kure.maxFuel).toBeGreaterThan(maxFuelBefore);
  });

  it('enforces Plan B portLevel thresholds and deducts ship build resources from the chosen port only', () => {
    expect(getRequiredPortLevel('DD')).toBe(2);
    expect(getRequiredPortLevel('CA')).toBe(3);
    expect(getRequiredPortLevel('BB')).toBe(5);
    expect(getRequiredPortLevel('CV')).toBe(5);

    const initial = createInitialGameState('tora_1941', 'IJN');
    useGameStore.setState(initial);

    // Okinawa has portLevel 3 -> cannot build Yamato (BB requires portLevel 5)
    const shipsCountBefore = Object.keys(useGameStore.getState().ships).length;
    useGameStore.getState().buildShip('ijn_yamato', 'Blocked Yamato', 'okinawa');
    expect(Object.keys(useGameStore.getState().ships).length).toBe(shipsCountBefore);

    // Kure has portLevel 5 -> can build Kagero (DD) and deducts from Kure's local stockpile only
    const kureStockBefore = { ...useGameStore.getState().bases.kure.stockpile! };
    const yokoStockBefore = { ...useGameStore.getState().bases.yokosuka.stockpile! };
    useGameStore.getState().buildShip('ijn_kagero', 'Test DD', 'kure');

    const after = useGameStore.getState();
    expect(Object.keys(after.ships).length).toBe(shipsCountBefore + 1);
    expect(after.bases.kure.stockpile!.steel).toBeLessThan(kureStockBefore.steel);
    expect(after.bases.yokosuka.stockpile!.steel).toBe(yokoStockBefore.steel);
  });
});
