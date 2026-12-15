import { project } from '../data/landmasses';
import type { Base, Faction, GameState, LandShipment } from '../types/game';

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
