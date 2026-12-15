import { BASE_TEMPLATES } from '../data/bases';
import { dispatchLand, getOverlandAssaultOptions, LAND_LINES, controlsLine } from '../engine/landTransport';
import { create } from 'zustand';
import i18n from '../i18n';
import {
  getBaseName,
  getBlueprintClassName,
  getFleetName,
  getMissionLabel,
} from '../i18n/helpers';
import { WORLD_MAP_H, WORLD_MAP_W } from '../data/landmasses';
import { createInitialGameState, formatGameDate } from '../data/scenarios';
import { createShipFromBlueprint, getBlueprint } from '../data/ships';
import { TECH_TREE } from '../data/tech';
import {
  Faction,
  isNeutral,
  FleetMission,
  GameSpeed,
  GameState,
  LandTactic,
  TacticalStance,
} from '../types/game';
import {
  advanceBattlePhase,
  applyBattleResult,
  initiateOverlandBattle,
} from '../engine/battle';
import {
  createCouncilSession,
  finalizeCouncil,
  negotiateCouncil,
  NegotiationTactic,
  setCouncilBudgetShare,
} from '../engine/council';
import { findSeaRoute } from '../engine/pathfinding';
import { advanceOneDay, getFleetCargoCapacity } from '../engine/simulation';

const SAVE_KEY = 'iron_ocean_save_v1';

interface GameActions {
  sendLand: (lineId: string, reverse: boolean) => void;
  startScenario: (scenarioId: string, faction: Faction) => void;
  returnToTitle: () => void;
  setSpeed: (speed: GameSpeed) => void;
  tickDay: () => void;
  selectBase: (baseId: string | null) => void;
  selectFleet: (fleetId: string | null) => void;
  setActivePanel: (panel: GameState['activePanel']) => void;

  // Fleet commands
  dispatchFleet: (
    fleetId: string,
    targetBaseId: string,
    mission: FleetMission,
    autoLoop?: boolean
  ) => void;
  dispatchFleetToSea: (fleetId: string, x: number, y: number) => void;
  assignAdmiral: (fleetId: string, admiralId: string | null) => void;
  createFleet: (name: string, baseId: string) => void;
  transferShipToFleet: (shipId: string, targetFleetId: string | null) => void;
  repairShip: (shipId: string) => void;

  // Shipyard & Tech
  buildShip: (blueprintId: string, customName: string, baseId: string) => void;
  startResearch: (techId: string) => void;

  // Base & Army actions
  upgradeBaseFacility: (
    baseId: string,
    facility: 'portLevel' | 'airfieldLevel' | 'fortLevel'
  ) => void;
  recruitBaseAircraft: (baseId: string, type: 'fighters' | 'bombers', count: number) => void;
  recruitBaseGarrison: (baseId: string, count: number) => void;
  redeployGarrisonOverland: (fromBaseId: string, toBaseId: string, count: number) => void;

  // Council
  openEmergencyCouncil: () => void;
  negotiate: (tactic: NegotiationTactic) => void;
  setCouncilAllocation: (navyShare: number) => void;
  confirmCouncil: (targetBaseId: string | null) => void;

  // Battle
  stepBattle: (stance?: TacticalStance, landTactic?: LandTactic) => void;
  launchOverlandAssault: (fromBaseId: string, toBaseId: string) => void;
  finishBattle: () => void;

  // Save / Load
  saveGame: () => boolean;
  loadGame: () => boolean;
  hasSavedGame: () => boolean;
}

const defaultState = createInitialGameState('tora_1941', 'IJN');
defaultState.screen = 'TITLE';

export const useGameStore = create<GameState & GameActions>((set, get) => ({
  ...defaultState,
  sendLand: (id, reverse) => set(state => dispatchLand(state, id, reverse)),

  startScenario: (scenarioId, faction) => {
    const next = createInitialGameState(scenarioId, faction);
    set(next);
  },

  returnToTitle: () => {
    set({ screen: 'TITLE', speed: 0 });
  },

  setSpeed: (speed) => set({ speed }),

  tickDay: () => {
    const current = get();
    if (current.screen !== 'PLAYING' || current.speed === 0) return;
    set(advanceOneDay(current));
  },

  selectBase: (baseId) =>
    set({
      selectedBaseId: baseId,
      activePanel: baseId ? 'BASE' : 'NONE',
    }),

  selectFleet: (fleetId) =>
    set({
      selectedFleetId: fleetId,
      activePanel: fleetId ? 'FLEET' : 'NONE',
    }),

  setActivePanel: (panel) => set({ activePanel: panel }),

  dispatchFleet: (fleetId, targetBaseId, mission, autoLoop = false) => {
    const state = get();
    const fleet = state.fleets[fleetId];
    const targetBase = state.bases[targetBaseId];
    if (!fleet || !targetBase || fleet.faction !== state.playerFaction) return;
    if (isNeutral(fleet.faction, targetBase.faction, state.scenarioId)) return;
    if (fleet.baseId && fleet.baseId === targetBaseId) return;

    // If docked at a base, plot sea-lane route; if already in open sea, sail directly to target base!
    const route = fleet.baseId
      ? findSeaRoute(state.bases, fleet.baseId, targetBaseId, fleet.faction, state.scenarioId)
      : [targetBaseId];
    const originId = fleet.baseId ?? fleet.originBaseId;
    const bases = { ...state.bases };
    let cargoFuel = fleet.cargoFuel;
    let cargoAmmo = fleet.cargoAmmo;

    // Load supplies if SUPPLY mission and docked at friendly base
    if (mission === 'SUPPLY' && fleet.baseId && bases[fleet.baseId]?.faction === fleet.faction) {
      const originBase = { ...bases[fleet.baseId] };
      const cap = Math.max(1500, getFleetCargoCapacity(fleet, state.ships));
      const takeFuel = Math.min(Math.round(cap * 0.65), Math.max(0, originBase.fuel - 1000));
      const takeAmmo = Math.min(Math.round(cap * 0.35), Math.max(0, originBase.ammo - 800));
      originBase.fuel -= takeFuel;
      originBase.ammo -= takeAmmo;
      cargoFuel = takeFuel;
      cargoAmmo = takeAmmo;
      bases[fleet.baseId] = originBase;
    }

    const updatedFleet = {
      ...fleet,
      mission,
      baseId: null,
      originBaseId: originId,
      targetBaseId,
      targetX: null,
      targetY: null,
      route,
      cargoFuel,
      cargoAmmo,
      autoSupplyLoop:
        mission === 'SUPPLY' && autoLoop && originId
          ? { fromBaseId: originId, toBaseId: targetBaseId }
          : null,
    };

    const dateStr = formatGameDate(state.startDate, state.dayCount);
    const fleetName = getFleetName(fleet);
    const telegram = {
      id: `tg_cmd_${Date.now()}`,
      day: state.dayCount,
      dateStr,
      title: i18n.t('telegrams.dispatchTitle', { fleet: fleetName }),
      body: i18n.t('telegrams.dispatchBody', {
        fleet: fleetName,
        mission: getMissionLabel(mission, true),
        base: getBaseName(targetBase),
      }),
      category: 'LOGISTICS' as const,
      read: true,
    };

    set({
      bases,
      fleets: { ...state.fleets, [fleetId]: updatedFleet },
      telegrams: [telegram, ...state.telegrams].slice(0, 60),
    });
  },

  dispatchFleetToSea: (fleetId, x, y) => {
    const state = get();
    const fleet = state.fleets[fleetId];
    if (!fleet || fleet.faction !== state.playerFaction || fleet.shipIds.length === 0) return;

    const clampedX = Math.max(20, Math.min(WORLD_MAP_W - 20, Math.round(x)));
    const clampedY = Math.max(20, Math.min(WORLD_MAP_H - 20, Math.round(y)));

    const updatedFleet = {
      ...fleet,
      mission: 'PATROL' as const,
      baseId: null,
      targetBaseId: null,
      route: [],
      targetX: clampedX,
      targetY: clampedY,
      autoSupplyLoop: null,
    };

    const dateStr = formatGameDate(state.startDate, state.dayCount);
    const fleetName = getFleetName(fleet);
    const telegram = {
      id: `tg_sea_${Date.now()}`,
      day: state.dayCount,
      dateStr,
      title: i18n.t('telegrams.seaPatrolTitle', { fleet: fleetName }),
      body: i18n.t('telegrams.seaPatrolBody', {
        fleet: fleetName,
        x: clampedX,
        y: clampedY,
      }),
      category: 'LOGISTICS' as const,
      read: true,
    };

    set({
      fleets: { ...state.fleets, [fleetId]: updatedFleet },
      telegrams: [telegram, ...state.telegrams].slice(0, 60),
    });
  },

  assignAdmiral: (fleetId, admiralId) => {
    const state = get();
    const fleet = state.fleets[fleetId];
    if (!fleet) return;

    const admirals = { ...state.admirals };
    const fleets = { ...state.fleets };

    // Unassign previous admiral on this fleet
    if (fleet.admiralId && admirals[fleet.admiralId]) {
      admirals[fleet.admiralId] = {
        ...admirals[fleet.admiralId],
        assignedFleetId: null,
      };
    }

    // If new admiral was assigned elsewhere, unassign from old fleet
    if (admiralId && admirals[admiralId]) {
      const oldFleetId = admirals[admiralId].assignedFleetId;
      if (oldFleetId && fleets[oldFleetId]) {
        fleets[oldFleetId] = { ...fleets[oldFleetId], admiralId: null };
      }
      admirals[admiralId] = {
        ...admirals[admiralId],
        assignedFleetId: fleetId,
      };
    }

    fleets[fleetId] = { ...fleet, admiralId };
    set({ admirals, fleets });
  },

  createFleet: (name, baseId) => {
    const state = get();
    const base = state.bases[baseId];
    if (!base || base.faction !== state.playerFaction) return;
    const id = `fleet_${state.playerFaction.toLowerCase()}_${Date.now()}`;
    const newFleet = {
      id,
      name: name.trim() || i18n.t('telegrams.newFleetDefault'),
      faction: state.playerFaction,
      admiralId: null,
      shipIds: [],
      mission: 'IDLE' as const,
      baseId,
      originBaseId: baseId,
      targetBaseId: null,
      x: base.x,
      y: base.y,
      progress: 0,
      route: [],
      cargoFuel: 0,
      cargoAmmo: 0,
      autoSupplyLoop: null,
      detected: true,
    };
    set({
      fleets: { ...state.fleets, [id]: newFleet },
      selectedFleetId: id,
    });
  },

  transferShipToFleet: (shipId, targetFleetId) => {
    const state = get();
    const ship = state.ships[shipId];
    if (!ship || ship.status !== 'ACTIVE') return;

    const fleets = { ...state.fleets };
    if (ship.fleetId && fleets[ship.fleetId]) {
      fleets[ship.fleetId] = {
        ...fleets[ship.fleetId],
        shipIds: fleets[ship.fleetId].shipIds.filter((id) => id !== shipId),
      };
    }

    let nextBaseId = ship.baseId;
    if (targetFleetId && fleets[targetFleetId]) {
      fleets[targetFleetId] = {
        ...fleets[targetFleetId],
        shipIds: [...fleets[targetFleetId].shipIds, shipId],
      };
      nextBaseId = fleets[targetFleetId].baseId ?? ship.baseId;
    }

    set({
      fleets,
      ships: {
        ...state.ships,
        [shipId]: { ...ship, fleetId: targetFleetId, baseId: nextBaseId },
      },
    });
  },

  repairShip: (shipId) => {
    const state = get();
    const ship = state.ships[shipId];
    if (!ship || ship.status !== 'ACTIVE' || ship.hp >= ship.maxHp) return;
    const fState = state.factions[state.playerFaction];
    const missingHp = ship.maxHp - ship.hp;
    const steelCost = Math.round(missingHp * 0.6);
    if (fState.resources.steel < steelCost) return;

    const days = Math.max(2, Math.ceil(missingHp / 40));
    set({
      ships: {
        ...state.ships,
        [shipId]: { ...ship, status: 'REPAIRING', daysRemaining: days },
      },
      factions: {
        ...state.factions,
        [state.playerFaction]: {
          ...fState,
          resources: {
            ...fState.resources,
            steel: fState.resources.steel - steelCost,
          },
        },
      },
    });
  },

  buildShip: (blueprintId, customName, baseId) => {
    const state = get();
    const bp = getBlueprint(blueprintId);
    const fState = state.factions[state.playerFaction];
    const r = fState.resources;
    if (
      r.funds < bp.buildCost.funds ||
      r.steel < bp.buildCost.steel ||
      r.oil < bp.buildCost.oil ||
      r.aluminum < bp.buildCost.aluminum
    ) {
      return;
    }

    const newShip = createShipFromBlueprint(
      bp.id,
      customName.trim() ||
        i18n.t('panels.shipyard.defaultNewShipName', { className: getBlueprintClassName(bp) }),
      {
        baseId,
        status: 'BUILDING',
        daysRemaining: bp.buildDays,
        exp: 20,
      }
    );

    set({
      ships: { ...state.ships, [newShip.id]: newShip },
      factions: {
        ...state.factions,
        [state.playerFaction]: {
          ...fState,
          resources: {
            funds: r.funds - bp.buildCost.funds,
            steel: r.steel - bp.buildCost.steel,
            oil: r.oil - bp.buildCost.oil,
            aluminum: r.aluminum - bp.buildCost.aluminum,
          },
        },
      },
    });
  },

  startResearch: (techId) => {
    const state = get();
    const node = TECH_TREE.find((t) => t.id === techId);
    const fState = state.factions[state.playerFaction];
    if (!node || fState.activeResearch) return;
    if (fState.completedTechIds.includes(techId)) return;
    if (node.prereqId && !fState.completedTechIds.includes(node.prereqId)) return;
    if (fState.resources.funds < node.costFunds) return;

    set({
      factions: {
        ...state.factions,
        [state.playerFaction]: {
          ...fState,
          resources: {
            ...fState.resources,
            funds: fState.resources.funds - node.costFunds,
          },
          activeResearch: { techId, progressDays: 0 },
        },
      },
    });
  },

  upgradeBaseFacility: (baseId, facility) => {
    const state = get();
    const base = state.bases[baseId];
    const fState = state.factions[state.playerFaction];
    if (!base || base.faction !== state.playerFaction) return;
    if (base[facility] >= 5) return;

    const fundCost = 900 * base[facility];
    const steelCost = 650 * base[facility];
    if (fState.resources.funds < fundCost || fState.resources.steel < steelCost) return;

    set({
      bases: {
        ...state.bases,
        [baseId]: { ...base, [facility]: base[facility] + 1 },
      },
      factions: {
        ...state.factions,
        [state.playerFaction]: {
          ...fState,
          resources: {
            ...fState.resources,
            funds: fState.resources.funds - fundCost,
            steel: fState.resources.steel - steelCost,
          },
        },
      },
    });
  },

  recruitBaseAircraft: (baseId, type, count) => {
    const state = get();
    const base = state.bases[baseId];
    const fState = state.factions[state.playerFaction];
    if (!base || base.faction !== state.playerFaction) return;
    const costFunds = count * 45;
    const costAl = count * 18;
    if (fState.resources.funds < costFunds || fState.resources.aluminum < costAl) return;

    set({
      bases: {
        ...state.bases,
        [baseId]: {
          ...base,
          landFighters: type === 'fighters' ? base.landFighters + count : base.landFighters,
          landBombers: type === 'bombers' ? base.landBombers + count : base.landBombers,
        },
      },
      factions: {
        ...state.factions,
        [state.playerFaction]: {
          ...fState,
          resources: {
            ...fState.resources,
            funds: fState.resources.funds - costFunds,
            aluminum: fState.resources.aluminum - costAl,
          },
        },
      },
    });
  },

  recruitBaseGarrison: (baseId, count) => {
    const state = get();
    const base = state.bases[baseId];
    const fState = state.factions[state.playerFaction];
    if (!base || base.faction !== state.playerFaction || base.garrison >= base.maxGarrison) return;
    const actualAdd = Math.min(count, base.maxGarrison - base.garrison);
    const costFunds = Math.round(actualAdd * 3.5);
    const costSteel = Math.round(actualAdd * 1.5);
    if (fState.resources.funds < costFunds || fState.resources.steel < costSteel) return;

    set({
      bases: {
        ...state.bases,
        [baseId]: {
          ...base,
          garrison: base.garrison + actualAdd,
        },
      },
      factions: {
        ...state.factions,
        [state.playerFaction]: {
          ...fState,
          resources: {
            ...fState.resources,
            funds: fState.resources.funds - costFunds,
            steel: fState.resources.steel - costSteel,
          },
        },
      },
    });
  },

  redeployGarrisonOverland: (fromBaseId, toBaseId, count) => {
    const state = get();
    const from = state.bases[fromBaseId];
    const to = state.bases[toBaseId];
    if (!from || !to) return;
    if (from.faction !== state.playerFaction || to.faction !== state.playerFaction) return;
    const linked = LAND_LINES.some(
      (line) =>
        !line.depot &&
        controlsLine(line, state.bases, state.playerFaction) &&
        ((line.from === fromBaseId && line.to === toBaseId) ||
          (line.from === toBaseId && line.to === fromBaseId))
    );
    if (!linked) return;
    const transferable = Math.min(count, Math.max(0, from.garrison - 100), to.maxGarrison - to.garrison);
    if (transferable <= 0) return;

    set({
      bases: {
        ...state.bases,
        [fromBaseId]: { ...from, garrison: from.garrison - transferable },
        [toBaseId]: { ...to, garrison: to.garrison + transferable },
      },
    });
  },

  openEmergencyCouncil: () => {
    const state = get();
    set({ speed: 0, council: createCouncilSession(state) });
  },

  negotiate: (tactic) => {
    set(negotiateCouncil(get(), tactic));
  },

  setCouncilAllocation: (navyShare) => {
    set(setCouncilBudgetShare(get(), navyShare));
  },

  confirmCouncil: (targetBaseId) => {
    set(finalizeCouncil(get(), targetBaseId));
  },

  stepBattle: (stance, landTactic) => {
    const state = get();
    if (!state.activeBattle) return;
    const updated = advanceBattlePhase(state, stance, landTactic);
    set({ activeBattle: updated });
  },

  launchOverlandAssault: (fromBaseId, toBaseId) => {
    const state = get();
    if (state.screen !== 'PLAYING' || state.winner || state.activeBattle || state.council) return;
    const opt = getOverlandAssaultOptions(state, fromBaseId).find(
      (o) => o.fromBaseId === fromBaseId && o.toBaseId === toBaseId && o.canLaunch
    );
    if (!opt) return;
    const battle = initiateOverlandBattle(state, fromBaseId, toBaseId);
    set({ speed: 0, activeBattle: battle });
  },

  finishBattle: () => {
    set(applyBattleResult(get()));
  },

  saveGame: () => {
    try {
      const state = get();
      const serializable: GameState = {
        screen: state.screen,
        scenarioId: state.scenarioId,
        playerFaction: state.playerFaction,
        dayCount: state.dayCount,
        startDate: state.startDate,
        speed: 0,
        weatherGlobal: state.weatherGlobal,
        factions: state.factions,
        bases: state.bases,
        landShipments: state.landShipments,
        ships: state.ships,
        fleets: state.fleets,
        admirals: state.admirals,
        telegrams: state.telegrams,
        council: state.council,
        activeBattle: state.activeBattle,
        selectedBaseId: state.selectedBaseId,
        selectedFleetId: state.selectedFleetId,
        activePanel: state.activePanel,
        winner: state.winner,
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(serializable));
      return true;
    } catch {
      return false;
    }
  },

  loadGame: () => {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw) as GameState;
      parsed.landShipments ??= [];
      if (!parsed.factions.USSR) {
        const initial = createInitialGameState(parsed.scenarioId, 'USSR');
        parsed.factions.USSR = initial.factions.USSR;
        parsed.factions.USSR.currentOperation = null;
        for (const base of Object.values(initial.bases)) {
          if (base.faction === 'USSR') parsed.bases[base.id] = base;
          else parsed.bases[base.id].neighbors = base.neighbors;
        }
        for (const fleet of Object.values(initial.fleets)) {
          if (fleet.faction !== 'USSR') continue;
          parsed.fleets[fleet.id] = { ...fleet, detected: false };
          for (const id of fleet.shipIds) parsed.ships[id] = initial.ships[id];
        }
        for (const admiral of Object.values(initial.admirals)) {
          if (admiral.faction === 'USSR') parsed.admirals[admiral.id] = admiral;
        }
      }
      // Older saves used hand-placed ports. Keep ships at sea at their saved positions.
      for (const { id, x, y } of BASE_TEMPLATES) {
        if (parsed.bases[id]) Object.assign(parsed.bases[id], { x, y });
      }
      for (const fleet of Object.values(parsed.fleets)) {
        const port = fleet.baseId && parsed.bases[fleet.baseId];
        if (port) Object.assign(fleet, { x: port.x, y: port.y });
      }
      set({ ...parsed, screen: 'PLAYING', speed: 0 });
      return true;
    } catch {
      return false;
    }
  },

  hasSavedGame: () => {
    try {
      return Boolean(localStorage.getItem(SAVE_KEY));
    } catch {
      return false;
    }
  },
}));
