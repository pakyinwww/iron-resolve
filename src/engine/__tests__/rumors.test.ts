import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '../../data/scenarios';
import { generatePeriodicRumor, MAX_RUMORS, pushRumor, RUMOR_INTERVAL_DAYS } from '../rumors';
import { advanceOneDay } from '../simulation';

describe('Wartime Rumors & World Press Engine', () => {
  it('seeds initial scenario rumors on Day 1 without routine system notifications', () => {
    const state = createInitialGameState('tora_1941', 'USN');
    expect(state.rumors).toBeDefined();
    expect(state.rumors!.length).toBeGreaterThanOrEqual(2);
    expect(state.rumors!.some((r) => r.category === 'WORLD')).toBe(true);
    expect(state.rumors!.some((r) => r.category === 'GOSSIP')).toBe(true);
  });

  it('generates periodic rumors on interval days and appends them during simulation', () => {
    let state = createInitialGameState('tora_1941', 'USN');
    const initialCount = state.rumors!.length;

    // Non-interval day returns null
    expect(generatePeriodicRumor(state, 2, '1941年12月02日')).toBeNull();

    // Advance RUMOR_INTERVAL_DAYS days (from day 1 to day 1 + RUMOR_INTERVAL_DAYS)
    for (let i = 0; i < RUMOR_INTERVAL_DAYS; i++) {
      state = advanceOneDay(state);
      if (state.activeBattle) {
        state = { ...state, activeBattle: null };
      }
    }

    expect(state.rumors!.length).toBeGreaterThan(initialCount);
  });

  it('caps the rumors list at MAX_RUMORS', () => {
    let list = createInitialGameState('tora_1941', 'USN').rumors!;
    for (let i = 0; i < MAX_RUMORS + 15; i++) {
      list = pushRumor(list, {
        day: i + 1,
        dateStr: `Day ${i + 1}`,
        title: `Rumor ${i}`,
        body: `Body ${i}`,
        source: 'Test',
        category: 'GOSSIP',
      });
    }
    expect(list.length).toBe(MAX_RUMORS);
  });
});
