import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '../../data/scenarios';
import { isHostile, isNeutral } from '../../types/game';
import { declareWarPair, processHistoricalDiplomacy } from '../diplomacy';

describe('1937 neutrality and dynamic diplomacy', () => {
  it('starts 1937 scenario with only IJN vs ROC at war and all other cross-bloc pairs neutral', () => {
    const state = createInitialGameState('marco_polo_1937', 'USN', 'HISTORICAL');

    expect(isHostile('IJN', 'ROC', state.scenarioId, state.warPairs)).toBe(true);
    expect(isNeutral('IJN', 'ROC', state.scenarioId, state.warPairs)).toBe(false);

    expect(isNeutral('IJN', 'USN', state.scenarioId, state.warPairs)).toBe(true);
    expect(isNeutral('IJN', 'RN', state.scenarioId, state.warPairs)).toBe(true);
    expect(isNeutral('IJN', 'FRA', state.scenarioId, state.warPairs)).toBe(true);
    expect(isNeutral('IJN', 'USSR', state.scenarioId, state.warPairs)).toBe(true);

    expect(isNeutral('KMS', 'RN', state.scenarioId, state.warPairs)).toBe(true);
    expect(isNeutral('KMS', 'FRA', state.scenarioId, state.warPairs)).toBe(true);
    expect(isNeutral('KMS', 'USSR', state.scenarioId, state.warPairs)).toBe(true);
    expect(isNeutral('KMS', 'USN', state.scenarioId, state.warPairs)).toBe(true);
    expect(isNeutral('RM', 'RN', state.scenarioId, state.warPairs)).toBe(true);
    expect(isHostile('KMS', 'RN', state.scenarioId, state.warPairs)).toBe(false);
  });

  it('preserves 1941/1942 Soviet-Japanese neutrality and 1943 total war', () => {
    const s41 = createInitialGameState('tora_1941', 'USN');
    expect(isNeutral('IJN', 'USSR', s41.scenarioId, s41.warPairs)).toBe(true);
    expect(isHostile('IJN', 'USN', s41.scenarioId, s41.warPairs)).toBe(true);
    expect(isHostile('KMS', 'RN', s41.scenarioId, s41.warPairs)).toBe(true);

    const s43 = createInitialGameState('iron_ocean_1943', 'USN');
    expect(isNeutral('IJN', 'USSR', s43.scenarioId, s43.warPairs)).toBe(false);
    expect(isHostile('IJN', 'USSR', s43.scenarioId, s43.warPairs)).toBe(true);
  });

  it('allows manual war declaration between neutral factions', () => {
    const state = createInitialGameState('marco_polo_1937', 'USN', 'AHISTORICAL');
    expect(isNeutral('USN', 'IJN', state.scenarioId, state.warPairs)).toBe(true);

    const res = declareWarPair(state.warPairs, state.scenarioId, 'USN', 'IJN');
    expect(res.changed).toBe(true);
    expect(isNeutral('USN', 'IJN', state.scenarioId, res.warPairs)).toBe(false);
    expect(isHostile('USN', 'IJN', state.scenarioId, res.warPairs)).toBe(true);

    // Repeating declaration is a no-op
    const res2 = declareWarPair(res.warPairs, state.scenarioId, 'USN', 'IJN');
    expect(res2.changed).toBe(false);
  });

  it('triggers AI historical war declarations on historical dates in HISTORICAL mode', () => {
    let state = createInitialGameState('marco_polo_1937', 'USN', 'HISTORICAL');

    // 1937-06-01 to 1939-09-01 is 822 days -> dayCount = 823
    const europeTick = processHistoricalDiplomacy(state, 823, '1939-09-01');
    state = {
      ...state,
      warPairs: europeTick.warPairs,
      triggeredDiplomacyEvents: europeTick.triggeredDiplomacyEvents,
    };
    expect(europeTick.telegrams.length).toBe(1);
    expect(isHostile('KMS', 'FRA', state.scenarioId, state.warPairs)).toBe(true);
    expect(isHostile('KMS', 'RN', state.scenarioId, state.warPairs)).toBe(true);
    expect(isNeutral('RM', 'RN', state.scenarioId, state.warPairs)).toBe(true);
    expect(isNeutral('IJN', 'USN', state.scenarioId, state.warPairs)).toBe(true);

    // 1937-06-01 to 1941-12-07 is 1650 days -> dayCount = 1651
    const pacificTick = processHistoricalDiplomacy(state, 1651, '1941-12-07');
    state = {
      ...state,
      warPairs: pacificTick.warPairs,
      triggeredDiplomacyEvents: pacificTick.triggeredDiplomacyEvents,
    };
    expect(isHostile('RM', 'RN', state.scenarioId, state.warPairs)).toBe(true);
    expect(isHostile('KMS', 'USSR', state.scenarioId, state.warPairs)).toBe(true);
    expect(isHostile('IJN', 'USN', state.scenarioId, state.warPairs)).toBe(true);
    expect(isNeutral('IJN', 'USSR', state.scenarioId, state.warPairs)).toBe(true);
  });

  it('does not force player faction to auto-declare war in HISTORICAL mode', () => {
    const state = createInitialGameState('marco_polo_1937', 'KMS', 'HISTORICAL');
    const europeTick = processHistoricalDiplomacy(state, 823, '1939-09-01');
    expect(isNeutral('KMS', 'FRA', state.scenarioId, europeTick.warPairs)).toBe(true);
    expect(isNeutral('KMS', 'RN', state.scenarioId, europeTick.warPairs)).toBe(true);
  });

  it('keeps AI neutral past historical dates in AHISTORICAL mode', () => {
    const state = createInitialGameState('marco_polo_1937', 'USN', 'AHISTORICAL');
    const tick = processHistoricalDiplomacy(state, 2000, '1942-11-21');
    expect(tick.telegrams.length).toBe(0);
    expect(isNeutral('KMS', 'RN', state.scenarioId, tick.warPairs)).toBe(true);
    expect(isNeutral('IJN', 'USN', state.scenarioId, tick.warPairs)).toBe(true);
    expect(isHostile('IJN', 'ROC', state.scenarioId, tick.warPairs)).toBe(true);
  });
});
