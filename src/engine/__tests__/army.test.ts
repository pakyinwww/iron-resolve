import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '../../data/scenarios';
import { REGIMENT_SPECS } from '../../data/regiments';
import { useGameStore } from '../../store/gameStore';
import { advanceOneDay } from '../simulation';

describe('Milestone 4: Army Divisions, Regiments, Truck Standing Orders & Land Combat', () => {
  it('enforces Plan B factoryLevel for regiment recruitment and deducts from local base stockpile', () => {
    const initial = createInitialGameState('tora_1941', 'KMS');
    useGameStore.setState(initial);

    // Warsaw strongpoint has factoryLevel 1 -> cannot recruit ARMOR (requires Lv.4)
    const regCountBefore = Object.keys(useGameStore.getState().regiments).length;
    useGameStore.getState().buildRegiment('ARMOR', 'warsaw');
    expect(Object.keys(useGameStore.getState().regiments).length).toBe(regCountBefore);

    // Berlin inland city has factoryLevel 5 -> can recruit ARMOR, deducting from Berlin local stock
    const berlinSteelBefore = useGameStore.getState().bases.berlin.stockpile!.steel;
    useGameStore.getState().buildRegiment('ARMOR', 'berlin');
    let st: ReturnType<typeof createInitialGameState> = useGameStore.getState();
    expect(Object.keys(st.regiments).length).toBe(regCountBefore + 1);
    expect(st.bases.berlin.stockpile!.steel).toBe(
      berlinSteelBefore - REGIMENT_SPECS.ARMOR.buildCost.steel
    );

    // Advance buildDays and verify regiment becomes ACTIVE
    const newRegId = Object.keys(st.regiments).find((id) => st.regiments[id].status === 'BUILDING')!;
    for (let i = 0; i < REGIMENT_SPECS.ARMOR.buildDays; i++) {
      st = advanceOneDay(st);
    }
    expect(st.regiments[newRegId].status).toBe('ACTIVE');
  });

  it('runs automated Army Truck standing orders along overland corridors', () => {
    const initial = createInitialGameState('tora_1941', 'USSR');
    // USSR starts with ussr_div2 (2x TRUCK + 1x INFANTRY) at Baku (high oil)
    initial.bases.baku.stockpile!.oil = 2500;
    initial.bases.stalingrad.stockpile!.oil = 300;
    useGameStore.setState(initial);

    useGameStore.getState().setDivisionStandingOrder('ussr_div2', {
      enabled: true,
      mode: 'EXPORT_EXCESS',
      originBaseId: 'baku',
      destinationBaseId: 'stalingrad',
      triggerResource: 'oil',
      triggerThreshold: 500,
      reserveAtOrigin: 300,
      cargoFilter: ['oil'],
      pauseOnDanger: true,
    });

    const stalingradOilBefore = useGameStore.getState().bases.stalingrad.stockpile!.oil;
    let st: ReturnType<typeof createInitialGameState> = advanceOneDay(useGameStore.getState());

    expect(st.divisions['ussr_div2'].mission).toBe('SUPPLY');
    expect(st.divisions['ussr_div2'].standingOrderLeg).toBe('OUTBOUND');
    expect(st.divisions['ussr_div2'].cargo?.oil ?? 0).toBeGreaterThan(0);

    // Advance until delivery & return to Baku
    for (let i = 0; i < 20; i++) {
      st = advanceOneDay(st);
      if (st.divisions['ussr_div2'].mission === 'IDLE' && st.divisions['ussr_div2'].baseId === 'baku') {
        break;
      }
    }

    expect(st.bases.stalingrad.stockpile!.oil).toBeGreaterThan(stalingradOilBefore);
    expect(st.divisions['ussr_div2'].baseId).toBe('baku');
    expect(st.divisions['ussr_div2'].mission).toBe('IDLE');
  });

  it('marches an armored division to attack a hostile strongpoint and captures it', () => {
    const initial = createInitialGameState('tora_1941', 'KMS');
    // Move KMS 1st Panzer Division to Warsaw and clear Smolensk defenders so Panzer captures it
    initial.divisions['kms_div1'].baseId = 'warsaw';
    initial.divisions['kms_div1'].originBaseId = 'warsaw';
    for (const rid of initial.divisions['kms_div1'].regimentIds) {
      initial.regiments[rid].baseId = 'warsaw';
    }
    delete initial.divisions['ussr_gar_smolensk'];
    initial.bases.smolensk.fortLevel = 1;

    useGameStore.setState(initial);
    useGameStore.getState().dispatchDivision('kms_div1', 'smolensk');

    let st: ReturnType<typeof createInitialGameState> = useGameStore.getState();
    expect(st.divisions['kms_div1'].mission).toBe('ATTACK');

    for (let i = 0; i < 10; i++) {
      st = advanceOneDay(st);
      if (st.bases.smolensk.faction === 'KMS') break;
    }

    expect(st.bases.smolensk.faction).toBe('KMS');
    expect(st.divisions['kms_div1'].baseId).toBe('smolensk');
  });

  it('consumes daily food rations and applies starvation attrition when a division runs out of food', () => {
    const initial = createInitialGameState('tora_1941', 'IJN');
    // Put ijn_gar_harbin in a foodless state with 0 base food and 0 division food
    initial.bases.harbin.food = 0;
    initial.bases.harbin.dailyFood = 0;
    initial.divisions.ijn_gar_harbin.food = 0;
    const regId = initial.divisions.ijn_gar_harbin.regimentIds[0];
    const orgBefore = initial.regiments[regId].org;
    const hpBefore = initial.regiments[regId].hp;

    const next = advanceOneDay(initial);
    expect(next.regiments[regId].org).toBeLessThan(orgBefore);
    expect(next.regiments[regId].hp).toBeLessThan(hpBefore);
  });

  it('opens an interactive OVERLAND battle screen when a player division attacks a defended hostile base', () => {
    const initial = createInitialGameState('tora_1941', 'KMS');
    // Move KMS 1st Panzer Division to Warsaw and keep Smolensk defended by USSR garrison
    initial.divisions['kms_div1'].baseId = 'warsaw';
    initial.divisions['kms_div1'].originBaseId = 'warsaw';
    for (const rid of initial.divisions['kms_div1'].regimentIds) {
      initial.regiments[rid].baseId = 'warsaw';
    }
    expect(initial.divisions['ussr_gar_smolensk']).toBeDefined();

    useGameStore.setState(initial);
    useGameStore.getState().dispatchDivision('kms_div1', 'smolensk');

    let st: ReturnType<typeof createInitialGameState> = useGameStore.getState();
    for (let i = 0; i < 10; i++) {
      st = advanceOneDay(st);
      if (st.activeBattle) break;
    }

    expect(st.activeBattle).not.toBeNull();
    expect(st.activeBattle?.battleType).toBe('OVERLAND');
    expect(st.activeBattle?.phase).toBe('LAND');
    expect(st.activeBattle?.landBattle?.mode).toBe('OVERLAND');
    expect(st.activeBattle?.attackerDivisionId).toBe('kms_div1');
    expect(st.speed).toBe(0);

    // Step through land combat rounds via gameStore and finish cleanly
    useGameStore.setState(st);
    let guard = 0;
    while (useGameStore.getState().activeBattle?.phase === 'LAND' && guard < 6) {
      useGameStore.getState().stepBattle(undefined, 'SHORE_BARRAGE');
      guard += 1;
    }
    expect(useGameStore.getState().activeBattle?.phase).toBe('RESULT');
    useGameStore.getState().finishBattle();
    expect(useGameStore.getState().activeBattle).toBeNull();
    expect(useGameStore.getState().divisions['kms_div1'].mission).toBe('IDLE');
  });
});
