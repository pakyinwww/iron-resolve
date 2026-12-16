import {
  AIRCRAFT_PRODUCTION_BATCH,
  getAircraftRequiredIndustryLevel,
  getAircraftStockTotal,
  getAircraftUnitCost,
  getBaseMaxAircraft,
  getUnlockedAircraftModels,
  hydrateBaseAircraftStock,
  hydrateShipAirWingStock,
  refillCarrierFromBaseHangar,
  syncBaseAircraftCounts,
} from '../data/aircraft';
import { formatGameDate } from '../data/scenarios';
import {
  controlsLine,
  createInitialLandLineStates,
  findLandRoute,
  getLineRailLevel,
  LAND_LINES,
  settleLand,
} from './landTransport';
import { createShipFromBlueprint, SHIP_BLUEPRINTS } from '../data/ships';
import { createRegiment, REGIMENT_SPECS } from '../data/regiments';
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
  ArmyDivision,
  Base,
  Faction,
  FACTION_META,
  FactionState,
  Fleet,
  GameState,
  getAlliance,
  isNeutral,
  isHostile,
  Regiment,
  Ship,
  TelegramMessage,
} from '../types/game';
import {
  findConnectingLine,
  getDivisionLegDays,
  getDivisionStats,
  MAX_REGIMENTS_PER_DIVISION,
  PendingLandBattleInfo,
  stepArmyDaily,
} from './army';
import {
  advanceBattlePhase,
  applyBattleResult,
  getFactionTechBonuses,
  initiateBattle,
  initiateOverlandBattle,
} from './battle';
import { processHistoricalDiplomacy } from './diplomacy';
import {
  getBaseDailyFoodOutput,
  getBaseEffectiveDailyOutput,
  getRequiredPortLevel,
  hydrateBaseEconomy,
  syncFactionResourceTotals,
} from './economy';
import {
  getTotalCargoAmount,
  loadCargoForOrder,
  shouldTriggerStandingOrder,
  unloadCargoAtBase,
} from './standingOrders';
import { findSeaRoute, getDistance, getWrappedDeltaX, wrapX } from './pathfinding';
import { stepAirBridgesDaily } from './airTransport';
import { createWorldNewsItem, generatePeriodicRumor, pushRumor } from './rumors';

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

export const DIVISION_CARGO_FOOTPRINT = 2500;

export function getFleetCargoCapacity(
  fleet: Fleet,
  ships: Record<string, Ship>
): number {
  const raw = fleet.shipIds
    .map((id) => ships[id])
    .filter((s) => s && s.status === 'ACTIVE')
    .reduce((acc, s) => acc + s.cargoCapacity, 0);
  const troopLoad = (fleet.embarkedDivisionIds?.length ?? 0) * DIVISION_CARGO_FOOTPRINT;
  return Math.max(0, raw - troopLoad);
}

/**
 * Each active Transport Ship (AO) can carry either cargo or 1 embarked Army Division.
 */
export function getFleetLstCapacity(
  fleet: Fleet,
  ships: Record<string, Ship>
): number {
  return fleet.shipIds
    .map((id) => ships[id])
    .filter((s) => s && s.status === 'ACTIVE' && s.shipClass === 'AO').length;
}

/**
 * Advances the entire Pacific Theater simulation by 1 day.
 * Automatically pauses (speed = 0) on naval encounter, council meeting, or victory.
 */
export function advanceOneDay(prevState: GameState): GameState {
  if (prevState.activeBattle || prevState.winner) {
    return prevState;
  }

  const nextDay = prevState.dayCount + 1;
  const dateStr = formatGameDate(prevState.startDate, nextDay);

  const diplomacyTick = processHistoricalDiplomacy(prevState, nextDay, dateStr);
  const warPairs = diplomacyTick.warPairs;
  const triggeredDiplomacyEvents = diplomacyTick.triggeredDiplomacyEvents;

  // Clone mutable layers for all factions
  const factions = {} as Record<Faction, FactionState>;
  for (const fac of ALL_FACTIONS) {
    const src = prevState.factions[fac];
    factions[fac] = {
      ...src,
      resources: { ...src.resources },
      completedTechIds: [...src.completedTechIds],
      activeResearch: src.activeResearch ? { ...src.activeResearch } : null,
      customShipBlueprints: src.customShipBlueprints ? [...src.customShipBlueprints] : [],
      customAircraftModels: src.customAircraftModels ? [...src.customAircraftModels] : [],
      activeCustomAircraftIds: src.activeCustomAircraftIds ? { ...src.activeCustomAircraftIds } : {},
      customTankBlueprints: src.customTankBlueprints ? [...src.customTankBlueprints] : [],
      currentOperation: src.currentOperation ? { ...src.currentOperation } : null,
    };
  }

  const bases: Record<string, Base> = {};
  for (const [k, b] of Object.entries(prevState.bases)) {
    const hydrated = b.stockpile && b.maxStockpile ? b : hydrateBaseEconomy(b);
    bases[k] = {
      ...hydrated,
      stockpile: { ...hydrated.stockpile! },
      maxStockpile: { ...hydrated.maxStockpile! },
      ...(hydrated.aircraftStock ? { aircraftStock: { ...hydrated.aircraftStock } } : {}),
    };
  }

  const ships: Record<string, Ship> = {};
  for (const [k, s] of Object.entries(prevState.ships)) {
    ships[k] = {
      ...s,
      airWing: {
        ...s.airWing,
        ...(s.airWing.stock ? { stock: { ...s.airWing.stock } } : {}),
      },
    };
  }

  const fleets: Record<string, Fleet> = {};
  for (const [k, f] of Object.entries(prevState.fleets)) {
    fleets[k] = {
      ...f,
      shipIds: [...f.shipIds],
      route: [...f.route],
      embarkedDivisionIds: f.embarkedDivisionIds ? [...f.embarkedDivisionIds] : [],
      cargo: f.cargo ? { ...f.cargo } : undefined,
      cargoAircraft: f.cargoAircraft ? { ...f.cargoAircraft } : undefined,
      standingOrder: f.standingOrder
        ? {
            ...f.standingOrder,
            cargoFilter: [...f.standingOrder.cargoFilter],
            returnCargoFilter: f.standingOrder.returnCargoFilter
              ? [...f.standingOrder.returnCargoFilter]
              : undefined,
          }
        : f.standingOrder,
    };
  }

  let telegrams = [...diplomacyTick.telegrams, ...prevState.telegrams].slice(0, 60);
  let rumors = [...(prevState.rumors ?? [])];
  for (const dTg of diplomacyTick.telegrams) {
    rumors = pushRumor(
      rumors,
      createWorldNewsItem(nextDay, dateStr, dTg.title, dTg.body, 'WORLD')
    );
  }
  let speed = prevState.speed;

  const regiments: Record<string, Regiment> = {};
  for (const [k, r] of Object.entries(prevState.regiments ?? {})) {
    regiments[k] = { ...r };
  }
  const divisions: Record<string, ArmyDivision> = {};
  for (const [k, d] of Object.entries(prevState.divisions ?? {})) {
    divisions[k] = {
      ...d,
      regimentIds: [...d.regimentIds],
      route: [...d.route],
      cargo: d.cargo ? { ...d.cargo } : undefined,
      standingOrder: d.standingOrder
        ? {
            ...d.standingOrder,
            cargoFilter: [...d.standingOrder.cargoFilter],
            returnCargoFilter: d.standingOrder.returnCargoFilter
              ? [...d.standingOrder.returnCargoFilter]
              : undefined,
          }
        : d.standingOrder,
    };
  }

  const landLineStates = {
    ...createInitialLandLineStates(),
    ...(prevState.landLineStates ?? {}),
  };
  for (const [k, ls] of Object.entries(landLineStates)) {
    landLineStates[k] = { ...ls };
  }

  // Advance active railway construction projects
  for (const line of LAND_LINES) {
    const ls = landLineStates[line.id];
    if (!ls || !ls.upgradingDaysLeft || ls.upgradingDaysLeft <= 0) continue;
    if (!controlsLine(line, bases, prevState.playerFaction)) {
      ls.upgradingDaysLeft = 0;
      continue;
    }
    ls.upgradingDaysLeft -= 1;
    if (ls.upgradingDaysLeft <= 0) {
      ls.upgradingDaysLeft = 0;
      if (ls.railLevel < 2) {
        ls.railLevel = (ls.railLevel + 1) as 0 | 1 | 2;
        const fromName = bases[line.from] ? getBaseName(bases[line.from]) : line.from;
        const toName = bases[line.to] ? getBaseName(bases[line.to]) : line.to;
        telegrams = pushTelegram(
          telegrams,
          nextDay,
          dateStr,
          i18n.t('rail.upgradeDoneTitle', { from: fromName, to: toName }),
          i18n.t('rail.upgradeDoneBody', { from: fromName, to: toName, level: ls.railLevel }),
          'CONSTRUCTION'
        );
      }
    }
  }

  // 1. Daily Resource Income & Base Local Production
  const factionTechMap = {} as Record<Faction, ReturnType<typeof getFactionTechBonuses>>;
  for (const fac of ALL_FACTIONS) {
    factionTechMap[fac] = getFactionTechBonuses(factions[fac].completedTechIds);
  }

  for (const base of Object.values(bases)) {
    const fState = factions[base.faction];
    const econMult = 1 + (factionTechMap[base.faction]?.economyOutput ?? 0) / 100;
    const eff = getBaseEffectiveDailyOutput(base);

    // National funds accrue to central government treasury
    fState.resources.funds += Math.round(eff.funds * econMult);

    // Physical resources (steel, oil, aluminum) stay in each base's local warehouse
    const stock = base.stockpile!;
    const cap = base.maxStockpile!;
    stock.steel = Math.min(cap.steel, stock.steel + Math.round(eff.steel * econMult));
    stock.oil = Math.min(cap.oil, stock.oil + Math.round(eff.oil * econMult));
    stock.aluminum = Math.min(cap.aluminum, stock.aluminum + Math.round(eff.aluminum * econMult));

    // Local fuel/ammo trickle at HQ, Oil Hubs, and industrial factories
    if (base.isHQ || eff.oil >= 120) {
      base.fuel = Math.min(base.maxFuel, base.fuel + Math.round(eff.oil * 2.2 + 80));
    }
    if (base.isHQ || base.portLevel >= 4 || (base.factoryLevel ?? 0) >= 2) {
      base.ammo = Math.min(
        base.maxAmmo,
        base.ammo + Math.round(eff.steel * 1.4 + 40 + (base.factoryLevel ?? 0) * 20)
      );
    }

    // Daily local food/ration production
    const maxFood = base.maxFood ?? 4000;
    base.food = Math.min(maxFood, (base.food ?? 0) + getBaseDailyFoodOutput(base));
  }

  // 2. Ship Building & Dockyard Repairs
  for (const ship of Object.values(ships)) {
    if (ship.status === 'BUILDING') {
      ship.daysRemaining -= 1;
      if (ship.daysRemaining <= 0) {
        ship.status = 'ACTIVE';
        ship.daysRemaining = 0;
        const hq = ship.baseId ? bases[ship.baseId] : null;
        let carrierShortage = false;
        if (ship.airWing.maxCapacity > 0 && hq && hq.faction === ship.faction) {
          const facState = factions[ship.faction];
          const hydratedBase = hydrateBaseAircraftStock(
            hq,
            facState.completedTechIds,
            facState.customAircraftModels,
            facState.activeCustomAircraftIds
          );
          const hydratedShip = ship.airWing.stock
            ? ship
            : { ...ship, airWing: { ...ship.airWing, stock: {} } };
          const res = refillCarrierFromBaseHangar(
            hydratedShip,
            hydratedBase,
            facState.customAircraftModels
          );
          ships[ship.id] = res.ship;
          bases[hq.id] = res.base;
          const loaded = getAircraftStockTotal(res.ship.airWing.stock);
          if (loaded < res.ship.airWing.maxCapacity) {
            carrierShortage = true;
          }
        }
        if (ship.faction === prevState.playerFaction) {
          const finalShip = ships[ship.id];
          const shipName = getShipName(finalShip);
          const baseName = hq ? getBaseName(hq) : i18n.t('telegrams.dockyardFallback');
          const loaded = getAircraftStockTotal(finalShip.airWing.stock);
          const shortageNote = carrierShortage
            ? ` ${i18n.t('telegrams.carrierAirShortageNote', {
                loaded,
                cap: finalShip.airWing.maxCapacity,
              })}`
            : '';
          telegrams = pushTelegram(
            telegrams,
            nextDay,
            dateStr,
            i18n.t('telegrams.shipBuiltTitle', { ship: shipName }),
            `${i18n.t('telegrams.shipBuiltBody', {
              className: getShipClassName(finalShip),
              ship: shipName,
              base: baseName,
            })}${shortageNote}`,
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
          // Daily fleet crew food rations consumed from docked port
          const shipFood = sh.shipClass === 'BB' || sh.shipClass === 'CV' ? 4 : 2;
          base.food = Math.max(0, (base.food ?? 0) - shipFood);

          // Note: Carrier combat aircraft are replenished from the docked base hangar
          // (manual/auto-refill button for player, automatic in AI turn for AI factions).
          // Replenish reconnaissance seaplanes using national aluminum (independent simplified pool).
          const maxSeaplanes = sh.airWing.maxSeaplanes ?? 0;
          const curSeaplanes = sh.airWing.seaplanes ?? 0;
          if (maxSeaplanes > 0 && curSeaplanes < maxSeaplanes && factions[fleet.faction].resources.aluminum >= 10) {
            const addSp = Math.min(2, maxSeaplanes - curSeaplanes);
            sh.airWing.seaplanes = curSeaplanes + addSp;
            factions[fleet.faction].resources.aluminum -= addSp * 4;
          }
        }
        // Refuel/rearm done; evaluate standing order if docked & IDLE
        if (fleet.mission === 'IDLE' && fleet.standingOrder?.enabled && fleet.baseId) {
          const order = fleet.standingOrder;
          const origin = bases[order.originBaseId];
          const dest = bases[order.destinationBaseId];
          if (!origin || !dest || origin.faction !== fleet.faction || dest.faction !== fleet.faction) {
            if (order.pauseOnDanger) {
              order.enabled = false;
              if (fleet.faction === prevState.playerFaction) {
                telegrams = pushTelegram(
                  telegrams,
                  nextDay,
                  dateStr,
                  i18n.t('standingOrder.pausedTitle', { unit: getFleetName(fleet) }),
                  i18n.t('standingOrder.pausedBody', { unit: getFleetName(fleet) }),
                  'LOGISTICS'
                );
              }
            }
          } else if (fleet.baseId === order.originBaseId) {
            const cap = getFleetCargoCapacity(fleet, ships);
            if (cap > 0 && shouldTriggerStandingOrder(order, origin, dest)) {
              const cargo = loadCargoForOrder(origin, dest, order.cargoFilter, order.reserveAtOrigin, cap);
              if (getTotalCargoAmount(cargo) > 0) {
                const route = findSeaRoute(bases, origin.id, dest.id, fleet.faction, prevState.scenarioId, warPairs);
                if (route.length > 0) {
                  fleet.cargo = cargo;
                  fleet.mission = 'SUPPLY';
                  fleet.standingOrderLeg = 'OUTBOUND';
                  fleet.baseId = null;
                  fleet.originBaseId = origin.id;
                  fleet.targetBaseId = dest.id;
                  fleet.route = route;
                } else {
                  unloadCargoAtBase(origin, cargo);
                }
              }
            }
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
        if (isNeutral(nextBase.faction, fleet.faction, prevState.scenarioId, warPairs)) {
          fleet.route = [];
          fleet.targetBaseId = null;
          fleet.mission = 'PATROL';
          fleet.autoSupplyLoop = null;
          continue;
        }

        // Check if enemy base
        if (isHostile(nextBase.faction, fleet.faction, prevState.scenarioId, warPairs)) {
          // Find defending fleet docked at this base if any
          const defFleet = Object.values(fleets).find(
            (f) => isHostile(f.faction, fleet.faction, prevState.scenarioId, warPairs) && f.baseId === nextBase.id && f.shipIds.length > 0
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

          // Unload standing-order cargo if on SUPPLY mission with standingOrder
          if (fleet.mission === 'SUPPLY' && fleet.standingOrder) {
            const order = fleet.standingOrder;
            const { totalDelivered, leftover } = unloadCargoAtBase(nextBase, fleet.cargo);
            fleet.cargo = getTotalCargoAmount(leftover) > 0 ? leftover : undefined;

            if (totalDelivered > 0 && fleet.faction === prevState.playerFaction) {
              const baseName = getBaseName(nextBase);
              telegrams = pushTelegram(
                telegrams,
                nextDay,
                dateStr,
                i18n.t('standingOrder.deliveredTitle', { base: baseName }),
                i18n.t('standingOrder.deliveredBody', {
                  unit: getFleetName(fleet),
                  base: baseName,
                  amount: totalDelivered,
                }),
                'LOGISTICS'
              );
            }

            if (fleet.standingOrderLeg === 'OUTBOUND') {
              const origin = bases[order.originBaseId];
              if (origin && origin.faction === fleet.faction && nextBase.id !== origin.id) {
                // Optionally load return cargo
                if (order.returnCargoFilter && order.returnCargoFilter.length > 0) {
                  const cap = Math.max(0, getFleetCargoCapacity(fleet, ships) - getTotalCargoAmount(fleet.cargo));
                  if (cap > 0) {
                    const retCargo = loadCargoForOrder(nextBase, origin, order.returnCargoFilter, 0, cap);
                    fleet.cargo = { ...(fleet.cargo ?? {}), ...retCargo };
                  }
                }
                const backRoute = findSeaRoute(bases, nextBase.id, origin.id, fleet.faction, prevState.scenarioId, warPairs);
                if (backRoute.length > 0) {
                  fleet.standingOrderLeg = 'RETURN';
                  fleet.targetBaseId = origin.id;
                  fleet.baseId = null;
                  fleet.route = backRoute;
                  continue;
                }
              }
              fleet.standingOrderLeg = null;
              fleet.mission = 'IDLE';
              continue;
            } else {
              // Returned to origin
              fleet.standingOrderLeg = null;
              fleet.mission = 'IDLE';
              continue;
            }
          }

          // Unload legacy supply cargo if on SUPPLY mission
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
                fleet.route = findSeaRoute(bases, nextBase.id, returnTarget, fleet.faction, prevState.scenarioId, warPairs);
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
        if (!isHostile(af.faction, lf.faction, prevState.scenarioId, warPairs)) continue;
        const afSeaplanes = af.shipIds.reduce(
          (sum, id) => sum + (ships[id]?.airWing.seaplanes ?? 0),
          0
        );
        const lfSeaplanes = lf.shipIds.reduce(
          (sum, id) => sum + (ships[id]?.airWing.seaplanes ?? 0),
          0
        );
        const seaplaneBonus = Math.min(24, (afSeaplanes + lfSeaplanes) * 2);
        const interceptRadius =
          (af.mission === 'PATROL' || lf.mission === 'PATROL' ? 68 : 42) + seaplaneBonus;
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
        if (fac === prevState.playerFaction) {
          telegrams = pushTelegram(
            telegrams,
            nextDay,
            dateStr,
            i18n.t('telegrams.opCompletedTitle', { title: getOperationTitle(op, bases) }),
            i18n.t('telegrams.opCompletedBody', {
              funds: op.rewardFunds,
            }),
            'COUNCIL'
          );
        }
      } else if (nextDay >= op.deadlineDay) {
        op.status = 'FAILED';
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
  let pendingLandBattle: PendingLandBattleInfo | null = null;
  stepArmyDaily({
    nextDay,
    dateStr,
    playerFaction: prevState.playerFaction,
    scenarioId: prevState.scenarioId,
    warPairs,
    bases,
    landLineStates,
    regiments,
    divisions,
    addTelegram: (title, body, category) => {
      telegrams = pushTelegram(telegrams, nextDay, dateStr, title, body, category);
    },
    onPlayerLandBattle: (info) => {
      if (pendingBattle || pendingLandBattle) return false;
      pendingLandBattle = info;
      return true;
    },
  });

  let nextState: GameState = {
    ...prevState,
    warPairs,
    triggeredDiplomacyEvents,
    dayCount: nextDay,
    speed,
    factions,
    bases,
    landLineStates,
    ships,
    fleets,
    regiments,
    divisions,
    telegrams,
    rumors,
  };

  nextState.landShipments = settleLand(nextState, (job, cut) => {
    const base = getBaseName(bases[job.to]);
    nextState.telegrams = pushTelegram(nextState.telegrams, nextDay, dateStr,
      i18n.t(cut ? 'rail.cut' : 'rail.arrived', { base }),
      i18n.t(cut ? 'rail.interrupted' : 'rail.cargo', { fuel: job.fuel, ammo: job.ammo }),
      'LOGISTICS');
  });

  // 7b. Automated Daily Air Bridges
  nextState = stepAirBridgesDaily(nextState, nextDay, dateStr);

  // 8. Run Strategic AI every 6 days for all non-player factions
  if (nextDay % 6 === 0) {
    for (const fac of ALL_FACTIONS) {
      if (fac !== prevState.playerFaction) {
        nextState = runStrategicAIForFaction(nextState, fac);
      }
    }
  }

  // 8b. Periodic wartime rumors & press whispers
  const periodicRumor = generatePeriodicRumor(nextState, nextDay, dateStr);
  if (periodicRumor) {
    nextState = {
      ...nextState,
      rumors: pushRumor(nextState.rumors, periodicRumor),
    };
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
      const worldBattleTitle = i18n.t('telegrams.worldBattleTitle', {
        location: finalB.locationName,
      });
      const worldBattleBody = finalB.baseCaptured
        ? i18n.t('telegrams.worldBattleCaptured', {
            atk: finalB.attackerFaction,
            def: finalB.defenderFaction,
            location: finalB.locationName,
          })
        : i18n.t('telegrams.worldBattleDraw', {
            atk: finalB.attackerFaction,
            def: finalB.defenderFaction,
          });
      nextState = {
        ...nextState,
        telegrams: pushTelegram(
          nextState.telegrams,
          nextDay,
          dateStr,
          worldBattleTitle,
          worldBattleBody,
          'BATTLE'
        ),
        rumors: pushRumor(
          nextState.rumors,
          createWorldNewsItem(
            nextDay,
            dateStr,
            worldBattleTitle,
            worldBattleBody,
            'WORLD',
            finalB.attackerFaction,
            finalB.baseId ?? undefined
          )
        ),
      };
    }
  }

  // 9b. Trigger Interactive Overland Land Battle if a player division/base is engaged
  if (pendingLandBattle) {
    const landInfo = pendingLandBattle as PendingLandBattleInfo;
    const landBattle = initiateOverlandBattle(
      nextState,
      landInfo.divisionId,
      landInfo.targetBaseId,
      landInfo.originBaseId
    );
    return {
      ...nextState,
      speed: 0,
      activeBattle: landBattle,
      factions: syncFactionResourceTotals(nextState.factions, nextState.bases),
    };
  }

  return {
    ...nextState,
    factions: syncFactionResourceTotals(nextState.factions, nextState.bases),
  };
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

  // B. Build a cruiser if wealthy and fewer than 22 ships (using local base stockpile + portLevel)
  const aiShips = Object.values(ships).filter(
    (s) => s.faction === aiFaction && s.status !== 'SUNK'
  );
  const nextBases = { ...bases };
  if (aiShips.length < 22 && fState.resources.funds > 3500) {
    const cruiserMap: Record<Faction, string> = {
      IJN: 'ijn_takao',
      KMS: 'kms_hipper',
      RM: 'rm_zara',
      USN: 'usn_baltimore',
      RN: 'rn_county',
      USSR: 'ussr_kirov',
      ROC: 'roc_chongqing',
      FRA: 'fra_algerie',
    };
    const bp = SHIP_BLUEPRINTS.find((b) => b.id === cruiserMap[aiFaction]);
    if (bp) {
      const reqPort = getRequiredPortLevel(bp.shipClass);
      const buildBase = Object.values(nextBases).find(
        (b) =>
          b.faction === aiFaction &&
          b.portLevel >= reqPort &&
          (b.stockpile?.steel ?? 0) >= bp.buildCost.steel &&
          (b.stockpile?.oil ?? 0) >= bp.buildCost.oil &&
          (b.stockpile?.aluminum ?? 0) >= bp.buildCost.aluminum
      );
      if (buildBase && buildBase.stockpile) {
        const newShip = createShipFromBlueprint(
          bp.id,
          i18n.t('telegrams.aiShipName', {
            className: getBlueprintClassName(bp),
            day: state.dayCount,
          }),
          {
            baseId: buildBase.id,
            status: 'BUILDING',
            daysRemaining: bp.buildDays,
          }
        );
        ships[newShip.id] = newShip;
        nextBases[buildBase.id] = {
          ...buildBase,
          stockpile: {
            steel: buildBase.stockpile.steel - bp.buildCost.steel,
            oil: buildBase.stockpile.oil - bp.buildCost.oil,
            aluminum: buildBase.stockpile.aluminum - bp.buildCost.aluminum,
          },
        };
        factions[aiFaction] = {
          ...factions[aiFaction],
          resources: {
            ...factions[aiFaction].resources,
            funds: factions[aiFaction].resources.funds - bp.buildCost.funds,
          },
        };
      }
    }
  }

  // B2. AI Aircraft Hangar Production & Docked Carrier Auto-Refill
  const aiCustomModels = factions[aiFaction].customAircraftModels;
  const aiUnlockedModels = getUnlockedAircraftModels(
    aiFaction,
    factions[aiFaction].completedTechIds,
    aiCustomModels
  );
  if (state.dayCount % 8 === 0 && aiUnlockedModels.length > 0 && factions[aiFaction].resources.funds > 1000) {
    // Pick a friendly base with airfield & local aluminum that has hangar room
    const prodBase = Object.values(nextBases).find((b) => {
      if (b.faction !== aiFaction || b.airfieldLevel < 1 || !b.stockpile) return false;
      const cap = getBaseMaxAircraft(b);
      const cur = getAircraftStockTotal(b.aircraftStock);
      return cap - cur >= AIRCRAFT_PRODUCTION_BATCH && b.stockpile.aluminum >= 220;
    });
    if (prodBase && prodBase.stockpile) {
      const indLv = prodBase.industryLevel ?? 1;
      const eligible = aiUnlockedModels.filter((m) => getAircraftRequiredIndustryLevel(m) <= indLv);
      if (eligible.length > 0) {
        // Inland bases produce Army aircraft; coastal bases rotate carrier + land-based naval aircraft
        const isInlandBase =
          prodBase.portLevel === 0 ||
          prodBase.baseType === 'INLAND_CITY' ||
          prodBase.baseType === 'STRONGPOINT';
        const roleOrder: Array<
          'FIGHTER' | 'DIVE_BOMBER' | 'TORPEDO_BOMBER' | 'LAND_FIGHTER' | 'LAND_BOMBER' | 'ARMY_FIGHTER' | 'ARMY_BOMBER'
        > = isInlandBase
          ? ['ARMY_FIGHTER', 'ARMY_BOMBER']
          : ['FIGHTER', 'DIVE_BOMBER', 'TORPEDO_BOMBER', 'LAND_FIGHTER', 'LAND_BOMBER'];
        const desiredRole = roleOrder[Math.floor(state.dayCount / 8) % roleOrder.length];
        const roleModels = eligible
          .filter((m) => m.role === desiredRole)
          .sort((a, b) => b.attackPower - a.attackPower);
        const pick = roleModels[0] ?? eligible[eligible.length - 1];
        const unit = getAircraftUnitCost(pick);
        const batchFunds = unit.funds * AIRCRAFT_PRODUCTION_BATCH;
        const batchAlum = unit.aluminum * AIRCRAFT_PRODUCTION_BATCH;
        if (
          factions[aiFaction].resources.funds >= batchFunds &&
          prodBase.stockpile.aluminum >= batchAlum
        ) {
          const hydBase = hydrateBaseAircraftStock(
            prodBase,
            factions[aiFaction].completedTechIds,
            aiCustomModels,
            factions[aiFaction].activeCustomAircraftIds
          );
          const nextStock = { ...(hydBase.aircraftStock ?? {}) };
          nextStock[pick.id] = (nextStock[pick.id] ?? 0) + AIRCRAFT_PRODUCTION_BATCH;
          nextBases[prodBase.id] = syncBaseAircraftCounts(
            {
              ...hydBase,
              aircraftStock: nextStock,
              stockpile: {
                ...prodBase.stockpile,
                aluminum: prodBase.stockpile.aluminum - batchAlum,
              },
            },
            aiCustomModels
          );
          factions[aiFaction] = {
            ...factions[aiFaction],
            resources: {
              ...factions[aiFaction].resources,
              funds: factions[aiFaction].resources.funds - batchFunds,
            },
          };
        }
      }
    }
  }

  // Docked AI carriers refill & upgrade from their docked base hangar
  for (const fl of Object.values(fleets)) {
    if (fl.faction !== aiFaction || !fl.baseId) continue;
    const dockBase = nextBases[fl.baseId];
    if (!dockBase || dockBase.faction !== aiFaction) continue;
    let curBase = hydrateBaseAircraftStock(
      dockBase,
      factions[aiFaction].completedTechIds,
      aiCustomModels,
      factions[aiFaction].activeCustomAircraftIds
    );
    let baseChanged = false;
    for (const sid of fl.shipIds) {
      const sh = ships[sid];
      if (!sh || sh.status !== 'ACTIVE' || sh.airWing.maxCapacity <= 0) continue;
      const hydShip = hydrateShipAirWingStock(
        sh,
        factions[aiFaction].completedTechIds,
        aiCustomModels,
        factions[aiFaction].activeCustomAircraftIds
      );
      const res = refillCarrierFromBaseHangar(hydShip, curBase, aiCustomModels);
      if (res.addedCount > 0 || res.swappedCount > 0) {
        ships[sid] = res.ship;
        curBase = res.base;
        baseChanged = true;
      }
    }
    if (baseChanged) {
      nextBases[fl.baseId] = curBase;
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
    const enemyBases = Object.values(bases).filter((b) => isHostile(b.faction, aiFaction, state.scenarioId, state.warPairs));
    enemyBases.sort(
      (a, b) =>
        getDistance(bases[originId].x, bases[originId].y, a.x, a.y) -
        getDistance(bases[originId].x, bases[originId].y, b.x, b.y)
    );
    const target = enemyBases[0];
    if (target) {
      const route = findSeaRoute(bases, originId, target.id, aiFaction, state.scenarioId, state.warPairs);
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

  // D. Army AI: reinforce divisions & launch overland offensives
  const nextRegiments = { ...(state.regiments ?? {}) };
  const nextDivisions = { ...(state.divisions ?? {}) };

  if (state.dayCount % 14 === 0 && factions[aiFaction].resources.funds > 1200) {
    // Reinforce an under-strength idle division at a factory base
    const aiDivUnder = Object.values(nextDivisions).find(
      (d) =>
        d.faction === aiFaction &&
        d.baseId &&
        d.regimentIds.length < MAX_REGIMENTS_PER_DIVISION &&
        (nextBases[d.baseId]?.factoryLevel ?? 0) >= 1
    );
    if (aiDivUnder && aiDivUnder.baseId) {
      const b = nextBases[aiDivUnder.baseId];
      const fLv = b.factoryLevel ?? 0;
      const desiredType = fLv >= 4 ? 'ARMOR' : fLv >= 3 ? 'ARTILLERY' : 'INFANTRY';
      const spec = REGIMENT_SPECS[desiredType];
      if (
        b.stockpile &&
        factions[aiFaction].resources.funds >= spec.buildCost.funds &&
        b.stockpile.steel >= spec.buildCost.steel &&
        b.stockpile.oil >= spec.buildCost.oil &&
        b.stockpile.aluminum >= spec.buildCost.aluminum
      ) {
        const reg = createRegiment(desiredType, aiFaction, {
          baseId: b.id,
          divisionId: aiDivUnder.id,
          status: 'BUILDING',
          daysRemaining: spec.buildDays,
        });
        nextRegiments[reg.id] = reg;
        nextDivisions[aiDivUnder.id] = {
          ...aiDivUnder,
          regimentIds: [...aiDivUnder.regimentIds, reg.id],
        };
        nextBases[b.id] = {
          ...b,
          stockpile: {
            steel: b.stockpile.steel - spec.buildCost.steel,
            oil: b.stockpile.oil - spec.buildCost.oil,
            aluminum: b.stockpile.aluminum - spec.buildCost.aluminum,
          },
        };
        factions[aiFaction] = {
          ...factions[aiFaction],
          resources: {
            ...factions[aiFaction].resources,
            funds: factions[aiFaction].resources.funds - spec.buildCost.funds,
          },
        };
      }
    }
  }

  if (state.dayCount % 16 === 0) {
    const idleCombatDivs = Object.values(nextDivisions).filter((d) => {
      if (d.faction !== aiFaction || d.mission !== 'IDLE' || !d.baseId) return false;
      const stats = getDivisionStats(d, nextRegiments);
      return stats.activeCount >= 2 && stats.softAttack >= 30 && stats.org >= stats.maxOrg * 0.65;
    });

    for (const div of idleCombatDivs.slice(0, 1)) {
      const curBaseId = div.baseId!;
      // 1) Adjacent hostile base -> ATTACK
      const attackLine = LAND_LINES.find(
        (l) =>
          !l.depot &&
          ((l.from === curBaseId && isHostile(nextBases[l.to]?.faction, aiFaction, state.scenarioId, state.warPairs)) ||
            (l.to === curBaseId && isHostile(nextBases[l.from]?.faction, aiFaction, state.scenarioId, state.warPairs)))
      );
      if (attackLine) {
        const targetId = attackLine.from === curBaseId ? attackLine.to : attackLine.from;
        const railLv = getLineRailLevel(state.landLineStates, attackLine.id);
        const legDays = getDivisionLegDays(attackLine, railLv, div, nextRegiments);
        nextDivisions[div.id] = {
          ...div,
          mission: 'ATTACK',
          originBaseId: curBaseId,
          targetBaseId: targetId,
          baseId: null,
          route: [targetId],
          activeLineId: attackLine.id,
          legDaysTotal: legDays,
          legDaysRemaining: legDays,
        };
        continue;
      }

      // 2) Otherwise march toward a friendly frontline base adjacent to a hostile base
      const frontBase = Object.values(nextBases).find(
        (b) =>
          b.faction === aiFaction &&
          b.id !== curBaseId &&
          LAND_LINES.some(
            (l) =>
              !l.depot &&
              ((l.from === b.id && isHostile(nextBases[l.to]?.faction, aiFaction, state.scenarioId, state.warPairs)) ||
                (l.to === b.id && isHostile(nextBases[l.from]?.faction, aiFaction, state.scenarioId, state.warPairs)))
          )
      );
      if (frontBase) {
        const path = findLandRoute(nextBases, curBaseId, frontBase.id, aiFaction, state.landLineStates);
        if (path.length >= 2) {
          const firstLine = findConnectingLine(path[0], path[1]);
          if (firstLine) {
            const railLv = getLineRailLevel(state.landLineStates, firstLine.id);
            const legDays = getDivisionLegDays(firstLine, railLv, div, nextRegiments);
            nextDivisions[div.id] = {
              ...div,
              mission: 'MARCH',
              originBaseId: curBaseId,
              targetBaseId: frontBase.id,
              baseId: null,
              route: path.slice(1),
              activeLineId: firstLine.id,
              legDaysTotal: legDays,
              legDaysRemaining: legDays,
            };
          }
        }
      }
    }
  }

  return {
    ...state,
    bases: nextBases,
    factions: syncFactionResourceTotals(factions, nextBases),
    ships,
    fleets,
    regiments: nextRegiments,
    divisions: nextDivisions,
  };
}
