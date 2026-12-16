import i18n from '../i18n';
import { getBaseName } from '../i18n/helpers';
import { CouncilState, FACTION_META, GameState, isHostile, Resources } from '../types/game';
import { syncFactionResourceTotals } from './economy';

export function createCouncilSession(state: GameState): CouncilState {
  const faction = state.playerFaction;
  const fState = state.factions[faction];
  const quarter = Math.floor((state.dayCount - 1) / 90) + 1;

  // Compute quarterly national pool based on controlled bases
  const ownedBases = Object.values(state.bases).filter((b) => b.faction === faction);
  const quarterlyPool: Resources = {
    funds: ownedBases.reduce((a, b) => a + b.dailyOutput.funds * 45, 2500),
    steel: ownedBases.reduce((a, b) => a + b.dailyOutput.steel * 40, 2000),
    oil: ownedBases.reduce((a, b) => a + b.dailyOutput.oil * 40, 2200),
    aluminum: ownedBases.reduce((a, b) => a + b.dailyOutput.aluminum * 35, 1000),
  };

  const navyShare = fState.navyBudgetShare;
  const armyShare = 100 - navyShare;

  const enemyBases = Object.values(state.bases)
    .filter((b) => isHostile(b.faction, faction, state.scenarioId))
    .sort((a, b) => b.strategicValue - a.strategicValue);

  return {
    isOpen: true,
    quarter,
    armyShare,
    navyShare,
    negotiationAttemptsLeft: 3,
    negotiationLog: [i18n.t(`council.openingLog.${faction}`, { quarter })],
    proposedOperationTargetId: enemyBases[0]?.id ?? null,
    budgetAllocated: false,
    quarterlyPool,
  };
}

export type NegotiationTactic = 'PERSUADE' | 'POLITICAL_PRESSURE' | 'COMPROMISE';

export function negotiateCouncil(
  state: GameState,
  tactic: NegotiationTactic
): GameState {
  if (!state.council || state.council.negotiationAttemptsLeft <= 0) return state;

  const faction = state.playerFaction;
  const fState = state.factions[faction];
  const council = { ...state.council, negotiationLog: [...state.council.negotiationLog] };

  // Highest politics admiral of player faction
  const topPolitics = Object.values(state.admirals)
    .filter((a) => a.faction === faction)
    .reduce((max, a) => Math.max(max, a.politics), 60);

  let politicalCapital = fState.politicalCapital;
  let delta = 0;

  if (tactic === 'PERSUADE') {
    const roll = ((state.dayCount * 31 + council.negotiationAttemptsLeft * 17) % 100);
    const successThreshold = Math.min(90, topPolitics - 8);
    if (roll < successThreshold) {
      delta = 7;
      council.negotiationLog.push(i18n.t('council.logs.persuadeSuccess', { delta }));
    } else {
      delta = -2;
      council.negotiationLog.push(i18n.t('council.logs.persuadeFail', { delta }));
    }
  } else if (tactic === 'POLITICAL_PRESSURE') {
    if (politicalCapital < 15) {
      council.negotiationLog.push(i18n.t('council.logs.pressureNoPolitics'));
      return { ...state, council };
    }
    politicalCapital -= 15;
    delta = 10;
    council.negotiationLog.push(i18n.t('council.logs.pressureSuccess', { delta }));
  } else if (tactic === 'COMPROMISE') {
    politicalCapital = Math.min(100, politicalCapital + 12);
    delta = -3;
    council.negotiationLog.push(i18n.t('council.logs.compromise'));
    council.quarterlyPool = {
      ...council.quarterlyPool,
      oil: council.quarterlyPool.oil + 1500,
    };
  }

  council.navyShare = Math.max(30, Math.min(72, council.navyShare + delta));
  council.armyShare = 100 - council.navyShare;
  council.negotiationAttemptsLeft -= 1;

  return {
    ...state,
    council,
    factions: {
      ...state.factions,
      [faction]: {
        ...fState,
        politicalCapital,
        navyBudgetShare: council.navyShare,
      },
    },
  };
}

export function setCouncilBudgetShare(state: GameState, navyShare: number): GameState {
  if (!state.council) return state;
  const clamped = Math.max(25, Math.min(75, Math.round(navyShare)));
  const faction = state.playerFaction;
  const fState = state.factions[faction];
  const council = {
    ...state.council,
    navyShare: clamped,
    armyShare: 100 - clamped,
    negotiationLog: [
      ...state.council.negotiationLog,
      i18n.t('council.logs.directAllocate', { navy: clamped, army: 100 - clamped }),
    ],
  };
  return {
    ...state,
    council,
    factions: {
      ...state.factions,
      [faction]: {
        ...fState,
        navyBudgetShare: clamped,
      },
    },
  };
}

export function finalizeCouncil(
  state: GameState,
  targetBaseId: string | null
): GameState {
  if (!state.council) return state;

  const faction = state.playerFaction;
  const fState = state.factions[faction];
  const navyRatio = state.council.navyShare / 100;
  const armyRatio = state.council.armyShare / 100;
  const pool = state.council.quarterlyPool;

  // As Supreme High Command, the entire armed forces receives the full quarterly pool,
  // shaped by the Navy vs Army strategic priority split.
  const granted: Resources = {
    funds: Math.round(pool.funds * (0.7 + navyRatio * 0.25 + armyRatio * 0.25)),
    steel: Math.round(pool.steel * (0.55 + navyRatio * 0.65)),
    oil: Math.round(pool.oil * (0.55 + navyRatio * 0.65)),
    aluminum: Math.round(pool.aluminum * (0.6 + navyRatio * 0.5)),
  };

  const targetBase = targetBaseId ? state.bases[targetBaseId] : null;
  const newOp = targetBase
    ? {
        id: `op_${faction}_${state.dayCount}`,
        title: i18n.t('hud.opCapture', { base: getBaseName(targetBase) }),
        targetBaseId: targetBase.id,
        type: 'CAPTURE' as const,
        deadlineDay: state.dayCount + 90,
        rewardFunds: 5500,
        rewardPoliticalCapital: 20,
        status: 'ACTIVE' as const,
      }
    : fState.currentOperation;

  // Replenish HQ fuel & ammo, and reinforce ammo at friendly bases proportional to Army share
  const hqId = FACTION_META[faction].hqBaseId;
  const bases = { ...state.bases };
  const armyAmmoBonus = Math.round(armyRatio * 300);
  for (const b of Object.values(bases)) {
    if (b.faction === faction) {
      bases[b.id] = {
        ...b,
        ammo: Math.min(b.maxAmmo, b.ammo + armyAmmoBonus),
      };
    }
  }
  const deliveryBase =
    (bases[hqId]?.faction === faction ? bases[hqId] : null) ??
    Object.values(bases).find((b) => b.faction === faction) ??
    null;

  if (deliveryBase) {
    const stock = deliveryBase.stockpile ?? { steel: 0, oil: 0, aluminum: 0 };
    const cap = deliveryBase.maxStockpile ?? { steel: 99999, oil: 99999, aluminum: 99999 };
    bases[deliveryBase.id] = {
      ...deliveryBase,
      fuel: Math.min(deliveryBase.maxFuel, deliveryBase.fuel + Math.round(granted.oil * 0.6)),
      ammo: Math.min(deliveryBase.maxAmmo, deliveryBase.ammo + Math.round(granted.steel * 0.45)),
      stockpile: {
        steel: Math.min(cap.steel, stock.steel + granted.steel),
        oil: Math.min(cap.oil, stock.oil + granted.oil),
        aluminum: Math.min(cap.aluminum, stock.aluminum + granted.aluminum),
      },
    };
  }

  const updatedFactions = {
    ...state.factions,
    [faction]: {
      ...fState,
      navyBudgetShare: state.council.navyShare,
      resources: {
        ...fState.resources,
        funds: fState.resources.funds + granted.funds,
      },
      currentOperation: newOp,
    },
  };

  return {
    ...state,
    bases,
    factions: syncFactionResourceTotals(updatedFactions, bases),
    council: null,
  };
}
