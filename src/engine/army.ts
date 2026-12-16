import i18n from '../i18n';
import { getBaseName } from '../i18n/helpers';
import {
  ArmyDivision,
  Base,
  Faction,
  isHostile,
  LandLineState,
  LandTerrain,
  RailLevel,
  Regiment,
  TelegramMessage,
} from '../types/game';
import {
  findLandRoute,
  getEffectiveLineDays,
  getLineRailLevel,
  LAND_LINES,
  LandLine,
  RAIL_META,
  TERRAIN_META,
} from './landTransport';
import {
  getTotalCargoAmount,
  loadCargoForOrder,
  shouldTriggerStandingOrder,
  unloadCargoAtBase,
} from './standingOrders';

export const MAX_REGIMENTS_PER_DIVISION = 5;
export const TRANSPORTS_PER_PARATROOPER_REGIMENT = 12;

export interface DivisionStats {
  activeCount: number;
  hp: number;
  maxHp: number;
  org: number;
  maxOrg: number;
  softAttack: number;
  hardAttack: number;
  armor: number;
  siege: number;
  speed: number;
  cargoCapacity: number;
  dailyFuel: number;
  dailyAmmo: number;
  dailyFood: number;
  maxFuel: number;
  maxAmmo: number;
  maxFood: number;
  hasTrucks: boolean;
  paratrooperCount: number;
  isAirborneCapable: boolean;
  requiredTransportsForAirdrop: number;
}

export function getDivisionStats(
  division: ArmyDivision,
  regiments: Record<string, Regiment>
): DivisionStats {
  const active = division.regimentIds
    .map((id) => regiments[id])
    .filter((r): r is Regiment => Boolean(r && r.status === 'ACTIVE'));

  if (active.length === 0) {
    return {
      activeCount: 0,
      hp: 0,
      maxHp: 0,
      org: 0,
      maxOrg: 0,
      softAttack: 0,
      hardAttack: 0,
      armor: 0,
      siege: 0,
      speed: 1.0,
      cargoCapacity: 0,
      dailyFuel: 0,
      dailyAmmo: 0,
      dailyFood: 0,
      maxFuel: 200,
      maxAmmo: 200,
      maxFood: 150,
      hasTrucks: false,
      paratrooperCount: 0,
      isAirborneCapable: false,
      requiredTransportsForAirdrop: 0,
    };
  }

  let hp = 0;
  let maxHp = 0;
  let org = 0;
  let maxOrg = 0;
  let softAttack = 0;
  let hardAttack = 0;
  let armor = 0;
  let siege = 0;
  let minSpeed = 3.0;
  let cargoCapacity = 0;
  let dailyFuel = 0;
  let dailyAmmo = 0;
  let dailyFood = 0;
  let truckCount = 0;
  let paratrooperCount = 0;

  for (const r of active) {
    hp += r.hp;
    maxHp += r.maxHp;
    org += r.org;
    maxOrg += r.maxOrg;
    softAttack += r.softAttack;
    hardAttack += r.hardAttack;
    armor += r.armor;
    siege += r.siege;
    if (r.speed < minSpeed) minSpeed = r.speed;
    cargoCapacity += r.cargoCapacity;
    dailyFuel += r.dailyFuel;
    dailyAmmo += r.dailyAmmo;
    dailyFood += r.type === 'INFANTRY' || r.type === 'PARATROOPER' ? 6 : r.type === 'TRUCK' ? 3 : 5;
    if (r.type === 'TRUCK') truckCount += 1;
    if (r.type === 'PARATROOPER') paratrooperCount += 1;
  }

  // Accompanied truck regiments boost division road speed and supply endurance
  const speed = truckCount > 0 ? Math.min(2.0, minSpeed + 0.35) : minSpeed;
  const maxFuel = Math.max(200, dailyFuel * 12 + truckCount * 450);
  const maxAmmo = Math.max(200, dailyAmmo * 12 + truckCount * 400);
  const maxFood = Math.max(150, dailyFood * 15 + truckCount * 350);
  const isAirborneCapable = active.length > 0 && paratrooperCount === active.length;
  const requiredTransportsForAirdrop = isAirborneCapable
    ? paratrooperCount * TRANSPORTS_PER_PARATROOPER_REGIMENT
    : 0;

  return {
    activeCount: active.length,
    hp,
    maxHp,
    org,
    maxOrg,
    softAttack,
    hardAttack,
    armor,
    siege,
    speed,
    cargoCapacity,
    dailyFuel,
    dailyAmmo,
    dailyFood,
    maxFuel,
    maxAmmo,
    maxFood,
    hasTrucks: truckCount > 0,
    paratrooperCount,
    isAirborneCapable,
    requiredTransportsForAirdrop,
  };
}

export function findConnectingLine(a: string, b: string): LandLine | null {
  return (
    LAND_LINES.find(
      (l) => !l.depot && ((l.from === a && l.to === b) || (l.from === b && l.to === a))
    ) ?? null
  );
}

export function getDivisionLegDays(
  line: LandLine,
  railLevel: RailLevel,
  division: ArmyDivision,
  regiments: Record<string, Regiment>
): number {
  const baseDays = getEffectiveLineDays(line, railLevel);
  const stats = getDivisionStats(division, regiments);
  // Rail moves all units near rail speed; off-rail speed depends on division mobility
  const speedFactor = railLevel >= 1 ? 1 / Math.max(0.85, Math.min(1.25, stats.speed)) : 1 / Math.max(0.65, stats.speed);
  return Math.max(1, Math.round(baseDays * speedFactor));
}

export interface DivisionBattleOutcome {
  captured: boolean;
  encircledCount: number;
  retreatedCount: number;
  attackerDamage: number;
  defenderDamage: number;
}

/**
 * Resolves ground combat when an attacking division assaults a hostile base along a land corridor.
 * Mutates cloned `bases`, `divisions`, and `regiments` directly.
 */
export function resolveDivisionBattle(
  attacker: ArmyDivision,
  targetBase: Base,
  terrain: LandTerrain,
  bases: Record<string, Base>,
  divisions: Record<string, ArmyDivision>,
  regiments: Record<string, Regiment>,
  scenarioId: string,
  warPairs?: string[]
): DivisionBattleOutcome {
  const terrainMeta = TERRAIN_META[terrain];
  const atkRegs = attacker.regimentIds
    .map((id) => regiments[id])
    .filter((r): r is Regiment => Boolean(r && r.status === 'ACTIVE'));

  const defendingDivs = Object.values(divisions).filter(
    (d) =>
      d.baseId === targetBase.id &&
      isHostile(d.faction, attacker.faction, scenarioId, warPairs) &&
      d.regimentIds.some((id) => regiments[id]?.status === 'ACTIVE')
  );

  // If no hostile divisions defend this base, capture the undefended base immediately!
  if (defendingDivs.length === 0) {
    targetBase.faction = attacker.faction;
    attacker.baseId = targetBase.id;
    attacker.originBaseId = targetBase.id;
    attacker.targetBaseId = null;
    attacker.activeLineId = null;
    attacker.route = [];
    attacker.mission = 'IDLE';
    attacker.fuel = Math.max(0, attacker.fuel - 15);
    for (const rid of attacker.regimentIds) {
      if (regiments[rid]) regiments[rid].baseId = targetBase.id;
    }
    return {
      captured: true,
      encircledCount: 0,
      retreatedCount: 0,
      attackerDamage: 0,
      defenderDamage: 0,
    };
  }

  const atkSupplied = attacker.fuel > 0 && attacker.ammo > 0;
  const atkSupplyMult = atkSupplied ? 1.0 : 0.5;

  // Compute attacker effective power with terrain & artillery siege
  let atkPower = 0;
  let atkArtilleryOrgDmg = 0;
  let atkSiege = 0;
  for (const r of atkRegs) {
    const typeMult =
      r.type === 'ARMOR'
        ? terrainMeta.armorMod
        : r.type === 'INFANTRY' || r.type === 'PARATROOPER'
        ? terrainMeta.infantryMod
        : 1.0;
    atkPower += (r.softAttack + r.hardAttack * 0.6) * typeMult * (0.5 + 0.5 * (r.org / Math.max(1, r.maxOrg)));
    if (r.type === 'ARTILLERY') {
      atkArtilleryOrgDmg += r.softAttack * 0.55;
    }
    atkSiege += r.siege;
  }
  atkPower *= atkSupplyMult;

  // Fortification reduces attacker power, mitigated by artillery/armor siege
  const fortMitigation = Math.max(0.2, 1 - atkSiege / 160);
  const effectiveFortBonus = targetBase.fortLevel * 0.14 * fortMitigation;
  const defTerrainMult = 1 + terrainMeta.defenseBonus + effectiveFortBonus;

  let defPower = 0;
  for (const d of defendingDivs) {
    const dSupplied = d.fuel > 0 && d.ammo > 0;
    const dSupplyMult = dSupplied ? 1.0 : 0.5;
    for (const rid of d.regimentIds) {
      const r = regiments[rid];
      if (!r || r.status !== 'ACTIVE') continue;
      const typeMult =
        r.type === 'ARMOR'
          ? terrainMeta.armorMod
          : r.type === 'INFANTRY'
          ? terrainMeta.infantryMod
          : 1.0;
      defPower += (r.softAttack + r.hardAttack * 0.5 + r.armor * 0.35) * typeMult * defTerrainMult * dSupplyMult;
    }
  }

  // Exchange casualties & organization damage
  const totalDefDamage = Math.round(atkPower * 0.85);
  const totalAtkDamage = Math.round(defPower * 0.45);

  // Apply damage to attacker regiments
  const atkPerRegHp = Math.max(1, Math.round(totalAtkDamage / Math.max(1, atkRegs.length * 2.2)));
  const atkPerRegOrg = Math.max(4, Math.round(totalAtkDamage / Math.max(1, atkRegs.length * 1.4)));
  for (const r of atkRegs) {
    r.hp = Math.max(0, r.hp - atkPerRegHp);
    r.org = Math.max(0, r.org - atkPerRegOrg);
    if (r.hp <= 0) r.status = 'DESTROYED';
  }
  attacker.fuel = Math.max(0, attacker.fuel - 35);
  attacker.ammo = Math.max(0, attacker.ammo - 50);

  // Apply damage to defending divisions
  let encircledCount = 0;
  let retreatedCount = 0;
  const defActiveRegs = defendingDivs.flatMap((d) =>
    d.regimentIds.map((id) => regiments[id]).filter((r): r is Regiment => Boolean(r && r.status === 'ACTIVE'))
  );

  if (defActiveRegs.length > 0) {
    const defPerRegHp = Math.max(2, Math.round(totalDefDamage / (defActiveRegs.length * 1.9)));
    const defPerRegOrg = Math.max(
      8,
      Math.round((totalDefDamage + atkArtilleryOrgDmg) / (defActiveRegs.length * 1.1))
    );
    for (const r of defActiveRegs) {
      r.hp = Math.max(0, r.hp - defPerRegHp);
      r.org = Math.max(0, r.org - defPerRegOrg);
      if (r.hp <= 0) r.status = 'DESTROYED';
    }
  }

  // Check retreat or encirclement for defending divisions whose org reached 0
  let defendersHolding = false;
  for (const d of defendingDivs) {
    d.fuel = Math.max(0, d.fuel - 25);
    d.ammo = Math.max(0, d.ammo - 40);
    const stats = getDivisionStats(d, regiments);
    if (stats.activeCount === 0) continue;

    if (stats.org <= 5) {
      // Look for an adjacent friendly base to retreat to
      const retreatLine = LAND_LINES.find(
        (l) =>
          !l.depot &&
          ((l.from === targetBase.id && bases[l.to]?.faction === d.faction) ||
            (l.to === targetBase.id && bases[l.from]?.faction === d.faction))
      );
      if (retreatLine) {
        const retreatBaseId = retreatLine.from === targetBase.id ? retreatLine.to : retreatLine.from;
        d.baseId = retreatBaseId;
        d.originBaseId = retreatBaseId;
        d.targetBaseId = null;
        d.activeLineId = null;
        d.route = [];
        d.mission = 'IDLE';
        for (const rid of d.regimentIds) {
          if (regiments[rid]) regiments[rid].baseId = retreatBaseId;
        }
        retreatedCount += 1;
      } else {
        // ENCIRCLED! No friendly retreat path -> division destroyed
        for (const rid of d.regimentIds) {
          if (regiments[rid]) {
            regiments[rid].hp = 0;
            regiments[rid].org = 0;
            regiments[rid].status = 'DESTROYED';
          }
        }
        encircledCount += 1;
      }
    } else {
      defendersHolding = true;
    }
  }

  const attackerStillStanding = getDivisionStats(attacker, regiments).activeCount > 0;
  const captured = !defendersHolding && attackerStillStanding;

  if (captured) {
    targetBase.faction = attacker.faction;
    attacker.baseId = targetBase.id;
    attacker.originBaseId = targetBase.id;
    attacker.targetBaseId = null;
    attacker.activeLineId = null;
    attacker.route = [];
    attacker.mission = 'IDLE';
    for (const rid of attacker.regimentIds) {
      if (regiments[rid]) regiments[rid].baseId = targetBase.id;
    }
  } else {
    // Repulsed back to origin base
    const fallback = attacker.originBaseId ?? attacker.baseId;
    attacker.baseId = fallback;
    attacker.targetBaseId = null;
    attacker.activeLineId = null;
    attacker.route = [];
    attacker.mission = 'IDLE';
    if (fallback) {
      for (const rid of attacker.regimentIds) {
        if (regiments[rid]) regiments[rid].baseId = fallback;
      }
    }
  }

  return {
    captured,
    encircledCount,
    retreatedCount,
    attackerDamage: totalAtkDamage,
    defenderDamage: totalDefDamage,
  };
}

/**
 * Advances all army regiments & divisions by 1 day inside `advanceOneDay`.
 */
export interface PendingLandBattleInfo {
  divisionId: string;
  targetBaseId: string;
  originBaseId: string;
  terrain: LandTerrain;
}

export function stepArmyDaily(params: {
  nextDay: number;
  dateStr: string;
  playerFaction: Faction;
  scenarioId: string;
  warPairs?: string[];
  bases: Record<string, Base>;
  landLineStates: Record<string, LandLineState>;
  regiments: Record<string, Regiment>;
  divisions: Record<string, ArmyDivision>;
  addTelegram: (title: string, body: string, category: TelegramMessage['category']) => void;
  onPlayerLandBattle?: (info: PendingLandBattleInfo) => boolean;
}): void {
  const {
    playerFaction,
    scenarioId,
    warPairs,
    bases,
    landLineStates,
    regiments,
    divisions,
    addTelegram,
    onPlayerLandBattle,
  } = params;

  // 1. Complete regiment construction
  for (const reg of Object.values(regiments)) {
    if (reg.status !== 'BUILDING') continue;
    reg.daysRemaining -= 1;
    if (reg.daysRemaining <= 0) {
      reg.daysRemaining = 0;
      reg.status = 'ACTIVE';
      if (reg.faction === playerFaction) {
        const bName = reg.baseId && bases[reg.baseId] ? getBaseName(bases[reg.baseId]) : '';
        addTelegram(
          i18n.t('army.regimentReadyTitle', { name: reg.name }),
          i18n.t('army.regimentReadyBody', { name: reg.name, base: bName }),
          'CONSTRUCTION'
        );
      }
    }
  }

  // 2. Step each division
  for (const div of Object.values(divisions)) {
    const stats = getDivisionStats(div, regiments);
    if (stats.activeCount === 0) {
      div.mission = 'IDLE';
      continue;
    }

    div.maxFuel = stats.maxFuel;
    div.maxAmmo = stats.maxAmmo;
    div.maxFood = stats.maxFood;
    div.food = div.food ?? stats.maxFood;

    // Resupply rations from friendly base before daily consumption
    if (div.baseId && bases[div.baseId]?.faction === div.faction) {
      const b = bases[div.baseId];
      const baseFood = b.food ?? 0;
      const needFood = Math.min(div.maxFood - div.food, baseFood, 150);
      if (needFood > 0) {
        div.food += needFood;
        b.food = baseFood - needFood;
      }
    }

    // Every active division consumes daily rations regardless of combat
    div.food = Math.max(0, div.food - stats.dailyFood);
    const isStarving = div.food <= 0;
    if (isStarving) {
      for (const rid of div.regimentIds) {
        const r = regiments[rid];
        if (!r || r.status !== 'ACTIVE') continue;
        r.org = Math.max(0, r.org - 8);
        r.hp = Math.max(10, r.hp - 3);
      }
      if (div.faction === playerFaction && params.nextDay % 5 === 0) {
        addTelegram(
          i18n.t('army.starvingTitle', { division: div.name }),
          i18n.t('army.starvingBody', { division: div.name }),
          'LOGISTICS'
        );
      }
    }

    // Stationary at a friendly base: resupply fuel/ammo, recover org (if fed), and check standing orders
    if (div.baseId && div.route.length === 0 && !div.activeLineId) {
      const base = bases[div.baseId];
      if (base && base.faction === div.faction) {
        const needFuel = Math.min(div.maxFuel - div.fuel, base.fuel, 120);
        const needAmmo = Math.min(div.maxAmmo - div.ammo, base.ammo, 120);
        div.fuel += needFuel;
        base.fuel -= needFuel;
        div.ammo += needAmmo;
        base.ammo -= needAmmo;

        // Recover organization & minor HP at friendly base only when fed
        if (!isStarving) {
          for (const rid of div.regimentIds) {
            const r = regiments[rid];
            if (!r || r.status !== 'ACTIVE') continue;
            r.org = Math.min(r.maxOrg, r.org + 6);
            if (r.hp < r.maxHp) r.hp = Math.min(r.maxHp, r.hp + 3);
          }
        }

        // Evaluate Army Standing Order (Truck Logistics Convoy)
        if (div.mission === 'IDLE' && div.standingOrder?.enabled) {
          const order = div.standingOrder;
          const origin = bases[order.originBaseId];
          const dest = bases[order.destinationBaseId];
          if (!origin || !dest || origin.faction !== div.faction || dest.faction !== div.faction) {
            if (order.pauseOnDanger) {
              order.enabled = false;
              if (div.faction === playerFaction) {
                addTelegram(
                  i18n.t('standingOrder.pausedTitle', { unit: div.name }),
                  i18n.t('standingOrder.pausedBody', { unit: div.name }),
                  'LOGISTICS'
                );
              }
            }
          } else if (div.baseId === order.originBaseId && stats.cargoCapacity > 0) {
            if (shouldTriggerStandingOrder(order, origin, dest)) {
              const path = findLandRoute(bases, origin.id, dest.id, div.faction, landLineStates);
              if (path.length >= 2) {
                const firstLine = findConnectingLine(path[0], path[1]);
                if (firstLine) {
                  const railLv = getLineRailLevel(landLineStates, firstLine.id);
                  const cap = Math.round(stats.cargoCapacity * RAIL_META[railLv].capacityMult);
                  const cargo = loadCargoForOrder(origin, dest, order.cargoFilter, order.reserveAtOrigin, cap);
                  if (getTotalCargoAmount(cargo) > 0) {
                    const legDays = getDivisionLegDays(firstLine, railLv, div, regiments);
                    div.cargo = cargo;
                    div.mission = 'SUPPLY';
                    div.standingOrderLeg = 'OUTBOUND';
                    div.originBaseId = origin.id;
                    div.targetBaseId = dest.id;
                    div.baseId = null;
                    div.route = path.slice(1);
                    div.activeLineId = firstLine.id;
                    div.legDaysTotal = legDays;
                    div.legDaysRemaining = legDays;
                  }
                }
              }
            }
          }
        }
      }
      continue;
    }

    // Marching along an active land corridor
    if (div.activeLineId && div.route.length > 0) {
      const line = LAND_LINES.find((l) => l.id === div.activeLineId);
      const nextBaseId = div.route[0];
      const nextBase = bases[nextBaseId];
      if (!line || !nextBase) {
        div.route = [];
        div.activeLineId = null;
        div.mission = 'IDLE';
        continue;
      }

      const fuelMult = TERRAIN_META[line.terrain].fuelMult;
      div.fuel = Math.max(0, div.fuel - Math.round(stats.dailyFuel * fuelMult * 0.5));
      div.legDaysRemaining -= 1;

      if (div.legDaysRemaining <= 0) {
        // Arrived at nextBaseId
        div.route.shift();
        div.activeLineId = null;

        if (isHostile(nextBase.faction, div.faction, scenarioId, warPairs)) {
          const hasDefenders = Object.values(divisions).some(
            (d) =>
              d.baseId === nextBase.id &&
              isHostile(d.faction, div.faction, scenarioId, warPairs) &&
              d.regimentIds.some((id) => regiments[id]?.status === 'ACTIVE')
          );
          if (
            hasDefenders &&
            onPlayerLandBattle &&
            (div.faction === playerFaction || nextBase.faction === playerFaction)
          ) {
            const accepted = onPlayerLandBattle({
              divisionId: div.id,
              targetBaseId: nextBase.id,
              originBaseId: div.originBaseId ?? nextBase.id,
              terrain: line.terrain,
            });
            if (accepted) {
              continue;
            }
          }

          const outcome = resolveDivisionBattle(
            div,
            nextBase,
            line.terrain,
            bases,
            divisions,
            regiments,
            scenarioId,
            warPairs
          );
          if (div.faction === playerFaction || nextBase.faction === playerFaction) {
            const bName = getBaseName(nextBase);
            addTelegram(
              i18n.t(outcome.captured ? 'army.battleCaptureTitle' : 'army.battleRepulseTitle', {
                base: bName,
              }),
              i18n.t(outcome.captured ? 'army.battleCaptureBody' : 'army.battleRepulseBody', {
                division: div.name,
                base: bName,
                encircled: outcome.encircledCount,
              }),
              'BATTLE'
            );
          }
          continue;
        }

        // Friendly arrival
        if (nextBase.faction !== div.faction) {
          // Neutral territory blocks movement -> halt at origin
          div.baseId = div.originBaseId;
          div.route = [];
          div.mission = 'IDLE';
          continue;
        }

        // Intermediate waypoint? Start next leg immediately
        if (div.route.length > 0) {
          const followingId = div.route[0];
          const nextLine = findConnectingLine(nextBaseId, followingId);
          if (nextLine) {
            const railLv = getLineRailLevel(landLineStates, nextLine.id);
            const legDays = getDivisionLegDays(nextLine, railLv, div, regiments);
            div.originBaseId = nextBaseId;
            div.activeLineId = nextLine.id;
            div.legDaysTotal = legDays;
            div.legDaysRemaining = legDays;
            continue;
          }
        }

        // Final destination reached!
        div.baseId = nextBaseId;
        div.originBaseId = nextBaseId;
        div.targetBaseId = null;
        div.route = [];
        for (const rid of div.regimentIds) {
          if (regiments[rid]) regiments[rid].baseId = nextBaseId;
        }

        if (div.mission === 'SUPPLY' && div.standingOrder) {
          const order = div.standingOrder;
          const { totalDelivered, leftover } = unloadCargoAtBase(nextBase, div.cargo);
          div.cargo = getTotalCargoAmount(leftover) > 0 ? leftover : undefined;

          if (totalDelivered > 0 && div.faction === playerFaction) {
            const bName = getBaseName(nextBase);
            addTelegram(
              i18n.t('standingOrder.deliveredTitle', { base: bName }),
              i18n.t('standingOrder.deliveredBody', {
                unit: div.name,
                base: bName,
                amount: totalDelivered,
              }),
              'LOGISTICS'
            );
          }

          if (div.standingOrderLeg === 'OUTBOUND') {
            const origin = bases[order.originBaseId];
            if (origin && origin.faction === div.faction && nextBaseId !== origin.id) {
              const backPath = findLandRoute(bases, nextBaseId, origin.id, div.faction, landLineStates);
              if (backPath.length >= 2) {
                const backLine = findConnectingLine(backPath[0], backPath[1]);
                if (backLine) {
                  const railLv = getLineRailLevel(landLineStates, backLine.id);
                  const legDays = getDivisionLegDays(backLine, railLv, div, regiments);
                  div.standingOrderLeg = 'RETURN';
                  div.targetBaseId = origin.id;
                  div.baseId = null;
                  div.route = backPath.slice(1);
                  div.activeLineId = backLine.id;
                  div.legDaysTotal = legDays;
                  div.legDaysRemaining = legDays;
                  continue;
                }
              }
            }
          }
          div.standingOrderLeg = null;
          div.mission = 'IDLE';
        } else {
          div.mission = 'IDLE';
        }
      }
    }
  }
}
