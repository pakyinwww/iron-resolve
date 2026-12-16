import {
  findAircraftModel,
  getAircraftRequiredIndustryLevel,
  getAircraftStockTotal,
  getAircraftUnitCost,
  getBaseMaxAircraft,
  getFleetTransportAircraftCapacity,
  hydrateBaseAircraftStock,
  hydrateShipAirWingStock,
  isCarrierCapableRole,
  normalizeAircraftStock,
  refillCarrierFromBaseHangar,
  syncAirWingCounts,
  syncBaseAircraftCounts,
} from '../data/aircraft';
import { BASE_TEMPLATES } from '../data/bases';
import { kmToMapPx } from '../data/landmasses';
import {
  controlsLine,
  createInitialLandLineStates,
  dispatchLand,
  findLandRoute,
  getLineRailLevel,
  getRailUpgradeCost,
  LAND_LINES,
} from '../engine/landTransport';
import { create } from 'zustand';
import i18n from '../i18n';
import {
  getBaseName,
  getBlueprintClassName,
  getFactionName,
  getFleetName,
  getMissionLabel,
} from '../i18n/helpers';
import { WORLD_MAP_H, WORLD_MAP_W } from '../data/landmasses';
import { createInitialGameState, formatGameDate } from '../data/scenarios';
import { createInitialRumors, createWorldNewsItem, pushRumor } from '../engine/rumors';
import { createShipFromBlueprint, getBlueprint } from '../data/ships';
import { createRegiment, createRegimentFromTankBlueprint, REGIMENT_SPECS } from '../data/regiments';
import { TECH_TREE } from '../data/tech';
import {
  AirBridge,
  AircraftModel,
  AircraftRole,
  AircraftStock,
  AirstrikeMode,
  ArmyDivision,
  BaseFacilityKey,
  CargoResourceKey,
  DiplomacyMode,
  Faction,
  getInitialWarPairs,
  isHostile,
  isNeutral,
  FleetMission,
  GameSpeed,
  GameState,
  LandTactic,
  RegimentType,
  ShipBlueprint,
  StandingOrder,
  StrikeVisualEffect,
  TacticalOrderType,
  TacticalStance,
  TacticalTargetingState,
  TankBlueprint,
} from '../types/game';
import {
  AircraftDesignInput,
  previewAircraftDesign,
  previewShipDesign,
  previewTankDesign,
  ShipDesignInput,
  TankDesignInput,
} from '../engine/designer';
import {
  findConnectingLine,
  getDivisionLegDays,
  getDivisionStats,
  MAX_REGIMENTS_PER_DIVISION,
} from '../engine/army';
import {
  BASE_AIRCRAFT_PRODUCTION,
  BASE_SUPPLY_PRODUCTION,
  getBaseMaxFood,
  getBaseMaxStockpile,
  getFacilityUpgradeCost,
  getRequiredIndustryLevelForShip,
  getRequiredPortLevel,
  hydrateBaseEconomy,
  syncFactionResourceTotals,
} from '../engine/economy';
import {
  AirstrikeTacticalState,
  commitAirstrikeTacticalToBattle,
} from '../engine/airstrikeBattle';
import {
  AmphibiousTacticalState,
  commitAmphibiousTacticalToBattle,
} from '../engine/amphibiousBattle';
import {
  advanceBattlePhase,
  applyBattleResult,
  getFactionTechBonuses,
} from '../engine/battle';
import { findSeaRoute, getDistance } from '../engine/pathfinding';
import { declareWarPair } from '../engine/diplomacy';
import { advanceOneDay, getFleetCargoCapacity, getFleetLstCapacity } from '../engine/simulation';
import { disbandFleetToReserve, transferShipToFleetState } from '../engine/fleetReserve';
import {
  executeDirectBombardment,
  initiateBaseAirstrikeBattle,
  initiateDirectAirstrikeBattle,
  initiateDirectShoreBombardmentBattle,
} from '../engine/tacticalStrike';
import {
  AirborneOperationResult,
  AirliftResult,
  executeAirborneOperation,
  executeManualAirlift,
} from '../engine/airTransport';

const SAVE_KEY = 'iron_ocean_save_v1';

interface GameActions {
  tacticalTargeting: TacticalTargetingState | null;
  lastStrikeEffect: StrikeVisualEffect | null;
  sendLand: (lineId: string, reverse: boolean) => void;
  upgradeLandLineRail: (lineId: string) => void;
  startScenario: (scenarioId: string, faction: Faction, diplomacyMode?: DiplomacyMode) => void;
  declareWar: (targetFaction: Faction) => void;
  returnToTitle: () => void;
  setSpeed: (speed: GameSpeed) => void;
  tickDay: () => void;
  selectBase: (baseId: string | null) => void;
  selectFleet: (fleetId: string | null) => void;
  selectDivision: (divisionId: string | null) => void;
  setActivePanel: (panel: GameState['activePanel']) => void;

  // Fleet commands
  dispatchFleet: (
    fleetId: string,
    targetBaseId: string,
    mission: FleetMission,
    autoLoop?: boolean
  ) => void;
  dispatchFleetToSea: (fleetId: string, x: number, y: number) => void;
  startTacticalTargeting: (
    fleetId: string,
    type: TacticalOrderType,
    airstrikeMode?: AirstrikeMode
  ) => void;
  startBaseAirstrikeTargeting: (baseId: string, airstrikeMode?: AirstrikeMode) => void;
  startBaseFerryTargeting: (baseId: string, modelId?: string, count?: number) => void;
  setBaseFerryParams: (modelId: string, count?: number) => void;
  setTacticalAirstrikeMode: (mode: AirstrikeMode) => void;
  setTacticalCustomSortie: (stock: AircraftStock | null) => void;
  cancelTacticalTargeting: () => void;
  executeTacticalStrike: (
    targetKind: 'BASE' | 'FLEET',
    targetId: string,
    overrideStock?: AircraftStock | null
  ) => boolean;
  setFleetStandingOrder: (fleetId: string, order: StandingOrder | null) => void;
  embarkDivision: (fleetId: string, divisionId: string) => void;
  disembarkDivision: (fleetId: string, divisionId: string) => void;
  assignAdmiral: (fleetId: string, admiralId: string | null) => void;
  createFleet: (name: string, baseId: string) => void;
  disbandFleet: (fleetId: string) => void;
  transferShipToFleet: (shipId: string, targetFleetId: string | null) => void;
  repairShip: (shipId: string) => void;

  // Shipyard & Tech & Weapon Designer
  buildShip: (blueprintId: string, customName: string, baseId: string) => void;
  startResearch: (techId: string) => void;
  designShip: (input: ShipDesignInput) => ShipBlueprint | null;
  deleteCustomShipBlueprint: (blueprintId: string) => void;
  designAircraft: (input: AircraftDesignInput) => AircraftModel | null;
  setActiveCustomAircraft: (role: AircraftRole, modelId: string | null) => void;
  deleteCustomAircraftModel: (modelId: string) => void;
  designTank: (input: TankDesignInput) => TankBlueprint | null;
  deleteCustomTankBlueprint: (blueprintId: string) => void;
  buildCustomTankRegiment: (blueprintId: string, baseId: string) => void;

  // Base & Army actions
  upgradeBaseFacility: (
    baseId: string,
    facility: BaseFacilityKey
  ) => void;
  recruitBaseAircraft: (baseId: string, type: 'fighters' | 'bombers', count: number) => void;
  produceBaseAircraftModel: (baseId: string, modelId: string, count: number) => void;
  ferryBaseAircraft: (fromBaseId: string, toBaseId: string, modelId: string, count: number) => boolean;
  ferryBaseAircraftBatch: (fromBaseId: string, toBaseId: string, stock: AircraftStock) => boolean;
  autoRefillCarrierFromBase: (fleetId: string, shipId?: string) => void;
  transferShipAircraft: (shipId: string, baseId: string, modelId: string, delta: number) => void;
  transferTransportAircraft: (fleetId: string, baseId: string, modelId: string, delta: number) => void;
  produceBaseSupplies: (baseId: string, type: 'ammo' | 'fuel') => void;
  buildRegiment: (type: RegimentType, baseId: string) => void;
  createDivision: (name: string, baseId: string, regimentIds?: string[]) => void;
  assignRegimentToDivision: (regimentId: string, divisionId: string | null) => void;
  dispatchDivision: (divisionId: string, targetBaseId: string) => void;
  setDivisionStandingOrder: (divisionId: string, order: StandingOrder | null) => void;

  // Air Transport & Airborne Operations
  executeBaseAirlift: (
    fromBaseId: string,
    toBaseId: string,
    cargoFilter: CargoResourceKey[],
    maxTransports?: number,
    escortFighters?: number
  ) => AirliftResult;
  upsertAirBridge: (bridge: Omit<AirBridge, 'id'> & { id?: string }) => void;
  removeAirBridge: (bridgeId: string) => void;
  toggleAirBridge: (bridgeId: string) => void;
  launchAirborneOperation: (
    divisionId: string,
    targetBaseId: string,
    escortFighters?: number
  ) => AirborneOperationResult;

  // Battle
  stepBattle: (stance?: TacticalStance, landTactic?: LandTactic) => void;
  commitAmphibiousBattle: (tactical: AmphibiousTacticalState) => void;
  commitAirstrikeBattle: (tactical: AirstrikeTacticalState) => void;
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
  tacticalTargeting: null,
  lastStrikeEffect: null,
  sendLand: (id, reverse) => set(state => dispatchLand(state, id, reverse)),

  upgradeLandLineRail: (lineId) => {
    const state = get();
    const line = LAND_LINES.find((l) => l.id === lineId);
    if (!line || line.depot || !controlsLine(line, state.bases, state.playerFaction)) return;

    const currentStates = state.landLineStates ?? createInitialLandLineStates();
    const lineState = currentStates[lineId] ?? { id: lineId, railLevel: line.initialRailLevel };
    if (lineState.upgradingDaysLeft && lineState.upgradingDaysLeft > 0) return;

    const cost = getRailUpgradeCost(line, getLineRailLevel(currentStates, lineId));
    if (!cost) return;

    const fState = state.factions[state.playerFaction];
    if (fState.resources.funds < cost.funds) return;

    const fromBase = state.bases[line.from];
    const toBase = state.bases[line.to];
    if (!fromBase?.stockpile || !toBase?.stockpile) return;

    const availableSteel = fromBase.stockpile.steel + toBase.stockpile.steel;
    if (availableSteel < cost.steel) return;

    const takeFromOrigin = Math.min(fromBase.stockpile.steel, cost.steel);
    const takeFromDest = cost.steel - takeFromOrigin;

    const nextBases = {
      ...state.bases,
      [fromBase.id]: {
        ...fromBase,
        stockpile: { ...fromBase.stockpile, steel: fromBase.stockpile.steel - takeFromOrigin },
      },
      [toBase.id]: {
        ...toBase,
        stockpile: { ...toBase.stockpile, steel: toBase.stockpile.steel - takeFromDest },
      },
    };
    const nextFactions = {
      ...state.factions,
      [state.playerFaction]: {
        ...fState,
        resources: {
          ...fState.resources,
          funds: fState.resources.funds - cost.funds,
        },
      },
    };

    set({
      bases: nextBases,
      factions: syncFactionResourceTotals(nextFactions, nextBases),
      landLineStates: {
        ...currentStates,
        [lineId]: {
          ...lineState,
          upgradingDaysLeft: cost.buildDays,
        },
      },
    });
  },

  startScenario: (scenarioId, faction, diplomacyMode = 'HISTORICAL') => {
    const next = createInitialGameState(scenarioId, faction, diplomacyMode);
    set({ ...next, tacticalTargeting: null, lastStrikeEffect: null });
  },

  declareWar: (targetFaction) => {
    const state = get();
    const res = declareWarPair(
      state.warPairs,
      state.scenarioId,
      state.playerFaction,
      targetFaction
    );
    if (!res.changed) return;
    const dateStr = formatGameDate(state.startDate, state.dayCount);
    const playerName = getFactionName(state.playerFaction);
    const targetName = getFactionName(targetFaction);
    const warTitle = i18n.t('telegrams.declareWarTitle', {
      aggressor: playerName,
      target: targetName,
    });
    const warBody = i18n.t('telegrams.declareWarBody', {
      aggressor: playerName,
      target: targetName,
    });
    set({
      warPairs: res.warPairs,
      telegrams: [
        {
          id: `tg_war_${state.playerFaction}_${targetFaction}_${Date.now()}`,
          day: state.dayCount,
          dateStr,
          title: warTitle,
          body: warBody,
          category: 'COUNCIL' as const,
          read: false,
        },
        ...state.telegrams,
      ].slice(0, 60),
      rumors: pushRumor(
        state.rumors,
        createWorldNewsItem(
          state.dayCount,
          dateStr,
          warTitle,
          warBody,
          'WORLD',
          targetFaction
        )
      ),
    });
  },

  returnToTitle: () => {
    set({ screen: 'TITLE', speed: 0, tacticalTargeting: null, lastStrikeEffect: null });
  },

  setSpeed: (speed) => set({ speed }),

  tickDay: () => {
    const current = get();
    if (current.screen !== 'PLAYING' || current.speed === 0) return;
    set(advanceOneDay(current));
  },

  selectBase: (baseId) =>
    set((state) => ({
      selectedBaseId: baseId,
      activePanel: baseId ? 'BASE' : 'NONE',
      tacticalTargeting:
        state.tacticalTargeting && state.tacticalTargeting.baseId === baseId
          ? state.tacticalTargeting
          : null,
    })),

  selectFleet: (fleetId) =>
    set((state) => ({
      selectedFleetId: fleetId,
      activePanel: fleetId ? 'FLEET' : 'NONE',
      tacticalTargeting:
        state.tacticalTargeting && state.tacticalTargeting.fleetId === fleetId
          ? state.tacticalTargeting
          : null,
    })),

  selectDivision: (divisionId) =>
    set({
      selectedDivisionId: divisionId,
      activePanel: divisionId ? 'ARMY' : 'NONE',
      tacticalTargeting: null,
    }),

  setActivePanel: (panel) =>
    set(() => ({
      activePanel: panel,
      ...(panel === 'FLEET'
        ? { selectedFleetId: null, tacticalTargeting: null }
        : panel === 'BASE'
        ? { selectedBaseId: null, tacticalTargeting: null }
        : panel === 'ARMY'
        ? { selectedDivisionId: null, tacticalTargeting: null }
        : {}),
    })),

  dispatchFleet: (fleetId, targetBaseId, mission, autoLoop = false) => {
    const state = get();
    const fleet = state.fleets[fleetId];
    const targetBase = state.bases[targetBaseId];
    if (!fleet || !targetBase || fleet.faction !== state.playerFaction) return;
    if (isNeutral(fleet.faction, targetBase.faction, state.scenarioId, state.warPairs)) return;
    if (fleet.baseId && fleet.baseId === targetBaseId) return;

    // If docked at a base, plot sea-lane route; if already in open sea, sail directly to target base!
    const route = fleet.baseId
      ? findSeaRoute(state.bases, fleet.baseId, targetBaseId, fleet.faction, state.scenarioId, state.warPairs)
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

  startTacticalTargeting: (fleetId, type, airstrikeMode = 'ALL') => {
    const state = get();
    const fleet = state.fleets[fleetId];
    if (!fleet || fleet.faction !== state.playerFaction || fleet.shipIds.length === 0) return;
    set({
      selectedFleetId: fleetId,
      tacticalTargeting: { type, fleetId, airstrikeMode },
    });
  },

  startBaseAirstrikeTargeting: (baseId, airstrikeMode = 'ALL') => {
    const state = get();
    const base = state.bases[baseId];
    if (!base || base.faction !== state.playerFaction || base.airfieldLevel < 1) return;
    set({
      selectedBaseId: baseId,
      tacticalTargeting: { type: 'BASE_AIRSTRIKE', baseId, airstrikeMode },
    });
  },

  startBaseFerryTargeting: (baseId, modelId, count) => {
    const state = get();
    const base = state.bases[baseId];
    if (!base || base.faction !== state.playerFaction || base.airfieldLevel < 1) return;
    set({
      selectedBaseId: baseId,
      tacticalTargeting: {
        type: 'BASE_FERRY',
        baseId,
        airstrikeMode: 'ALL',
        ferryModelId: modelId,
        ferryCount: count,
      },
    });
  },

  setBaseFerryParams: (modelId, count) => {
    set((state) =>
      state.tacticalTargeting && state.tacticalTargeting.type === 'BASE_FERRY'
        ? {
            tacticalTargeting: {
              ...state.tacticalTargeting,
              ferryModelId: modelId,
              ferryCount: count,
            },
          }
        : {}
    );
  },

  setTacticalAirstrikeMode: (mode) => {
    set((state) =>
      state.tacticalTargeting
        ? {
            tacticalTargeting: {
              ...state.tacticalTargeting,
              airstrikeMode: mode,
              customSortieStock: null,
            },
          }
        : {}
    );
  },

  setTacticalCustomSortie: (stock) => {
    set((state) =>
      state.tacticalTargeting
        ? {
            tacticalTargeting: {
              ...state.tacticalTargeting,
              customSortieStock: stock ? normalizeAircraftStock(stock) : null,
            },
          }
        : {}
    );
  },

  cancelTacticalTargeting: () => set({ tacticalTargeting: null }),

  executeTacticalStrike: (targetKind, targetId, overrideStock) => {
    const state = get();
    const targeting = state.tacticalTargeting;
    if (!targeting) return false;

    if (targeting.type === 'BASE_FERRY') {
      if (targetKind !== 'BASE' || !targeting.baseId) return false;
      if (overrideStock) {
        const ok = get().ferryBaseAircraftBatch(targeting.baseId, targetId, overrideStock);
        if (ok) {
          set({ tacticalTargeting: null });
        }
        return ok;
      }
      if (!targeting.ferryModelId) return false;
      const fromBase = state.bases[targeting.baseId];
      if (!fromBase) return false;
      const avail = fromBase.aircraftStock?.[targeting.ferryModelId] ?? 0;
      const reqCount =
        targeting.ferryCount && targeting.ferryCount > 0 ? targeting.ferryCount : avail;
      if (reqCount <= 0) return false;
      const ok = get().ferryBaseAircraft(
        targeting.baseId,
        targetId,
        targeting.ferryModelId,
        reqCount
      );
      if (ok) {
        set({ tacticalTargeting: null });
      }
      return ok;
    }

    if (targeting.type === 'BASE_AIRSTRIKE') {
      if (!targeting.baseId) return false;
      const nextState = initiateBaseAirstrikeBattle(
        state,
        targeting.baseId,
        targetKind,
        targetId,
        targeting.airstrikeMode,
        overrideStock ?? targeting.customSortieStock
      );
      if (!nextState) return false;
      set({
        ...nextState,
        tacticalTargeting: null,
      });
      return true;
    }

    if (!targeting.fleetId) return false;
    if (targeting.type === 'SHELL' && targetKind !== 'FLEET') return false;
    if (targeting.type === 'SHORE_BOMBARD' && targetKind !== 'BASE') return false;

    if (targeting.type === 'SHORE_BOMBARD') {
      const nextState = initiateDirectShoreBombardmentBattle(state, targeting.fleetId, targetId);
      if (!nextState) return false;
      set({
        ...nextState,
        tacticalTargeting: null,
      });
      return true;
    }

    if (targeting.type === 'AIRSTRIKE') {
      const nextState = initiateDirectAirstrikeBattle(
        state,
        targeting.fleetId,
        targetKind,
        targetId,
        targeting.airstrikeMode,
        overrideStock ?? targeting.customSortieStock
      );
      if (!nextState) return false;
      set({
        ...nextState,
        tacticalTargeting: null,
      });
      return true;
    }

    const outcome = executeDirectBombardment(state, targeting.fleetId, targetKind, targetId);

    if (!outcome) return false;

    set({
      ...outcome.nextState,
      speed: outcome.battle ? 0 : outcome.nextState.speed,
      activeBattle: outcome.battle ?? outcome.nextState.activeBattle,
      tacticalTargeting: null,
      lastStrikeEffect: outcome.effect,
    });
    return true;
  },

  setFleetStandingOrder: (fleetId, order) => {
    const state = get();
    const fleet = state.fleets[fleetId];
    if (!fleet || fleet.faction !== state.playerFaction) return;
    set({
      fleets: {
        ...state.fleets,
        [fleetId]: {
          ...fleet,
          standingOrder: order,
          standingOrderLeg: order?.enabled ? fleet.standingOrderLeg ?? null : null,
          autoSupplyLoop: order?.enabled ? null : fleet.autoSupplyLoop,
        },
      },
    });
  },

  embarkDivision: (fleetId, divisionId) => {
    const state = get();
    const fleet = state.fleets[fleetId];
    const div = state.divisions?.[divisionId];
    if (!fleet || !div) return;
    if (fleet.faction !== state.playerFaction || div.faction !== state.playerFaction) return;
    if (!fleet.baseId || div.baseId !== fleet.baseId || div.embarkedFleetId) return;
    const lstCap = getFleetLstCapacity(fleet, state.ships);
    const currentEmbarked = fleet.embarkedDivisionIds ?? [];
    if (currentEmbarked.length >= lstCap || currentEmbarked.includes(divisionId)) return;

    const nextRegiments = { ...(state.regiments ?? {}) };
    for (const rid of div.regimentIds) {
      if (nextRegiments[rid]) {
        nextRegiments[rid] = { ...nextRegiments[rid], baseId: null };
      }
    }

    set({
      fleets: {
        ...state.fleets,
        [fleetId]: {
          ...fleet,
          embarkedDivisionIds: [...currentEmbarked, divisionId],
        },
      },
      divisions: {
        ...state.divisions,
        [divisionId]: {
          ...div,
          baseId: null,
          embarkedFleetId: fleetId,
          mission: 'IDLE',
          route: [],
          activeLineId: null,
          standingOrderLeg: null,
        },
      },
      regiments: nextRegiments,
    });
  },

  disembarkDivision: (fleetId, divisionId) => {
    const state = get();
    const fleet = state.fleets[fleetId];
    const div = state.divisions?.[divisionId];
    if (!fleet || !div || !fleet.baseId) return;
    const base = state.bases[fleet.baseId];
    if (!base || base.faction !== state.playerFaction) return;
    const currentEmbarked = fleet.embarkedDivisionIds ?? [];
    if (!currentEmbarked.includes(divisionId)) return;

    const nextRegiments = { ...(state.regiments ?? {}) };
    for (const rid of div.regimentIds) {
      if (nextRegiments[rid]) {
        nextRegiments[rid] = { ...nextRegiments[rid], baseId: base.id };
      }
    }

    set({
      fleets: {
        ...state.fleets,
        [fleetId]: {
          ...fleet,
          embarkedDivisionIds: currentEmbarked.filter((id) => id !== divisionId),
        },
      },
      divisions: {
        ...state.divisions,
        [divisionId]: {
          ...div,
          baseId: base.id,
          originBaseId: base.id,
          embarkedFleetId: null,
          mission: 'IDLE',
        },
      },
      regiments: nextRegiments,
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

  disbandFleet: (fleetId) => {
    const state = get();
    const patch = disbandFleetToReserve(state, fleetId);
    if (!patch) return;
    set({
      ...patch,
      ...(state.tacticalTargeting?.fleetId === fleetId ? { tacticalTargeting: null } : {}),
    });
  },

  transferShipToFleet: (shipId, targetFleetId) => {
    const state = get();
    const patch = transferShipToFleetState(state, shipId, targetFleetId);
    if (!patch) return;
    set(patch);
  },

  repairShip: (shipId) => {
    const state = get();
    const ship = state.ships[shipId];
    if (!ship || ship.status !== 'ACTIVE' || ship.hp >= ship.maxHp) return;
    const base = ship.baseId ? state.bases[ship.baseId] : null;
    if (!base || base.faction !== state.playerFaction || !base.stockpile) return;
    const missingHp = ship.maxHp - ship.hp;
    const steelCost = Math.round(missingHp * 0.6);
    if (base.stockpile.steel < steelCost) return;

    const days = Math.max(2, Math.ceil(missingHp / 40));
    const nextBases = {
      ...state.bases,
      [base.id]: {
        ...base,
        stockpile: {
          ...base.stockpile,
          steel: base.stockpile.steel - steelCost,
        },
      },
    };
    set({
      ships: {
        ...state.ships,
        [shipId]: { ...ship, status: 'REPAIRING', daysRemaining: days },
      },
      bases: nextBases,
      factions: syncFactionResourceTotals(state.factions, nextBases),
    });
  },

  buildShip: (blueprintId, customName, baseId) => {
    const state = get();
    const fState = state.factions[state.playerFaction];
    const bp = getBlueprint(blueprintId, fState.customShipBlueprints);
    const base = state.bases[baseId];
    if (!base || base.faction !== state.playerFaction || !base.stockpile) return;
    if (base.portLevel < getRequiredPortLevel(bp.shipClass)) return;
    if ((base.industryLevel ?? 1) < getRequiredIndustryLevelForShip(bp.shipClass)) return;

    const tech = getFactionTechBonuses(fState.completedTechIds);
    const costMult = Math.max(0.5, 1 - tech.productionCost / 100);
    const daysMult = Math.max(0.5, 1 - tech.buildSpeed / 100);
    const reqFunds = Math.round(bp.buildCost.funds * costMult);
    const reqSteel = Math.round(bp.buildCost.steel * costMult);
    const reqOil = Math.round(bp.buildCost.oil * costMult);
    const reqAlum = Math.round(bp.buildCost.aluminum * costMult);
    const reqDays = Math.max(3, Math.round(bp.buildDays * daysMult));

    if (
      fState.resources.funds < reqFunds ||
      base.stockpile.steel < reqSteel ||
      base.stockpile.oil < reqOil ||
      base.stockpile.aluminum < reqAlum
    ) {
      return;
    }

    const newShip = createShipFromBlueprint(
      bp,
      customName.trim() ||
        i18n.t('panels.shipyard.defaultNewShipName', { className: getBlueprintClassName(bp) }),
      {
        baseId,
        status: 'BUILDING',
        daysRemaining: reqDays,
        exp: 20,
        emptyAirWing: bp.airCapacity > 0,
      }
    );

    const nextBases = {
      ...state.bases,
      [baseId]: {
        ...base,
        stockpile: {
          steel: base.stockpile.steel - reqSteel,
          oil: base.stockpile.oil - reqOil,
          aluminum: base.stockpile.aluminum - reqAlum,
        },
      },
    };
    const nextFactions = {
      ...state.factions,
      [state.playerFaction]: {
        ...fState,
        resources: {
          ...fState.resources,
          funds: fState.resources.funds - reqFunds,
        },
      },
    };

    set({
      ships: { ...state.ships, [newShip.id]: newShip },
      bases: nextBases,
      factions: syncFactionResourceTotals(nextFactions, nextBases),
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

  designShip: (input) => {
    const state = get();
    const fState = state.factions[state.playerFaction];
    const preview = previewShipDesign(
      state.playerFaction,
      input,
      fState.completedTechIds
    );
    if (!preview.valid || fState.resources.funds < preview.designFee) return null;

    const existing = fState.customShipBlueprints ?? [];
    set({
      factions: {
        ...state.factions,
        [state.playerFaction]: {
          ...fState,
          resources: {
            ...fState.resources,
            funds: fState.resources.funds - preview.designFee,
          },
          customShipBlueprints: [...existing, preview.blueprint],
        },
      },
    });
    return preview.blueprint;
  },

  deleteCustomShipBlueprint: (blueprintId) => {
    const state = get();
    const fState = state.factions[state.playerFaction];
    const existing = fState.customShipBlueprints ?? [];
    set({
      factions: {
        ...state.factions,
        [state.playerFaction]: {
          ...fState,
          customShipBlueprints: existing.filter((b) => b.id !== blueprintId),
        },
      },
    });
  },

  designAircraft: (input) => {
    const state = get();
    const fState = state.factions[state.playerFaction];
    const preview = previewAircraftDesign(
      state.playerFaction,
      input,
      fState.completedTechIds
    );
    if (!preview.valid || fState.resources.funds < preview.designFee) return null;

    const existing = fState.customAircraftModels ?? [];
    const activeMap = { ...(fState.activeCustomAircraftIds ?? {}) };
    // Auto-adopt newly designed aircraft for its role
    activeMap[preview.model.role] = preview.model.id;

    set({
      factions: {
        ...state.factions,
        [state.playerFaction]: {
          ...fState,
          resources: {
            ...fState.resources,
            funds: fState.resources.funds - preview.designFee,
          },
          customAircraftModels: [...existing, preview.model],
          activeCustomAircraftIds: activeMap,
        },
      },
    });
    return preview.model;
  },

  setActiveCustomAircraft: (role, modelId) => {
    const state = get();
    const fState = state.factions[state.playerFaction];
    const activeMap = { ...(fState.activeCustomAircraftIds ?? {}) };
    if (modelId === null) {
      delete activeMap[role];
    } else {
      const exists = (fState.customAircraftModels ?? []).some(
        (m) => m.id === modelId && m.role === role
      );
      if (!exists) return;
      activeMap[role] = modelId;
    }
    set({
      factions: {
        ...state.factions,
        [state.playerFaction]: {
          ...fState,
          activeCustomAircraftIds: activeMap,
        },
      },
    });
  },

  deleteCustomAircraftModel: (modelId) => {
    const state = get();
    const fState = state.factions[state.playerFaction];
    const existing = fState.customAircraftModels ?? [];
    const activeMap = { ...(fState.activeCustomAircraftIds ?? {}) };
    for (const [role, id] of Object.entries(activeMap)) {
      if (id === modelId) {
        delete activeMap[role as AircraftRole];
      }
    }
    set({
      factions: {
        ...state.factions,
        [state.playerFaction]: {
          ...fState,
          customAircraftModels: existing.filter((m) => m.id !== modelId),
          activeCustomAircraftIds: activeMap,
        },
      },
    });
  },

  designTank: (input) => {
    const state = get();
    const fState = state.factions[state.playerFaction];
    const preview = previewTankDesign(
      state.playerFaction,
      input,
      fState.completedTechIds
    );
    if (!preview.valid || fState.resources.funds < preview.designFee) return null;

    const existing = fState.customTankBlueprints ?? [];
    set({
      factions: {
        ...state.factions,
        [state.playerFaction]: {
          ...fState,
          resources: {
            ...fState.resources,
            funds: fState.resources.funds - preview.designFee,
          },
          customTankBlueprints: [...existing, preview.blueprint],
        },
      },
    });
    return preview.blueprint;
  },

  deleteCustomTankBlueprint: (blueprintId) => {
    const state = get();
    const fState = state.factions[state.playerFaction];
    const existing = fState.customTankBlueprints ?? [];
    set({
      factions: {
        ...state.factions,
        [state.playerFaction]: {
          ...fState,
          customTankBlueprints: existing.filter((b) => b.id !== blueprintId),
        },
      },
    });
  },

  buildCustomTankRegiment: (blueprintId, baseId) => {
    const state = get();
    const base = state.bases[baseId];
    const fState = state.factions[state.playerFaction];
    const bp = (fState.customTankBlueprints ?? []).find((b) => b.id === blueprintId);
    if (!bp || !base || base.faction !== state.playerFaction || !base.stockpile) return;
    if ((base.factoryLevel ?? 0) < bp.requiredFactoryLevel) return;

    const tech = getFactionTechBonuses(fState.completedTechIds);
    const costMult = Math.max(0.5, 1 - tech.productionCost / 100);
    const daysMult = Math.max(0.5, 1 - tech.buildSpeed / 100);
    const reqFunds = Math.round(bp.buildCost.funds * costMult);
    const reqSteel = Math.round(bp.buildCost.steel * costMult);
    const reqOil = Math.round(bp.buildCost.oil * costMult);
    const reqAlum = Math.round(bp.buildCost.aluminum * costMult);
    const reqDays = Math.max(3, Math.round(bp.buildDays * daysMult));

    if (
      fState.resources.funds < reqFunds ||
      base.stockpile.steel < reqSteel ||
      base.stockpile.oil < reqOil ||
      base.stockpile.aluminum < reqAlum
    ) {
      return;
    }

    const reg = createRegimentFromTankBlueprint(bp, {
      baseId,
      status: 'BUILDING',
      daysRemaining: reqDays,
    });
    const nextBases = {
      ...state.bases,
      [baseId]: {
        ...base,
        stockpile: {
          steel: base.stockpile.steel - reqSteel,
          oil: base.stockpile.oil - reqOil,
          aluminum: base.stockpile.aluminum - reqAlum,
        },
      },
    };
    const nextFactions = {
      ...state.factions,
      [state.playerFaction]: {
        ...fState,
        resources: {
          ...fState.resources,
          funds: fState.resources.funds - reqFunds,
        },
      },
    };
    set({
      regiments: { ...(state.regiments ?? {}), [reg.id]: reg },
      bases: nextBases,
      factions: syncFactionResourceTotals(nextFactions, nextBases),
    });
  },

  upgradeBaseFacility: (baseId, facility) => {
    const state = get();
    const base = state.bases[baseId];
    const fState = state.factions[state.playerFaction];
    if (!base || base.faction !== state.playerFaction || !base.stockpile) return;

    const cost = getFacilityUpgradeCost(base, facility);
    if (!cost) return;
    if (fState.resources.funds < cost.funds || base.stockpile.steel < cost.steel) return;

    const nextLevel = (base[facility] ?? 0) + 1;
    const upgradedBase = {
      ...base,
      [facility]: nextLevel,
      stockpile: {
        ...base.stockpile,
        steel: base.stockpile.steel - cost.steel,
      },
    };
    if (facility === 'depotLevel') {
      upgradedBase.maxStockpile = getBaseMaxStockpile(upgradedBase);
      upgradedBase.maxFood = getBaseMaxFood(upgradedBase);
      upgradedBase.maxFuel = Math.round(upgradedBase.maxFuel * 1.25);
      upgradedBase.maxAmmo = Math.round(upgradedBase.maxAmmo * 1.25);
    }

    const nextBases = {
      ...state.bases,
      [baseId]: upgradedBase,
    };
    const nextFactions = {
      ...state.factions,
      [state.playerFaction]: {
        ...fState,
        resources: {
          ...fState.resources,
          funds: fState.resources.funds - cost.funds,
        },
      },
    };

    set({
      bases: nextBases,
      factions: syncFactionResourceTotals(nextFactions, nextBases),
    });
  },

  recruitBaseAircraft: (baseId, type, count) => {
    const state = get();
    const base = state.bases[baseId];
    const fState = state.factions[state.playerFaction];
    const spec = BASE_AIRCRAFT_PRODUCTION[type];
    if (!base || base.faction !== state.playerFaction || !base.stockpile) return;
    if (base.airfieldLevel < spec.requiredAirfieldLevel) return;
    if ((base.industryLevel ?? 1) < spec.requiredIndustryLevel) return;
    const costFunds = Math.round((spec.funds / spec.count) * count);
    const costAl = Math.round((spec.aluminum / spec.count) * count);
    if (fState.resources.funds < costFunds || base.stockpile.aluminum < costAl) return;

    const nextBases = {
      ...state.bases,
      [baseId]: {
        ...base,
        landFighters: type === 'fighters' ? base.landFighters + count : base.landFighters,
        landBombers: type === 'bombers' ? base.landBombers + count : base.landBombers,
        stockpile: {
          ...base.stockpile,
          aluminum: base.stockpile.aluminum - costAl,
        },
      },
    };
    const nextFactions = {
      ...state.factions,
      [state.playerFaction]: {
        ...fState,
        resources: {
          ...fState.resources,
          funds: fState.resources.funds - costFunds,
        },
      },
    };

    set({
      bases: nextBases,
      factions: syncFactionResourceTotals(nextFactions, nextBases),
    });
  },

  produceBaseAircraftModel: (baseId, modelId, count) => {
    const state = get();
    const rawBase = state.bases[baseId];
    const fState = state.factions[state.playerFaction];
    if (!rawBase || rawBase.faction !== state.playerFaction || !rawBase.stockpile) return;
    if (rawBase.airfieldLevel < 1 || count <= 0) return;

    const model = findAircraftModel(modelId, fState.customAircraftModels);
    if (!model || model.faction !== state.playerFaction || model.role === 'SEAPLANE') return;
    if (model.requiredTechId && !fState.completedTechIds.includes(model.requiredTechId)) return;

    const reqInd = getAircraftRequiredIndustryLevel(model);
    if ((rawBase.industryLevel ?? 1) < reqInd) return;

    const base = hydrateBaseAircraftStock(
      rawBase,
      fState.completedTechIds,
      fState.customAircraftModels,
      fState.activeCustomAircraftIds
    );
    const maxCap = getBaseMaxAircraft(base);
    const curTotal = getAircraftStockTotal(base.aircraftStock);
    const actualCount = Math.min(count, Math.max(0, maxCap - curTotal));
    if (actualCount <= 0) return;

    const techBonuses = getFactionTechBonuses(fState.completedTechIds);
    const costMult = Math.max(0.5, 1 - techBonuses.productionCost / 100);
    const unit = getAircraftUnitCost(model);
    const costFunds = Math.round(unit.funds * actualCount * costMult);
    const costAl = Math.round(unit.aluminum * actualCount * costMult);

    if (fState.resources.funds < costFunds || rawBase.stockpile.aluminum < costAl) return;

    const nextStock = { ...(base.aircraftStock ?? {}) };
    nextStock[model.id] = (nextStock[model.id] ?? 0) + actualCount;

    const updatedBase = syncBaseAircraftCounts(
      {
        ...base,
        aircraftStock: nextStock,
        stockpile: {
          ...rawBase.stockpile,
          aluminum: rawBase.stockpile.aluminum - costAl,
        },
      },
      fState.customAircraftModels
    );

    const nextBases = { ...state.bases, [baseId]: updatedBase };
    const nextFactions = {
      ...state.factions,
      [state.playerFaction]: {
        ...fState,
        resources: {
          ...fState.resources,
          funds: fState.resources.funds - costFunds,
        },
      },
    };

    set({
      bases: nextBases,
      factions: syncFactionResourceTotals(nextFactions, nextBases),
    });
  },

  ferryBaseAircraft: (fromBaseId, toBaseId, modelId, count) => {
    const state = get();
    const rawFrom = state.bases[fromBaseId];
    const rawTo = state.bases[toBaseId];
    const fState = state.factions[state.playerFaction];
    if (!rawFrom || !rawTo || fromBaseId === toBaseId || count <= 0) return false;
    if (rawFrom.faction !== state.playerFaction || rawTo.faction !== state.playerFaction) return false;
    if (rawTo.airfieldLevel < 1) return false;

    const model = findAircraftModel(modelId, fState.customAircraftModels);
    if (!model || model.role === 'SEAPLANE') return false;

    const dist = getDistance(rawFrom.x, rawFrom.y, rawTo.x, rawTo.y);
    if (dist > model.combatRadiusPx) return false;

    const fromBase = hydrateBaseAircraftStock(
      rawFrom,
      fState.completedTechIds,
      fState.customAircraftModels,
      fState.activeCustomAircraftIds
    );
    const toBase = hydrateBaseAircraftStock(
      rawTo,
      fState.completedTechIds,
      fState.customAircraftModels,
      fState.activeCustomAircraftIds
    );

    const avail = fromBase.aircraftStock?.[modelId] ?? 0;
    const toRoom = Math.max(0, getBaseMaxAircraft(toBase) - getAircraftStockTotal(toBase.aircraftStock));
    const moveCount = Math.min(count, avail, toRoom);
    if (moveCount <= 0) return false;

    // Small fuel cost at origin base (2 fuel per ferried aircraft)
    const fuelCost = Math.max(1, moveCount * 2);
    if (fromBase.fuel < fuelCost) return false;

    const nextFromStock = { ...(fromBase.aircraftStock ?? {}) };
    nextFromStock[modelId] = avail - moveCount;
    const nextToStock = { ...(toBase.aircraftStock ?? {}) };
    nextToStock[modelId] = (nextToStock[modelId] ?? 0) + moveCount;

    const updatedFrom = syncBaseAircraftCounts(
      {
        ...fromBase,
        fuel: fromBase.fuel - fuelCost,
        aircraftStock: nextFromStock,
      },
      fState.customAircraftModels
    );
    const updatedTo = syncBaseAircraftCounts(
      {
        ...toBase,
        aircraftStock: nextToStock,
      },
      fState.customAircraftModels
    );

    set({
      bases: {
        ...state.bases,
        [fromBaseId]: updatedFrom,
        [toBaseId]: updatedTo,
      },
      lastStrikeEffect: {
        id: Date.now(),
        type: 'BASE_FERRY',
        fromX: rawFrom.x,
        fromY: rawFrom.y,
        toX: rawTo.x,
        toY: rawTo.y,
        label: i18n.t('tactical.effects.ferryLabel', { count: moveCount }),
        timestamp: Date.now(),
      },
    });
    return true;
  },

  ferryBaseAircraftBatch: (fromBaseId, toBaseId, stock) => {
    const state = get();
    const rawFrom = state.bases[fromBaseId];
    const rawTo = state.bases[toBaseId];
    const fState = state.factions[state.playerFaction];
    if (!rawFrom || !rawTo || fromBaseId === toBaseId) return false;
    if (rawFrom.faction !== state.playerFaction || rawTo.faction !== state.playerFaction) return false;
    if (rawTo.airfieldLevel < 1) return false;

    const fromBase = hydrateBaseAircraftStock(
      rawFrom,
      fState.completedTechIds,
      fState.customAircraftModels,
      fState.activeCustomAircraftIds
    );
    const toBase = hydrateBaseAircraftStock(
      rawTo,
      fState.completedTechIds,
      fState.customAircraftModels,
      fState.activeCustomAircraftIds
    );

    const dist = getDistance(rawFrom.x, rawFrom.y, rawTo.x, rawTo.y);
    let remainingRoom = Math.max(
      0,
      getBaseMaxAircraft(toBase) - getAircraftStockTotal(toBase.aircraftStock)
    );
    let remainingFuel = fromBase.fuel;

    const nextFromStock = { ...(fromBase.aircraftStock ?? {}) };
    const nextToStock = { ...(toBase.aircraftStock ?? {}) };
    let totalMoved = 0;

    for (const [modelId, reqRaw] of Object.entries(normalizeAircraftStock(stock))) {
      if (remainingRoom <= 0 || remainingFuel < 2) break;
      const model = findAircraftModel(modelId, fState.customAircraftModels);
      if (!model || model.role === 'SEAPLANE') continue;
      if (dist > model.combatRadiusPx) continue;
      const avail = nextFromStock[modelId] ?? 0;
      const maxByFuel = Math.floor(remainingFuel / 2);
      const moveCount = Math.min(reqRaw, avail, remainingRoom, maxByFuel);
      if (moveCount <= 0) continue;
      nextFromStock[modelId] = avail - moveCount;
      nextToStock[modelId] = (nextToStock[modelId] ?? 0) + moveCount;
      remainingRoom -= moveCount;
      remainingFuel -= moveCount * 2;
      totalMoved += moveCount;
    }

    if (totalMoved <= 0) return false;

    const updatedFrom = syncBaseAircraftCounts(
      {
        ...fromBase,
        fuel: remainingFuel,
        aircraftStock: nextFromStock,
      },
      fState.customAircraftModels
    );
    const updatedTo = syncBaseAircraftCounts(
      {
        ...toBase,
        aircraftStock: nextToStock,
      },
      fState.customAircraftModels
    );

    set({
      bases: {
        ...state.bases,
        [fromBaseId]: updatedFrom,
        [toBaseId]: updatedTo,
      },
      lastStrikeEffect: {
        id: Date.now(),
        type: 'BASE_FERRY',
        fromX: rawFrom.x,
        fromY: rawFrom.y,
        toX: rawTo.x,
        toY: rawTo.y,
        label: i18n.t('tactical.effects.ferryLabel', { count: totalMoved }),
        timestamp: Date.now(),
      },
    });
    return true;
  },

  autoRefillCarrierFromBase: (fleetId, shipId) => {
    const state = get();
    const fleet = state.fleets[fleetId];
    const fState = state.factions[state.playerFaction];
    if (!fleet || fleet.faction !== state.playerFaction || !fleet.baseId) return;
    const rawBase = state.bases[fleet.baseId];
    if (!rawBase || rawBase.faction !== state.playerFaction) return;

    let curBase = hydrateBaseAircraftStock(
      rawBase,
      fState.completedTechIds,
      fState.customAircraftModels,
      fState.activeCustomAircraftIds
    );
    const nextShips = { ...state.ships };
    let changed = false;

    const targetIds = shipId ? [shipId] : fleet.shipIds;
    for (const sid of targetIds) {
      if (!fleet.shipIds.includes(sid)) continue;
      const rawShip = nextShips[sid];
      if (!rawShip || rawShip.status !== 'ACTIVE' || rawShip.airWing.maxCapacity <= 0) continue;
      const hydShip = hydrateShipAirWingStock(
        rawShip,
        fState.completedTechIds,
        fState.customAircraftModels,
        fState.activeCustomAircraftIds
      );
      const res = refillCarrierFromBaseHangar(hydShip, curBase, fState.customAircraftModels);
      if (res.addedCount > 0 || res.swappedCount > 0) {
        nextShips[sid] = res.ship;
        curBase = res.base;
        changed = true;
      }
    }

    if (!changed) return;
    set({
      ships: nextShips,
      bases: { ...state.bases, [curBase.id]: curBase },
    });
  },

  transferShipAircraft: (shipId, baseId, modelId, delta) => {
    const state = get();
    const rawShip = state.ships[shipId];
    const rawBase = state.bases[baseId];
    const fState = state.factions[state.playerFaction];
    if (!rawShip || !rawBase || delta === 0) return;
    if (rawShip.faction !== state.playerFaction || rawBase.faction !== state.playerFaction) return;
    if (rawShip.airWing.maxCapacity <= 0) return;

    // Must be docked at baseId (either directly via ship.baseId or via fleet.baseId)
    const fleet = rawShip.fleetId ? state.fleets[rawShip.fleetId] : null;
    const dockedBaseId = fleet ? fleet.baseId : rawShip.baseId;
    if (dockedBaseId !== baseId) return;

    const ship = hydrateShipAirWingStock(
      rawShip,
      fState.completedTechIds,
      fState.customAircraftModels,
      fState.activeCustomAircraftIds
    );
    const base = hydrateBaseAircraftStock(
      rawBase,
      fState.completedTechIds,
      fState.customAircraftModels,
      fState.activeCustomAircraftIds
    );

    const shipStock = { ...(ship.airWing.stock ?? {}) };
    const baseStock = { ...(base.aircraftStock ?? {}) };

    let nextExp = ship.exp;

    if (delta > 0) {
      // Base -> Ship (only carrier-capable aircraft may embark on carriers)
      const model = findAircraftModel(modelId, fState.customAircraftModels);
      if (!model || !isCarrierCapableRole(model.role)) return;
      const avail = baseStock[modelId] ?? 0;
      const shipCur = getAircraftStockTotal(shipStock);
      const room = Math.max(0, ship.airWing.maxCapacity - shipCur);
      const move = Math.min(delta, avail, room);
      if (move <= 0) return;
      baseStock[modelId] = avail - move;
      shipStock[modelId] = (shipStock[modelId] ?? 0) + move;
      const nextTotal = shipCur + move;
      if (nextTotal > 0 && ship.exp > 10) {
        const newRatio = move / nextTotal;
        nextExp = Math.max(10, Math.round(ship.exp * (1 - newRatio * 0.55) + 10 * (newRatio * 0.55)));
      }
    } else {
      // Ship -> Base
      const want = Math.abs(delta);
      const avail = shipStock[modelId] ?? 0;
      const baseCur = getAircraftStockTotal(baseStock);
      const room = Math.max(0, getBaseMaxAircraft(base) - baseCur);
      const move = Math.min(want, avail, room);
      if (move <= 0) return;
      shipStock[modelId] = avail - move;
      baseStock[modelId] = (baseStock[modelId] ?? 0) + move;
    }

    const updatedShip = {
      ...ship,
      exp: nextExp,
      airWing: syncAirWingCounts({ ...ship.airWing, stock: shipStock }, fState.customAircraftModels),
    };
    const updatedBase = syncBaseAircraftCounts(
      { ...base, aircraftStock: baseStock },
      fState.customAircraftModels
    );

    set({
      ships: { ...state.ships, [shipId]: updatedShip },
      bases: { ...state.bases, [baseId]: updatedBase },
    });
  },

  transferTransportAircraft: (fleetId, baseId, modelId, delta) => {
    const state = get();
    const fleet = state.fleets[fleetId];
    const rawBase = state.bases[baseId];
    const fState = state.factions[state.playerFaction];
    if (!fleet || !rawBase || delta === 0) return;
    if (fleet.faction !== state.playerFaction || rawBase.faction !== state.playerFaction) return;
    if (fleet.baseId !== baseId) return;

    const transportCap = getFleetTransportAircraftCapacity(fleet, state.ships);
    if (transportCap <= 0) return;

    const base = hydrateBaseAircraftStock(
      rawBase,
      fState.completedTechIds,
      fState.customAircraftModels,
      fState.activeCustomAircraftIds
    );

    const cargoStock = normalizeAircraftStock(fleet.cargoAircraft);
    const baseStock = { ...(base.aircraftStock ?? {}) };

    if (delta > 0) {
      // Base -> AO transport fleet
      const avail = baseStock[modelId] ?? 0;
      const curCargo = getAircraftStockTotal(cargoStock);
      const room = Math.max(0, transportCap - curCargo);
      const move = Math.min(delta, avail, room);
      if (move <= 0) return;
      baseStock[modelId] = avail - move;
      cargoStock[modelId] = (cargoStock[modelId] ?? 0) + move;
    } else {
      // AO transport fleet -> Base
      const want = Math.abs(delta);
      const avail = cargoStock[modelId] ?? 0;
      const baseCur = getAircraftStockTotal(baseStock);
      const room = Math.max(0, getBaseMaxAircraft(base) - baseCur);
      const move = Math.min(want, avail, room);
      if (move <= 0) return;
      cargoStock[modelId] = avail - move;
      baseStock[modelId] = (baseStock[modelId] ?? 0) + move;
    }

    const updatedBase = syncBaseAircraftCounts(
      { ...base, aircraftStock: baseStock },
      fState.customAircraftModels
    );

    set({
      fleets: {
        ...state.fleets,
        [fleetId]: {
          ...fleet,
          cargoAircraft: normalizeAircraftStock(cargoStock),
        },
      },
      bases: { ...state.bases, [baseId]: updatedBase },
    });
  },

  produceBaseSupplies: (baseId, type) => {
    const state = get();
    const base = state.bases[baseId];
    const fState = state.factions[state.playerFaction];
    const spec = BASE_SUPPLY_PRODUCTION[type];
    if (!base || base.faction !== state.playerFaction || !base.stockpile) return;
    if ((base.industryLevel ?? 1) < spec.requiredIndustryLevel) return;
    if (type === 'ammo' && base.ammo >= base.maxAmmo) return;
    if (type === 'fuel' && base.fuel >= base.maxFuel) return;
    if (
      fState.resources.funds < spec.funds ||
      base.stockpile.steel < spec.steel ||
      base.stockpile.oil < spec.oil
    ) {
      return;
    }

    const nextBases = {
      ...state.bases,
      [baseId]: {
        ...base,
        ammo: type === 'ammo' ? Math.min(base.maxAmmo, base.ammo + spec.amount) : base.ammo,
        fuel: type === 'fuel' ? Math.min(base.maxFuel, base.fuel + spec.amount) : base.fuel,
        stockpile: {
          ...base.stockpile,
          steel: base.stockpile.steel - spec.steel,
          oil: base.stockpile.oil - spec.oil,
        },
      },
    };
    const nextFactions = {
      ...state.factions,
      [state.playerFaction]: {
        ...fState,
        resources: {
          ...fState.resources,
          funds: fState.resources.funds - spec.funds,
        },
      },
    };

    set({
      bases: nextBases,
      factions: syncFactionResourceTotals(nextFactions, nextBases),
    });
  },

  buildRegiment: (type, baseId) => {
    const state = get();
    const base = state.bases[baseId];
    const fState = state.factions[state.playerFaction];
    const spec = REGIMENT_SPECS[type];
    if (!base || base.faction !== state.playerFaction || !base.stockpile) return;
    if ((base.factoryLevel ?? 0) < spec.requiredFactoryLevel) return;

    const tech = getFactionTechBonuses(fState.completedTechIds);
    const costMult = Math.max(0.5, 1 - tech.productionCost / 100);
    const daysMult = Math.max(0.5, 1 - tech.buildSpeed / 100);
    const reqFunds = Math.round(spec.buildCost.funds * costMult);
    const reqSteel = Math.round(spec.buildCost.steel * costMult);
    const reqOil = Math.round(spec.buildCost.oil * costMult);
    const reqAlum = Math.round(spec.buildCost.aluminum * costMult);
    const reqDays = Math.max(3, Math.round(spec.buildDays * daysMult));

    if (
      fState.resources.funds < reqFunds ||
      base.stockpile.steel < reqSteel ||
      base.stockpile.oil < reqOil ||
      base.stockpile.aluminum < reqAlum
    ) {
      return;
    }

    const reg = createRegiment(type, state.playerFaction, {
      baseId,
      status: 'BUILDING',
      daysRemaining: reqDays,
    });
    const nextBases = {
      ...state.bases,
      [baseId]: {
        ...base,
        stockpile: {
          steel: base.stockpile.steel - reqSteel,
          oil: base.stockpile.oil - reqOil,
          aluminum: base.stockpile.aluminum - reqAlum,
        },
      },
    };
    const nextFactions = {
      ...state.factions,
      [state.playerFaction]: {
        ...fState,
        resources: {
          ...fState.resources,
          funds: fState.resources.funds - reqFunds,
        },
      },
    };
    set({
      regiments: { ...(state.regiments ?? {}), [reg.id]: reg },
      bases: nextBases,
      factions: syncFactionResourceTotals(nextFactions, nextBases),
    });
  },

  createDivision: (name, baseId, regimentIds = []) => {
    const state = get();
    const base = state.bases[baseId];
    if (!base || base.faction !== state.playerFaction) return;
    const id = `div_${state.playerFaction.toLowerCase()}_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const validIds = regimentIds
      .filter((rid) => {
        const r = state.regiments?.[rid];
        return r && r.faction === state.playerFaction && r.status === 'ACTIVE' && r.baseId === baseId && !r.divisionId;
      })
      .slice(0, MAX_REGIMENTS_PER_DIVISION);

    const nextRegiments = { ...(state.regiments ?? {}) };
    for (const rid of validIds) {
      nextRegiments[rid] = { ...nextRegiments[rid], divisionId: id };
    }

    const div: ArmyDivision = {
      id,
      name: name.trim() || `${getBaseName(base)}å¸«åœ˜`,
      faction: state.playerFaction,
      regimentIds: validIds,
      mission: 'IDLE',
      baseId,
      originBaseId: baseId,
      targetBaseId: null,
      activeLineId: null,
      legDaysTotal: 0,
      legDaysRemaining: 0,
      route: [],
      fuel: 200,
      maxFuel: 200,
      ammo: 200,
      maxAmmo: 200,
    };
    const stats = getDivisionStats(div, nextRegiments);
    div.maxFuel = stats.maxFuel;
    div.fuel = Math.min(stats.maxFuel, base.fuel);
    div.maxAmmo = stats.maxAmmo;
    div.ammo = Math.min(stats.maxAmmo, base.ammo);

    set({
      regiments: nextRegiments,
      divisions: { ...(state.divisions ?? {}), [id]: div },
    });
  },

  assignRegimentToDivision: (regimentId, divisionId) => {
    const state = get();
    const reg = state.regiments?.[regimentId];
    if (!reg || reg.faction !== state.playerFaction || reg.status !== 'ACTIVE') return;

    const nextDivisions = { ...(state.divisions ?? {}) };
    if (reg.divisionId && nextDivisions[reg.divisionId]) {
      const oldDiv = nextDivisions[reg.divisionId];
      nextDivisions[reg.divisionId] = {
        ...oldDiv,
        regimentIds: oldDiv.regimentIds.filter((id) => id !== regimentId),
      };
    }

    let nextBaseId = reg.baseId;
    if (divisionId && nextDivisions[divisionId]) {
      const targetDiv = nextDivisions[divisionId];
      if (targetDiv.regimentIds.length >= MAX_REGIMENTS_PER_DIVISION) return;
      if (targetDiv.baseId && reg.baseId && targetDiv.baseId !== reg.baseId) return;
      nextDivisions[divisionId] = {
        ...targetDiv,
        regimentIds: [...targetDiv.regimentIds, regimentId],
      };
      nextBaseId = targetDiv.baseId ?? reg.baseId;
    }

    set({
      divisions: nextDivisions,
      regiments: {
        ...state.regiments,
        [regimentId]: { ...reg, divisionId, baseId: nextBaseId },
      },
    });
  },

  dispatchDivision: (divisionId, targetBaseId) => {
    const state = get();
    const div = state.divisions?.[divisionId];
    if (!div || div.faction !== state.playerFaction || !div.baseId) return;
    if (div.baseId === targetBaseId) return;
    const stats = getDivisionStats(div, state.regiments ?? {});
    if (stats.activeCount === 0) return;

    const targetBase = state.bases[targetBaseId];
    if (!targetBase) return;

    let route: string[] = [];
    let mission: ArmyDivision['mission'] = 'MARCH';

    if (isHostile(targetBase.faction, div.faction, state.scenarioId, state.warPairs)) {
      const directLine = findConnectingLine(div.baseId, targetBaseId);
      if (!directLine) return;
      route = [targetBaseId];
      mission = 'ATTACK';
    } else if (targetBase.faction === div.faction) {
      const path = findLandRoute(state.bases, div.baseId, targetBaseId, div.faction, state.landLineStates);
      if (path.length < 2) return;
      route = path.slice(1);
      mission = 'MARCH';
    } else {
      return;
    }

    const firstLine = findConnectingLine(div.baseId, route[0]);
    if (!firstLine) return;
    const railLv = getLineRailLevel(state.landLineStates, firstLine.id);
    const legDays = getDivisionLegDays(firstLine, railLv, div, state.regiments ?? {});

    set({
      divisions: {
        ...state.divisions,
        [divisionId]: {
          ...div,
          mission,
          originBaseId: div.baseId,
          targetBaseId,
          baseId: null,
          route,
          activeLineId: firstLine.id,
          legDaysTotal: legDays,
          legDaysRemaining: legDays,
          standingOrderLeg: null,
        },
      },
    });
  },

  setDivisionStandingOrder: (divisionId, order) => {
    const state = get();
    const div = state.divisions?.[divisionId];
    if (!div || div.faction !== state.playerFaction) return;
    set({
      divisions: {
        ...state.divisions,
        [divisionId]: {
          ...div,
          standingOrder: order,
          standingOrderLeg: order?.enabled ? div.standingOrderLeg ?? null : null,
        },
      },
    });
  },

  stepBattle: (stance, landTactic) => {
    const state = get();
    if (!state.activeBattle) return;
    const updated = advanceBattlePhase(state, stance, landTactic);
    set({ activeBattle: updated });
  },

  commitAmphibiousBattle: (tactical) => {
    const state = get();
    if (!state.activeBattle) return;
    const updated = commitAmphibiousTacticalToBattle(state.activeBattle, tactical);
    const base = updated.baseId ? state.bases[updated.baseId] : null;
    if (base) {
      if (tactical.outcome === 'BOMBARD_COMPLETE') {
        updated.logs.push({
          phase: 'LAND',
          text: i18n.t('battle.logs.shoreBombardComplete', {
            base: getBaseName(base),
            dmg: Math.round(tactical.baseDamageDealt),
            garrison: Math.round(tactical.garrisonDamageDealt),
          }),
          highlight: updated.attackerFaction,
        });
      } else if (tactical.outcome === 'CAPTURED') {
        updated.logs.push({
          phase: 'LAND',
          text: i18n.t('battle.logs.baseCaptured', {
            base: getBaseName(base),
            faction: updated.attackerFaction,
          }),
          highlight: 'CRITICAL',
        });
      } else if (tactical.outcome === 'WITHDRAWN') {
        updated.logs.push({
          phase: 'LAND',
          text: i18n.t('battle.logs.landWithdraw', {
            faction: updated.attackerFaction,
            base: getBaseName(base),
            troops: updated.landBattle?.attackerTroops ?? 0,
          }),
          highlight: 'NEUTRAL',
        });
      } else {
        updated.logs.push({
          phase: 'LAND',
          text: i18n.t('battle.logs.landRepulsed', {
            base: getBaseName(base),
            defFaction: updated.defenderFaction,
            remDef: updated.landBattle?.defenderTroops ?? 0,
          }),
          highlight: updated.defenderFaction,
        });
      }
    }
    set({ activeBattle: updated });
  },

  commitAirstrikeBattle: (tactical) => {
    const state = get();
    if (!state.activeBattle) return;
    const updated = commitAirstrikeTacticalToBattle(state.activeBattle, tactical);
    const av = updated.airstrikeVisual;
    const cfg = updated.airstrikeConfig;
    const sunkNote =
      av && av.sunkNames.length > 0
        ? i18n.t('tactical.telegrams.sunkNote', { ships: av.sunkNames.join('、') })
        : '';

    updated.logs.push({
      phase: 'AIR',
      text:
        tactical.targetKind === 'BASE'
          ? i18n.t('battle.logs.airstrikeTacticalCompleteBase', {
              source: av?.sourceName ?? '',
              target: av?.targetName ?? updated.locationName,
              dmg: av?.totalDamage ?? 0,
              garrison: av?.garrisonDamage ?? 0,
              fuel: av?.fuelBurned ?? 0,
              ammo: av?.ammoBurned ?? 0,
              enemyAirLost: av?.enemyPlanesLost ?? 0,
              planesLost: av?.planesLost ?? 0,
              sunkNote,
            })
          : i18n.t('battle.logs.airstrikeTacticalCompleteFleet', {
              source: av?.sourceName ?? '',
              target: av?.targetName ?? updated.locationName,
              dmg: av?.totalDamage ?? 0,
              sunkNote,
              planesLost: av?.planesLost ?? 0,
            }),
      highlight: av && av.sunkNames.length > 0 ? 'CRITICAL' : updated.attackerFaction,
    });

    const strikeEffect = cfg
      ? {
          id: Date.now(),
          type: (cfg.sourceKind === 'BASE' ? 'BASE_AIRSTRIKE' : 'AIRSTRIKE') as
            | 'BASE_AIRSTRIKE'
            | 'AIRSTRIKE',
          fromX: cfg.originX,
          fromY: cfg.originY,
          toX: updated.locationX,
          toY: updated.locationY,
          label: i18n.t('tactical.effects.airstrikeLabel', { dmg: av?.totalDamage ?? 0 }),
          timestamp: Date.now(),
        }
      : state.lastStrikeEffect;

    set({
      activeBattle: updated,
      lastStrikeEffect: strikeEffect,
    });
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
        landLineStates: state.landLineStates,
        ships: state.ships,
        fleets: state.fleets,
        regiments: state.regiments,
        divisions: state.divisions,
        admirals: state.admirals,
        telegrams: state.telegrams,
        rumors: state.rumors ?? [],
        activeBattle: state.activeBattle,
        selectedBaseId: state.selectedBaseId,
        selectedFleetId: state.selectedFleetId,
        selectedDivisionId: state.selectedDivisionId,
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
      parsed.landLineStates = {
        ...createInitialLandLineStates(),
        ...(parsed.landLineStates ?? {}),
      };
      parsed.regiments ??= {};
      parsed.divisions ??= {};
      parsed.airBridges ??= [];
      parsed.rumors ??= createInitialRumors(
        parsed,
        formatGameDate(parsed.startDate, parsed.dayCount ?? 1)
      );
      parsed.selectedDivisionId ??= null;
      if (parsed.factions) {
        for (const fState of Object.values(parsed.factions)) {
          if (fState?.customAircraftModels) {
            fState.customAircraftModels = fState.customAircraftModels.map((m) => ({
              ...m,
              combatRadiusPx: kmToMapPx(m.combatRadiusKm),
            }));
          }
        }
      }
      if ((parsed.activePanel as string) === 'SHIPYARD' || (parsed.activePanel as string) === 'LOGISTICS') {
        parsed.activePanel = 'BASE';
      }
      if ((parsed.activePanel as string) === 'INTEL') {
        parsed.activePanel = 'TELEGRAM';
      }
      for (const migFac of ['USSR', 'RM', 'ROC', 'FRA'] as Faction[]) {
        if (!parsed.factions[migFac]) {
          const initial = createInitialGameState(parsed.scenarioId, migFac);
          parsed.factions[migFac] = initial.factions[migFac];
          parsed.factions[migFac].currentOperation = null;
          for (const base of Object.values(initial.bases)) {
            if (base.faction === migFac) parsed.bases[base.id] = base;
            else if (parsed.bases[base.id]) parsed.bases[base.id].neighbors = base.neighbors;
          }
          for (const fleet of Object.values(initial.fleets)) {
            if (fleet.faction !== migFac) continue;
            parsed.fleets[fleet.id] = { ...fleet, detected: false };
            for (const id of fleet.shipIds) parsed.ships[id] = initial.ships[id];
          }
          for (const admiral of Object.values(initial.admirals)) {
            if (admiral.faction === migFac) parsed.admirals[admiral.id] = admiral;
          }
          for (const div of Object.values(initial.divisions)) {
            if (div.faction !== migFac) continue;
            parsed.divisions[div.id] = div;
            for (const rid of div.regimentIds) parsed.regiments[rid] = initial.regiments[rid];
          }
        }
      }
      // Older saves used hand-placed ports. Keep ships at sea at their saved positions.
      for (const { id, x, y } of BASE_TEMPLATES) {
        if (parsed.bases[id]) Object.assign(parsed.bases[id], { x, y });
      }
      for (const [id, b] of Object.entries(parsed.bases)) {
        const econ = hydrateBaseEconomy(b, parsed.scenarioId === 'iron_ocean_1943');
        const fac = parsed.factions[econ.faction];
        parsed.bases[id] = hydrateBaseAircraftStock(
          econ,
          fac?.completedTechIds ?? [],
          fac?.customAircraftModels,
          fac?.activeCustomAircraftIds
        );
      }
      for (const [sid, sh] of Object.entries(parsed.ships)) {
        if (sh.airWing.maxCapacity > 0) {
          const fac = parsed.factions[sh.faction];
          parsed.ships[sid] = hydrateShipAirWingStock(
            sh,
            fac?.completedTechIds ?? [],
            fac?.customAircraftModels,
            fac?.activeCustomAircraftIds
          );
        }
      }
      parsed.factions = syncFactionResourceTotals(parsed.factions, parsed.bases);
      for (const fleet of Object.values(parsed.fleets)) {
        const port = fleet.baseId && parsed.bases[fleet.baseId];
        if (port) Object.assign(fleet, { x: port.x, y: port.y });
      }
      if (!parsed.diplomacyMode) {
        parsed.diplomacyMode = 'HISTORICAL';
      }
      if (!parsed.warPairs) {
        parsed.warPairs = getInitialWarPairs(parsed.scenarioId);
      }
      if (!parsed.triggeredDiplomacyEvents) {
        parsed.triggeredDiplomacyEvents = [];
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

  executeBaseAirlift: (fromBaseId, toBaseId, cargoFilter, maxTransports = 0, escortFighters = 0) => {
    const state = get();
    const res = executeManualAirlift(
      state,
      fromBaseId,
      toBaseId,
      cargoFilter,
      maxTransports,
      escortFighters
    );
    if (res.ok) {
      set({
        ...res.nextState,
        lastStrikeEffect: res.effect ?? state.lastStrikeEffect,
      });
    }
    return res;
  },

  upsertAirBridge: (bridgeInput) => {
    const state = get();
    const list = [...(state.airBridges ?? [])];
    const id = bridgeInput.id ?? `ab_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const nextBridge: AirBridge = { ...bridgeInput, id };
    const idx = list.findIndex((b) => b.id === id);
    if (idx >= 0) {
      list[idx] = nextBridge;
    } else {
      list.push(nextBridge);
    }
    set({ airBridges: list });
  },

  removeAirBridge: (bridgeId) => {
    const state = get();
    set({ airBridges: (state.airBridges ?? []).filter((b) => b.id !== bridgeId) });
  },

  toggleAirBridge: (bridgeId) => {
    const state = get();
    set({
      airBridges: (state.airBridges ?? []).map((b) =>
        b.id === bridgeId ? { ...b, enabled: !b.enabled } : b
      ),
    });
  },

  launchAirborneOperation: (divisionId, targetBaseId, escortFighters = 0) => {
    const state = get();
    const res = executeAirborneOperation(state, divisionId, targetBaseId, escortFighters);
    if (res.ok) {
      set({
        ...res.nextState,
        lastStrikeEffect: res.effect ?? state.lastStrikeEffect,
      });
    }
    return res;
  },
}));
