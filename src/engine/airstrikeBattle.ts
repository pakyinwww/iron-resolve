import { getShipName } from '../i18n/helpers';
import {
  AirstrikeTargetCategory,
  BattleState,
  GameState,
  ShipClass,
} from '../types/game';

export const AIR_W = 1000;
export const AIR_H = 500;
export const HARBOR_COAST_Y = 250;
export const AIR_WAVE_DURATION_SEC = 8;
export const AIR_MAX_WAVES = 3;

export type AirstrikeAllocationMode = 'AUTO' | 'MANUAL';

export interface AirstrikeTargetEntity {
  id: string;
  /** Allocation key: AirstrikeTargetCategory for BASE raids, or shipId for FLEET raids */
  allocKey: string;
  category: AirstrikeTargetCategory;
  label: string;
  shipId?: string;
  shipClass?: ShipClass;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  aa: number;
  armor: number;
  destroyed: boolean;
  damageTaken: number;
}

export interface AirstrikeSquadron {
  id: string;
  side: 'ATTACKER' | 'DEFENDER';
  role: 'FIGHTER' | 'BOMBER';
  allocKey: string | null;
  targetId: string | null;
  x: number;
  y: number;
  originX: number;
  originY: number;
  targetX: number;
  targetY: number;
  planes: number;
  maxPlanes: number;
  state: 'INGRESS' | 'ATTACK' | 'PATROL' | 'EGRESS';
  timer: number;
  payloadDropped: boolean;
}

export interface AirstrikeEffect {
  id: string;
  type: 'EXPLOSION' | 'SPLASH' | 'FLAK' | 'DOGFIGHT' | 'FIRE';
  x: number;
  y: number;
  age: number;
  maxAge: number;
  radius: number;
}

export interface AirstrikeEventLog {
  time: number;
  text: string;
  tone: 'STRIKE' | 'DEFENSE' | 'CRITICAL' | 'NEUTRAL';
}

export interface AirstrikeTacticalState {
  targetKind: 'BASE' | 'FLEET';
  sourceKind: 'CARRIER' | 'BASE';
  elapsed: number;
  waveElapsed: number;
  wave: number;
  maxWaves: number;
  waveLaunched: number;
  paused: boolean;
  speed: 1 | 2;
  autoPausePerWave: boolean;
  outcome: 'ONGOING' | 'RAID_COMPLETE' | 'ALL_DESTROYED' | 'ABORTED';

  // Allocation controls (Auto vs Manual)
  allocationMode: AirstrikeAllocationMode;
  /** Bomber count assigned per allocation key (category for BASE, shipId for FLEET) */
  allocations: Record<string, number>;
  /** Ordered list of allocation keys present in this raid */
  allocationKeys: string[];
  focusedTargetId: string | null;

  // Attacker air wing
  fighters: number;
  fightersMax: number;
  /** Number of escort fighters assigned to protect bombers in the current wave */
  escortAssigned: number;
  bombers: number;
  bombersMax: number;
  diveBombersStart: number;
  torpedoBombersStart: number;
  attackPowerPerBomber: number;
  torpedoRatio: number;
  weatherMult: number;
  admiralMult: number;
  techAirAttack: number;

  // Defender air, radar early warning & AA
  defenderRadarLevel: number; // 0 = none, 1 = early radar, 2 = fire-control radar, 3 = advanced/CIC
  capScrambleDelaySec: number; // seconds into wave before enemy CAP scrambles
  capScrambledThisWave: boolean;
  enemyFighters: number;
  enemyFightersMax: number;
  enemyParkedBombers: number;
  enemyParkedBombersMax: number;
  baseFuelAvailable: number;
  baseAmmoAvailable: number;

  // Entities
  targets: AirstrikeTargetEntity[];
  squadrons: AirstrikeSquadron[];
  effects: AirstrikeEffect[];
  events: AirstrikeEventLog[];

  // Counters
  nextSeq: number;
  flakTimer: number;
  dogfightTimer: number;
  totalDamageDealt: number;
  baseDamageDealt: number;
  garrisonDamageDealt: number;
  fuelBurned: number;
  ammoBurned: number;
  planesLost: number;
  enemyFightersLost: number;
  enemyBombersLost: number;
  fortDegraded: boolean;
}

const BASE_CATEGORY_ORDER: AirstrikeTargetCategory[] = [
  'SHIPS',
  'AIRFIELD',
  'BATTERY',
  'DEPOT',
  'ARMY',
];

const BASE_AUTO_WEIGHTS: Record<AirstrikeTargetCategory, number> = {
  SHIPS: 34,
  AIRFIELD: 24,
  BATTERY: 20,
  DEPOT: 22,
  ARMY: 20,
};

function shipAutoWeight(shipClass?: ShipClass): number {
  switch (shipClass) {
    case 'CV':
    case 'CVL':
      return 36;
    case 'BB':
      return 28;
    case 'CA':
    case 'CL':
      return 18;
    case 'AO':
      return 14;
    default:
      return 10;
  }
}

export function getAliveAllocationKeys(state: AirstrikeTacticalState): string[] {
  const aliveSet = new Set(
    state.targets.filter((t) => !t.destroyed && t.hp > 0).map((t) => t.allocKey)
  );
  return state.allocationKeys.filter((k) => aliveSet.has(k));
}

export function computeAutoAllocations(
  state: Pick<
    AirstrikeTacticalState,
    'targetKind' | 'bombers' | 'allocationKeys' | 'targets'
  >
): Record<string, number> {
  const result: Record<string, number> = {};
  for (const k of state.allocationKeys) result[k] = 0;

  const totalBombers = Math.max(0, Math.floor(state.bombers));
  if (totalBombers <= 0) return result;

  const aliveByKey = new Map<string, AirstrikeTargetEntity[]>();
  for (const t of state.targets) {
    if (t.destroyed || t.hp <= 0) continue;
    const arr = aliveByKey.get(t.allocKey) ?? [];
    arr.push(t);
    aliveByKey.set(t.allocKey, arr);
  }

  const activeKeys = state.allocationKeys.filter((k) => (aliveByKey.get(k)?.length ?? 0) > 0);
  if (activeKeys.length === 0) return result;

  const weights = activeKeys.map((k) => {
    if (state.targetKind === 'BASE') {
      return BASE_AUTO_WEIGHTS[k as AirstrikeTargetCategory] ?? 20;
    }
    const ship = aliveByKey.get(k)?.[0];
    return shipAutoWeight(ship?.shipClass);
  });

  const weightSum = weights.reduce((a, b) => a + b, 0);
  let assigned = 0;

  activeKeys.forEach((k, idx) => {
    const share = Math.floor((totalBombers * weights[idx]) / weightSum);
    result[k] = share;
    assigned += share;
  });

  // Distribute remainder to highest-weight keys
  let rem = totalBombers - assigned;
  const sortedIdx = activeKeys
    .map((_, idx) => idx)
    .sort((a, b) => weights[b] - weights[a]);
  let cursor = 0;
  while (rem > 0 && sortedIdx.length > 0) {
    const k = activeKeys[sortedIdx[cursor % sortedIdx.length]];
    result[k] += 1;
    rem -= 1;
    cursor += 1;
  }

  return result;
}

export function normalizeAllocations(state: AirstrikeTacticalState): Record<string, number> {
  if (state.allocationMode === 'AUTO') {
    return computeAutoAllocations(state);
  }

  const aliveKeys = new Set(getAliveAllocationKeys(state));
  const next: Record<string, number> = {};
  let sum = 0;
  for (const k of state.allocationKeys) {
    const raw = aliveKeys.has(k) ? Math.max(0, Math.floor(state.allocations[k] ?? 0)) : 0;
    next[k] = raw;
    sum += raw;
  }

  const maxBombers = Math.max(0, Math.floor(state.bombers));
  if (sum > maxBombers && sum > 0) {
    // Proportionally scale down when bombers took losses
    let scaledSum = 0;
    for (const k of state.allocationKeys) {
      const scaled = Math.floor((next[k] * maxBombers) / sum);
      next[k] = scaled;
      scaledSum += scaled;
    }
    let rem = maxBombers - scaledSum;
    for (const k of state.allocationKeys) {
      if (rem <= 0) break;
      if (aliveKeys.has(k) && (state.allocations[k] ?? 0) > 0) {
        next[k] += 1;
        rem -= 1;
      }
    }
  }

  return next;
}

export function setManualAllocation(
  state: AirstrikeTacticalState,
  key: string,
  desired: number
): AirstrikeTacticalState {
  if (!state.allocationKeys.includes(key)) return state;
  const aliveKeys = new Set(getAliveAllocationKeys(state));
  if (!aliveKeys.has(key)) return state;

  const baseAlloc = { ...state.allocations };
  let otherSum = 0;
  for (const k of state.allocationKeys) {
    if (k === key) continue;
    otherSum += aliveKeys.has(k) ? Math.max(0, Math.floor(baseAlloc[k] ?? 0)) : 0;
  }
  const maxForKey = Math.max(0, Math.floor(state.bombers) - otherSum);
  const clamped = Math.max(0, Math.min(maxForKey, Math.floor(desired)));

  return {
    ...state,
    allocationMode: 'MANUAL',
    allocations: {
      ...baseAlloc,
      [key]: clamped,
    },
  };
}

export function computeCapScrambleDelay(radarLevel: number): number {
  if (radarLevel >= 3) return 0;
  if (radarLevel === 2) return 0.4;
  if (radarLevel === 1) return 1.1;
  return 2.6;
}

export function computeAutoEscortAssigned(
  fighters: number,
  enemyFighters: number
): number {
  const avail = Math.max(0, Math.floor(fighters));
  if (avail <= 0) return 0;
  if (enemyFighters <= 0) return 0;
  return avail;
}

export function setManualEscortCount(
  state: AirstrikeTacticalState,
  desired: number
): AirstrikeTacticalState {
  const clamped = Math.max(0, Math.min(Math.floor(state.fighters), Math.floor(desired)));
  return {
    ...state,
    allocationMode: 'MANUAL',
    escortAssigned: clamped,
  };
}

export function setAllocationMode(
  state: AirstrikeTacticalState,
  mode: AirstrikeAllocationMode
): AirstrikeTacticalState {
  if (mode === 'AUTO') {
    return {
      ...state,
      allocationMode: 'AUTO',
      allocations: computeAutoAllocations(state),
      escortAssigned: computeAutoEscortAssigned(state.fighters, state.enemyFighters),
    };
  }
  return {
    ...state,
    allocationMode: 'MANUAL',
  };
}

export function splitAllocationsEvenly(state: AirstrikeTacticalState): AirstrikeTacticalState {
  const aliveKeys = getAliveAllocationKeys(state);
  const next: Record<string, number> = {};
  for (const k of state.allocationKeys) next[k] = 0;
  if (aliveKeys.length === 0) {
    return { ...state, allocationMode: 'MANUAL', allocations: next };
  }
  const total = Math.max(0, Math.floor(state.bombers));
  const base = Math.floor(total / aliveKeys.length);
  let rem = total - base * aliveKeys.length;
  for (const k of aliveKeys) {
    next[k] = base + (rem > 0 ? 1 : 0);
    if (rem > 0) rem -= 1;
  }
  return {
    ...state,
    allocationMode: 'MANUAL',
    allocations: next,
  };
}

export function focusAllBombersOnKey(
  state: AirstrikeTacticalState,
  key: string,
  targetId?: string | null
): AirstrikeTacticalState {
  const aliveKeys = new Set(getAliveAllocationKeys(state));
  if (!aliveKeys.has(key)) return state;
  const next: Record<string, number> = {};
  for (const k of state.allocationKeys) next[k] = 0;
  next[key] = Math.max(0, Math.floor(state.bombers));
  return {
    ...state,
    allocationMode: 'MANUAL',
    allocations: next,
    focusedTargetId: targetId ?? state.focusedTargetId,
  };
}

export function createAirstrikeTacticalState(
  gameState: GameState,
  battle: BattleState
): AirstrikeTacticalState {
  const cfg = battle.airstrikeConfig;
  const targetKind: 'BASE' | 'FLEET' = cfg?.targetKind ?? (battle.baseId ? 'BASE' : 'FLEET');
  const sourceKind: 'CARRIER' | 'BASE' = cfg?.sourceKind ?? (battle.attackerBaseId ? 'BASE' : 'CARRIER');

  const fighters = cfg?.fighters ?? battle.airstrikeVisual?.fighters ?? 0;
  const diveBombers = cfg?.diveBombers ?? battle.airstrikeVisual?.diveBombers ?? 0;
  const torpedoBombers = cfg?.torpedoBombers ?? battle.airstrikeVisual?.torpedoBombers ?? 0;
  const bombers = Math.max(1, diveBombers + torpedoBombers);

  const targets: AirstrikeTargetEntity[] = [];
  let enemyFighters = 0;
  let enemyParkedBombers = 0;
  let baseFuelAvailable = 0;
  let baseAmmoAvailable = 0;

  if (targetKind === 'BASE' && battle.baseId) {
    const base = gameState.bases[battle.baseId];
    const fortLevel = base?.fortLevel ?? 1;
    const airfieldLevel = base?.airfieldLevel ?? 0;
    enemyFighters = base?.landFighters ?? 0;
    enemyParkedBombers = base?.landBombers ?? 0;
    baseFuelAvailable = base?.fuel ?? 0;
    baseAmmoAvailable = base?.ammo ?? 0;

    // 1) Airfield (center-back)
    if (airfieldLevel > 0 || enemyFighters + enemyParkedBombers > 0) {
      const afHp = Math.max(110, airfieldLevel * 85 + 50);
      targets.push({
        id: 'air_inst_airfield',
        allocKey: 'AIRFIELD',
        category: 'AIRFIELD',
        label: 'AIRFIELD',
        x: 500,
        y: 78,
        hp: afHp,
        maxHp: afHp,
        aa: 14 + airfieldLevel * 6,
        armor: 15,
        destroyed: false,
        damageTaken: 0,
      });
    }

    // 2) AA / Coastal Batteries (1-2 along ridge)
    if (fortLevel > 0) {
      const batCount = fortLevel >= 3 ? 2 : 1;
      const batXs = batCount === 2 ? [270, 730] : [290];
      const perBatHp = Math.max(80, fortLevel * 65);
      for (let i = 0; i < batCount; i++) {
        targets.push({
          id: `air_inst_battery_${i + 1}`,
          allocKey: 'BATTERY',
          category: 'BATTERY',
          label: `AA_BATTERY_${i + 1}`,
          x: batXs[i],
          y: 135,
          hp: perBatHp,
          maxHp: perBatHp,
          aa: 18 + fortLevel * 8,
          armor: 30,
          destroyed: false,
          damageTaken: 0,
        });
      }
    }

    // 3) Warehouses / Depots (Fuel & Ammo)
    if (baseFuelAvailable > 0 || baseAmmoAvailable > 0 || base) {
      const depotHp = Math.max(100, Math.round(90 + (baseFuelAvailable + baseAmmoAvailable) / 45));
      targets.push({
        id: 'air_inst_depot',
        allocKey: 'DEPOT',
        category: 'DEPOT',
        label: 'DEPOT',
        x: 720,
        y: 196,
        hp: depotHp,
        maxHp: depotHp,
        aa: 6,
        armor: 10,
        destroyed: false,
        damageTaken: 0,
      });
    }

    // 4) Army Garrison
    let garrisonHp = 0;
    for (const div of Object.values(gameState.divisions ?? {})) {
      if (div.baseId !== battle.baseId || div.faction !== base?.faction) continue;
      for (const rid of div.regimentIds) {
        const r = gameState.regiments?.[rid];
        if (r && r.status === 'ACTIVE' && r.hp > 0) garrisonHp += r.hp;
      }
    }
    if (garrisonHp <= 0) {
      garrisonHp = Math.max(70, fortLevel * 40);
    }
    targets.push({
      id: 'air_inst_army',
      allocKey: 'ARMY',
      category: 'ARMY',
      label: 'ARMY',
      x: 310,
      y: 198,
      hp: garrisonHp,
      maxHp: garrisonHp,
      aa: 10,
      armor: 18,
      destroyed: false,
      damageTaken: 0,
    });

    // 5) Docked Enemy Ships in Harbor (if any!)
    const dockedShips = battle.defenderShips.filter((s) => !s.sunk && s.hp > 0);
    if (dockedShips.length > 0) {
      const span = Math.min(680, Math.max(160, (dockedShips.length - 1) * 130));
      const startX = 500 - span / 2;
      dockedShips.forEach((sn, idx) => {
        const full = gameState.ships[sn.shipId];
        const x = dockedShips.length === 1 ? 500 : startX + (span * idx) / (dockedShips.length - 1);
        const y = 315 + (idx % 2 === 0 ? -12 : 16);
        if (full) {
          enemyFighters += full.airWing.fighters;
        }
        targets.push({
          id: `air_ship_${sn.shipId}`,
          allocKey: 'SHIPS',
          category: 'SHIPS',
          label: getShipName(full ?? { name: sn.name, id: sn.shipId } as never),
          shipId: sn.shipId,
          shipClass: sn.shipClass,
          x,
          y,
          hp: sn.hp,
          maxHp: sn.maxHp,
          aa: full?.aa ?? 20,
          armor: full?.armor ?? 25,
          destroyed: false,
          damageTaken: 0,
        });
      });
    }
  } else {
    // FLEET raid at open sea: each enemy ship is an individual target & allocation key
    const defShips = battle.defenderShips.filter((s) => !s.sunk && s.hp > 0);
    const span = Math.min(760, Math.max(180, (defShips.length - 1) * 135));
    const startX = 500 - span / 2;
    defShips.forEach((sn, idx) => {
      const full = gameState.ships[sn.shipId];
      const x = defShips.length === 1 ? 500 : startX + (span * idx) / (defShips.length - 1);
      const isCapital = sn.shipClass === 'CV' || sn.shipClass === 'CVL' || sn.shipClass === 'BB';
      const y = isCapital ? 165 + (idx % 2) * 18 : 245 + (idx % 2) * 18;
      if (full) {
        enemyFighters += full.airWing.fighters;
      }
      targets.push({
        id: `air_ship_${sn.shipId}`,
        allocKey: sn.shipId,
        category: 'SHIPS',
        label: full ? getShipName(full) : sn.name,
        shipId: sn.shipId,
        shipClass: sn.shipClass,
        x,
        y,
        hp: sn.hp,
        maxHp: sn.maxHp,
        aa: full?.aa ?? 25,
        armor: full?.armor ?? 25,
        destroyed: false,
        damageTaken: 0,
      });
    });
  }

  const allocationKeys =
    targetKind === 'BASE'
      ? BASE_CATEGORY_ORDER.filter((cat) => targets.some((t) => t.allocKey === cat))
      : targets.map((t) => t.allocKey);

  const partial = {
    targetKind,
    bombers,
    allocationKeys,
    targets,
  };
  const initialAllocations = computeAutoAllocations(partial);

  const defTechIds = gameState.factions[battle.defenderFaction]?.completedTechIds ?? [];
  const inferredRadar =
    (defTechIds.includes('radar_3')
      ? 3
      : defTechIds.includes('radar_2')
      ? 2
      : defTechIds.includes('radar_1')
      ? 1
      : 0) + (defTechIds.includes('comms_2') && defTechIds.includes('radar_1') ? 1 : 0);
  const defenderRadarLevel = Math.min(
    3,
    Math.max(0, cfg?.defenderRadarLevel ?? inferredRadar)
  );
  const capScrambleDelaySec = computeCapScrambleDelay(defenderRadarLevel);
  const initialEscort = computeAutoEscortAssigned(fighters, enemyFighters);

  return {
    targetKind,
    sourceKind,
    elapsed: 0,
    waveElapsed: 0,
    wave: 1,
    maxWaves: AIR_MAX_WAVES,
    waveLaunched: 0,
    paused: true, // Start paused so player can inspect targets & choose Auto or Manual allocation
    speed: 1,
    autoPausePerWave: true,
    outcome: 'ONGOING',

    allocationMode: 'AUTO',
    allocations: initialAllocations,
    allocationKeys,
    focusedTargetId: null,

    fighters,
    fightersMax: fighters,
    escortAssigned: initialEscort,
    bombers,
    bombersMax: bombers,
    diveBombersStart: diveBombers,
    torpedoBombersStart: torpedoBombers,
    attackPowerPerBomber: cfg?.attackPowerPerBomber ?? 7.1,
    torpedoRatio: cfg?.torpedoRatio ?? torpedoBombers / Math.max(1, bombers),
    weatherMult: cfg?.weatherMult ?? 1.0,
    admiralMult: cfg?.admiralMult ?? 1.0,
    techAirAttack: cfg?.techAirAttack ?? 0,

    defenderRadarLevel,
    capScrambleDelaySec,
    capScrambledThisWave: false,
    enemyFighters,
    enemyFightersMax: enemyFighters,
    enemyParkedBombers,
    enemyParkedBombersMax: enemyParkedBombers,
    baseFuelAvailable,
    baseAmmoAvailable,

    targets,
    squadrons: [],
    effects: [],
    events: [],

    nextSeq: 1,
    flakTimer: 0.4,
    dogfightTimer: 0.6,
    totalDamageDealt: 0,
    baseDamageDealt: 0,
    garrisonDamageDealt: 0,
    fuelBurned: 0,
    ammoBurned: 0,
    planesLost: 0,
    enemyFightersLost: 0,
    enemyBombersLost: 0,
    fortDegraded: false,
  };
}

function pickTargetForKey(
  state: AirstrikeTacticalState,
  allocKey: string
): AirstrikeTargetEntity | null {
  const matching = state.targets.filter(
    (t) => t.allocKey === allocKey && !t.destroyed && t.hp > 0
  );
  if (matching.length > 0) {
    if (state.focusedTargetId) {
      const focused = matching.find((t) => t.id === state.focusedTargetId);
      if (focused) return focused;
    }
    return matching[0];
  }
  // Spill over to any alive target if assigned category was wiped out mid-wave
  const anyAlive = state.targets.filter((t) => !t.destroyed && t.hp > 0);
  return anyAlive.length > 0 ? anyAlive[0] : null;
}

function scrambleDefenderCap(state: AirstrikeTacticalState, rng: () => number): void {
  state.capScrambledThisWave = true;
  if (state.enemyFighters <= 0) return;

  // Radar early warning allows more fighters to scramble in time and intercept farther forward
  const scrambleRatio =
    state.defenderRadarLevel >= 3
      ? 1.0
      : state.defenderRadarLevel === 2
      ? 0.85
      : state.defenderRadarLevel === 1
      ? 0.7
      : state.wave === 1
      ? 0.45
      : 0.65;
  const capPlanes = Math.min(
    state.enemyFighters,
    Math.max(2, Math.ceil(state.enemyFighters * scrambleRatio))
  );
  const interceptY =
    state.defenderRadarLevel >= 3
      ? 305
      : state.defenderRadarLevel === 2
      ? 265
      : state.defenderRadarLevel === 1
      ? 225
      : 185;
  const startY = state.defenderRadarLevel >= 3 ? interceptY : 105;

  state.squadrons.push({
    id: `sq_${state.nextSeq++}`,
    side: 'DEFENDER',
    role: 'FIGHTER',
    allocKey: null,
    targetId: null,
    x: 500 + (rng() - 0.5) * 180,
    y: startY,
    originX: 500,
    originY: 75,
    targetX: 500 + (rng() - 0.5) * 260,
    targetY: interceptY + (rng() - 0.5) * 30,
    planes: capPlanes,
    maxPlanes: capPlanes,
    state: state.defenderRadarLevel >= 3 ? 'PATROL' : 'INGRESS',
    timer: 5.5,
    payloadDropped: false,
  });
}

function launchWaveSquadrons(state: AirstrikeTacticalState, rng: () => number): void {
  state.waveLaunched = state.wave;
  state.waveElapsed = 0;
  state.capScrambledThisWave = false;

  // 1) Defender CAP scrambles immediately ONLY if radar early warning gives 0s delay (Lv.3)
  if (state.enemyFighters > 0 && state.capScrambleDelaySec <= 0) {
    scrambleDefenderCap(state, rng);
  }

  // 2) Attacker Escort Fighters (strictly honors player's escortAssigned count!)
  const escortCount = Math.min(
    Math.max(0, Math.floor(state.fighters)),
    Math.max(0, Math.floor(state.escortAssigned))
  );
  if (escortCount > 0) {
    const chunks =
      escortCount > 20 ? [Math.ceil(escortCount / 2), Math.floor(escortCount / 2)] : [escortCount];
    chunks.forEach((chunk, idx) => {
      const startX = idx === 0 ? 410 + (rng() - 0.5) * 60 : 590 + (rng() - 0.5) * 60;
      state.squadrons.push({
        id: `sq_${state.nextSeq++}`,
        side: 'ATTACKER',
        role: 'FIGHTER',
        allocKey: null,
        targetId: null,
        x: startX,
        y: AIR_H - 16,
        originX: startX,
        originY: AIR_H + 20,
        targetX: startX + (rng() - 0.5) * 80,
        targetY: 220 + (rng() - 0.5) * 30,
        planes: chunk,
        maxPlanes: chunk,
        state: 'INGRESS',
        timer: 4.8,
        payloadDropped: false,
      });
    });
  }

  // 3) Attacker Bomber Squadrons strictly honoring allocations!
  const allocs = normalizeAllocations(state);
  state.allocations = allocs;

  let launchedAny = false;
  let laneIdx = 0;
  for (const key of state.allocationKeys) {
    const count = Math.max(0, Math.floor(allocs[key] ?? 0));
    if (count <= 0) continue;
    const tgt = pickTargetForKey(state, key);
    if (!tgt) continue;

    // Split large strikes into 2 visual flight groups for cinematic clarity
    const chunks = count > 24 ? [Math.ceil(count / 2), Math.floor(count / 2)] : [count];
    for (const chunk of chunks) {
      if (chunk <= 0) continue;
      const startX = Math.max(80, Math.min(AIR_W - 80, tgt.x + (laneIdx % 2 === 0 ? -75 : 75) + (rng() - 0.5) * 40));
      laneIdx += 1;
      state.squadrons.push({
        id: `sq_${state.nextSeq++}`,
        side: 'ATTACKER',
        role: 'BOMBER',
        allocKey: key,
        targetId: tgt.id,
        x: startX,
        y: AIR_H - 12,
        originX: startX,
        originY: AIR_H + 25,
        targetX: tgt.x + (rng() - 0.5) * 22,
        targetY: tgt.y + (rng() - 0.5) * 16,
        planes: chunk,
        maxPlanes: chunk,
        state: 'INGRESS',
        timer: 0,
        payloadDropped: false,
      });
      launchedAny = true;
    }
  }

  // If manual mode left 0 planes allocated, still let the wave tick cleanly (or auto-finish)
  if (!launchedAny && state.bombers > 0) {
    state.events.unshift({
      time: state.elapsed,
      text: `Wave ${state.wave}: 0 bombers assigned.`,
      tone: 'NEUTRAL',
    });
  }
}

export function stepAirstrikeTactical(
  prev: AirstrikeTacticalState,
  rawDt: number,
  rng: () => number = Math.random
): AirstrikeTacticalState {
  if (prev.outcome !== 'ONGOING' || prev.paused) return prev;

  const dt = Math.min(0.25, rawDt) * prev.speed;
  if (dt <= 0) return prev;

  const next: AirstrikeTacticalState = {
    ...prev,
    elapsed: prev.elapsed + dt,
    waveElapsed: prev.waveElapsed + dt,
    allocations: { ...prev.allocations },
    targets: prev.targets.map((t) => ({ ...t })),
    squadrons: prev.squadrons.map((sq) => ({ ...sq })),
    effects: prev.effects.map((e) => ({ ...e })),
    events: [...prev.events],
  };

  // Launch current wave if not launched yet
  if (next.waveLaunched < next.wave) {
    launchWaveSquadrons(next, rng);
  }

  // Scramble enemy CAP once radar early-warning delay has elapsed
  if (!next.capScrambledThisWave && next.enemyFighters > 0 && next.waveElapsed >= next.capScrambleDelaySec) {
    scrambleDefenderCap(next, rng);
  }

  // Compute live AA & CAP defense factors (only active CAP fighters in the air intercept!)
  const aliveTargets = next.targets.filter((t) => !t.destroyed && t.hp > 0);
  const totalAa = aliveTargets.reduce((sum, t) => sum + t.aa, 0);
  const aaReduction = Math.min(0.36, totalAa / 420);

  const airborneEnemyCap = next.squadrons
    .filter((sq) => sq.side === 'DEFENDER' && sq.role === 'FIGHTER' && sq.planes > 0)
    .reduce((sum, sq) => sum + sq.planes, 0);
  const airborneEscorts = next.squadrons
    .filter((sq) => sq.side === 'ATTACKER' && sq.role === 'FIGHTER' && sq.planes > 0)
    .reduce((sum, sq) => sum + sq.planes, 0);

  // Escort fighters tie up enemy CAP and shield bombers!
  const escortShield =
    airborneEnemyCap > 0
      ? Math.min(0.78, (airborneEscorts / Math.max(6, airborneEnemyCap)) * 0.58)
      : 0;
  const rawCapPressure =
    airborneEnemyCap > 0
      ? Math.min(0.5, (airborneEnemyCap / Math.max(14, next.bombers + airborneEscorts * 0.5)) * 0.45)
      : 0;
  const capReduction = rawCapPressure * (1 - escortShield);

  // Periodic CAP dogfight & AA flak effects
  next.dogfightTimer -= dt;
  if (next.dogfightTimer <= 0 && airborneEnemyCap > 0 && airborneEscorts > 0) {
    next.dogfightTimer = 0.95;
    const capSq = next.squadrons.find(
      (sq) => sq.side === 'DEFENDER' && sq.role === 'FIGHTER' && sq.planes > 0
    );
    const escSq = next.squadrons.find(
      (sq) => sq.side === 'ATTACKER' && sq.role === 'FIGHTER' && sq.planes > 0
    );
    const atkFighterLoss = rng() < 0.3 + rawCapPressure * 0.42 ? 1 : 0;
    const defFighterLoss =
      rng() < 0.44 + (airborneEscorts / Math.max(8, airborneEnemyCap)) * 0.2
        ? Math.min(next.enemyFighters, 1 + (rng() < 0.45 ? 1 : 0))
        : 0;
    if (atkFighterLoss > 0 && next.fighters > 0) {
      next.fighters -= atkFighterLoss;
      next.planesLost += atkFighterLoss;
      if (escSq) escSq.planes = Math.max(0, escSq.planes - atkFighterLoss);
    }
    if (defFighterLoss > 0 && next.enemyFighters > 0) {
      next.enemyFighters -= defFighterLoss;
      next.enemyFightersLost += defFighterLoss;
      if (capSq) capSq.planes = Math.max(0, capSq.planes - defFighterLoss);
    }
    next.effects.push({
      id: `fx_${next.nextSeq++}`,
      type: 'DOGFIGHT',
      x: (capSq?.x ?? 500) + (rng() - 0.5) * 60,
      y: (capSq?.y ?? 210) + (rng() - 0.5) * 40,
      age: 0,
      maxAge: 0.7,
      radius: 26,
    });
  }

  next.flakTimer -= dt;
  const ingressBombers = next.squadrons.filter(
    (sq) => sq.side === 'ATTACKER' && sq.role === 'BOMBER' && sq.state === 'INGRESS' && sq.planes > 0
  );
  if (next.flakTimer <= 0 && ingressBombers.length > 0 && (totalAa > 0 || airborneEnemyCap > 0)) {
    next.flakTimer = 0.55;
    const victimSq = ingressBombers[Math.floor(rng() * ingressBombers.length)];
    next.effects.push({
      id: `fx_${next.nextSeq++}`,
      type: airborneEnemyCap > 0 && totalAa <= 0 ? 'DOGFIGHT' : 'FLAK',
      x: victimSq.x + (rng() - 0.5) * 32,
      y: victimSq.y + (rng() - 0.5) * 24,
      age: 0,
      maxAge: 0.55,
      radius: 16,
    });
    const flakKillProb = Math.min(0.48, 0.06 + aaReduction * 0.62 + capReduction * 0.52);
    if (rng() < flakKillProb && victimSq.planes > 0 && next.bombers > 0) {
      victimSq.planes -= 1;
      next.bombers -= 1;
      next.planesLost += 1;
    }
  }

  // Update squadrons
  const remainingSquadrons: AirstrikeSquadron[] = [];
  for (const sq of next.squadrons) {
    if (sq.planes <= 0) continue;

    if (sq.state === 'PATROL') {
      sq.timer -= dt;
      sq.x += Math.cos(next.elapsed * 2.2 + sq.originX * 0.01) * 58 * dt;
      sq.y += Math.sin(next.elapsed * 2.8) * 28 * dt;
      if (sq.timer <= 0) {
        sq.state = 'EGRESS';
      }
      remainingSquadrons.push(sq);
      continue;
    }

    const destX = sq.state === 'INGRESS' ? sq.targetX : sq.originX;
    const destY = sq.state === 'INGRESS' ? sq.targetY : sq.originY;
    const dx = destX - sq.x;
    const dy = destY - sq.y;
    const dist = Math.hypot(dx, dy);
    const speedPx = sq.role === 'FIGHTER' ? 175 : 138;

    if (dist <= speedPx * dt + 6) {
      sq.x = destX;
      sq.y = destY;

      if (sq.state === 'INGRESS') {
        if (sq.role === 'FIGHTER') {
          sq.state = 'PATROL';
          sq.timer = 2.4;
          remainingSquadrons.push(sq);
        } else {
          // BOMBER drops payload!
          if (!sq.payloadDropped && sq.planes > 0) {
            sq.payloadDropped = true;
            let target = next.targets.find((t) => t.id === sq.targetId && !t.destroyed && t.hp > 0);
            if (!target && sq.allocKey) {
              target = pickTargetForKey(next, sq.allocKey) ?? undefined;
            }
            if (target) {
              const isShip = target.category === 'SHIPS';
              const roleBonus = isShip
                ? 0.92 + next.torpedoRatio * 0.28
                : 1.06 - next.torpedoRatio * 0.14;
              const armorDiv = isShip ? 185 + next.torpedoRatio * 75 : 220;
              const mitigation = 1 - Math.min(0.45, target.armor / armorDiv);
              const rawDmg =
                sq.planes *
                next.attackPowerPerBomber *
                0.38 *
                roleBonus *
                next.admiralMult *
                (1 + next.techAirAttack / 100) *
                next.weatherMult *
                (1 - capReduction) *
                (1 - aaReduction * 0.65) *
                mitigation *
                (0.84 + rng() * 0.32);

              const dmg = Math.max(4, Math.round(rawDmg));
              target.hp = Math.max(0, target.hp - dmg);
              target.damageTaken += dmg;
              next.totalDamageDealt += dmg;

              if (target.hp <= 0) {
                target.destroyed = true;
              }

              // Category-specific strategic effects
              if (target.category === 'ARMY') {
                next.garrisonDamageDealt += dmg;
              } else if (target.category === 'DEPOT') {
                next.baseDamageDealt += dmg;
                const fBurn = Math.min(
                  Math.max(0, next.baseFuelAvailable - next.fuelBurned),
                  Math.round(dmg * 3.8)
                );
                const aBurn = Math.min(
                  Math.max(0, next.baseAmmoAvailable - next.ammoBurned),
                  Math.round(dmg * 2.8)
                );
                next.fuelBurned += fBurn;
                next.ammoBurned += aBurn;
              } else if (target.category === 'AIRFIELD') {
                next.baseDamageDealt += dmg;
                const parkedF = Math.min(
                  next.enemyFighters,
                  Math.round((dmg / 26) * (0.7 + rng() * 0.5))
                );
                const parkedB = Math.min(
                  next.enemyParkedBombers,
                  Math.round((dmg / 20) * (0.75 + rng() * 0.5))
                );
                next.enemyFighters = Math.max(0, next.enemyFighters - parkedF);
                next.enemyFightersLost += parkedF;
                next.enemyParkedBombers = Math.max(0, next.enemyParkedBombers - parkedB);
                next.enemyBombersLost += parkedB;
              } else if (target.category === 'BATTERY') {
                next.baseDamageDealt += dmg;
                const allBatteriesDown = next.targets
                  .filter((t) => t.category === 'BATTERY')
                  .every((t) => t.destroyed);
                if (allBatteriesDown) {
                  next.fortDegraded = true;
                }
              }

              next.effects.push({
                id: `fx_${next.nextSeq++}`,
                type: isShip ? 'SPLASH' : 'EXPLOSION',
                x: target.x + (rng() - 0.5) * 20,
                y: target.y + (rng() - 0.5) * 14,
                age: 0,
                maxAge: 0.9,
                radius: Math.min(42, 18 + Math.round(sq.planes * 0.7)),
              });
              if (target.destroyed) {
                next.effects.push({
                  id: `fx_${next.nextSeq++}`,
                  type: 'FIRE',
                  x: target.x,
                  y: target.y,
                  age: 0,
                  maxAge: 1.4,
                  radius: 32,
                });
              }
            }
          }
          sq.state = 'EGRESS';
          remainingSquadrons.push(sq);
        }
      }
      // If EGRESS reached origin, squadron leaves the stage
    } else {
      sq.x += (dx / dist) * speedPx * dt;
      sq.y += (dy / dist) * speedPx * dt;
      remainingSquadrons.push(sq);
    }
  }
  next.squadrons = remainingSquadrons;

  // Age visual effects
  next.effects = next.effects
    .map((e) => ({ ...e, age: e.age + dt }))
    .filter((e) => e.age < e.maxAge);

  // Check if all targets destroyed or all bombers lost
  const anyTargetAlive = next.targets.some((t) => !t.destroyed && t.hp > 0);
  if (!anyTargetAlive) {
    next.outcome = 'ALL_DESTROYED';
    next.paused = true;
    next.allocations = normalizeAllocations(next);
    return next;
  }

  if (next.bombers <= 0) {
    next.outcome = 'RAID_COMPLETE';
    next.paused = true;
    next.allocations = normalizeAllocations(next);
    return next;
  }

  // Check wave completion (either all attacker bombers finished egress or wave duration elapsed)
  const attackerBombersInAir = next.squadrons.some(
    (sq) => sq.side === 'ATTACKER' && sq.role === 'BOMBER'
  );
  if (
    (!attackerBombersInAir && next.waveElapsed >= 1.2) ||
    next.waveElapsed >= AIR_WAVE_DURATION_SEC
  ) {
    if (next.wave >= next.maxWaves) {
      next.outcome = 'RAID_COMPLETE';
      next.paused = true;
      next.squadrons = [];
    } else {
      next.wave += 1;
      next.waveElapsed = 0;
      next.capScrambledThisWave = false;
      next.squadrons = [];
      next.allocations = normalizeAllocations(next);
      next.escortAssigned =
        next.allocationMode === 'AUTO'
          ? computeAutoEscortAssigned(next.fighters, next.enemyFighters)
          : Math.min(next.fighters, next.escortAssigned);
      if (next.autoPausePerWave) {
        next.paused = true;
      }
    }
  }

  return next;
}

export function autoResolveAirstrikeTactical(
  initial: AirstrikeTacticalState,
  rng: () => number = Math.random
): AirstrikeTacticalState {
  let current: AirstrikeTacticalState = {
    ...initial,
    paused: false,
    autoPausePerWave: false,
    speed: 2,
  };
  let guard = 0;
  while (current.outcome === 'ONGOING' && guard < 1500) {
    current = stepAirstrikeTactical(current, 0.2, rng);
    guard += 1;
  }
  if (current.outcome === 'ONGOING') {
    current = { ...current, outcome: 'RAID_COMPLETE', paused: true };
  }
  return current;
}

export function commitAirstrikeTacticalToBattle(
  battle: BattleState,
  tactical: AirstrikeTacticalState
): BattleState {
  const shipDamageMap: Record<string, number> = {};
  const sunkShipIds: string[] = [];
  const sunkNames: string[] = [];

  for (const t of tactical.targets) {
    if (t.shipId) {
      shipDamageMap[t.shipId] = t.damageTaken;
      if (t.destroyed || t.hp <= 0) {
        sunkShipIds.push(t.shipId);
        sunkNames.push(t.label);
      }
    }
  }

  const updatedDefenderShips = battle.defenderShips.map((sn) => {
    const tgt = tactical.targets.find((t) => t.shipId === sn.shipId);
    if (!tgt) return sn;
    const sunk = tgt.destroyed || tgt.hp <= 0;
    return {
      ...sn,
      hp: sunk ? 0 : Math.round(tgt.hp),
      sunk,
    };
  });

  const prevVisual = battle.airstrikeVisual;
  const enemyPlanesLost = tactical.enemyFightersLost + tactical.enemyBombersLost;

  return {
    ...battle,
    phase: 'RESULT',
    defenderShips: updatedDefenderShips,
    baseDamageDealt: Math.round(tactical.baseDamageDealt),
    garrisonDamageDealt: Math.round(tactical.garrisonDamageDealt),
    airstrikeVisual: {
      sourceKind: tactical.sourceKind,
      targetKind: tactical.targetKind,
      sourceName: prevVisual?.sourceName ?? battle.airstrikeConfig?.sourceName ?? '',
      targetName: prevVisual?.targetName ?? battle.airstrikeConfig?.targetName ?? battle.locationName,
      fighters: tactical.fightersMax,
      diveBombers: tactical.diveBombersStart,
      torpedoBombers: tactical.torpedoBombersStart,
      enemyFighters: tactical.enemyFightersMax,
      planesLost: tactical.planesLost,
      enemyPlanesLost,
      totalDamage: Math.round(tactical.totalDamageDealt),
      garrisonDamage: Math.round(tactical.garrisonDamageDealt),
      fuelBurned: Math.round(tactical.fuelBurned),
      ammoBurned: Math.round(tactical.ammoBurned),
      modelSummary: prevVisual?.modelSummary ?? battle.airstrikeConfig?.modelSummary ?? '',
      sunkNames,
      fortDegraded: tactical.fortDegraded,
      enemyFightersLost: tactical.enemyFightersLost,
      enemyBombersLost: tactical.enemyBombersLost,
      shipDamageMap,
      sunkShipIds,
      allocationMode: tactical.allocationMode,
    },
    logs: [...battle.logs],
  };
}
