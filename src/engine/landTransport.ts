import { project } from '../data/landmasses';
import {
  isHostile,
  type Base,
  type Faction,
  type GameState,
  type LandLineState,
  type LandShipment,
  type LandTerrain,
  type RailLevel,
} from '../types/game';

export interface TerrainMeta {
  speedMult: number;
  fuelMult: number;
  armorMod: number;
  infantryMod: number;
  defenseBonus: number;
  railCostMult: number;
  color: string;
}

export const TERRAIN_META: Record<LandTerrain, TerrainMeta> = {
  PLAINS: {
    speedMult: 1.0,
    fuelMult: 1.0,
    armorMod: 1.25,
    infantryMod: 1.0,
    defenseBonus: 0,
    railCostMult: 1.0,
    color: '#b8a972',
  },
  DESERT: {
    speedMult: 0.85,
    fuelMult: 1.8,
    armorMod: 1.15,
    infantryMod: 0.9,
    defenseBonus: 0.05,
    railCostMult: 1.3,
    color: '#d9a452',
  },
  PLATEAU: {
    speedMult: 0.65,
    fuelMult: 1.6,
    armorMod: 0.85,
    infantryMod: 0.95,
    defenseBonus: 0.2,
    railCostMult: 1.8,
    color: '#a38263',
  },
  MOUNTAIN: {
    speedMult: 0.45,
    fuelMult: 1.5,
    armorMod: 0.6,
    infantryMod: 1.15,
    defenseBonus: 0.4,
    railCostMult: 2.4,
    color: '#7a7570',
  },
  TUNDRA: {
    speedMult: 0.55,
    fuelMult: 1.7,
    armorMod: 0.8,
    infantryMod: 1.0,
    defenseBonus: 0.15,
    railCostMult: 2.0,
    color: '#88a7b8',
  },
  JUNGLE: {
    speedMult: 0.5,
    fuelMult: 1.4,
    armorMod: 0.65,
    infantryMod: 1.1,
    defenseBonus: 0.3,
    railCostMult: 2.2,
    color: '#4e7a52',
  },
};

export interface RailMeta {
  daysMult: number;
  capacityMult: number;
  baseFunds: number;
  baseSteel: number;
  buildDays: number;
}

export const RAIL_META: Record<RailLevel, RailMeta> = {
  0: { daysMult: 1.0, capacityMult: 1.0, baseFunds: 0, baseSteel: 0, buildDays: 0 },
  1: { daysMult: 0.6, capacityMult: 1.5, baseFunds: 900, baseSteel: 400, buildDays: 12 },
  2: { daysMult: 0.38, capacityMult: 2.2, baseFunds: 1600, baseSteel: 800, buildDays: 18 },
};

export interface LandLine {
  id: string;
  from: string;
  to: string;
  depot?: Faction;
  days: number;
  terrain: LandTerrain;
  initialRailLevel: RailLevel;
  via: [number, number][];
}

// Overland corridors with terrain types and upgradable railway levels.
export const LAND_LINES: LandLine[] = [
  // Japan Home Islands
  {
    id: 'honshu',
    from: 'kure',
    to: 'yokosuka',
    days: 3,
    terrain: 'PLAINS',
    initialRailLevel: 0,
    via: [
      [132.5, 34.45],
      [133.4, 34.55],
      [134, 34.7],
      [134.7, 34.85],
      [135.5, 34.8],
      [135.8, 35],
      [136.8, 35.35],
      [137.2, 35],
      [137.8, 34.8],
      [138.4, 35],
      [138.8, 35.2],
      [139.5, 35.45],
    ],
  },
  // Western & Central Europe
  {
    id: 'atlantic',
    from: 'kiel',
    to: 'brest',
    days: 4,
    terrain: 'PLAINS',
    initialRailLevel: 1,
    via: [
      [10, 53.55],
      [9.7, 52.4],
      [7, 51],
      [4.4, 50.85],
      [2.35, 48.86],
      [-1.68, 48.1],
      [-3.9, 48.5],
    ],
  },
  {
    id: 'kiel_berlin',
    from: 'kiel',
    to: 'berlin',
    days: 2,
    terrain: 'PLAINS',
    initialRailLevel: 1,
    via: [[11.8, 53.4]],
  },
  {
    id: 'berlin_munich',
    from: 'berlin',
    to: 'munich',
    days: 3,
    terrain: 'PLAINS',
    initialRailLevel: 1,
    via: [[12.3, 50.4]],
  },
  {
    id: 'alpine',
    from: 'munich',
    to: 'rome',
    days: 4,
    terrain: 'MOUNTAIN',
    initialRailLevel: 1,
    via: [
      [11.4, 47.3],
      [11.0, 45.4],
      [11.35, 44.5],
      [11.8, 43.3],
    ],
  },
  {
    id: 'rome_taranto',
    from: 'rome',
    to: 'taranto',
    days: 3,
    terrain: 'PLAINS',
    initialRailLevel: 1,
    via: [
      [14.25, 41.2],
      [15.8, 40.9],
    ],
  },
  // Eastern Front & USSR Heartland
  {
    id: 'berlin_warsaw',
    from: 'berlin',
    to: 'warsaw',
    days: 3,
    terrain: 'PLAINS',
    initialRailLevel: 1,
    via: [[17.2, 52.4]],
  },
  {
    id: 'warsaw_leningrad',
    from: 'warsaw',
    to: 'leningrad',
    days: 5,
    terrain: 'PLAINS',
    initialRailLevel: 0,
    via: [
      [24.1, 56.9],
      [27.5, 58.6],
    ],
  },
  {
    id: 'warsaw_smolensk',
    from: 'warsaw',
    to: 'smolensk',
    days: 4,
    terrain: 'PLAINS',
    initialRailLevel: 1,
    via: [[27.5, 53.9]],
  },
  {
    id: 'smolensk_moscow',
    from: 'smolensk',
    to: 'moscow',
    days: 3,
    terrain: 'PLAINS',
    initialRailLevel: 1,
    via: [[34.8, 55.2]],
  },
  {
    id: 'moscow_leningrad',
    from: 'moscow',
    to: 'leningrad',
    days: 4,
    terrain: 'PLAINS',
    initialRailLevel: 1,
    via: [[34.0, 57.8]],
  },
  {
    id: 'leningrad_murmansk',
    from: 'leningrad',
    to: 'murmansk',
    days: 6,
    terrain: 'TUNDRA',
    initialRailLevel: 1,
    via: [
      [34.3, 61.8],
      [34.0, 65.5],
    ],
  },
  {
    id: 'arctic',
    from: 'narvik',
    to: 'murmansk',
    days: 5,
    terrain: 'TUNDRA',
    initialRailLevel: 0,
    via: [
      [21.0, 68.8],
      [25.5, 68.9],
      [29.5, 69.0],
    ],
  },
  {
    id: 'moscow_stalingrad',
    from: 'moscow',
    to: 'stalingrad',
    days: 5,
    terrain: 'PLAINS',
    initialRailLevel: 1,
    via: [[41.2, 52.0]],
  },
  {
    id: 'stalingrad_baku',
    from: 'stalingrad',
    to: 'baku',
    days: 6,
    terrain: 'MOUNTAIN',
    initialRailLevel: 0,
    via: [
      [46.5, 45.2],
      [47.8, 42.6],
    ],
  },
  {
    id: 'moscow_novosibirsk',
    from: 'moscow',
    to: 'novosibirsk',
    days: 8,
    terrain: 'TUNDRA',
    initialRailLevel: 1,
    via: [
      [56.2, 56.8],
      [69.0, 56.0],
    ],
  },
  {
    id: 'novosibirsk_vladivostok',
    from: 'novosibirsk',
    to: 'vladivostok',
    days: 10,
    terrain: 'TUNDRA',
    initialRailLevel: 1,
    via: [
      [104.3, 52.3],
      [119.5, 52.0],
      [130.5, 48.0],
    ],
  },
  // North Africa
  {
    id: 'tripoli_alamein',
    from: 'tripoli',
    to: 'el_alamein',
    days: 5,
    terrain: 'DESERT',
    initialRailLevel: 0,
    via: [
      [19.5, 30.8],
      [20.1, 32.1],
      [24.5, 31.8],
    ],
  },
  {
    id: 'alamein_alexandria',
    from: 'el_alamein',
    to: 'alexandria',
    days: 2,
    terrain: 'DESERT',
    initialRailLevel: 1,
    via: [[29.4, 31.0]],
  },
  {
    id: 'egypt',
    from: 'cairo',
    to: 'alexandria',
    days: 2,
    terrain: 'PLAINS',
    initialRailLevel: 1,
    via: [
      [31, 30.8],
      [30.45, 31],
    ],
  },
  // Middle East & Persian Corridor (India <-> Middle East <-> Caucasus / North Africa)
  {
    id: 'bombay_baghdad',
    from: 'bombay',
    to: 'baghdad',
    days: 9,
    terrain: 'DESERT',
    initialRailLevel: 0,
    via: [
      [72.6, 22.3],
      [67.0, 25.2],
      [61.0, 26.2],
      [56.3, 27.6],
      [52.5, 29.6],
      [48.0, 30.8],
    ],
  },
  {
    id: 'baghdad_baku',
    from: 'baghdad',
    to: 'baku',
    days: 5,
    terrain: 'MOUNTAIN',
    initialRailLevel: 0,
    via: [
      [46.5, 35.0],
      [48.5, 37.5],
      [49.2, 39.2],
    ],
  },
  {
    id: 'baghdad_beirut',
    from: 'baghdad',
    to: 'beirut',
    days: 4,
    terrain: 'DESERT',
    initialRailLevel: 0,
    via: [
      [40.2, 33.5],
      [36.3, 33.5],
    ],
  },
  {
    id: 'beirut_cairo',
    from: 'beirut',
    to: 'cairo',
    days: 3,
    terrain: 'DESERT',
    initialRailLevel: 1,
    via: [
      [34.9, 32.1],
      [33.2, 31.0],
    ],
  },
  // Manchuria & East Asia
  {
    id: 'dalian_mukden',
    from: 'dalian',
    to: 'mukden',
    days: 3,
    terrain: 'PLAINS',
    initialRailLevel: 1,
    via: [[122.4, 40.3]],
  },
  {
    id: 'mukden_harbin',
    from: 'mukden',
    to: 'harbin',
    days: 3,
    terrain: 'PLAINS',
    initialRailLevel: 1,
    via: [[125.3, 43.9]],
  },
  {
    id: 'harbin_vladivostok',
    from: 'harbin',
    to: 'vladivostok',
    days: 4,
    terrain: 'TUNDRA',
    initialRailLevel: 0,
    via: [[129.6, 44.5]],
  },
  // China Theater & Burma Road
  {
    id: 'chongqing_kunming',
    from: 'chongqing',
    to: 'kunming',
    days: 4,
    terrain: 'MOUNTAIN',
    initialRailLevel: 0,
    via: [[104.8, 27.2]],
  },
  {
    id: 'chongqing_xian',
    from: 'chongqing',
    to: 'xian',
    days: 4,
    terrain: 'MOUNTAIN',
    initialRailLevel: 0,
    via: [[107.6, 32.0]],
  },
  {
    id: 'chongqing_changsha',
    from: 'chongqing',
    to: 'changsha',
    days: 4,
    terrain: 'MOUNTAIN',
    initialRailLevel: 0,
    via: [[109.9, 28.9]],
  },
  {
    id: 'changsha_fuzhou',
    from: 'changsha',
    to: 'fuzhou',
    days: 4,
    terrain: 'MOUNTAIN',
    initialRailLevel: 0,
    via: [[116.2, 27.1]],
  },
  {
    id: 'changsha_shanghai',
    from: 'changsha',
    to: 'shanghai',
    days: 5,
    terrain: 'PLAINS',
    initialRailLevel: 1,
    via: [
      [115.9, 29.5],
      [118.8, 30.8],
    ],
  },
  {
    id: 'fuzhou_shanghai',
    from: 'fuzhou',
    to: 'shanghai',
    days: 4,
    terrain: 'MOUNTAIN',
    initialRailLevel: 0,
    via: [[120.5, 28.6]],
  },
  {
    id: 'xian_beiping',
    from: 'xian',
    to: 'beiping',
    days: 5,
    terrain: 'PLAINS',
    initialRailLevel: 1,
    via: [
      [113.6, 35.4],
      [114.5, 38.0],
    ],
  },
  {
    id: 'beiping_mukden',
    from: 'beiping',
    to: 'mukden',
    days: 4,
    terrain: 'PLAINS',
    initialRailLevel: 1,
    via: [
      [119.75, 40.0],
      [121.1, 41.1],
    ],
  },
  {
    id: 'beiping_shanghai',
    from: 'beiping',
    to: 'shanghai',
    days: 5,
    terrain: 'PLAINS',
    initialRailLevel: 1,
    via: [
      [117.0, 36.65],
      [118.8, 32.06],
    ],
  },
  {
    id: 'kunming_bombay',
    from: 'kunming',
    to: 'bombay',
    days: 8,
    terrain: 'JUNGLE',
    initialRailLevel: 0,
    via: [
      [96.2, 24.0],
      [88.4, 22.6],
      [80.0, 21.0],
    ],
  },
  // North America Transcontinental
  {
    id: 'sf_denver',
    from: 'san_francisco',
    to: 'denver',
    days: 5,
    terrain: 'PLATEAU',
    initialRailLevel: 1,
    via: [
      [-119.8, 39.5],
      [-112.0, 40.7],
    ],
  },
  {
    id: 'denver_chicago',
    from: 'denver',
    to: 'chicago',
    days: 4,
    terrain: 'PLAINS',
    initialRailLevel: 1,
    via: [[-96.0, 41.3]],
  },
  {
    id: 'chicago_ny',
    from: 'chicago',
    to: 'new_york',
    days: 3,
    terrain: 'PLAINS',
    initialRailLevel: 1,
    via: [
      [-81.7, 41.4],
      [-77.0, 40.6],
    ],
  },
  {
    id: 'continental',
    from: 'san_francisco',
    to: 'seattle',
    days: 4,
    terrain: 'MOUNTAIN',
    initialRailLevel: 0,
    via: [
      [-122.4, 41.5],
      [-122.7, 45.5],
    ],
  },
  // Legacy regional depots (off-map resource feeders)
  {
    id: 'australia',
    depot: 'RN',
    from: 'melbourne',
    to: 'sydney',
    days: 3,
    terrain: 'PLAINS',
    initialRailLevel: 0,
    via: [
      [144.96, -37.81],
      [146.9, -36.1],
      [147.4, -35.1],
      [149.7, -34.75],
      [150.8, -34.1],
    ],
  },
  {
    id: 'cape',
    depot: 'RN',
    from: 'johannesburg',
    to: 'cape_town',
    days: 5,
    terrain: 'PLATEAU',
    initialRailLevel: 0,
    via: [
      [28.04, -26.2],
      [24.8, -28.7],
      [23, -32],
      [20, -33.3],
    ],
  },
  {
    id: 'luzon',
    depot: 'USN',
    from: 'baguio',
    to: 'manila',
    days: 2,
    terrain: 'JUNGLE',
    initialRailLevel: 0,
    via: [
      [120.6, 16.4],
      [120.6, 15.5],
      [120.8, 15],
    ],
  },
];

export function createInitialLandLineStates(): Record<string, LandLineState> {
  const states: Record<string, LandLineState> = {};
  for (const line of LAND_LINES) {
    states[line.id] = {
      id: line.id,
      railLevel: line.initialRailLevel,
    };
  }
  return states;
}

export function getLineRailLevel(
  landLineStates: Record<string, LandLineState> | undefined,
  lineId: string
): RailLevel {
  const st = landLineStates?.[lineId];
  if (st) return st.railLevel;
  const tpl = LAND_LINES.find((l) => l.id === lineId);
  return tpl?.initialRailLevel ?? 0;
}

export function getEffectiveLineDays(line: LandLine, railLevel: RailLevel): number {
  return Math.max(1, Math.round(line.days * RAIL_META[railLevel].daysMult));
}

export function getRailUpgradeCost(
  line: LandLine,
  currentLevel: RailLevel
): { funds: number; steel: number; buildDays: number; nextLevel: RailLevel } | null {
  if (line.depot || currentLevel >= 2) return null;
  const nextLevel = (currentLevel + 1) as RailLevel;
  const railMeta = RAIL_META[nextLevel];
  const terrainMeta = TERRAIN_META[line.terrain];
  return {
    nextLevel,
    funds: Math.round(railMeta.baseFunds * terrainMeta.railCostMult),
    steel: Math.round(railMeta.baseSteel * terrainMeta.railCostMult),
    buildDays: Math.max(5, Math.round(railMeta.buildDays * (0.7 + terrainMeta.railCostMult * 0.3))),
  };
}

export function linePoints(line: LandLine, bases: Record<string, Base>) {
  const points = line.via.map(([lon, lat]) => project(lon, lat));
  if (!line.depot && bases[line.from]) points.unshift(bases[line.from]);
  if (bases[line.to]) points.push(bases[line.to]);
  return points;
}

export function controlsLine(line: LandLine, bases: Record<string, Base>, owner: Faction) {
  if (line.depot) {
    return line.depot === owner && bases[line.to]?.faction === owner;
  }
  return bases[line.from]?.faction === owner && bases[line.to]?.faction === owner;
}

export function isContestedLine(
  line: LandLine,
  bases: Record<string, Base>,
  scenarioId: string,
  warPairs?: string[]
): boolean {
  if (line.depot) return false;
  const from = bases[line.from];
  const to = bases[line.to];
  if (!from || !to) return false;
  return isHostile(from.faction, to.faction, scenarioId, warPairs);
}

/**
 * Shortest-days overland pathfinding (Dijkstra) across friendly land lines.
 * Returns array of base IDs starting with `fromId` and ending with `toId`, or [] if unreachable.
 */
export function findLandRoute(
  bases: Record<string, Base>,
  fromId: string,
  toId: string,
  faction: Faction,
  landLineStates?: Record<string, LandLineState>
): string[] {
  if (fromId === toId) return [fromId];
  if (!bases[fromId] || !bases[toId]) return [];

  const adj: Record<string, Array<{ next: string; weight: number }>> = {};
  for (const line of LAND_LINES) {
    if (line.depot) continue;
    if (!controlsLine(line, bases, faction)) continue;
    const w = getEffectiveLineDays(line, getLineRailLevel(landLineStates, line.id));
    (adj[line.from] ??= []).push({ next: line.to, weight: w });
    (adj[line.to] ??= []).push({ next: line.from, weight: w });
  }

  const dist: Record<string, number> = { [fromId]: 0 };
  const prev: Record<string, string | null> = { [fromId]: null };
  const visited = new Set<string>();
  const queue: string[] = [fromId];

  while (queue.length > 0) {
    queue.sort((a, b) => (dist[a] ?? Infinity) - (dist[b] ?? Infinity));
    const curr = queue.shift()!;
    if (visited.has(curr)) continue;
    visited.add(curr);
    if (curr === toId) break;

    for (const edge of adj[curr] ?? []) {
      if (visited.has(edge.next)) continue;
      const alt = (dist[curr] ?? Infinity) + edge.weight;
      if (alt < (dist[edge.next] ?? Infinity)) {
        dist[edge.next] = alt;
        prev[edge.next] = curr;
        queue.push(edge.next);
      }
    }
  }

  if (dist[toId] === undefined) return [];
  const path: string[] = [];
  let step: string | null = toId;
  while (step) {
    path.unshift(step);
    step = prev[step] ?? null;
  }
  return path;
}

export function quoteShipment(state: GameState, line: LandLine, reverse: boolean) {
  if (
    (line.depot && reverse) ||
    !controlsLine(line, state.bases, state.playerFaction) ||
    state.landShipments.some((job) => job.lineId === line.id)
  ) {
    return null;
  }
  const from = reverse ? line.to : line.from;
  const to = reverse ? line.from : line.to;
  const source = state.bases[from];
  const dest = state.bases[to];
  if (!dest) return null;
  const stock = state.factions[state.playerFaction].resources;
  const railLevel = getLineRailLevel(state.landLineStates, line.id);
  const capMult = RAIL_META[railLevel].capacityMult;
  const maxFuelPerTrip = Math.round(600 * capMult);
  const maxAmmoPerTrip = Math.round(400 * capMult);

  const incoming = state.landShipments.filter((job) => job.to === to);
  const fuel = Math.max(
    0,
    Math.min(
      maxFuelPerTrip,
      source?.fuel ?? stock.oil,
      dest.maxFuel - dest.fuel - incoming.reduce((sum, job) => sum + job.fuel, 0)
    )
  );
  const ammo = Math.max(
    0,
    Math.min(
      maxAmmoPerTrip,
      source?.ammo ?? stock.steel,
      dest.maxAmmo - dest.ammo - incoming.reduce((sum, job) => sum + job.ammo, 0)
    )
  );
  if (!fuel && !ammo) return null;
  const effectiveDays = getEffectiveLineDays(line, railLevel);
  return { lineId: line.id, from, to, fuel, ammo, arrival: state.dayCount + effectiveDays };
}

export function dispatchLand(state: GameState, id: string, reverse: boolean): Partial<GameState> {
  const line = LAND_LINES.find((item) => item.id === id);
  if (!line || state.screen !== 'PLAYING' || state.winner || state.activeBattle) return {};
  const job = quoteShipment(state, line, reverse);
  if (!job) return {};
  const landShipments = [...state.landShipments, job];
  if (line.depot) {
    const faction = state.factions[line.depot];
    const stock = faction.resources;
    const resources = { ...stock, oil: stock.oil - job.fuel, steel: stock.steel - job.ammo };
    return { landShipments, factions: { ...state.factions, [line.depot]: { ...faction, resources } } };
  }
  const base = state.bases[job.from];
  const updated = { ...base, fuel: base.fuel - job.fuel, ammo: base.ammo - job.ammo };
  return { landShipments, bases: { ...state.bases, [base.id]: updated } };
}

// Mutate only the daily simulation's cloned inventories. Return excess to origin.
export function settleLand(state: GameState, report: (job: LandShipment, cut: boolean) => void) {
  return state.landShipments.filter((job) => {
    const line = LAND_LINES.find((item) => item.id === job.lineId);
    if (!line) return false;
    const cut = !controlsLine(line, state.bases, state.playerFaction);
    if (!cut && state.dayCount < job.arrival) return true;
    const dest = state.bases[job.to];
    const fuel = cut ? 0 : Math.min(job.fuel, dest.maxFuel - dest.fuel);
    const ammo = cut ? 0 : Math.min(job.ammo, dest.maxAmmo - dest.ammo);
    dest.fuel += fuel;
    dest.ammo += ammo;
    const origin = state.bases[job.from];
    if (line.depot) {
      const stock = state.factions[line.depot].resources;
      stock.oil += job.fuel - fuel;
      stock.steel += job.ammo - ammo;
    } else if (origin && origin.faction === state.playerFaction) {
      origin.fuel = Math.min(origin.maxFuel, origin.fuel + job.fuel - fuel);
      origin.ammo = Math.min(origin.maxAmmo, origin.ammo + job.ammo - ammo);
    }
    report({ ...job, fuel, ammo }, cut);
    return false;
  });
}
