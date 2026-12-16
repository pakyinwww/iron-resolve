import { afterEach, describe, expect, it } from 'vitest';
import { ADMIRAL_TEMPLATES } from '../../data/admirals';
import { BASE_TEMPLATES } from '../../data/bases';
import { createInitialGameState, formatGameDate } from '../../data/scenarios';
import { initiateBattle } from '../../engine/battle';
import i18n from '../index';
import {
  getAdmiralName,
  getBaseName,
  getFactionName,
  getFleetName,
  getShipNameByString,
} from '../helpers';

describe('i18n localization (zh-Hant & en)', () => {
  afterEach(async () => {
    await i18n.changeLanguage('zh-Hant');
  });

  it('translates bases, admirals, fleets, ships, and dates when switching between zh-Hant and en', async () => {
    await i18n.changeLanguage('zh-Hant');
    expect(formatGameDate({ year: 1941, month: 12, day: 1 }, 1)).toBe('1941年12月01日');
    expect(getBaseName(BASE_TEMPLATES[0])).toBe('斯卡帕灣');
    expect(getAdmiralName(ADMIRAL_TEMPLATES[0])).toBe('山本五十六');
    expect(getFleetName({ id: 'ijn_f1', name: '第一機動艦隊' })).toBe('第一機動艦隊');
    expect(getShipNameByString('大和')).toBe('大和');

    await i18n.changeLanguage('en');
    expect(formatGameDate({ year: 1941, month: 12, day: 1 }, 1)).toBe('Dec 01, 1941');
    expect(getBaseName(BASE_TEMPLATES[0])).toBe('Scapa Flow');
    expect(getAdmiralName(ADMIRAL_TEMPLATES[0])).toBe('Isoroku Yamamoto');
    expect(getFleetName({ id: 'ijn_f1', name: '第一機動艦隊' })).toBe('1st Carrier Strike Force');
    expect(getShipNameByString('大和')).toBe('Yamato');
    expect(getShipNameByString('Custom Warship')).toBe('Custom Warship');
  });

  it('generates localized telegrams, government names, and battle logs in English', async () => {
    await i18n.changeLanguage('en');
    const state = createInitialGameState('tora_1941', 'USN');
    expect(state.telegrams[0].title).toContain('Mobilized');
    expect(getFactionName('USN')).toBe('United States Government');
    expect(state.factions.USN.currentOperation?.title).toBe('Capture Truk Lagoon');

    const battle = initiateBattle(state, 'usn_f1', 'ijn_f1', null);
    expect(battle.locationName).toBe('Open Ocean');
    expect(battle.logs[0].text).toContain('[CONTACT]');
  });
});
