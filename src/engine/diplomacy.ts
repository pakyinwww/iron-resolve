import i18n from '../i18n';
import { getFactionName } from '../i18n/helpers';
import {
  Faction,
  GameState,
  getInitialWarPairs,
  isNeutral,
  makeWarPairKey,
  TelegramMessage,
} from '../types/game';

export interface HistoricalWarDeclaration {
  aggressor: Faction;
  targets: Faction[];
}

export interface HistoricalWarEvent {
  id: string;
  date: { year: number; month: number; day: number };
  titleKey: string;
  bodyKey: string;
  declarations: HistoricalWarDeclaration[];
}

export const HISTORICAL_WAR_EVENTS: HistoricalWarEvent[] = [
  {
    id: 'ww2_europe_1939',
    date: { year: 1939, month: 9, day: 1 },
    titleKey: 'telegrams.histWw2EuropeTitle',
    bodyKey: 'telegrams.histWw2EuropeBody',
    declarations: [{ aggressor: 'KMS', targets: ['FRA', 'RN'] }],
  },
  {
    id: 'italy_enters_1940',
    date: { year: 1940, month: 6, day: 10 },
    titleKey: 'telegrams.histItalyEntersTitle',
    bodyKey: 'telegrams.histItalyEntersBody',
    declarations: [{ aggressor: 'RM', targets: ['FRA', 'RN'] }],
  },
  {
    id: 'barbarossa_1941',
    date: { year: 1941, month: 6, day: 22 },
    titleKey: 'telegrams.histBarbarossaTitle',
    bodyKey: 'telegrams.histBarbarossaBody',
    declarations: [
      { aggressor: 'KMS', targets: ['USSR'] },
      { aggressor: 'RM', targets: ['USSR'] },
    ],
  },
  {
    id: 'pacific_war_1941',
    date: { year: 1941, month: 12, day: 7 },
    titleKey: 'telegrams.histPacificWarTitle',
    bodyKey: 'telegrams.histPacificWarBody',
    declarations: [
      { aggressor: 'IJN', targets: ['USN', 'RN', 'FRA'] },
      { aggressor: 'KMS', targets: ['USN', 'ROC'] },
      { aggressor: 'RM', targets: ['USN', 'ROC'] },
    ],
  },
  {
    id: 'august_storm_1945',
    date: { year: 1945, month: 8, day: 9 },
    titleKey: 'telegrams.histAugustStormTitle',
    bodyKey: 'telegrams.histAugustStormBody',
    declarations: [{ aggressor: 'USSR', targets: ['IJN'] }],
  },
];

function toUtcMs(d: { year: number; month: number; day: number }): number {
  return Date.UTC(d.year, d.month - 1, d.day);
}

export function getGameDateMs(
  startDate: { year: number; month: number; day: number },
  dayCount: number
): number {
  const d = new Date(toUtcMs(startDate));
  d.setUTCDate(d.getUTCDate() + (dayCount - 1));
  return d.getTime();
}

export function declareWarPair(
  currentWarPairs: string[] | undefined,
  scenarioId: string,
  a: Faction,
  b: Faction
): { warPairs: string[]; changed: boolean } {
  const basePairs = [...(currentWarPairs ?? getInitialWarPairs(scenarioId))];
  if (!isNeutral(a, b, scenarioId, basePairs)) {
    return { warPairs: basePairs, changed: false };
  }
  const key = makeWarPairKey(a, b);
  basePairs.push(key);
  return { warPairs: basePairs, changed: true };
}

export function processHistoricalDiplomacy(
  state: Pick<
    GameState,
    'scenarioId' | 'playerFaction' | 'startDate' | 'diplomacyMode' | 'warPairs' | 'triggeredDiplomacyEvents'
  >,
  nextDay: number,
  dateStr: string
): {
  warPairs: string[];
  triggeredDiplomacyEvents: string[];
  telegrams: TelegramMessage[];
} {
  let warPairs = [...(state.warPairs ?? getInitialWarPairs(state.scenarioId))];
  const triggered = [...(state.triggeredDiplomacyEvents ?? [])];
  const telegrams: TelegramMessage[] = [];

  if ((state.diplomacyMode ?? 'HISTORICAL') !== 'HISTORICAL') {
    return { warPairs, triggeredDiplomacyEvents: triggered, telegrams };
  }

  const startMs = toUtcMs(state.startDate);
  const currentMs = getGameDateMs(state.startDate, nextDay);

  for (const event of HISTORICAL_WAR_EVENTS) {
    if (triggered.includes(event.id)) continue;
    const eventMs = toUtcMs(event.date);
    if (eventMs <= startMs) {
      triggered.push(event.id);
      continue;
    }
    if (currentMs < eventMs) continue;

    triggered.push(event.id);
    const openedLabels: string[] = [];

    for (const decl of event.declarations) {
      // Only AI aggressors auto-declare war; the player decides their own war declarations
      if (decl.aggressor === state.playerFaction) continue;
      for (const target of decl.targets) {
        const res = declareWarPair(warPairs, state.scenarioId, decl.aggressor, target);
        if (res.changed) {
          warPairs = res.warPairs;
          openedLabels.push(`${getFactionName(decl.aggressor)} ⚔ ${getFactionName(target)}`);
        }
      }
    }

    if (openedLabels.length > 0) {
      telegrams.push({
        id: `tg_dipl_${event.id}_${nextDay}`,
        day: nextDay,
        dateStr,
        title: i18n.t(event.titleKey),
        body: i18n.t(event.bodyKey, { pairs: openedLabels.join('、') }),
        category: 'COUNCIL',
        read: false,
      });
    }
  }

  return { warPairs, triggeredDiplomacyEvents: triggered, telegrams };
}
