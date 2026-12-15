import { project } from '../data/landmasses';
import { isHostile, type Base, type Faction, type GameState, type LandShipment } from '../types/game';

export interface LandLine {
  id: string;
  from: string;
  to: string;
  depot?: Faction;
  days: number;
  via: [number, number][];
}

// Schematic overland corridors, separate from the sea-route graph.
export const LAND_LINES: LandLine[] = [
  { id: 'honshu', from: 'kure', to: 'yokosuka', days: 3,
    via: [[132.5,34.45],[133.4,34.55],[134,34.7],[134.7,34.85],[135.5,34.8],[135.8,35],[136.8,35.35],[137.2,35],[137.8,34.8],[138.4,35],[138.8,35.2],[139.5,35.45]] },
  { id: 'atlantic', from: 'kiel', to: 'brest', days: 4,
    via: [[10,53.55],[9.7,52.4],[7,51],[4.4,50.85],[2.35,48.86],[-1.68,48.1],[-3.9,48.5]] },
  { id: 'alpine', from: 'kiel', to: 'taranto', days: 6,
    via: [[10,53.55],[9.7,52.4],[11,49.5],[11.6,48.1],[11.4,47.3],[11,45.4],[11.35,44.5],[12.5,44],[13.3,43],[14.1,42.3],[15.5,41.5],[16.5,41]] },
  { id: 'continental', from: 'san_francisco', to: 'new_york', days: 8,
    via: [[-122.1,37.45],[-121.5,38.6],[-119.8,39.5],[-112,41.2],[-104.8,41.1],[-96,41.3],[-87.7,41.8],[-84,41.3],[-81.7,41.4],[-79,40.45],[-75,40.2]] },
  { id: 'north_africa', from: 'tripoli', to: 'alexandria', days: 5,
    via: [[15.1,32.3],[19.5,30.8],[20.1,32.1],[23.9,32.0],[27.2,31.3]] },
  { id: 'eastern_front', from: 'kiel', to: 'leningrad', days: 6,
    via: [[13.4,52.5],[18.6,54.0],[21.0,54.7],[24.1,56.9],[27.5,58.6]] },
  { id: 'arctic', from: 'narvik', to: 'murmansk', days: 4,
    via: [[21.0,68.8],[25.5,68.9],[29.5,69.0]] },
  { id: 'manchuria', from: 'dalian', to: 'vladivostok', days: 5,
    via: [[123.4,41.8],[126.5,43.8],[129.5,43.0]] },
  { id: 'egypt', depot: 'RN', from: 'cairo', to: 'alexandria', days: 2,
    via: [[31.24,30.04],[31,30.8],[30.45,31]] },
  { id: 'australia', depot: 'RN', from: 'melbourne', to: 'sydney', days: 3,
    via: [[144.96,-37.81],[146.9,-36.1],[147.4,-35.1],[149.7,-34.75],[150.8,-34.1]] },
  { id: 'cape', depot: 'RN', from: 'johannesburg', to: 'cape_town', days: 5,
    via: [[28.04,-26.2],[24.8,-28.7],[23,-32],[20,-33.3]] },
  { id: 'luzon', depot: 'USN', from: 'baguio', to: 'manila', days: 2,
    via: [[120.6,16.4],[120.6,15.5],[120.8,15]] },
];

export function linePoints(line: LandLine, bases: Record<string, Base>) {
  const points = line.via.map(([lon, lat]) => project(lon, lat));
  if (!line.depot) points.unshift(bases[line.from]);
  points.push(bases[line.to]);
  return points;
}

export function controlsLine(line: LandLine, bases: Record<string, Base>, owner: Faction) {
  return (line.depot ?? bases[line.from].faction) === owner && bases[line.to].faction === owner;
}

export function isContestedLine(line: LandLine, bases: Record<string, Base>, scenarioId: string): boolean {
  if (line.depot) return false;
  const from = bases[line.from];
  const to = bases[line.to];
  if (!from || !to) return false;
  return isHostile(from.faction, to.faction, scenarioId);
}

export interface OverlandAssaultOption {
  lineId: string;
  fromBaseId: string;
  toBaseId: string;
  assaultTroops: number;
  canLaunch: boolean;
}

export const MIN_OVERLAND_GARRISON = 150;

export function getOverlandAssaultOptions(
  state: Pick<GameState, 'bases' | 'playerFaction' | 'scenarioId'>,
  baseId: string
): OverlandAssaultOption[] {
  const options: OverlandAssaultOption[] = [];
  for (const line of LAND_LINES) {
    if (line.depot) continue;
    if (line.from !== baseId && line.to !== baseId) continue;
    const otherId = line.from === baseId ? line.to : line.from;
    const current = state.bases[baseId];
    const other = state.bases[otherId];
    if (!current || !other) continue;

    if (current.faction === state.playerFaction && isHostile(current.faction, other.faction, state.scenarioId)) {
      options.push({
        lineId: line.id,
        fromBaseId: current.id,
        toBaseId: other.id,
        assaultTroops: Math.round(current.garrison * 0.7),
        canLaunch: current.garrison >= MIN_OVERLAND_GARRISON,
      });
    } else if (other.faction === state.playerFaction && isHostile(other.faction, current.faction, state.scenarioId)) {
      options.push({
        lineId: line.id,
        fromBaseId: other.id,
        toBaseId: current.id,
        assaultTroops: Math.round(other.garrison * 0.7),
        canLaunch: other.garrison >= MIN_OVERLAND_GARRISON,
      });
    }
  }
  return options;
}

export function quoteShipment(state: GameState, line: LandLine, reverse: boolean) {
  if ((line.depot && reverse) || !controlsLine(line, state.bases, state.playerFaction) ||
      state.landShipments.some(job => job.lineId === line.id)) return null;
  const from = reverse ? line.to : line.from;
  const to = reverse ? line.from : line.to;
  const source = state.bases[from];
  const dest = state.bases[to];
  const stock = state.factions[state.playerFaction].resources;
  const incoming = state.landShipments.filter(job => job.to === to);
  const fuel = Math.max(0, Math.min(600, source?.fuel ?? stock.oil,
    dest.maxFuel - dest.fuel - incoming.reduce((sum, job) => sum + job.fuel, 0)));
  const ammo = Math.max(0, Math.min(400, source?.ammo ?? stock.steel,
    dest.maxAmmo - dest.ammo - incoming.reduce((sum, job) => sum + job.ammo, 0)));
  if (!fuel && !ammo) return null;
  return { lineId: line.id, from, to, fuel, ammo, arrival: state.dayCount + line.days };
}

export function dispatchLand(state: GameState, id: string, reverse: boolean): Partial<GameState> {
  const line = LAND_LINES.find(item => item.id === id);
  if (!line || state.screen !== 'PLAYING' || state.winner || state.activeBattle || state.council) return {};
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
  return state.landShipments.filter(job => {
    const line = LAND_LINES.find(item => item.id === job.lineId);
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
    } else if (origin.faction === state.playerFaction) {
      origin.fuel = Math.min(origin.maxFuel, origin.fuel + job.fuel - fuel);
      origin.ammo = Math.min(origin.maxAmmo, origin.ammo + job.ammo - ammo);
    }
    report({ ...job, fuel, ammo }, cut);
    return false;
  });
}
