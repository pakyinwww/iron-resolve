import i18n from '../i18n';
import {
  getBaseName,
  getBaseRegion,
  getFactionShortName,
  getShipClassLabel,
} from '../i18n/helpers';
import {
  Base,
  Faction,
  Fleet,
  GameState,
  isHostile,
  RumorCategory,
  RumorItem,
} from '../types/game';

export const MAX_RUMORS = 40;
export const RUMOR_INTERVAL_DAYS = 3;

const GOSSIP_KEYS = [
  'shippingInsurance',
  'blackMarketFuel',
  'wolfpackWhisper',
  'neutralDiplomats',
  'radioSilence',
  'acePilotLegend',
  'docksideRationing',
  'monsoonTalk',
] as const;

export function pushRumor(
  list: RumorItem[] | undefined,
  item: Omit<RumorItem, 'id'>
): RumorItem[] {
  const existing = list ?? [];
  const next: RumorItem = {
    ...item,
    id: `rm_${item.day}_${existing.length}_${Math.floor(Math.random() * 10000)}`,
  };
  return [next, ...existing].slice(0, MAX_RUMORS);
}

function pickRandom<T>(arr: T[], rng: () => number): T | null {
  if (arr.length === 0) return null;
  const idx = Math.floor(rng() * arr.length) % arr.length;
  return arr[idx] ?? null;
}

function getFleetSizeDesc(shipCount: number): string {
  if (shipCount >= 6) return i18n.t('rumors.sizeMajor');
  if (shipCount >= 3) return i18n.t('rumors.sizeMedium');
  return i18n.t('rumors.sizeSmall');
}

function buildLiveRumorCandidates(
  state: Pick<
    GameState,
    'playerFaction' | 'scenarioId' | 'warPairs' | 'bases' | 'fleets' | 'ships' | 'divisions'
  >,
  day: number,
  dateStr: string
): Array<Omit<RumorItem, 'id'>> {
  const candidates: Array<Omit<RumorItem, 'id'>> = [];
  const playerFaction = state.playerFaction;
  const scenarioId = state.scenarioId;
  const warPairs = state.warPairs;

  // 1. Foreign / enemy fleet movement rumors
  const movingFleets: Fleet[] = Object.values(state.fleets).filter((fl) => {
    if (fl.faction === playerFaction) return false;
    const activeShips = fl.shipIds.filter((id) => state.ships[id]?.status === 'ACTIVE').length;
    if (activeShips < 2) return false;
    return fl.baseId === null || (fl.targetBaseId !== null && fl.targetBaseId !== fl.baseId);
  });

  for (const fl of movingFleets) {
    const targetBase = fl.targetBaseId ? state.bases[fl.targetBaseId] : null;
    const originBase = fl.baseId ? state.bases[fl.baseId] : null;
    const refBase = targetBase ?? originBase;
    if (!refBase) continue;
    const activeCount = fl.shipIds.filter((id) => state.ships[id]?.status === 'ACTIVE').length;
    const factionLabel = getFactionShortName(fl.faction);
    const baseLabel = getBaseName(refBase);
    candidates.push({
      day,
      dateStr,
      title: i18n.t('rumors.fleetMoveTitle', { faction: factionLabel }),
      body: i18n.t('rumors.fleetMoveBody', {
        faction: factionLabel,
        size: getFleetSizeDesc(activeCount),
        base: baseLabel,
        region: getBaseRegion(refBase),
      }),
      source: i18n.t('rumors.sources.merchant'),
      category: 'RUMOR',
      faction: fl.faction,
      baseId: refBase.id,
    });
  }

  // 2. Enemy / foreign capital ship dockyard whispers
  for (const ship of Object.values(state.ships)) {
    if (ship.faction === playerFaction) continue;
    if (ship.status !== 'BUILDING' || !ship.baseId) continue;
    if (ship.shipClass !== 'BB' && ship.shipClass !== 'CV' && ship.shipClass !== 'CVL') continue;
    const base = state.bases[ship.baseId];
    if (!base) continue;
    const factionLabel = getFactionShortName(ship.faction);
    const baseLabel = getBaseName(base);
    candidates.push({
      day,
      dateStr,
      title: i18n.t('rumors.dockyardTitle', { base: baseLabel }),
      body: i18n.t('rumors.dockyardBody', {
        faction: factionLabel,
        base: baseLabel,
        shipClass: getShipClassLabel(ship.shipClass),
      }),
      source: i18n.t('rumors.sources.dockyard'),
      category: 'RUMOR',
      faction: ship.faction,
      baseId: base.id,
    });
  }

  // 3. Hostile base supply shortage rumors
  const strainedBases: Base[] = Object.values(state.bases).filter((b) => {
    if (b.faction === playerFaction) return false;
    if (!isHostile(playerFaction, b.faction, scenarioId, warPairs)) return false;
    return b.fuel < 600 || b.ammo < 500 || (b.food !== undefined && b.food < 400);
  });

  for (const base of strainedBases) {
    const factionLabel = getFactionShortName(base.faction);
    const baseLabel = getBaseName(base);
    candidates.push({
      day,
      dateStr,
      title: i18n.t('rumors.supplyTitle', { base: baseLabel }),
      body: i18n.t('rumors.supplyBody', {
        faction: factionLabel,
        base: baseLabel,
      }),
      source: i18n.t('rumors.sources.mail'),
      category: 'RUMOR',
      faction: base.faction,
      baseId: base.id,
    });
  }

  // 4. Hostile army troop movement rumors
  for (const div of Object.values(state.divisions ?? {})) {
    if (div.faction === playerFaction) continue;
    const targetId = div.route && div.route.length > 0 ? div.route[div.route.length - 1] : div.targetBaseId;
    if (div.baseId !== null || !targetId) continue;
    const targetBase = state.bases[targetId];
    if (!targetBase) continue;
    const factionLabel = getFactionShortName(div.faction);
    const baseLabel = getBaseName(targetBase);
    candidates.push({
      day,
      dateStr,
      title: i18n.t('rumors.armyMoveTitle', { faction: factionLabel }),
      body: i18n.t('rumors.armyMoveBody', {
        faction: factionLabel,
        base: baseLabel,
      }),
      source: i18n.t('rumors.sources.rail'),
      category: 'RUMOR',
      faction: div.faction,
      baseId: targetBase.id,
    });
  }

  return candidates;
}

function buildGossipRumor(
  day: number,
  dateStr: string,
  rng: () => number,
  recentTitles: Set<string>
): Omit<RumorItem, 'id'> {
  const available = GOSSIP_KEYS.filter(
    (k) => !recentTitles.has(i18n.t(`rumors.gossip.${k}.title`))
  );
  const key = pickRandom(available.length > 0 ? available : [...GOSSIP_KEYS], rng) ?? GOSSIP_KEYS[0];
  return {
    day,
    dateStr,
    title: i18n.t(`rumors.gossip.${key}.title`),
    body: i18n.t(`rumors.gossip.${key}.body`),
    source: i18n.t('rumors.sources.press'),
    category: 'GOSSIP',
  };
}

/**
 * Generates an initial set of 3 wartime rumors / world press items on Day 1.
 */
export function createInitialRumors(
  state: Pick<
    GameState,
    'scenarioId' | 'playerFaction' | 'warPairs' | 'bases' | 'fleets' | 'ships' | 'divisions'
  >,
  dateStr: string
): RumorItem[] {
  const items: RumorItem[] = [];

  // 1. Opening world press headline tailored to scenario
  const scenarioHeadlineKey =
    state.scenarioId === 'marco_polo_1937'
      ? 'rumors.opening.marco_polo_1937'
      : state.scenarioId === 'midway_1942'
      ? 'rumors.opening.midway_1942'
      : state.scenarioId === 'iron_ocean_1943'
      ? 'rumors.opening.iron_ocean_1943'
      : 'rumors.opening.tora_1941';

  items.push({
    id: 'rm_init_world',
    day: 1,
    dateStr,
    title: i18n.t(`${scenarioHeadlineKey}.title`),
    body: i18n.t(`${scenarioHeadlineKey}.body`),
    source: i18n.t('rumors.sources.wire'),
    category: 'WORLD',
  });

  // 2. One live rumor if available (e.g., dockyard or weak hostile base)
  const live = buildLiveRumorCandidates(state, 1, dateStr);
  if (live.length > 0) {
    const chosen = live[0];
    items.push({
      ...chosen,
      id: 'rm_init_live',
    });
  }

  // 3. One atmospheric wartime gossip piece
  items.push({
    ...buildGossipRumor(1, dateStr, () => 0.15, new Set(items.map((i) => i.title))),
    id: 'rm_init_gossip',
  });

  return items;
}

/**
 * Periodically generates a new wartime rumor or gossip clipping during daily simulation.
 */
export function generatePeriodicRumor(
  state: GameState,
  nextDay: number,
  dateStr: string,
  rng: () => number = Math.random
): Omit<RumorItem, 'id'> | null {
  if (nextDay % RUMOR_INTERVAL_DAYS !== 0) return null;

  const recentTitles = new Set((state.rumors ?? []).slice(0, 6).map((r) => r.title));
  const liveCandidates = buildLiveRumorCandidates(state, nextDay, dateStr).filter(
    (c) => !recentTitles.has(c.title)
  );

  // 70% chance to pick a real game-state rumor if any exist, otherwise wartime gossip
  if (liveCandidates.length > 0 && rng() < 0.72) {
    return pickRandom(liveCandidates, rng);
  }

  return buildGossipRumor(nextDay, dateStr, rng, recentTitles);
}

export function createWorldNewsItem(
  day: number,
  dateStr: string,
  title: string,
  body: string,
  category: RumorCategory = 'WORLD',
  faction?: Faction,
  baseId?: string
): Omit<RumorItem, 'id'> {
  return {
    day,
    dateStr,
    title,
    body,
    source: i18n.t('rumors.sources.wire'),
    category,
    faction,
    baseId,
  };
}
