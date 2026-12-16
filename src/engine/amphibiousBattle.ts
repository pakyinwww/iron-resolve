import { BattleState, GameState, ShipClass } from '../types/game';

export const AMPHIB_W = 1000;
export const AMPHIB_H = 500;
export const COASTLINE_Y = 218;
export const BEACH_ZONE_Y = 260;
export const OFFSHORE_LINE_Y = 395;
export const WAVE_DURATION_SEC = 10;
export const MAX_WAVES = 6;

export type LandTargetKind = 'AUTO' | 'BATTERY' | 'AIRFIELD' | 'GARRISON';
export type CarrierAirMission = 'CAP' | 'STRIKE_AIRFIELD' | 'STRIKE_BATTERY' | 'CAS_BEACH';
export type TransportOrder = 'HOLD' | 'RUSH_BEACH' | 'WITHDRAW';

export interface LandInstallation {
  id: string;
  kind: 'BATTERY' | 'AIRFIELD' | 'GARRISON';
  label: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  firepower: number;
  aa: number;
  fireCooldown: number;
  destroyed: boolean;
}

export interface TacticalShip {
  shipId: string;
  name: string;
  shipClass: ShipClass;
  x: number;
  y: number;
  baseX: number;
  baseY: number;
  hp: number;
  maxHp: number;
  firepower: number;
  aa: number;
  speed: number;
  sunk: boolean;
  fireCooldown: number;
  aaCooldown: number;
  troopsAboard: number;
  maxTroopsAboard: number;
  isBeached: boolean;
  damageDealt: number;
}

export interface TacticalShell {
  id: string;
  side: 'SEA_TO_LAND' | 'LAND_TO_SEA';
  caliber: 'HEAVY' | 'LIGHT';
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  progress: number; // 0..1
  speed: number; // progress per sec
  damage: number;
  targetId: string;
}

export interface TacticalSquadron {
  id: string;
  side: 'FLEET' | 'LAND';
  role: 'FIGHTER' | 'BOMBER';
  x: number;
  y: number;
  originX: number;
  originY: number;
  targetX: number;
  targetY: number;
  targetId: string | null;
  planes: number;
  maxPlanes: number;
  state: 'INGRESS' | 'PATROL' | 'EGRESS';
  timer: number;
}

export interface TacticalEffect {
  id: string;
  type: 'EXPLOSION' | 'SPLASH' | 'FLAK' | 'DOGFIGHT' | 'MUZZLE';
  x: number;
  y: number;
  age: number;
  maxAge: number;
  radius: number;
}

export interface TacticalEventLog {
  time: number;
  text: string;
  tone: 'FLEET' | 'LAND' | 'AIR' | 'CRITICAL' | 'NEUTRAL';
}

export interface AmphibiousTacticalState {
  bombardOnly: boolean;
  elapsed: number;
  wave: number;
  maxWaves: number;
  paused: boolean;
  speed: 1 | 2;
  autoPausePerWave: boolean;
  outcome: 'ONGOING' | 'CAPTURED' | 'REPULSED' | 'WITHDRAWN' | 'BOMBARD_COMPLETE';

  // Player tactical orders (A)
  navalTarget: LandTargetKind;
  focusedInstallationId: string | null;
  carrierAirMission: CarrierAirMission;
  transportOrder: TransportOrder;

  // Air pools & sortie timers
  fleetFighters: number;
  fleetFightersMax: number;
  fleetBombers: number;
  fleetBombersMax: number;
  fleetAirCooldown: number;

  landFighters: number;
  landFightersMax: number;
  landBombers: number;
  landBombersMax: number;
  landAirCooldown: number;

  // Ground forces
  attackerTotalTroopsStart: number;
  landedTroops: number;
  defenderTroops: number;
  defenderMaxTroops: number;
  groundFireTimer: number;

  // Entities
  installations: LandInstallation[];
  ships: TacticalShip[];
  shells: TacticalShell[];
  squadrons: TacticalSquadron[];
  effects: TacticalEffect[];
  events: TacticalEventLog[];

  // Counters
  nextSeq: number;
  baseDamageDealt: number;
  garrisonDamageDealt: number;
  fleetPlanesLost: number;
  landFightersLost: number;
  landBombersLost: number;
}

export function createAmphibiousTacticalState(
  gameState: GameState,
  battle: BattleState
): AmphibiousTacticalState {
  const base = battle.baseId ? gameState.bases[battle.baseId] : null;
  const lb = battle.landBattle;
  const bombardOnly = battle.battleType === 'SHORE_BOMBARD' || lb?.mode === 'SHORE_BOMBARD';

  const fortLevel = base?.fortLevel ?? 1;
  const airfieldLevel = base?.airfieldLevel ?? 0;
  const landFighters = base?.landFighters ?? 0;
  const landBombers = base?.landBombers ?? 0;

  const totalAttackerTroops = bombardOnly ? 0 : lb?.attackerTroops ?? 200;
  const totalDefenderTroops = lb?.defenderTroops ?? 180;
  const totalFortHp = lb?.fortHp ?? Math.max(80, fortLevel * 100);

  // Build land installations (Top Half: y = 60..195)
  const installations: LandInstallation[] = [];

  // 1) Airfield (center-back)
  if (airfieldLevel > 0 || landFighters + landBombers > 0) {
    const afHp = Math.max(120, airfieldLevel * 95 + 60);
    installations.push({
      id: 'inst_airfield',
      kind: 'AIRFIELD',
      label: 'AIRFIELD',
      x: 500,
      y: 78,
      hp: afHp,
      maxHp: afHp,
      firepower: 0,
      aa: 14 + airfieldLevel * 5,
      fireCooldown: 0,
      destroyed: false,
    });
  }

  // 2) Coastal Batteries (1 to 3 along ridge)
  const batteryCount = Math.max(1, Math.min(3, Math.ceil(fortLevel * 0.6)));
  const batteryXs =
    batteryCount === 1
      ? [500]
      : batteryCount === 2
      ? [300, 700]
      : [230, 500, 770];
  const perBatteryHp = Math.max(70, Math.round(totalFortHp / batteryCount));
  for (let i = 0; i < batteryCount; i++) {
    installations.push({
      id: `inst_battery_${i + 1}`,
      kind: 'BATTERY',
      label: `BATTERY_${i + 1}`,
      x: batteryXs[i],
      y: 138 + (i % 2) * 14,
      hp: perBatteryHp,
      maxHp: perBatteryHp,
      firepower: 24 + fortLevel * 9,
      aa: 10 + fortLevel * 3,
      fireCooldown: 1.5 + i * 0.8,
      destroyed: false,
    });
  }

  // 3) Garrison Strongpoints (left & right behind beach)
  const garHp = Math.max(60, Math.round(totalDefenderTroops / 2));
  installations.push(
    {
      id: 'inst_garrison_1',
      kind: 'GARRISON',
      label: 'GARRISON_W',
      x: 350,
      y: 184,
      hp: garHp,
      maxHp: garHp,
      firepower: 16,
      aa: 6,
      fireCooldown: 2.2,
      destroyed: false,
    },
    {
      id: 'inst_garrison_2',
      kind: 'GARRISON',
      label: 'GARRISON_E',
      x: 650,
      y: 184,
      hp: Math.max(60, totalDefenderTroops - garHp),
      maxHp: Math.max(60, totalDefenderTroops - garHp),
      firepower: 16,
      aa: 6,
      fireCooldown: 2.6,
      destroyed: false,
    }
  );

  // Build attacking ships (Bottom Half: y = 365..465)
  const aliveSnaps = battle.attackerShips.filter((s) => !s.sunk && s.hp > 0);
  const combatSnaps = aliveSnaps.filter(
    (s) => s.shipClass !== 'CV' && s.shipClass !== 'CVL' && s.shipClass !== 'AO'
  );
  const carrierSnaps = aliveSnaps.filter(
    (s) => s.shipClass === 'CV' || s.shipClass === 'CVL'
  );
  const transportSnaps = aliveSnaps.filter((s) => s.shipClass === 'AO');

  const ships: TacticalShip[] = [];
  let fleetFighters = 0;
  let fleetBombers = 0;

  const placeRow = (
    snaps: typeof aliveSnaps,
    yBase: number,
    yJitter: number,
    troopsPerShip = 0
  ) => {
    const count = snaps.length;
    if (count === 0) return;
    const span = Math.min(720, Math.max(180, (count - 1) * 125));
    const startX = 500 - span / 2;
    snaps.forEach((sn, idx) => {
      const fullShip = gameState.ships[sn.shipId];
      const x = count === 1 ? 500 : startX + (span * idx) / (count - 1);
      const y = yBase + (idx % 2 === 0 ? -yJitter : yJitter);

      // Scale surviving carrier air wing from snapshot planesAfter
      if (fullShip && (sn.shipClass === 'CV' || sn.shipClass === 'CVL')) {
        const beforeTotal = Math.max(1, sn.planesBefore);
        const ratio = sn.planesAfter / beforeTotal;
        fleetFighters += Math.round(fullShip.airWing.fighters * ratio);
        fleetBombers += Math.round(
          (fullShip.airWing.diveBombers + fullShip.airWing.torpedoBombers) * ratio
        );
      }

      ships.push({
        shipId: sn.shipId,
        name: sn.name,
        shipClass: sn.shipClass,
        x,
        y,
        baseX: x,
        baseY: y,
        hp: sn.hp,
        maxHp: sn.maxHp,
        firepower: fullShip?.firepower ?? (sn.shipClass === 'BB' ? 90 : sn.shipClass === 'CA' ? 50 : 22),
        aa: fullShip?.aa ?? 25,
        speed: fullShip?.speed ?? 24,
        sunk: false,
        fireCooldown: 1.0 + idx * 0.45,
        aaCooldown: 0.6,
        troopsAboard: troopsPerShip,
        maxTroopsAboard: troopsPerShip,
        isBeached: false,
        damageDealt: 0,
      });
    });
  };

  placeRow(combatSnaps, 378, 14, 0);
  const troopsPerTransport =
    !bombardOnly && transportSnaps.length > 0
      ? Math.ceil(totalAttackerTroops / transportSnaps.length)
      : 0;
  placeRow(transportSnaps, 422, 8, troopsPerTransport);
  placeRow(carrierSnaps, 464, 6, 0);

  // If no transports exist (edge case), put troops ashore directly (only for amphibious landings)
  const initialLanded = bombardOnly ? 0 : transportSnaps.length === 0 ? totalAttackerTroops : 0;

  // Pick smart default carrier mission
  const defaultAirMission: CarrierAirMission =
    landFighters + landBombers > 8
      ? 'CAP'
      : airfieldLevel > 0
      ? 'STRIKE_AIRFIELD'
      : 'STRIKE_BATTERY';

  return {
    bombardOnly,
    elapsed: 0,
    wave: 1,
    maxWaves: bombardOnly ? 4 : MAX_WAVES,
    paused: true, // Start paused so player can inspect the coast & set initial wave orders (WEGO)
    speed: 1,
    autoPausePerWave: true,
    outcome: 'ONGOING',

    navalTarget: 'BATTERY',
    focusedInstallationId: null,
    carrierAirMission: defaultAirMission,
    transportOrder: 'HOLD',

    fleetFighters,
    fleetFightersMax: fleetFighters,
    fleetBombers,
    fleetBombersMax: fleetBombers,
    fleetAirCooldown: 1.5,

    landFighters,
    landFightersMax: landFighters,
    landBombers,
    landBombersMax: landBombers,
    landAirCooldown: 2.5,

    attackerTotalTroopsStart: totalAttackerTroops,
    landedTroops: initialLanded,
    defenderTroops: totalDefenderTroops,
    defenderMaxTroops: totalDefenderTroops,
    groundFireTimer: 1.0,

    installations,
    ships,
    shells: [],
    squadrons: [],
    effects: [],
    events: [],

    nextSeq: 1,
    baseDamageDealt: 0,
    garrisonDamageDealt: 0,
    fleetPlanesLost: 0,
    landFightersLost: 0,
    landBombersLost: 0,
  };
}

function getEmbarkedTroopsRemaining(ships: TacticalShip[]): number {
  return ships.reduce((sum, s) => sum + (s.sunk ? 0 : s.troopsAboard), 0);
}

function pickNavalTarget(state: AmphibiousTacticalState): LandInstallation | null {
  const alive = state.installations.filter((i) => !i.destroyed && i.hp > 0);
  if (alive.length === 0) return null;

  if (state.focusedInstallationId) {
    const focused = alive.find((i) => i.id === state.focusedInstallationId);
    if (focused) return focused;
  }

  if (state.navalTarget !== 'AUTO') {
    const matching = alive.filter((i) => i.kind === state.navalTarget);
    if (matching.length > 0) {
      return matching.sort((a, b) => a.hp - b.hp)[0];
    }
  }

  // AUTO priority: active batteries -> airfield -> garrison
  const battery = alive.find((i) => i.kind === 'BATTERY');
  if (battery) return battery;
  const airfield = alive.find((i) => i.kind === 'AIRFIELD');
  if (airfield) return airfield;
  return alive[0];
}

function pickShipTargetForLand(
  ships: TacticalShip[],
  preferTransportOrCarrier: boolean,
  rng: () => number
): TacticalShip | null {
  const alive = ships.filter((s) => !s.sunk && s.hp > 0);
  if (alive.length === 0) return null;

  // Rushing transports near the beach are prime targets!
  const rushingTransports = alive.filter(
    (s) => s.shipClass === 'AO' && s.y < 365
  );
  if (rushingTransports.length > 0 && rng() < 0.72) {
    return rushingTransports[Math.floor(rng() * rushingTransports.length)];
  }

  if (preferTransportOrCarrier) {
    const priority = alive.filter(
      (s) => s.shipClass === 'AO' || s.shipClass === 'CV' || s.shipClass === 'CVL'
    );
    if (priority.length > 0 && rng() < 0.65) {
      return priority[Math.floor(rng() * priority.length)];
    }
  }

  // Otherwise coastal batteries shoot at closest combat ships
  const frontLine = alive.filter((s) => s.shipClass !== 'CV' && s.shipClass !== 'CVL');
  const pool = frontLine.length > 0 ? frontLine : alive;
  return pool[Math.floor(rng() * pool.length)];
}

export function stepAmphibiousTactical(
  prev: AmphibiousTacticalState,
  rawDt: number,
  rng: () => number = Math.random
): AmphibiousTacticalState {
  if (prev.outcome !== 'ONGOING' || prev.paused) return prev;

  const dt = Math.min(0.25, rawDt) * prev.speed;
  if (dt <= 0) return prev;

  // Deep-enough clone for immutable React/Zustand updates
  const next: AmphibiousTacticalState = {
    ...prev,
    elapsed: prev.elapsed + dt,
    installations: prev.installations.map((i) => ({ ...i })),
    ships: prev.ships.map((s) => ({ ...s })),
    shells: prev.shells.map((sh) => ({ ...sh })),
    squadrons: prev.squadrons.map((sq) => ({ ...sq })),
    effects: prev.effects.map((ef) => ({ ...ef })),
    events: [...prev.events],
  };

  let seq = next.nextSeq;
  const makeId = (prefix: string) => `${prefix}_${seq++}`;
  const addEffect = (
    type: TacticalEffect['type'],
    x: number,
    y: number,
    radius: number,
    maxAge = 0.55
  ) => {
    next.effects.push({ id: makeId('fx'), type, x, y, age: 0, maxAge, radius });
  };
  const pushEvent = (text: string, tone: TacticalEventLog['tone']) => {
    next.events = [{ time: next.elapsed, text, tone }, ...next.events].slice(0, 14);
  };

  // 1) Move ships (combat ships gently sway; transports obey HOLD / RUSH_BEACH / WITHDRAW)
  for (const ship of next.ships) {
    if (ship.sunk) continue;
    if (ship.shipClass === 'AO') {
      const targetY =
        next.transportOrder === 'RUSH_BEACH'
          ? BEACH_ZONE_Y - 14
          : next.transportOrder === 'WITHDRAW'
          ? 455
          : ship.baseY;
      const moveSpeed = 34 + ship.speed * 0.6;
      const dy = targetY - ship.y;
      if (Math.abs(dy) > 2) {
        ship.y += Math.sign(dy) * Math.min(Math.abs(dy), moveSpeed * dt);
      }
      ship.isBeached =
        next.transportOrder === 'RUSH_BEACH' && ship.y <= BEACH_ZONE_Y + 4;

      // Disembark troops onto beach while in beach zone
      if (ship.isBeached && ship.troopsAboard > 0) {
        const unloadRate = Math.max(18, ship.maxTroopsAboard * 0.24) * dt;
        const unloaded = Math.min(ship.troopsAboard, unloadRate);
        ship.troopsAboard -= unloaded;
        next.landedTroops += unloaded;
      }
    } else {
      // Subtle patrol sway on the sea
      const sway = Math.sin(next.elapsed * 0.55 + ship.baseX * 0.01) * 18;
      ship.x = Math.max(60, Math.min(AMPHIB_W - 60, ship.baseX + sway));
      ship.isBeached = false;
    }
  }

  // 2) Naval Gunfire (Sea -> Land)
  for (const ship of next.ships) {
    if (ship.sunk || ship.shipClass === 'AO' || ship.shipClass === 'CV' || ship.shipClass === 'CVL') {
      continue;
    }
    if (ship.firepower <= 0) continue;
    ship.fireCooldown -= dt;
    if (ship.fireCooldown <= 0) {
      const target = pickNavalTarget(next);
      if (target) {
        const isHeavy = ship.shipClass === 'BB' || ship.shipClass === 'CA';
        ship.fireCooldown = isHeavy ? 3.0 + rng() * 0.8 : 2.1 + rng() * 0.7;
        const dmg = Math.max(
          8,
          Math.round(ship.firepower * (isHeavy ? 0.34 : 0.26) * (0.85 + rng() * 0.3))
        );
        next.shells.push({
          id: makeId('shl'),
          side: 'SEA_TO_LAND',
          caliber: isHeavy ? 'HEAVY' : 'LIGHT',
          fromX: ship.x,
          fromY: ship.y - 10,
          toX: target.x + (rng() - 0.5) * 24,
          toY: target.y + (rng() - 0.5) * 14,
          progress: 0,
          speed: isHeavy ? 0.65 : 0.82,
          damage: dmg,
          targetId: target.id,
        });
        addEffect('MUZZLE', ship.x, ship.y - 12, isHeavy ? 14 : 9, 0.28);
      } else {
        ship.fireCooldown = 1.5;
      }
    }
  }

  // 3) Coastal Batteries Return Fire (Land -> Sea)
  for (const inst of next.installations) {
    if (inst.destroyed || inst.hp <= 0 || inst.kind !== 'BATTERY') continue;
    inst.fireCooldown -= dt;
    if (inst.fireCooldown <= 0) {
      const targetShip = pickShipTargetForLand(next.ships, false, rng);
      if (targetShip) {
        inst.fireCooldown = 2.6 + rng() * 1.1;
        const hpRatio = 0.45 + 0.55 * (inst.hp / Math.max(1, inst.maxHp));
        // Transports close to the beach take heavier, more accurate coastal fire
        const proximityMult =
          targetShip.shipClass === 'AO' && targetShip.y < 330 ? 1.35 : 0.9;
        const dmg = Math.max(
          8,
          Math.round(inst.firepower * hpRatio * proximityMult * (0.8 + rng() * 0.4))
        );
        next.shells.push({
          id: makeId('shl'),
          side: 'LAND_TO_SEA',
          caliber: 'HEAVY',
          fromX: inst.x,
          fromY: inst.y + 8,
          toX: targetShip.x + (rng() - 0.5) * 20,
          toY: targetShip.y + (rng() - 0.5) * 12,
          progress: 0,
          speed: 0.7,
          damage: dmg,
          targetId: targetShip.shipId,
        });
        addEffect('MUZZLE', inst.x, inst.y + 10, 12, 0.28);
      } else {
        inst.fireCooldown = 1.5;
      }
    }
  }

  // 4) Update Shells & Resolve Impacts
  const remainingShells: TacticalShell[] = [];
  for (const shell of next.shells) {
    shell.progress += shell.speed * dt;
    if (shell.progress < 1) {
      remainingShells.push(shell);
      continue;
    }

    if (shell.side === 'SEA_TO_LAND') {
      const inst = next.installations.find((i) => i.id === shell.targetId);
      if (inst && !inst.destroyed) {
        inst.hp = Math.max(0, inst.hp - shell.damage);
        next.baseDamageDealt += shell.damage;
        if (inst.kind === 'GARRISON') {
          const gLoss = Math.min(next.defenderTroops, Math.round(shell.damage * 0.72));
          next.defenderTroops = Math.max(0, next.defenderTroops - gLoss);
          next.garrisonDamageDealt += gLoss;
        }
        addEffect('EXPLOSION', shell.toX, shell.toY, shell.caliber === 'HEAVY' ? 22 : 14, 0.6);
        if (inst.hp <= 0) {
          inst.destroyed = true;
          addEffect('EXPLOSION', inst.x, inst.y, 34, 0.9);
          pushEvent(`DESTROYED:${inst.kind}`, 'FLEET');
        }
      } else {
        addEffect('EXPLOSION', shell.toX, shell.toY, 12, 0.45);
      }
    } else {
      const ship = next.ships.find((s) => s.shipId === shell.targetId);
      if (ship && !ship.sunk) {
        // Offshore ships have a slight evasion chance; beached AO transports are easy hits
        const hitChance = ship.shipClass === 'AO' && ship.y < 330 ? 0.84 : 0.65;
        if (rng() <= hitChance) {
          ship.hp = Math.max(0, ship.hp - shell.damage);
          addEffect('EXPLOSION', ship.x, ship.y, 18, 0.55);
          if (ship.hp <= 0) {
            ship.sunk = true;
            addEffect('EXPLOSION', ship.x, ship.y, 30, 0.95);
            pushEvent(`SUNK:${ship.name}`, 'CRITICAL');
          }
        } else {
          addEffect('SPLASH', shell.toX, shell.toY, 15, 0.55);
        }
      } else {
        addEffect('SPLASH', shell.toX, shell.toY, 12, 0.45);
      }
    }
  }
  next.shells = remainingShells;

  // 5) Launch Fleet Carrier Aircraft (Sea -> Sky/Land)
  const aliveCarriers = next.ships.filter(
    (s) => !s.sunk && (s.shipClass === 'CV' || s.shipClass === 'CVL')
  );
  if (aliveCarriers.length > 0 && next.fleetFighters + next.fleetBombers > 0) {
    next.fleetAirCooldown -= dt;
    if (next.fleetAirCooldown <= 0) {
      next.fleetAirCooldown = 5.2;
      const carrier = aliveCarriers[Math.floor(rng() * aliveCarriers.length)];

      // Launch Fighter wing (always on CAP, or as small escort on strike missions)
      if (next.fleetFighters > 0) {
        const count =
          next.carrierAirMission === 'CAP'
            ? Math.min(next.fleetFighters, 12)
            : Math.min(next.fleetFighters, 6);
        next.squadrons.push({
          id: makeId('sq'),
          side: 'FLEET',
          role: 'FIGHTER',
          x: carrier.x,
          y: carrier.y - 14,
          originX: carrier.x,
          originY: carrier.y,
          targetX: 250 + rng() * 500,
          targetY: 225 + (rng() - 0.5) * 60,
          targetId: null,
          planes: count,
          maxPlanes: count,
          state: 'INGRESS',
          timer: 4.5,
        });
      }

      // Launch Bomber strike wing on strike missions
      if (next.carrierAirMission !== 'CAP' && next.fleetBombers > 0) {
        const desiredKind: LandInstallation['kind'] =
          next.carrierAirMission === 'STRIKE_AIRFIELD'
            ? 'AIRFIELD'
            : next.carrierAirMission === 'STRIKE_BATTERY'
            ? 'BATTERY'
            : 'GARRISON';
        const aliveInst = next.installations.filter((i) => !i.destroyed && i.hp > 0);
        const target =
          aliveInst.find((i) => i.kind === desiredKind) ?? aliveInst[0] ?? null;

        if (target) {
          const count = Math.min(next.fleetBombers, 12);
          next.squadrons.push({
            id: makeId('sq'),
            side: 'FLEET',
            role: 'BOMBER',
            x: carrier.x + 12,
            y: carrier.y - 14,
            originX: carrier.x,
            originY: carrier.y,
            targetX: target.x,
            targetY: target.y,
            targetId: target.id,
            planes: count,
            maxPlanes: count,
            state: 'INGRESS',
            timer: 0,
          });
          pushEvent(`FLEET_AIR:${desiredKind}`, 'AIR');
        }
      }
    }
  }

  // 6) Launch Land-Based Aircraft from Airfield (Land -> Sky/Sea)
  const airfield = next.installations.find((i) => i.kind === 'AIRFIELD');
  if (
    airfield &&
    !airfield.destroyed &&
    airfield.hp > 0 &&
    next.landFighters + next.landBombers > 0
  ) {
    const afEfficiency = 0.4 + 0.6 * (airfield.hp / Math.max(1, airfield.maxHp));
    next.landAirCooldown -= dt * afEfficiency;
    if (next.landAirCooldown <= 0) {
      next.landAirCooldown = 6.2;

      if (next.landFighters > 0) {
        const count = Math.min(next.landFighters, 10);
        next.squadrons.push({
          id: makeId('sq'),
          side: 'LAND',
          role: 'FIGHTER',
          x: airfield.x - 18,
          y: airfield.y + 12,
          originX: airfield.x,
          originY: airfield.y,
          targetX: 250 + rng() * 500,
          targetY: 225 + (rng() - 0.5) * 60,
          targetId: null,
          planes: count,
          maxPlanes: count,
          state: 'INGRESS',
          timer: 4.5,
        });
      }

      if (next.landBombers > 0) {
        const targetShip = pickShipTargetForLand(next.ships, true, rng);
        if (targetShip) {
          const count = Math.min(next.landBombers, 10);
          next.squadrons.push({
            id: makeId('sq'),
            side: 'LAND',
            role: 'BOMBER',
            x: airfield.x + 18,
            y: airfield.y + 12,
            originX: airfield.x,
            originY: airfield.y,
            targetX: targetShip.x,
            targetY: targetShip.y,
            targetId: targetShip.shipId,
            planes: count,
            maxPlanes: count,
            state: 'INGRESS',
            timer: 0,
          });
          pushEvent(`LAND_AIR:${targetShip.name}`, 'LAND');
        }
      }
    }
  }

  // 7) Update Squadrons, Mid-Air Dogfights, AA Flak, and Bombing Runs
  // Dogfights between opposing squadrons in close proximity
  for (let i = 0; i < next.squadrons.length; i++) {
    const a = next.squadrons[i];
    if (a.planes <= 0) continue;
    for (let j = i + 1; j < next.squadrons.length; j++) {
      const b = next.squadrons[j];
      if (b.planes <= 0 || a.side === b.side) continue;
      if (a.role !== 'FIGHTER' && b.role !== 'FIGHTER') continue;
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (dist < 72) {
        // Exchange air-to-air fire
        const aPower = a.role === 'FIGHTER' ? a.planes * 0.45 : a.planes * 0.14;
        const bPower = b.role === 'FIGHTER' ? b.planes * 0.45 : b.planes * 0.14;
        const bLoss = Math.min(b.planes, rng() < aPower * dt * 1.4 ? 1 : 0);
        const aLoss = Math.min(a.planes, rng() < bPower * dt * 1.4 ? 1 : 0);
        if (bLoss > 0) {
          b.planes -= bLoss;
          if (b.side === 'FLEET') {
            next.fleetPlanesLost += bLoss;
            if (b.role === 'FIGHTER') next.fleetFighters = Math.max(0, next.fleetFighters - bLoss);
            else next.fleetBombers = Math.max(0, next.fleetBombers - bLoss);
          } else {
            if (b.role === 'FIGHTER') {
              next.landFighters = Math.max(0, next.landFighters - bLoss);
              next.landFightersLost += bLoss;
            } else {
              next.landBombers = Math.max(0, next.landBombers - bLoss);
              next.landBombersLost += bLoss;
            }
          }
          addEffect('DOGFIGHT', (a.x + b.x) / 2, (a.y + b.y) / 2, 14, 0.4);
        }
        if (aLoss > 0) {
          a.planes -= aLoss;
          if (a.side === 'FLEET') {
            next.fleetPlanesLost += aLoss;
            if (a.role === 'FIGHTER') next.fleetFighters = Math.max(0, next.fleetFighters - aLoss);
            else next.fleetBombers = Math.max(0, next.fleetBombers - aLoss);
          } else {
            if (a.role === 'FIGHTER') {
              next.landFighters = Math.max(0, next.landFighters - aLoss);
              next.landFightersLost += aLoss;
            } else {
              next.landBombers = Math.max(0, next.landBombers - aLoss);
              next.landBombersLost += aLoss;
            }
          }
          addEffect('DOGFIGHT', (a.x + b.x) / 2, (a.y + b.y) / 2, 14, 0.4);
        }
      }
    }
  }

  // Move squadrons & resolve bombing drops
  const activeSquadrons: TacticalSquadron[] = [];
  for (const sq of next.squadrons) {
    if (sq.planes <= 0) continue;

    // Fighters steer toward nearest enemy squadron during INGRESS/PATROL
    if (sq.role === 'FIGHTER' && sq.state !== 'EGRESS') {
      const enemy = next.squadrons.find(
        (other) => other.side !== sq.side && other.planes > 0
      );
      if (enemy) {
        sq.targetX = enemy.x;
        sq.targetY = enemy.y;
      }
    } else if (sq.role === 'BOMBER' && sq.state === 'INGRESS' && sq.side === 'LAND' && sq.targetId) {
      // Track moving ship
      const tShip = next.ships.find((s) => s.shipId === sq.targetId && !s.sunk);
      if (tShip) {
        sq.targetX = tShip.x;
        sq.targetY = tShip.y;
      }
    }

    const destX = sq.state === 'EGRESS' ? sq.originX : sq.targetX;
    const destY = sq.state === 'EGRESS' ? sq.originY : sq.targetY;
    const speed = sq.role === 'FIGHTER' ? 145 : 112;
    const dx = destX - sq.x;
    const dy = destY - sq.y;
    const dist = Math.hypot(dx, dy);

    if (dist > 6) {
      sq.x += (dx / dist) * Math.min(dist, speed * dt);
      sq.y += (dy / dist) * Math.min(dist, speed * dt);
    }

    // AA Flak against bombers nearing target zone
    if (sq.role === 'BOMBER' && sq.state === 'INGRESS') {
      if (sq.side === 'FLEET' && sq.y < 215 && rng() < dt * 2.2) {
        const totalLandAA = next.installations
          .filter((i) => !i.destroyed)
          .reduce((s, i) => s + i.aa, 0);
        addEffect('FLAK', sq.x + (rng() - 0.5) * 26, sq.y + (rng() - 0.5) * 18, 12, 0.45);
        if (rng() < Math.min(0.45, totalLandAA / 140)) {
          sq.planes = Math.max(0, sq.planes - 1);
          next.fleetPlanesLost += 1;
          next.fleetBombers = Math.max(0, next.fleetBombers - 1);
        }
      } else if (sq.side === 'LAND' && sq.y > 270 && rng() < dt * 2.4) {
        const totalFleetAA = next.ships
          .filter((s) => !s.sunk)
          .reduce((s, sh) => s + sh.aa, 0);
        addEffect('FLAK', sq.x + (rng() - 0.5) * 26, sq.y + (rng() - 0.5) * 18, 12, 0.45);
        if (rng() < Math.min(0.55, totalFleetAA / 260)) {
          sq.planes = Math.max(0, sq.planes - 1);
          next.landBombers = Math.max(0, next.landBombers - 1);
          next.landBombersLost += 1;
        }
      }
    }

    if (sq.planes <= 0) continue;

    if (sq.state === 'INGRESS' && dist <= 14) {
      if (sq.role === 'FIGHTER') {
        sq.state = 'PATROL';
      } else {
        // BOMBER payload drop!
        if (sq.side === 'FLEET') {
          const inst = next.installations.find((i) => i.id === sq.targetId);
          if (inst && !inst.destroyed) {
            const dmg = Math.max(12, Math.round(sq.planes * 4.6 * (0.85 + rng() * 0.3)));
            inst.hp = Math.max(0, inst.hp - dmg);
            next.baseDamageDealt += dmg;
            if (inst.kind === 'AIRFIELD') {
              // Bombing the airfield destroys parked aircraft too!
              const parkedLossF = Math.min(next.landFighters, Math.floor(dmg / 24));
              const parkedLossB = Math.min(next.landBombers, Math.floor(dmg / 24));
              next.landFighters -= parkedLossF;
              next.landBombers -= parkedLossB;
              next.landFightersLost += parkedLossF;
              next.landBombersLost += parkedLossB;
            } else if (inst.kind === 'GARRISON') {
              const gLoss = Math.min(next.defenderTroops, Math.round(dmg * 0.85));
              next.defenderTroops = Math.max(0, next.defenderTroops - gLoss);
              next.garrisonDamageDealt += gLoss;
            }
            addEffect('EXPLOSION', inst.x, inst.y, 24, 0.7);
            if (inst.hp <= 0) {
              inst.destroyed = true;
              addEffect('EXPLOSION', inst.x, inst.y, 34, 0.95);
              pushEvent(`DESTROYED:${inst.kind}`, 'FLEET');
            }
          }
        } else {
          // Land bomber striking a ship!
          const ship = next.ships.find((s) => s.shipId === sq.targetId && !s.sunk);
          if (ship) {
            const dmg = Math.max(10, Math.round(sq.planes * 4.2 * (0.85 + rng() * 0.3)));
            ship.hp = Math.max(0, ship.hp - dmg);
            addEffect('EXPLOSION', ship.x, ship.y, 22, 0.7);
            if (ship.hp <= 0) {
              ship.sunk = true;
              addEffect('EXPLOSION', ship.x, ship.y, 32, 0.95);
              pushEvent(`SUNK:${ship.name}`, 'CRITICAL');
            }
          }
        }
        sq.state = 'EGRESS';
      }
    } else if (sq.state === 'PATROL') {
      sq.timer -= dt;
      if (sq.timer <= 0) {
        sq.state = 'EGRESS';
      }
    } else if (sq.state === 'EGRESS' && dist <= 16) {
      // Returned to deck / airfield
      continue;
    }

    activeSquadrons.push(sq);
  }
  next.squadrons = activeSquadrons;

  // 8) Beachhead Ground Combat (Landed Troops vs Garrison)
  next.groundFireTimer -= dt;
  if (next.groundFireTimer <= 0 && next.landedTroops > 0 && next.defenderTroops > 0) {
    next.groundFireTimer = 1.0;
    const aliveBatteries = next.installations.filter(
      (i) => i.kind === 'BATTERY' && !i.destroyed
    ).length;
    const defFortMult = 1 + aliveBatteries * 0.16;

    const defLoss = Math.min(
      next.defenderTroops,
      Math.max(4, Math.round(next.landedTroops * 0.14 * (0.85 + rng() * 0.3)))
    );
    const atkLoss = Math.min(
      next.landedTroops,
      Math.max(2, Math.round(next.defenderTroops * 0.08 * defFortMult * (0.85 + rng() * 0.3)))
    );

    next.defenderTroops = Math.max(0, next.defenderTroops - defLoss);
    next.landedTroops = Math.max(0, next.landedTroops - atkLoss);
    next.garrisonDamageDealt += defLoss;

    // Sync garrison installation visual HP with defenderTroops
    const garrisons = next.installations.filter((i) => i.kind === 'GARRISON');
    if (garrisons.length > 0) {
      const ratio = next.defenderTroops / Math.max(1, next.defenderMaxTroops);
      for (const g of garrisons) {
        g.hp = Math.round(g.maxHp * ratio);
        g.destroyed = g.hp <= 0;
      }
    }

    // Visual rifle/mortar sparks on beachhead
    addEffect('EXPLOSION', 360 + rng() * 280, 198 + (rng() - 0.5) * 18, 10, 0.35);
  }

  // 9) Age visual effects
  next.effects = next.effects
    .map((ef) => ({ ...ef, age: ef.age + dt }))
    .filter((ef) => ef.age < ef.maxAge);

  // 10) Check Victory / Defeat / Wave Pause
  const totalRemainingAtkTroops =
    Math.round(next.landedTroops) + Math.round(getEmbarkedTroopsRemaining(next.ships));
  const anyShipAlive = next.ships.some((s) => !s.sunk);
  const allInstallationsDestroyed = next.installations.every((i) => i.destroyed || i.hp <= 0);

  if (next.bombardOnly) {
    if (!anyShipAlive) {
      next.outcome = 'REPULSED';
      next.paused = true;
    } else if (allInstallationsDestroyed || next.elapsed >= next.maxWaves * WAVE_DURATION_SEC) {
      next.outcome = 'BOMBARD_COMPLETE';
      next.paused = true;
    } else {
      const newWave = Math.min(next.maxWaves, Math.floor(next.elapsed / WAVE_DURATION_SEC) + 1);
      if (newWave > next.wave) {
        next.wave = newWave;
        if (next.autoPausePerWave) {
          next.paused = true;
          pushEvent(`WAVE_PAUSE:${newWave}`, 'NEUTRAL');
        }
      }
    }
  } else if (next.defenderTroops <= 0 && next.landedTroops > 0) {
    next.outcome = 'CAPTURED';
    next.paused = true;
  } else if (totalRemainingAtkTroops <= 0 || (!anyShipAlive && next.landedTroops <= 0)) {
    next.outcome = 'REPULSED';
    next.paused = true;
  } else {
    const newWave = Math.min(next.maxWaves, Math.floor(next.elapsed / WAVE_DURATION_SEC) + 1);
    if (next.elapsed >= next.maxWaves * WAVE_DURATION_SEC) {
      next.outcome =
        next.defenderTroops <= 0 && next.landedTroops > 0 ? 'CAPTURED' : 'REPULSED';
      next.paused = true;
    } else if (newWave > next.wave) {
      next.wave = newWave;
      if (next.autoPausePerWave) {
        next.paused = true;
        pushEvent(`WAVE_PAUSE:${newWave}`, 'NEUTRAL');
      }
    }
  }

  next.nextSeq = seq;
  return next;
}

/**
 * Fast-forwards an ongoing amphibious tactical battle to completion (for 1-click Auto-Resolve).
 */
export function autoResolveAmphibiousTactical(
  initial: AmphibiousTacticalState,
  rng: () => number = Math.random
): AmphibiousTacticalState {
  let sim: AmphibiousTacticalState = {
    ...initial,
    paused: false,
    speed: 2,
    autoPausePerWave: false,
  };

  let steps = 0;
  while (sim.outcome === 'ONGOING' && steps < 400) {
    // Smart AI commander: bombard batteries first, then rush beach after wave 1 or once batteries fall
    const aliveBatteries = sim.installations.some(
      (i) => i.kind === 'BATTERY' && !i.destroyed
    );
    const aliveAirfield = sim.installations.some(
      (i) => i.kind === 'AIRFIELD' && !i.destroyed
    );
    sim.navalTarget = aliveBatteries ? 'BATTERY' : 'GARRISON';
    sim.carrierAirMission =
      sim.landFighters + sim.landBombers > 6
        ? 'CAP'
        : aliveAirfield
        ? 'STRIKE_AIRFIELD'
        : aliveBatteries
        ? 'STRIKE_BATTERY'
        : 'CAS_BEACH';
    if (!sim.bombardOnly && (!aliveBatteries || sim.elapsed >= 8)) {
      sim.transportOrder = 'RUSH_BEACH';
    }

    sim = stepAmphibiousTactical(sim, 0.15, rng);
    steps += 1;
  }
  return sim;
}

/**
 * Applies finished AmphibiousTacticalState results back onto BattleState.
 */
export function commitAmphibiousTacticalToBattle(
  battle: BattleState,
  tactical: AmphibiousTacticalState
): BattleState {
  const next: BattleState = {
    ...battle,
    attackerShips: battle.attackerShips.map((s) => ({ ...s })),
    landBattle: battle.landBattle ? { ...battle.landBattle } : null,
    logs: [...battle.logs],
  };

  // Sync ship HP, sunk status, and carrier plane losses
  const totalCarrierPlanesBefore = next.attackerShips
    .filter((s) => s.shipClass === 'CV' || s.shipClass === 'CVL')
    .reduce((sum, s) => sum + s.planesAfter, 0);
  const totalCarrierPlanesAfter = Math.max(
    0,
    tactical.fleetFighters + tactical.fleetBombers
  );
  const planeRatio =
    totalCarrierPlanesBefore > 0
      ? Math.min(1, totalCarrierPlanesAfter / totalCarrierPlanesBefore)
      : 1;

  for (const snap of next.attackerShips) {
    const tShip = tactical.ships.find((ts) => ts.shipId === snap.shipId);
    if (!tShip) continue;
    snap.hp = Math.max(0, Math.round(tShip.hp));
    snap.sunk = tShip.sunk || snap.hp <= 0;
    if (snap.shipClass === 'CV' || snap.shipClass === 'CVL') {
      snap.planesAfter = snap.sunk ? 0 : Math.round(snap.planesAfter * planeRatio);
    }
  }

  const remainingFortHp = tactical.installations
    .filter((i) => i.kind === 'BATTERY')
    .reduce((sum, i) => sum + Math.max(0, Math.round(i.hp)), 0);
  const remainingAtkTroops =
    Math.round(tactical.landedTroops) + Math.round(getEmbarkedTroopsRemaining(tactical.ships));

  if (next.landBattle) {
    next.landBattle.attackerTroops = Math.max(0, remainingAtkTroops);
    next.landBattle.defenderTroops = Math.max(0, Math.round(tactical.defenderTroops));
    next.landBattle.fortHp = remainingFortHp;
    next.landBattle.round = tactical.wave;
    next.landBattle.outcome =
      tactical.outcome === 'ONGOING' ? 'WITHDRAWN' : tactical.outcome;
    next.landBattle.landFightersLost = tactical.landFightersLost;
    next.landBattle.landBombersLost = tactical.landBombersLost;
  }

  next.baseDamageDealt += Math.round(tactical.baseDamageDealt);
  next.garrisonDamageDealt += Math.round(tactical.garrisonDamageDealt);
  next.baseCaptured = !tactical.bombardOnly && tactical.outcome === 'CAPTURED';
  next.phase = 'RESULT';

  return next;
}
