import { describe, expect, it } from 'vitest';
import {
  AIRCRAFT_MODELS,
  getBaseTransportInfo,
  refillCarrierFromBaseHangar,
  syncBaseAircraftCounts,
} from '../../data/aircraft';
import { kmToMapPx } from '../../data/landmasses';
import { createRegiment } from '../../data/regiments';
import { createInitialGameState } from '../../data/scenarios';
import { ALL_FACTIONS, ArmyDivision } from '../../types/game';
import {
  estimateAirliftRisk,
  executeAirborneOperation,
  executeManualAirlift,
  stepAirBridgesDaily,
} from '../airTransport';
import { getDivisionStats, TRANSPORTS_PER_PARATROOPER_REGIMENT } from '../army';
import { advanceOneDay } from '../simulation';

describe('Air Transport (A/B) & Paratroopers (C)', () => {
  it('provides at least one historical TRANSPORT aircraft model for every faction', () => {
    for (const fac of ALL_FACTIONS) {
      const models = AIRCRAFT_MODELS.filter((m) => m.faction === fac && m.role === 'TRANSPORT');
      expect(models.length).toBeGreaterThanOrEqual(1);
      for (const m of models) {
        expect(m.cargoCapacity).toBeGreaterThan(0);
        expect(m.combatRadiusPx).toBe(kmToMapPx(m.combatRadiusKm));
        expect(m.combatRadiusPx).toBeGreaterThanOrEqual(kmToMapPx(1000));
      }
    }
  });

  it('tracks landTransports in base hangar and never loads transport aircraft onto carriers', () => {
    const state = createInitialGameState('tora_1941', 'USN');
    const sf = state.bases.san_francisco;
    expect(sf.landTransports ?? 0).toBeGreaterThan(0);

    const carrier = Object.values(state.ships).find(
      (s) => s.faction === 'USN' && s.shipClass === 'CV'
    );
    expect(carrier).toBeDefined();

    const emptyCarrier = {
      ...carrier!,
      airWing: { ...carrier!.airWing, fighters: 0, diveBombers: 0, torpedoBombers: 0, stock: {} },
    };
    const { ship: refilled } = refillCarrierFromBaseHangar(emptyCarrier, sf);
    const loadedTransportIds = Object.keys(refilled.airWing.stock ?? {}).filter(
      (id) => AIRCRAFT_MODELS.find((m) => m.id === id)?.role === 'TRANSPORT'
    );
    expect(loadedTransportIds.length).toBe(0);
  });

  it('executes manual base-to-base airlift across friendly/allied bases and deducts fuel', () => {
    const state = createInitialGameState('tora_1941', 'ROC');
    const from = state.bases.kunming;
    const to = state.bases.chongqing;
    expect(from).toBeDefined();
    expect(to).toBeDefined();

    // Ensure destination has room for ammo & food and origin has surplus
    state.bases.kunming = syncBaseAircraftCounts({
      ...from,
      fuel: 3000,
      ammo: 3000,
      food: 3000,
      aircraftStock: { ...(from.aircraftStock ?? {}), roc_c47: 20 },
    });
    state.bases.chongqing = {
      ...to,
      fuel: 500,
      ammo: 500,
      food: 500,
    };

    const res = executeManualAirlift(
      state,
      'kunming',
      'chongqing',
      ['ammo', 'food'],
      0,
      0,
      () => 0.99
    );

    expect(res.ok).toBe(true);
    expect(res.planesUsed).toBe(20);
    expect(res.deliveredTotal).toBeGreaterThan(0);
    expect(res.nextState.bases.chongqing.ammo).toBeGreaterThan(500);
    expect(res.nextState.bases.chongqing.food!).toBeGreaterThan(500);
    expect(res.nextState.bases.kunming.fuel).toBeLessThan(3000);
  });

  it('calculates interception risk from nearby hostile fighters and mitigates with escort fighters', () => {
    const state = createInitialGameState('tora_1941', 'ROC');
    const from = { ...state.bases.kunming, landFighters: 40 };
    const to = state.bases.chongqing;

    // Isolate a single hostile interceptor base at the midpoint
    for (const b of Object.values(state.bases)) {
      if (b.faction === 'IJN') b.landFighters = 0;
    }
    const hostileBase = Object.values(state.bases).find((b) => b.faction === 'IJN')!;
    state.bases[hostileBase.id] = {
      ...hostileBase,
      x: (from.x + to.x) / 2,
      y: (from.y + to.y) / 2,
      landFighters: 60,
    };

    const unescorted = estimateAirliftRisk(state, from, to, 0, false);
    const escorted = estimateAirliftRisk(state, from, to, 40, false);

    expect(unescorted.enemyFighters).toBeGreaterThanOrEqual(60);
    expect(unescorted.riskPct).toBeGreaterThan(escorted.riskPct);
    expect(escorted.effectiveEscort).toBe(40);
  });

  it('runs automated daily Air Bridges during simulation and honors pauseOnDanger', () => {
    const state = createInitialGameState('tora_1941', 'ROC');
    state.bases.kunming = syncBaseAircraftCounts({
      ...state.bases.kunming,
      fuel: 4000,
      ammo: 4000,
      aircraftStock: { ...(state.bases.kunming.aircraftStock ?? {}), roc_c47: 15 },
    });
    state.bases.chongqing = {
      ...state.bases.chongqing,
      ammo: 200,
    };
    state.airBridges = [
      {
        id: 'ab_hump',
        faction: 'ROC',
        fromBaseId: 'kunming',
        toBaseId: 'chongqing',
        enabled: true,
        allocatedTransports: 10,
        escortFighters: 0,
        cargoFilter: ['ammo'],
        pauseOnDanger: false,
      },
    ];

    const next = advanceOneDay(state);
    expect(next.bases.chongqing.ammo).toBeGreaterThan(200);
    expect(next.airBridges?.[0].lastDelivered).toBeGreaterThan(0);
    expect(next.airBridges?.[0].lastRunDay).toBe(state.dayCount + 1);

    // Now test pauseOnDanger when enemy interception risk >= 25%
    const dangerState = {
      ...next,
      weatherGlobal: 'TYPHOON' as const,
      airBridges: [
        {
          ...next.airBridges![0],
          pauseOnDanger: true,
        },
      ],
    };
    const hostile = Object.values(dangerState.bases).find((b) => b.faction === 'IJN')!;
    dangerState.bases[hostile.id] = {
      ...hostile,
      x: dangerState.bases.chongqing.x + 10,
      y: dangerState.bases.chongqing.y + 10,
      landFighters: 50,
    };
    const afterDanger = stepAirBridgesDaily(dangerState, 3, '1941-12-09', () => 0.5);
    expect(afterDanger.airBridges?.[0].lastDelivered).toBe(0);
  });

  it('supports PARATROOPER divisions for rapid air deployment and airborne assault', () => {
    const state = createInitialGameState('tora_1941', 'KMS');
    const reg1 = createRegiment('PARATROOPER', 'KMS', {
      id: 'reg_para_1',
      baseId: 'berlin',
      divisionId: 'div_para_1',
    });
    const reg2 = createRegiment('PARATROOPER', 'KMS', {
      id: 'reg_para_2',
      baseId: 'berlin',
      divisionId: 'div_para_1',
    });
    const tankReg = createRegiment('ARMOR', 'KMS', {
      id: 'reg_tank_mix',
      baseId: 'berlin',
      divisionId: 'div_mixed',
    });
    state.regiments[reg1.id] = reg1;
    state.regiments[reg2.id] = reg2;
    state.regiments[tankReg.id] = tankReg;

    const paraDiv: ArmyDivision = {
      id: 'div_para_1',
      name: '第7空降師',
      faction: 'KMS',
      regimentIds: [reg1.id, reg2.id],
      mission: 'IDLE',
      baseId: 'berlin',
      originBaseId: 'berlin',
      targetBaseId: null,
      activeLineId: null,
      legDaysTotal: 0,
      legDaysRemaining: 0,
      route: [],
      fuel: 200,
      maxFuel: 200,
      ammo: 200,
      maxAmmo: 200,
      food: 200,
      maxFood: 200,
    };
    const mixedDiv: ArmyDivision = {
      ...paraDiv,
      id: 'div_mixed',
      regimentIds: [reg1.id, tankReg.id],
    };
    state.divisions[paraDiv.id] = paraDiv;
    state.divisions[mixedDiv.id] = mixedDiv;

    const paraStats = getDivisionStats(paraDiv, state.regiments);
    const mixedStats = getDivisionStats(mixedDiv, state.regiments);
    expect(paraStats.isAirborneCapable).toBe(true);
    expect(paraStats.requiredTransportsForAirdrop).toBe(2 * TRANSPORTS_PER_PARATROOPER_REGIMENT);
    expect(mixedStats.isAirborneCapable).toBe(false);

    // Give Berlin enough Ju 52 transports (24+) and fuel
    state.bases.berlin = syncBaseAircraftCounts({
      ...state.bases.berlin,
      fuel: 3000,
      aircraftStock: { ...(state.bases.berlin.aircraftStock ?? {}), kms_ju52: 30 },
    });
    expect(getBaseTransportInfo(state.bases.berlin).totalTransports).toBe(30);

    // 1) Friendly Air Deployment: Berlin -> Kiel
    const deployRes = executeAirborneOperation(state, 'div_para_1', 'kiel', 0, () => 0.99);
    expect(deployRes.ok).toBe(true);
    expect(deployRes.mode).toBe('DEPLOY');
    expect(deployRes.nextState.divisions.div_para_1.baseId).toBe('kiel');

    // 2) Hostile Airborne Assault onto an undefended nearby hostile base
    const hostileTarget = Object.values(state.bases).find((b) => b.faction === 'RN')!;
    state.bases[hostileTarget.id] = {
      ...hostileTarget,
      x: state.bases.berlin.x + 50,
      y: state.bases.berlin.y + 30,
      landFighters: 0,
    };
    // Clear any defenders at that hostile base
    for (const d of Object.values(state.divisions)) {
      if (d.baseId === hostileTarget.id) {
        d.baseId = null;
      }
    }

    const assaultRes = executeAirborneOperation(
      state,
      'div_para_1',
      hostileTarget.id,
      0,
      () => 0.99
    );
    expect(assaultRes.ok).toBe(true);
    expect(assaultRes.mode).toBe('ASSAULT');
    expect(assaultRes.captured).toBe(true);
    expect(assaultRes.nextState.bases[hostileTarget.id].faction).toBe('KMS');
    expect(assaultRes.nextState.divisions.div_para_1.baseId).toBe(hostileTarget.id);
  });
});
