import { describe, expect, it } from 'vitest';
import { getFleetAirGroupInfo } from '../../data/aircraft';
import { createInitialGameState } from '../../data/scenarios';
import { createShipFromBlueprint } from '../../data/ships';
import { advanceBattlePhase, initiateBattle } from '../battle';
import { advanceOneDay } from '../simulation';
import { checkAirstrikeReadiness } from '../tacticalStrike';

describe('Seaplane vs Carrier Aircraft Separation (Plan B)', () => {
  it('assigns seaplanes only to BB/CA/CL and keeps CV/CVL and I-400 as carrier aircraft', () => {
    const yamato = createShipFromBlueprint('ijn_yamato', 'Yamato');
    expect(yamato.airWing.maxCapacity).toBe(0);
    expect(yamato.airWing.fighters).toBe(0);
    expect(yamato.airWing.diveBombers).toBe(0);
    expect(yamato.airWing.torpedoBombers).toBe(0);
    expect(yamato.airWing.maxSeaplanes).toBe(6);
    expect(yamato.airWing.seaplanes).toBe(6);

    const takao = createShipFromBlueprint('ijn_takao', 'Takao');
    expect(takao.airWing.maxCapacity).toBe(0);
    expect(takao.airWing.seaplanes).toBe(3);

    const shokaku = createShipFromBlueprint('ijn_shokaku', 'Shokaku');
    expect(shokaku.airWing.maxCapacity).toBe(78);
    expect(shokaku.airWing.fighters + shokaku.airWing.diveBombers + shokaku.airWing.torpedoBombers).toBe(78);
    expect(shokaku.airWing.maxSeaplanes).toBe(0);
    expect(shokaku.airWing.seaplanes).toBe(0);

    // I-400 remains untouched as carrier submarine
    const i400 = createShipFromBlueprint('ijn_i400', 'I-400');
    expect(i400.airWing.maxCapacity).toBe(18);
    expect(i400.airWing.fighters + i400.airWing.diveBombers + i400.airWing.torpedoBombers).toBe(18);
    expect(i400.airWing.seaplanes).toBe(0);
  });

  it('prevents non-carrier fleets with seaplanes from launching airstrikes', () => {
    const state = createInitialGameState('tora_1941', 'IJN');
    const bbFleet = state.fleets['ijn_f2'];
    // Keep only non-carrier surface warships (BB/CA/CL/DD)
    bbFleet.shipIds = bbFleet.shipIds.filter((id) => {
      const cls = state.ships[id]?.shipClass;
      return cls !== 'CV' && cls !== 'CVL';
    });

    const airInfo = getFleetAirGroupInfo(bbFleet, state.ships, [], 'ALL');
    expect(airInfo.seaplanes).toBeGreaterThan(0);
    expect(airInfo.fighters).toBe(0);
    expect(airInfo.diveBombers).toBe(0);
    expect(airInfo.torpedoBombers).toBe(0);
    expect(airInfo.strikeBombers).toBe(0);
    expect(airInfo.seaplaneModel.id).toBe('ijn_e13a');

    const readiness = checkAirstrikeReadiness(state, bbFleet.id, 'ALL');
    expect(readiness.ok).toBe(false);
    if (!readiness.ok) {
      expect(readiness.reason).toBe('NO_PLANES');
    }
  });

  it('boosts fleet recon score based on embarked seaplanes', () => {
    const stateWithSp = createInitialGameState('tora_1941', 'IJN');
    const stateNoSp = createInitialGameState('tora_1941', 'IJN');

    for (const sid of stateNoSp.fleets['ijn_f2'].shipIds) {
      stateNoSp.ships[sid].airWing.seaplanes = 0;
    }

    const battleWithSp = initiateBattle(stateWithSp, 'ijn_f2', 'usn_f2', null);
    const battleNoSp = initiateBattle(stateNoSp, 'ijn_f2', 'usn_f2', null);

    expect(battleWithSp.attackerReconScore).toBeGreaterThan(battleNoSp.attackerReconScore);
  });

  it('performs ASW depth-charge sweeps with seaplanes against enemy submarines', () => {
    const state = createInitialGameState('tora_1941', 'IJN');
    // Put a single battleship (with 6 seaplanes, no DDs) against an enemy submarine
    const bb = createShipFromBlueprint('ijn_yamato', 'Yamato', { id: 'test_bb', fleetId: 'ijn_f2' });
    bb.ammo = 0; // Disable main guns so any damage to the submarine comes strictly from seaplane ASW
    const sub = createShipFromBlueprint('usn_gato', 'USS Gato', { id: 'test_sub', fleetId: 'usn_f2' });
    state.ships['test_bb'] = bb;
    state.ships['test_sub'] = sub;
    state.fleets['ijn_f2'].shipIds = ['test_bb'];
    state.fleets['usn_f2'].shipIds = ['test_sub'];

    let battle = initiateBattle(state, 'ijn_f2', 'usn_f2', null);
    state.activeBattle = battle;
    // RECON -> AIR (no carrier planes -> no air damage)
    battle = advanceBattlePhase(state, 'ALL_OUT');
    state.activeBattle = battle;
    expect(battle.phase).toBe('AIR');
    expect(battle.defenderShips[0].hp).toBe(sub.maxHp);

    // AIR -> SURFACE (seaplanes perform ASW sweep against enemy SS)
    battle = advanceBattlePhase(state, 'ALL_OUT');
    expect(battle.phase).toBe('SURFACE');
    expect(battle.defenderShips[0].hp).toBeLessThan(sub.maxHp);
    const hasAswLog = battle.logs.some(
      (l) => l.phase === 'SURFACE' && (l.text.includes('反潛') || l.text.includes('ASW'))
    );
    expect(hasAswLog).toBe(true);
  });

  it('replenishes lost seaplanes in port without adding carrier bombers', () => {
    const state = createInitialGameState('tora_1941', 'IJN');
    const bbFleet = state.fleets['ijn_f2'];
    bbFleet.baseId = 'kure';
    bbFleet.mission = 'IDLE';
    const yamatoId = bbFleet.shipIds.find((id) => state.ships[id].blueprintId === 'ijn_yamato')!;
    state.ships[yamatoId].airWing.seaplanes = 2;

    const next = advanceOneDay(state);
    const updated = next.ships[yamatoId];
    expect(updated.airWing.seaplanes).toBeGreaterThan(2);
    expect(updated.airWing.fighters).toBe(0);
    expect(updated.airWing.diveBombers).toBe(0);
    expect(updated.airWing.torpedoBombers).toBe(0);
  });
});
