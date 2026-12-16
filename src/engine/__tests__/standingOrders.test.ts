import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '../../data/scenarios';
import { createShipFromBlueprint } from '../../data/ships';
import { useGameStore } from '../../store/gameStore';
import { advanceOneDay } from '../simulation';
import { shouldTriggerStandingOrder } from '../standingOrders';

describe('Milestone 3: Unified Standing Orders (Sea & Land Logistics)', () => {
  it('triggers EXPORT_EXCESS when origin stock exceeds reserve + threshold, delivers to destination, and returns', () => {
    let state = createInitialGameState('tora_1941', 'IJN');
    // Create a dedicated AO transport fleet docked at Yokosuka with standing order -> Kure (HQ)
    const ao = createShipFromBlueprint('ijn_ao', 'Test Oiler', {
      fleetId: 'ijn_standing_test',
      baseId: 'yokosuka',
      status: 'ACTIVE',
    });
    state.ships[ao.id] = ao;
    state.fleets['ijn_standing_test'] = {
      id: 'ijn_standing_test',
      name: '橫須賀常規輸送隊',
      faction: 'IJN',
      admiralId: null,
      shipIds: [ao.id],
      mission: 'IDLE',
      baseId: 'yokosuka',
      originBaseId: 'yokosuka',
      targetBaseId: null,
      x: state.bases.yokosuka.x,
      y: state.bases.yokosuka.y,
      progress: 0,
      route: [],
      cargoFuel: 0,
      cargoAmmo: 0,
      detected: false,
    };

    // Set Yokosuka steel below trigger threshold (reserve 300 + threshold 800 = 1100)
    state.bases.yokosuka.stockpile!.steel = 500;
    state.bases.kure.stockpile!.steel = 1000;

    useGameStore.setState(state);
    useGameStore.getState().setFleetStandingOrder('ijn_standing_test', {
      enabled: true,
      mode: 'EXPORT_EXCESS',
      originBaseId: 'yokosuka',
      destinationBaseId: 'kure',
      triggerResource: 'steel',
      triggerThreshold: 800,
      reserveAtOrigin: 300,
      cargoFilter: ['steel'],
      pauseOnDanger: true,
    });

    // Day 2: stock is below threshold -> should stay IDLE at Yokosuka
    let st = advanceOneDay(useGameStore.getState());
    expect(st.fleets['ijn_standing_test'].mission).toBe('IDLE');
    expect(st.fleets['ijn_standing_test'].baseId).toBe('yokosuka');

    // Raise Yokosuka steel to 1800 -> exceeds reserve (300) + threshold (800)
    st.bases.yokosuka.stockpile!.steel = 1800;
    const kureSteelBefore = st.bases.kure.stockpile!.steel;

    st = advanceOneDay(st);
    expect(st.fleets['ijn_standing_test'].mission).toBe('SUPPLY');
    expect(st.fleets['ijn_standing_test'].standingOrderLeg).toBe('OUTBOUND');
    expect((st.fleets['ijn_standing_test'].cargo?.steel ?? 0)).toBeGreaterThan(0);

    // Advance until fleet delivers at Kure and returns to Yokosuka
    for (let i = 0; i < 20; i++) {
      st = advanceOneDay(st);
      if (st.fleets['ijn_standing_test'].mission === 'IDLE' && st.fleets['ijn_standing_test'].baseId === 'yokosuka') {
        break;
      }
    }

    expect(st.bases.kure.stockpile!.steel).toBeGreaterThan(kureSteelBefore);
    expect(st.fleets['ijn_standing_test'].baseId).toBe('yokosuka');
    expect(st.fleets['ijn_standing_test'].mission).toBe('IDLE');
  });

  it('evaluates SUPPLY_DEFICIT trigger and pauses automatically if destination changes hands', () => {
    const state = createInitialGameState('tora_1941', 'IJN');
    const order = {
      enabled: true,
      mode: 'SUPPLY_DEFICIT' as const,
      originBaseId: 'kure',
      destinationBaseId: 'yokosuka',
      triggerResource: 'ammo' as const,
      triggerThreshold: 2000,
      reserveAtOrigin: 500,
      cargoFilter: ['ammo' as const],
      pauseOnDanger: true,
    };

    state.bases.yokosuka.ammo = 5000;
    expect(shouldTriggerStandingOrder(order, state.bases.kure, state.bases.yokosuka)).toBe(false);

    state.bases.yokosuka.ammo = 800;
    expect(shouldTriggerStandingOrder(order, state.bases.kure, state.bases.yokosuka)).toBe(true);

    // If destination falls to enemy, fleet pauses standing order safely
    const ao = createShipFromBlueprint('ijn_ao', 'Safety Oiler', {
      fleetId: 'ijn_safety_test',
      baseId: 'kure',
      status: 'ACTIVE',
    });
    state.ships[ao.id] = ao;
    state.fleets['ijn_safety_test'] = {
      id: 'ijn_safety_test',
      name: '安全測試隊',
      faction: 'IJN',
      admiralId: null,
      shipIds: [ao.id],
      mission: 'IDLE',
      baseId: 'kure',
      originBaseId: 'kure',
      targetBaseId: null,
      x: state.bases.kure.x,
      y: state.bases.kure.y,
      progress: 0,
      route: [],
      cargoFuel: 0,
      cargoAmmo: 0,
      standingOrder: order,
      detected: false,
    };
    state.bases.yokosuka.faction = 'USN';

    const next = advanceOneDay(state);
    expect(next.fleets['ijn_safety_test'].standingOrder?.enabled).toBe(false);
    expect(next.fleets['ijn_safety_test'].mission).toBe('IDLE');
  });
});
