import i18n from '../i18n';
import { getBaseName } from '../i18n/helpers';
import { CouncilState, FACTION_META, GameState, isHostile, Resources } from '../types/game';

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

export function finalizeCouncil(
  state: GameState,
  targetBaseId: string | null
): GameState {
  if (!state.council) return state;

  const faction = state.playerFaction;
  const fState = state.factions[faction];
  const shareRatio = state.council.navyShare / 100;
  const pool = state.council.quarterlyPool;

  const granted: Resources = {
    funds: Math.round(pool.funds * shareRatio),
    steel: Math.round(pool.steel * shareRatio),
    oil: Math.round(pool.oil * shareRatio),
    aluminum: Math.round(pool.aluminum * shareRatio),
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

  // Also replenish HQ fuel & ammo slightly from quarterly allocation
  const hqId = FACTION_META[faction].hqBaseId;
  const bases = { ...state.bases };
  if (bases[hqId]) {
    bases[hqId] = {
      ...bases[hqId],
      fuel: Math.min(bases[hqId].maxFuel, bases[hqId].fuel + Math.round(granted.oil * 0.6)),
      ammo: Math.min(bases[hqId].maxAmmo, bases[hqId].ammo + Math.round(granted.steel * 0.45)),
    };
  }

  return {
    ...state,
    bases,
    factions: {
      ...state.factions,
      [faction]: {
        ...fState,
        navyBudgetShare: state.council.navyShare,
        resources: {
          funds: fState.resources.funds + granted.funds,
          steel: fState.resources.steel + granted.steel,
          oil: fState.resources.oil + granted.oil,
          aluminum: fState.resources.aluminum + granted.aluminum,
        },
        currentOperation: newOp,
      },
    },
    council: null,
  };
}
