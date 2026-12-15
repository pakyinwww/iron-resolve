import { formatGameDate } from '../data/scenarios';
import { settleLand } from './landTransport';
import { createShipFromBlueprint, SHIP_BLUEPRINTS } from '../data/ships';
import { TECH_TREE } from '../data/tech';
import i18n from '../i18n';
import {
  getBaseName,
  getBlueprintClassName,
  getFleetName,
  getOperationTitle,
  getShipClassName,
  getShipName,
  getTechDescription,
  getTechName,
} from '../i18n/helpers';
import {
  ALL_FACTIONS,
  Base,
  Faction,
  FACTION_META,
  FactionState,
  Fleet,
  GameState,
  getAlliance,
  isNeutral,
  isHostile,
  Ship,
  TelegramMessage,
} from '../types/game';
import { advanceBattlePhase, applyBattleResult, initiateBattle } from './battle';
import { createCouncilSession } from './council';
import { findSeaRoute, getDistance, getWrappedDeltaX, wrapX } from './pathfinding';

function pushTelegram(
  list: TelegramMessage[],
  day: number,
  dateStr: string,
  title: string,
  body: string,
  category: TelegramMessage['category']
): TelegramMessage[] {
  const msg: TelegramMessage = {
    id: `tg_${day}_${list.length}_${Math.floor(Math.random() * 1000)}`,
    day,
    dateStr,
    title,
    body,
    category,
    read: false,
  };
  return [msg, ...list].slice(0, 60);
}

export function getFleetSpeed(fleet: Fleet, ships: Record<string, Ship>): number {
  const active = fleet.shipIds
    .map((id) => ships[id])
    .filter((s) => s && s.status === 'ACTIVE');
  if (active.length === 0) return 18;
  let minSpeed = 40;
  let anyOutOfFuel = false;
  for (const s of active) {
    if (s.speed < minSpeed) minSpeed = s.speed;
    if (s.fuel <= 0) anyOutOfFuel = true;
  }
  return anyOutOfFuel ? Math.max(8, Math.round(minSpeed * 0.35)) : minSpeed;
}

export function getFleetCargoCapacity(
  fleet: Fleet,
  ships: Record<string, Ship>
): number {
  return fleet.shipIds
    .map((id) => ships[id])
    .filter((s) => s && s.status === 'ACTIVE')
    .reduce((acc, s) => acc + s.cargoCapacity, 0);
}

/**
 * Advances the entire Pacific Theater simulation by 1 day.
 * Automatically pauses (speed = 0) on naval encounter, council meeting, or victory.
 */
export function advanceOneDay(prevState: GameState): GameState {
  if (prevState.activeBattle || prevState.council || prevState.winner) {
    return prevState;
  }

  const nextDay = prevState.dayCount + 1;
  const dateStr = formatGameDate(prevState.startDate, nextDay);

  // Clone mutable layers for all factions
  const factions = {} as Record<Faction, FactionState>;
  for (const fac of ALL_FACTIONS) {
    const src = prevState.factions[fac];
    factions[fac] = {
      ...src,
      resources: { ...src.resources },
      completedTechIds: [...src.completedTechIds],
      activeResearch: src.activeResearch ? { ...src.activeResearch } : null,
      currentOperation: src.currentOperation ? { ...src.currentOperation } : null,
    };
  }

  const bases: Record<string, Base> = {};
  for (const [k, b] of Object.entries(prevState.bases)) {
    bases[k] = { ...b };
  }

  const ships: Record<string, Ship> = {};
  for (const [k, s] of Object.entries(prevState.ships)) {
    ships[k] = { ...s, airWing: { ...s.airWing } };
  }

  const fleets: Record<string, Fleet> = {};
  for (const [k, f] of Object.entries(prevState.fleets)) {
    fleets[k] = { ...f, shipIds: [...f.shipIds], route: [...f.route] };
  }

  let telegrams = [...prevState.telegrams];
  let speed = prevState.speed;

  // 1. Daily Resource Income & Base Local Production
  for (const base of Object.values(bases)) {
    const fState = factions[base.faction];
    const share = fState.navyBudgetShare / 100;
    fState.resources.funds += Math.round(base.dailyOutput.funds * share);
    fState.resources.steel += Math.round(base.dailyOutput.steel * share);
    fState.resources.oil += Math.round(base.dailyOutput.oil * share);
    fState.resources.aluminum += Math.round(base.dailyOutput.aluminum * share);

    // Local fuel/ammo trickle at HQ and Oil Hubs
    if (base.isHQ || base.dailyOutput.oil >= 150) {
      base.fuel = Math.min(base.maxFuel, base.fuel + Math.round(base.dailyOutput.oil * 2.2 + 80));
    }
    if (base.isHQ || base.portLevel >= 4) {
      base.ammo = Math.min(base.maxAmmo, base.ammo + Math.round(base.dailyOutput.steel * 1.4 + 40));
    }

    // Garrison recovery at friendly bases scaled by Army budget share
    if (base.garrison < base.maxGarrison) {
      const armyShare = 100 - (factions[base.faction]?.navyBudgetShare ?? 50);
      const dailyRecruit = Math.max(3, Math.round(2 + (armyShare / 100) * 6));
      base.garrison = Math.min(base.maxGarrison, base.garrison + dailyRecruit);
    }
  }

  // 2. Ship Building & Dockyard Repairs
  for (const ship of Object.values(ships)) {
    if (ship.status === 'BUILDING') {
      ship.daysRemaining -= 1;
      if (ship.daysRemaining <= 0) {
        ship.status = 'ACTIVE';
        ship.daysRemaining = 0;
        const hq = ship.baseId ? bases[ship.baseId] : null;
        if (ship.faction === prevState.playerFaction) {
          const shipName = getShipName(ship);
          telegrams = pushTelegram(
            telegrams,
            nextDay,
            dateStr,
            i18n.t('telegrams.shipBuiltTitle', { ship: shipName }),
            i18n.t('telegrams.shipBuiltBody', {
              className: getShipClassName(ship),
              ship: shipName,
              base: hq ? getBaseName(hq) : i18n.t('telegrams.dockyardFallback'),
            }),
            'CONSTRUCTION'
          );
        }
      }
    } else if (ship.status === 'REPAIRING') {
      const base = ship.baseId ? bases[ship.baseId] : null;
      const healPerDay = (base?.portLevel ?? 2) * 14;
      ship.hp = Math.min(ship.maxHp, ship.hp + healPerDay);
      ship.daysRemaining = Math.max(0, ship.daysRemaining - 1);
      if (ship.hp >= ship.maxHp) {
        ship.status = 'ACTIVE';
        ship.daysRemaining = 0;
        if (ship.faction === prevState.playerFaction) {
          const shipName = getShipName(ship);
          telegrams = pushTelegram(
            telegrams,
            nextDay,
            dateStr,
            i18n.t('telegrams.shipRepairedTitle', { ship: shipName }),
            i18n.t('telegrams.shipRepairedBody', {
              ship: shipName,
              base: base ? getBaseName(base) : i18n.t('telegrams.dockyardFallback'),
            }),
            'CONSTRUCTION'
          );
        }
      }
    }
  }

  // 3. Tech Research Progress
  for (const fac of ALL_FACTIONS) {
    const fState = factions[fac];
    if (fState.activeResearch) {
      fState.activeResearch.progressDays += 1;
      const node = TECH_TREE.find((t) => t.id === fState.activeResearch?.techId);
      if (node && fState.activeResearch.progressDays >= node.researchDays) {
        fState.completedTechIds.push(node.id);
        fState.activeResearch = null;
        if (fac === prevState.playerFaction) {
          telegrams = pushTelegram(
            telegrams,
            nextDay,
            dateStr,
            i18n.t('telegrams.techCompleteTitle', { tech: getTechName(node) }),
            getTechDescription(node),
            'CONSTRUCTION'
          );
        }
      }
    }
  }

  // 4. Fleet Movement, Fuel Consumption, Docked Refuel/Rearm, Supply Convoys
  let pendingBattle: {
    attackerFleetId: string;
    defenderFleetId: string | null;
    baseId: string | null;
  } | null = null;

  for (const fleet of Object.values(fleets)) {
    // Skip empty fleets
    if (fleet.shipIds.length === 0) continue;

    if (fleet.baseId && fleet.route.length === 0) {
      // Docked at friendly or allied base: refuel, rearm, replenish air wing
      const base = bases[fleet.baseId];
      if (base && getAlliance(base.faction) === getAlliance(fleet.faction)) {
        for (const sid of fleet.shipIds) {
          const sh = ships[sid];
          if (!sh || sh.status !== 'ACTIVE') continue;
          const fuelNeed = sh.maxFuel - sh.fuel;
          if (fuelNeed > 0 && base.fuel > 0) {
            const transfer = Math.min(fuelNeed, 80, base.fuel);
            sh.fuel += transfer;
            base.fuel -= transfer;
          }
          const ammoNeed = sh.maxAmmo - sh.ammo;
          if (ammoNeed > 0 && base.ammo > 0) {
            const transfer = Math.min(ammoNeed, 60, base.ammo);
            sh.ammo += transfer;
            base.ammo -= transfer;
          }
          // Replenish aircraft using national aluminum
          const currentPlanes =
            sh.airWing.fighters + sh.airWing.diveBombers + sh.airWing.torpedoBombers;
          if (currentPlanes < sh.airWing.maxCapacity && factions[fleet.faction].resources.aluminum >= 20) {
            const add = Math.min(4, sh.airWing.maxCapacity - currentPlanes);
            sh.airWing.fighters += Math.ceil(add * 0.4);
            sh.airWing.diveBombers += Math.floor(add * 0.3);
            sh.airWing.torpedoBombers += Math.max(
              0,
              add - Math.ceil(add * 0.4) - Math.floor(add * 0.3)
            );
            factions[fleet.faction].resources.aluminum -= add * 5;
          }
        }
      }
      continue;
    }

    // Open-ocean free navigation to (targetX, targetY)
    if (fleet.targetX != null && fleet.targetY != null) {
      fleet.baseId = null;
      const speedKnots = getFleetSpeed(fleet, ships);
      const stepPx = Math.max(16, speedKnots * 1.45);
      const dist = getDistance(fleet.x, fleet.y, fleet.targetX, fleet.targetY);

      for (const sid of fleet.shipIds) {
        const sh = ships[sid];
        if (!sh || sh.status !== 'ACTIVE') continue;
        const burn = sh.shipClass === 'BB' || sh.shipClass === 'CV' ? 18 : 10;
        sh.fuel = Math.max(0, sh.fuel - burn);
      }

      if (dist <= stepPx) {
        fleet.x = fleet.targetX;
        fleet.y = fleet.targetY;
        fleet.targetX = null;
        fleet.targetY = null;
        fleet.mission = 'PATROL';
        if (fleet.faction === prevState.playerFaction) {
          const fleetName = getFleetName(fleet);
          telegrams = pushTelegram(
            telegrams,
            nextDay,
            dateStr,
            i18n.t('telegrams.seaArrivedTitle', { fleet: fleetName }),
            i18n.t('telegrams.seaArrivedBody', { fleet: fleetName }),
            'LOGISTICS'
          );
        }
      } else {
        const dx = getWrappedDeltaX(fleet.x, fleet.targetX);
        const dy = fleet.targetY - fleet.y;
        const ratio = stepPx / dist;
        fleet.x = wrapX(fleet.x + dx * ratio);
        fleet.y += dy * ratio;
      }
      continue;
    }

    // Patrolling in open ocean: light fuel burn
    if (!fleet.baseId && fleet.route.length === 0 && fleet.mission === 'PATROL') {
      for (const sid of fleet.shipIds) {
        const sh = ships[sid];
        if (!sh || sh.status !== 'ACTIVE') continue;
        const burn = sh.shipClass === 'BB' || sh.shipClass === 'CV' ? 6 : 4;
        sh.fuel = Math.max(0, sh.fuel - burn);
      }
      continue;
    }

    // Moving along base-to-base route
    if (fleet.route.length > 0) {
      fleet.baseId = null;
      const nextTargetId = fleet.route[0];
      const nextBase = bases[nextTargetId];
      if (!nextBase) {
        fleet.route = [];
        fleet.mission = 'IDLE';
        continue;
      }

      const speedKnots = getFleetSpeed(fleet, ships);
      const stepPx = Math.max(16, speedKnots * 1.45);
      const dist = getDistance(fleet.x, fleet.y, nextBase.x, nextBase.y);

      // Daily fuel consumption at sea
      for (const sid of fleet.shipIds) {
        const sh = ships[sid];
        if (!sh || sh.status !== 'ACTIVE') continue;
        const burn = sh.shipClass === 'BB' || sh.shipClass === 'CV' ? 18 : 10;
        sh.fuel = Math.max(0, sh.fuel - burn);
      }

      if (dist <= stepPx) {
        // Arrived at next waypoint
        fleet.x = nextBase.x;
        fleet.y = nextBase.y;
        fleet.route.shift();

        // A port may have changed hands while the fleet was underway.
        if (isNeutral(nextBase.faction, fleet.faction, prevState.scenarioId)) {
          fleet.route = [];
          fleet.targetBaseId = null;
          fleet.mission = 'PATROL';
          fleet.autoSupplyLoop = null;
          continue;
        }

        // Check if enemy base
        if (isHostile(nextBase.faction, fleet.faction, prevState.scenarioId)) {
          // Find defending fleet docked at this base if any
          const defFleet = Object.values(fleets).find(
            (f) => isHostile(f.faction, fleet.faction, prevState.scenarioId) && f.baseId === nextBase.id && f.shipIds.length > 0
          );
          if (!pendingBattle) {
            pendingBattle = {
              attackerFleetId: fleet.id,
              defenderFleetId: defFleet ? defFleet.id : null,
              baseId: nextBase.id,
            };
          }
          fleet.route = [];
          continue;
        }

        // Arrived at friendly base
        if (fleet.route.length === 0) {
          fleet.baseId = nextBase.id;
          fleet.originBaseId = nextBase.id;
          fleet.targetBaseId = null;

          // Unload supply cargo if on SUPPLY mission
          if (fleet.mission === 'SUPPLY' && (fleet.cargoFuel > 0 || fleet.cargoAmmo > 0)) {
            const addedFuel = Math.min(nextBase.maxFuel - nextBase.fuel, fleet.cargoFuel);
            const addedAmmo = Math.min(nextBase.maxAmmo - nextBase.ammo, fleet.cargoAmmo);
            nextBase.fuel += addedFuel;
            nextBase.ammo += addedAmmo;
            fleet.cargoFuel = 0;
            fleet.cargoAmmo = 0;

            if (fleet.faction === prevState.playerFaction) {
              const baseName = getBaseName(nextBase);
              telegrams = pushTelegram(
                telegrams,
                nextDay,
                dateStr,
                i18n.t('telegrams.supplyArrivedTitle', { base: baseName }),
                i18n.t('telegrams.supplyArrivedBody', {
                  fleet: getFleetName(fleet),
                  base: baseName,
                  fuel: addedFuel,
                  ammo: addedAmmo,
                }),
                'LOGISTICS'
              );
            }

            // Handle auto-supply loop
            if (fleet.autoSupplyLoop) {
              const { fromBaseId, toBaseId } = fleet.autoSupplyLoop;
              const returnTarget = nextBase.id === toBaseId ? fromBaseId : toBaseId;
              if (bases[returnTarget]?.faction === fleet.faction) {
                if (nextBase.id === fromBaseId) {
                  // Reload cargo at source base
                  const cap = getFleetCargoCapacity(fleet, ships);
                  const takeFuel = Math.min(Math.round(cap * 0.65), Math.max(0, nextBase.fuel - 2000));
                  const takeAmmo = Math.min(Math.round(cap * 0.35), Math.max(0, nextBase.ammo - 1500));
                  nextBase.fuel -= takeFuel;
                  nextBase.ammo -= takeAmmo;
                  fleet.cargoFuel = takeFuel;
                  fleet.cargoAmmo = takeAmmo;
                }
                fleet.route = findSeaRoute(bases, nextBase.id, returnTarget, fleet.faction, prevState.scenarioId);
                fleet.targetBaseId = returnTarget;
                fleet.baseId = null;
                continue;
              }
            }
          }

          fleet.mission = 'IDLE';
        }
      } else {
        // Move along wrapped vector across the globe
        const dx = getWrappedDeltaX(fleet.x, nextBase.x);
        const dy = nextBase.y - fleet.y;
        const ratio = stepPx / dist;
        fleet.x = wrapX(fleet.x + dx * ratio);
        fleet.y += dy * ratio;
      }
    }
  }

  // 5. Open-Sea Encounter Detection (Axis vs Allies)
  if (!pendingBattle) {
    const axisAtSea = Object.values(fleets).filter(
      (f) => getAlliance(f.faction) === 'AXIS' && !f.baseId && f.shipIds.length > 0
    );
    const alliesAtSea = Object.values(fleets).filter(
      (f) => getAlliance(f.faction) === 'ALLIES' && !f.baseId && f.shipIds.length > 0
    );
    outer: for (const af of axisAtSea) {
      for (const lf of alliesAtSea) {
        if (!isHostile(af.faction, lf.faction, prevState.scenarioId)) continue;
        const interceptRadius =
          af.mission === 'PATROL' || lf.mission === 'PATROL' ? 68 : 42;
        if (getDistance(af.x, af.y, lf.x, lf.y) < interceptRadius) {
          const playerIsAxis =
            prevState.playerFaction === 'IJN' || prevState.playerFaction === 'KMS';
          pendingBattle = {
            attackerFleetId: playerIsAxis ? af.id : lf.id,
            defenderFleetId: playerIsAxis ? lf.id : af.id,
            baseId: null,
          };
          break outer;
        }
      }
    }
  }

  // 6. Strategic Operation Completion / Deadline Check
  for (const fac of ALL_FACTIONS) {
    const op = factions[fac].currentOperation;
    if (op && op.status === 'ACTIVE') {
      const target = bases[op.targetBaseId];
      if (target && getAlliance(target.faction) === getAlliance(fac)) {
        op.status = 'COMPLETED';
        factions[fac].resources.funds += op.rewardFunds;
        factions[fac].politicalCapital = Math.min(
          100,
          factions[fac].politicalCapital + op.rewardPoliticalCapital
        );
        if (fac === prevState.playerFaction) {
          telegrams = pushTelegram(
            telegrams,
            nextDay,
            dateStr,
            i18n.t('telegrams.opCompletedTitle', { title: getOperationTitle(op, bases) }),
            i18n.t('telegrams.opCompletedBody', {
              funds: op.rewardFunds,
              politics: op.rewardPoliticalCapital,
            }),
            'COUNCIL'
          );
        }
      } else if (nextDay >= op.deadlineDay) {
        op.status = 'FAILED';
        factions[fac].politicalCapital = Math.max(0, factions[fac].politicalCapital - 15);
        if (fac === prevState.playerFaction) {
          telegrams = pushTelegram(
            telegrams,
            nextDay,
            dateStr,
            i18n.t('telegrams.opFailedTitle', { title: getOperationTitle(op, bases) }),
            i18n.t('telegrams.opFailedBody'),
            'COUNCIL'
          );
        }
      }
    }
  }

  // 7. Recompute Victory Points
  for (const fac of ALL_FACTIONS) {
    factions[fac].victoryPoints = Object.values(bases)
      .filter((b) => b.faction === fac)
      .reduce((acc, b) => acc + b.strategicValue, 0);
  }

  // Build intermediate state
  let nextState: GameState = {
    ...prevState,
    dayCount: nextDay,
    speed,
    factions,
    bases,
    ships,
    fleets,
    telegrams,
  };

  nextState.landShipments = settleLand(nextState, (job, cut) => {
    const base = getBaseName(bases[job.to]);
    nextState.telegrams = pushTelegram(nextState.telegrams, nextDay, dateStr,
      i18n.t(cut ? 'rail.cut' : 'rail.arrived', { base }),
      i18n.t(cut ? 'rail.interrupted' : 'rail.cargo', { fuel: job.fuel, ammo: job.ammo }),
      'LOGISTICS');
  });

  // 8. Run Strategic AI every 6 days for all non-player factions
  if (nextDay % 6 === 0) {
    for (const fac of ALL_FACTIONS) {
      if (fac !== prevState.playerFaction) {
        nextState = runStrategicAIForFaction(nextState, fac);
      }
    }
  }

  // 9. Trigger Battle if detected
  if (pendingBattle) {
    const atkFl = nextState.fleets[pendingBattle.attackerFleetId];
    const defFl = pendingBattle.defenderFleetId
      ? nextState.fleets[pendingBattle.defenderFleetId]
      : null;
    const baseObj = pendingBattle.baseId ? nextState.bases[pendingBattle.baseId] : null;
    const involvesPlayer =
      atkFl?.faction === prevState.playerFaction ||
      defFl?.faction === prevState.playerFaction ||
      baseObj?.faction === prevState.playerFaction;

    const battle = initiateBattle(
      nextState,
      pendingBattle.attackerFleetId,
      pendingBattle.defenderFleetId,
      pendingBattle.baseId
    );

    if (involvesPlayer) {
      nextState = {
        ...nextState,
        speed: 0,
        activeBattle: battle,
      };
      return nextState;
    } else {
      // Auto-resolve distant AI vs AI battle in the background and log a global news telegram
      let autoState: GameState = { ...nextState, activeBattle: battle };
      let guard = 0;
      while (autoState.activeBattle && autoState.activeBattle.phase !== 'RESULT' && guard < 10) {
        const phase = autoState.activeBattle.phase;
        autoState = {
          ...autoState,
          activeBattle: advanceBattlePhase(
            autoState,
            phase === 'AIR' ? 'ALL_OUT' : undefined,
            phase === 'LAND' ? 'SHORE_BARRAGE' : undefined
          ),
        };
        guard += 1;
      }
      const finalB = autoState.activeBattle!;
      nextState = applyBattleResult(autoState);
      nextState = {
        ...nextState,
        telegrams: pushTelegram(
          nextState.telegrams,
          nextDay,
          dateStr,
          i18n.t('telegrams.worldBattleTitle', { location: finalB.locationName }),
          finalB.baseCaptured
            ? i18n.t('telegrams.worldBattleCaptured', {
                atk: finalB.attackerFaction,
                def: finalB.defenderFaction,
                location: finalB.locationName,
              })
            : i18n.t('telegrams.worldBattleDraw', {
                atk: finalB.attackerFaction,
                def: finalB.defenderFaction,
              }),
          'BATTLE'
        ),
      };
    }
  }

  // 10. Quarterly Council Meeting (Day 91, 181, 271...)
  if (nextDay > 1 && (nextDay - 1) % 90 === 0) {
    nextState = {
      ...nextState,
      speed: 0,
      council: createCouncilSession(nextState),
    };
  }

  return nextState;
}

/**
 * Proactive Strategic AI for each non-player global naval power.
 */
function runStrategicAIForFaction(state: GameState, aiFaction: Faction): GameState {
  const fState = state.factions[aiFaction];
  const bases = state.bases;
  const fleets = { ...state.fleets };
  const ships = { ...state.ships };
  const factions = { ...state.factions };

  // A. Start research if idle and affordable
  if (!fState.activeResearch) {
    const availableTech = TECH_TREE.find(
      (t) =>
        !fState.completedTechIds.includes(t.id) &&
        (!t.prereqId || fState.completedTechIds.includes(t.prereqId)) &&
        fState.resources.funds >= t.costFunds
    );
    if (availableTech) {
      factions[aiFaction] = {
        ...fState,
        resources: {
          ...fState.resources,
          funds: fState.resources.funds - availableTech.costFunds,
        },
        activeResearch: { techId: availableTech.id, progressDays: 0 },
      };
    }
  }

  // B. Build a cruiser if wealthy and fewer than 22 ships
  const aiShips = Object.values(ships).filter(
    (s) => s.faction === aiFaction && s.status !== 'SUNK'
  );
  if (aiShips.length < 22 && fState.resources.funds > 3500 && fState.resources.steel > 2500) {
    const cruiserMap: Record<Faction, string> = {
      IJN: 'ijn_takao',
      KMS: 'kms_hipper',
      USN: 'usn_baltimore',
      RN: 'rn_county',
      USSR: 'ussr_kirov',
    };
    const bp = SHIP_BLUEPRINTS.find((b) => b.id === cruiserMap[aiFaction]);
    if (bp) {
      const hqId = FACTION_META[aiFaction].hqBaseId;
      const newShip = createShipFromBlueprint(
        bp.id,
        i18n.t('telegrams.aiShipName', {
          className: getBlueprintClassName(bp),
          day: state.dayCount,
        }),
        {
          baseId: hqId,
          status: 'BUILDING',
          daysRemaining: bp.buildDays,
        }
      );
      ships[newShip.id] = newShip;
      factions[aiFaction] = {
        ...factions[aiFaction],
        resources: {
          funds: factions[aiFaction].resources.funds - bp.buildCost.funds,
          steel: factions[aiFaction].resources.steel - bp.buildCost.steel,
          oil: factions[aiFaction].resources.oil - bp.buildCost.oil,
          aluminum: factions[aiFaction].resources.aluminum - bp.buildCost.aluminum,
        },
      };
    }
  }

  // C. Dispatch an idle combat fleet toward closest hostile base occasionally
  const idleCombatFleets = Object.values(fleets).filter(
    (f) =>
      f.faction === aiFaction &&
      f.mission === 'IDLE' &&
      f.baseId !== null &&
      f.shipIds.length >= 3 &&
      !f.shipIds.every((id) => ships[id]?.shipClass === 'AO')
  );

  if (idleCombatFleets.length > 0 && state.dayCount % 18 === 0) {
    const striker = idleCombatFleets[0];
    const originId = striker.baseId!;
    const enemyBases = Object.values(bases).filter((b) => isHostile(b.faction, aiFaction, state.scenarioId));
    enemyBases.sort(
      (a, b) =>
        getDistance(bases[originId].x, bases[originId].y, a.x, a.y) -
        getDistance(bases[originId].x, bases[originId].y, b.x, b.y)
    );
    const target = enemyBases[0];
    if (target) {
      const route = findSeaRoute(bases, originId, target.id, aiFaction, state.scenarioId);
      fleets[striker.id] = {
        ...striker,
        mission: 'INVADE',
        baseId: null,
        originBaseId: originId,
        targetBaseId: target.id,
        targetX: null,
        targetY: null,
        route,
      };
    }
  }

  return {
    ...state,
    factions,
    ships,
    fleets,
  };
}
