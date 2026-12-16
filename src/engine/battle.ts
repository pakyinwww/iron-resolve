import {
  applyLossesToBaseAircraft,
  applyRoleLossesToShip,
  findAircraftModel,
  getActiveAircraftModel,
  hydrateBaseAircraftStock,
  hydrateShipAirWingStock,
  syncAirWingCounts,
  syncBaseAircraftCounts,
} from '../data/aircraft';
import { formatGameDate } from '../data/scenarios';
import { TECH_TREE } from '../data/tech';
import i18n from '../i18n';
import {
  getBaseName,
  getFleetName,
  getShipNameByString,
  getWeatherLabel,
} from '../i18n/helpers';
import {
  Admiral,
  ALL_FACTIONS,
  getAlliance,
  Alliance,
  Base,
  BattleLogEntry,
  BattleShipSnapshot,
  BattleState,
  Faction,
  FACTION_META,
  GameState,
  LandBattleState,
  LandTactic,
  Ship,
  TacticalStance,
} from '../types/game';

export interface TechBonusSummary {
  recon: number;
  nightCombat: number;
  airAttack: number;
  aa: number;
  firepower: number;
  torpedo: number;
  command: number;
  intel: number;
  ambush: number;
  groundAttack: number;
  groundArmor: number;
  productionCost: number;
  buildSpeed: number;
  economyOutput: number;
}

export function getFactionTechBonuses(completedTechIds: string[]): TechBonusSummary {
  const sum: TechBonusSummary = {
    recon: 0,
    nightCombat: 0,
    airAttack: 0,
    aa: 0,
    firepower: 0,
    torpedo: 0,
    command: 0,
    intel: 0,
    ambush: 0,
    groundAttack: 0,
    groundArmor: 0,
    productionCost: 0,
    buildSpeed: 0,
    economyOutput: 0,
  };
  for (const techId of completedTechIds) {
    const node = TECH_TREE.find((t) => t.id === techId);
    if (!node) continue;
    sum.recon += node.bonuses.recon ?? 0;
    sum.nightCombat += node.bonuses.nightCombat ?? 0;
    sum.airAttack += node.bonuses.airAttack ?? 0;
    sum.aa += node.bonuses.aa ?? 0;
    sum.firepower += node.bonuses.firepower ?? 0;
    sum.torpedo += node.bonuses.torpedo ?? 0;
    sum.command += node.bonuses.command ?? 0;
    sum.intel += node.bonuses.intel ?? 0;
    sum.ambush += node.bonuses.ambush ?? 0;
    sum.groundAttack += node.bonuses.groundAttack ?? 0;
    sum.groundArmor += node.bonuses.groundArmor ?? 0;
    sum.productionCost += node.bonuses.productionCost ?? 0;
    sum.buildSpeed += node.bonuses.buildSpeed ?? 0;
    sum.economyOutput += node.bonuses.economyOutput ?? 0;
  }
  return sum;
}

function makeShipSnapshots(ships: Ship[]): BattleShipSnapshot[] {
  return ships
    .filter((s) => s.status === 'ACTIVE' && s.hp > 0)
    .map((s) => ({
      shipId: s.id,
      name: s.name,
      shipClass: s.shipClass,
      hp: s.hp,
      maxHp: s.maxHp,
      hpBefore: s.hp,
      planesBefore:
        s.airWing.fighters + s.airWing.diveBombers + s.airWing.torpedoBombers,
      planesAfter:
        s.airWing.fighters + s.airWing.diveBombers + s.airWing.torpedoBombers,
      sunk: false,
      damageDealt: 0,
    }));
}

function calcFleetRecon(
  ships: Ship[],
  admiral: Admiral | null,
  tech: TechBonusSummary,
  base: Base | null,
  faction?: Faction,
  completedTechIds: string[] = []
): number {
  const seaplaneMult = faction
    ? getActiveAircraftModel(faction, 'SEAPLANE', completedTechIds).attackPower
    : 1.0;
  let score = 15;
  for (const s of ships) {
    if (s.status !== 'ACTIVE' || s.hp <= 0) continue;
    if (s.shipClass === 'CV' || s.shipClass === 'CVL') score += 18;
    else if (s.shipClass === 'CA' || s.shipClass === 'CL') score += 5;
    else if (s.shipClass === 'SS') score += 10;
    else score += 3;

    const seaplanes = s.airWing.seaplanes ?? 0;
    if (seaplanes > 0) {
      score += Math.round(seaplanes * 4 * seaplaneMult);
    }
  }
  if (admiral) {
    score += Math.round(admiral.command * 0.25 + admiral.air * 0.15);
  }
  if (base) {
    score += base.airfieldLevel * 10;
  }
  score = Math.round(score * (1 + (tech.recon + tech.intel * 0.4) / 100));
  return score;
}

function calcFleetAsw(
  snaps: BattleShipSnapshot[],
  ships: Record<string, Ship>,
  faction: Faction,
  completedTechIds: string[]
): { aswPower: number; seaplaneCount: number; ddCount: number } {
  const seaplaneMult = getActiveAircraftModel(faction, 'SEAPLANE', completedTechIds).attackPower;
  let aswPower = 0;
  let seaplaneCount = 0;
  let ddCount = 0;
  for (const sn of snaps) {
    if (sn.sunk) continue;
    const sh = ships[sn.shipId];
    if (!sh || sh.status !== 'ACTIVE' || sh.hp <= 0) continue;
    if (sh.shipClass === 'DD') {
      ddCount += 1;
      aswPower += 18;
    }
    const sp = sh.airWing.seaplanes ?? 0;
    if (sp > 0) {
      seaplaneCount += sp;
      aswPower += Math.round(sp * 14 * seaplaneMult);
    }
  }
  return { aswPower, seaplaneCount, ddCount };
}

export function initiateBattle(
  state: GameState,
  attackerFleetId: string,
  defenderFleetId: string | null,
  baseId: string | null
): BattleState {
  const atkFleet = state.fleets[attackerFleetId];
  const defFleet = defenderFleetId ? state.fleets[defenderFleetId] : null;
  const base = baseId ? state.bases[baseId] : null;

  const attackerFaction = atkFleet.faction;
  const defenderFaction: Faction =
    defFleet?.faction ?? base?.faction ?? (attackerFaction === 'IJN' || attackerFaction === 'KMS' ? 'USN' : 'IJN');

  const atkShips = atkFleet.shipIds.map((id) => state.ships[id]).filter(Boolean);
  const defShips = defFleet
    ? defFleet.shipIds.map((id) => state.ships[id]).filter(Boolean)
    : [];

  const atkAdmiral = atkFleet.admiralId ? state.admirals[atkFleet.admiralId] : null;
  const defAdmiral = defFleet?.admiralId ? state.admirals[defFleet.admiralId] : null;

  const atkTech = getFactionTechBonuses(state.factions[attackerFaction].completedTechIds);
  const defTech = getFactionTechBonuses(state.factions[defenderFaction].completedTechIds);

  const atkRecon = calcFleetRecon(
    atkShips,
    atkAdmiral,
    atkTech,
    null,
    attackerFaction,
    state.factions[attackerFaction].completedTechIds
  );
  const defRecon = calcFleetRecon(
    defShips,
    defAdmiral,
    defTech,
    base && base.faction === defenderFaction ? base : null,
    defenderFaction,
    state.factions[defenderFaction].completedTechIds
  );

  const reconWinner: Faction | 'TIE' =
    atkRecon > defRecon + 8
      ? attackerFaction
      : defRecon > atkRecon + 8
      ? defenderFaction
      : 'TIE';

  const weatherRoll = (state.dayCount * 17 + atkShips.length * 7) % 10;
  const weather: BattleState['weather'] =
    weatherRoll < 6 ? 'CLEAR' : weatherRoll < 9 ? 'CLOUDY' : 'SQUALL';

  const locationName = base
    ? i18n.t('battle.locationNearBase', { base: getBaseName(base) })
    : i18n.t('battle.locationOpenSea');

  const weatherLabel = getWeatherLabel(weather);
  const atkFleetName = getFleetName(atkFleet);

  const logs: BattleLogEntry[] = [
    {
      phase: 'RECON',
      text: defFleet
        ? i18n.t('battle.logs.encounterFleet', {
            atkFleet: atkFleetName,
            location: locationName,
            defFleet: getFleetName(defFleet),
            weather: weatherLabel,
          })
        : i18n.t('battle.logs.encounterBase', {
            atkFleet: atkFleetName,
            location: locationName,
            base: base ? getBaseName(base) : '',
            weather: weatherLabel,
          }),
      highlight: 'NEUTRAL',
    },
    {
      phase: 'RECON',
      text:
        reconWinner === 'TIE'
          ? i18n.t('battle.logs.reconTie', {
              atkFaction: attackerFaction,
              atkScore: atkRecon,
              defFaction: defenderFaction,
              defScore: defRecon,
            })
          : i18n.t('battle.logs.reconWin', {
              atkFaction: attackerFaction,
              atkScore: atkRecon,
              defFaction: defenderFaction,
              defScore: defRecon,
              winner: reconWinner,
            }),
      highlight: reconWinner === 'TIE' ? 'NEUTRAL' : reconWinner,
    },
  ];

  return {
    id: `battle_${state.dayCount}_${attackerFleetId}`,
    battleType: 'NAVAL',
    locationName,
    locationX: base ? base.x : atkFleet.x,
    locationY: base ? base.y : atkFleet.y,
    baseId,
    attackerBaseId: null,
    attackerFaction,
    defenderFaction,
    attackerFleetId,
    defenderFleetId,
    phase: 'RECON',
    stance: 'ALL_OUT',
    isNight: false,
    weather,
    reconWinner,
    attackerReconScore: atkRecon,
    defenderReconScore: defRecon,
    attackerShips: makeShipSnapshots(atkShips),
    defenderShips: makeShipSnapshots(defShips),
    baseDamageDealt: 0,
    garrisonDamageDealt: 0,
    baseCaptured: false,
    landBattle: null,
    logs,
    animationSeed: Date.now() % 10000,
  };
}

function getBaseDivisionDefenseHp(state: GameState, baseId: string): number {
  const base = state.bases[baseId];
  if (!base) return 0;
  let totalHp = 0;
  for (const div of Object.values(state.divisions ?? {})) {
    if (div.baseId !== baseId || div.faction !== base.faction) continue;
    for (const rid of div.regimentIds) {
      const r = state.regiments?.[rid];
      if (r && r.status === 'ACTIVE') totalHp += r.hp;
    }
  }
  return totalHp;
}

function getEmbarkedDivisionHp(state: GameState, fleetId: string | null): number {
  if (!fleetId) return 0;
  const fleet = state.fleets[fleetId];
  if (!fleet || !fleet.embarkedDivisionIds?.length) return 0;
  let totalHp = 0;
  for (const divId of fleet.embarkedDivisionIds) {
    const div = state.divisions?.[divId];
    if (!div) continue;
    for (const rid of div.regimentIds) {
      const r = state.regiments?.[rid];
      if (r && r.status === 'ACTIVE') totalHp += r.hp;
    }
  }
  return totalHp;
}

function createAmphibiousLandBattle(
  state: GameState,
  battle: BattleState,
  base: Base,
  atkAdm: Admiral | null
): LandBattleState {
  const aliveSnaps = battle.attackerShips.filter((s) => !s.sunk && s.hp > 0);
  let navalFirepower = 0;
  let carrierPlanes = 0;

  for (const sn of aliveSnaps) {
    const sh = state.ships[sn.shipId];
    if (!sh) continue;
    navalFirepower += sh.firepower;
    carrierPlanes += sn.planesAfter;
  }

  // Real landing troops come from the embarked Army Division(s) aboard surviving LST ships
  const embarkedHp = getEmbarkedDivisionHp(state, battle.attackerFleetId);
  const admMult = atkAdm ? 1 + atkAdm.command / 250 : 1;
  const attackerTroops = Math.max(50, Math.round(embarkedHp * admMult));

  const defDivisionHp = getBaseDivisionDefenseHp(state, base.id);
  const defenderTroops = Math.max(0, defDivisionHp - battle.garrisonDamageDealt);
  const maxFortHp = Math.max(100, base.fortLevel * 100);
  const fortHp = Math.max(0, maxFortHp - Math.round(battle.baseDamageDealt * 0.3));

  return {
    mode: 'AMPHIBIOUS',
    round: 1,
    maxRounds: 3,
    attackerTroops,
    attackerMaxTroops: attackerTroops,
    defenderTroops,
    defenderMaxTroops: Math.max(1, defenderTroops),
    fortHp,
    maxFortHp,
    navalSupportPower: Math.round(navalFirepower / 8),
    airSupportPower: carrierPlanes,
    lastTactic: null,
    outcome: 'ONGOING',
  };
}

function dealDamageToTargets(
  totalPower: number,
  targets: BattleShipSnapshot[],
  shipsMap: Record<string, Ship>,
  attackers: BattleShipSnapshot[],
  isTorpedo: boolean,
  rng: () => number
): Array<{ targetName: string; dmg: number; sunk: boolean }> {
  const alive = targets.filter((t) => !t.sunk && t.hp > 0);
  if (alive.length === 0 || totalPower <= 0) return [];

  const hits: Array<{ targetName: string; dmg: number; sunk: boolean }> = [];
  const salvoCount = Math.min(alive.length, Math.max(1, Math.ceil(attackers.length * 0.7)));
  const powerPerSalvo = totalPower / salvoCount;

  for (let i = 0; i < salvoCount; i++) {
    const currentAlive = targets.filter((t) => !t.sunk && t.hp > 0);
    if (currentAlive.length === 0) break;
    const target = currentAlive[Math.floor(rng() * currentAlive.length)];
    const targetShip = shipsMap[target.shipId];
    const armorMitigation = isTorpedo
      ? 1 - Math.min(0.35, (targetShip?.armor ?? 20) / 260)
      : 1 - Math.min(0.55, (targetShip?.armor ?? 20) / 180);

    const variance = 0.75 + rng() * 0.5;
    const dmg = Math.max(8, Math.round(powerPerSalvo * armorMitigation * variance));
    target.hp = Math.max(0, target.hp - dmg);
    const sunk = target.hp <= 0;
    if (sunk) target.sunk = true;

    // Attribute damage dealt to a random alive attacker for stats
    const aliveAtk = attackers.filter((a) => !a.sunk);
    if (aliveAtk.length > 0) {
      const credit = aliveAtk[Math.floor(rng() * aliveAtk.length)];
      credit.damageDealt += dmg;
    }

    hits.push({ targetName: target.name, dmg, sunk });
  }
  return hits;
}

export function initiateOverlandBattle(
  state: GameState,
  divisionId: string,
  targetBaseId: string,
  originBaseId: string
): BattleState {
  const div = state.divisions[divisionId];
  const targetBase = state.bases[targetBaseId];
  const originBase = state.bases[originBaseId];

  const attackerFaction = div.faction;
  const defenderFaction = targetBase.faction;

  let attackerTroops = 0;
  for (const rid of div.regimentIds) {
    const r = state.regiments[rid];
    if (r && r.status === 'ACTIVE' && r.hp > 0) attackerTroops += r.hp;
  }
  attackerTroops = Math.max(40, attackerTroops);

  const defDivisionHp = getBaseDivisionDefenseHp(state, targetBase.id);
  const defenderTroops = Math.max(40, defDivisionHp);
  const maxFortHp = Math.max(80, targetBase.fortLevel * 100);
  const airSupportPower =
    originBase && originBase.faction === attackerFaction ? originBase.landBombers : 0;

  const weather: BattleState['weather'] =
    state.weatherGlobal === 'TYPHOON'
      ? 'SQUALL'
      : state.weatherGlobal === 'MONSOON'
        ? 'CLOUDY'
        : 'CLEAR';

  const fromName = originBase ? getBaseName(originBase) : originBaseId;
  const toName = getBaseName(targetBase);

  return {
    id: `overland_${state.dayCount}_${divisionId}_${Date.now()}`,
    battleType: 'OVERLAND',
    locationName: i18n.t('battle.locationOverland', { from: fromName, to: toName }),
    locationX: targetBase.x,
    locationY: targetBase.y,
    baseId: targetBase.id,
    attackerBaseId: originBaseId,
    attackerDivisionId: divisionId,
    attackerFaction,
    defenderFaction,
    attackerFleetId: null,
    defenderFleetId: null,
    phase: 'LAND',
    stance: 'ALL_OUT',
    isNight: false,
    weather,
    reconWinner: attackerFaction,
    attackerReconScore: 55,
    defenderReconScore: 45,
    attackerShips: [],
    defenderShips: [],
    baseDamageDealt: 0,
    garrisonDamageDealt: 0,
    baseCaptured: false,
    landBattle: {
      mode: 'OVERLAND',
      round: 1,
      maxRounds: 4,
      attackerTroops,
      attackerMaxTroops: attackerTroops,
      defenderTroops,
      defenderMaxTroops: defenderTroops,
      fortHp: maxFortHp,
      maxFortHp,
      navalSupportPower: 0,
      airSupportPower,
      lastTactic: null,
      outcome: 'ONGOING',
    },
    logs: [
      {
        phase: 'LAND',
        text: i18n.t('battle.logs.overlandStart', {
          from: fromName,
          atkTroops: attackerTroops,
          to: toName,
          defTroops: defenderTroops,
          weather: getWeatherLabel(weather),
        }),
        highlight: attackerFaction,
      },
    ],
    animationSeed: state.dayCount * 137 + Math.round(targetBase.x),
  };
}

export function advanceBattlePhase(
  state: GameState,
  chosenStance?: TacticalStance,
  chosenLandTactic?: LandTactic
): BattleState {
  const battle = state.activeBattle;
  if (!battle) throw new Error('No active battle');

  // Already-applied tactical strikes (AIRSTRIKE / SHELL) simply transition to RESULT
  if (battle.alreadyApplied) {
    return {
      ...battle,
      phase: 'RESULT',
    };
  }

  // Deep clone battle state
  const next: BattleState = {
    ...battle,
    stance: chosenStance ?? battle.stance,
    attackerShips: battle.attackerShips.map((s) => ({ ...s })),
    defenderShips: battle.defenderShips.map((s) => ({ ...s })),
    landBattle: battle.landBattle ? { ...battle.landBattle } : null,
    logs: [...battle.logs],
    animationSeed: battle.animationSeed + 137,
  };

  let seed = next.animationSeed;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const atkFleet = next.attackerFleetId ? state.fleets[next.attackerFleetId] : null;
  const defFleet = next.defenderFleetId ? state.fleets[next.defenderFleetId] : null;
  const base = next.baseId ? state.bases[next.baseId] : null;

  const atkAdm = atkFleet?.admiralId ? state.admirals[atkFleet.admiralId] : null;
  const defAdm = defFleet?.admiralId ? state.admirals[defFleet.admiralId] : null;

  const atkTech = getFactionTechBonuses(state.factions[next.attackerFaction].completedTechIds);
  const defTech = getFactionTechBonuses(state.factions[next.defenderFaction].completedTechIds);

  // ---------------- PHASE: RECON -> AIR ----------------
  if (next.phase === 'RECON') {
    next.phase = 'AIR';

    if (next.weather === 'SQUALL') {
      next.logs.push({
        phase: 'AIR',
        text: i18n.t('battle.logs.airSquall'),
        highlight: 'NEUTRAL',
      });
      return next;
    }

    const calcAirStrength = (
      snaps: BattleShipSnapshot[],
      adm: Admiral | null,
      tech: TechBonusSummary,
      supportBase: Base | null
    ) => {
      let fighters = 0;
      let bombers = 0;
      let aaTotal = 0;
      for (const sn of snaps) {
        if (sn.sunk) continue;
        const sh = state.ships[sn.shipId];
        if (!sh || sh.ammo <= 5) continue;
        fighters += sh.airWing.fighters;
        bombers += sh.airWing.diveBombers + sh.airWing.torpedoBombers;
        aaTotal += sh.aa;
      }
      if (supportBase) {
        fighters += supportBase.landFighters;
        bombers += supportBase.landBombers;
        aaTotal += supportBase.fortLevel * 28;
      }
      const airMult =
        (1 + (tech.airAttack + tech.command * 0.25) / 100) * (adm ? 0.85 + adm.air / 200 : 1);
      const aaMult = 1 + (tech.aa + tech.command * 0.2) / 100;
      return {
        fighters,
        bombers,
        attackPower: bombers * 7.2 * airMult,
        aaPower: aaTotal * aaMult,
      };
    };

    const atkAir = calcAirStrength(next.attackerShips, atkAdm, atkTech, null);
    const defAir = calcAirStrength(
      next.defenderShips,
      defAdm,
      defTech,
      base && base.faction === next.defenderFaction ? base : null
    );

    const atkReconMult = next.reconWinner === next.attackerFaction ? 1.25 : 1.0;
    const defReconMult = next.reconWinner === next.defenderFaction ? 1.25 : 1.0;

    if (atkAir.bombers === 0 && defAir.bombers === 0) {
      next.logs.push({
        phase: 'AIR',
        text: i18n.t('battle.logs.airNone'),
        highlight: 'NEUTRAL',
      });
      return next;
    }

    // Attacker Air Strike
    if (atkAir.bombers > 0) {
      const capReduction = Math.min(0.65, defAir.fighters / Math.max(20, atkAir.fighters + atkAir.bombers) * 0.55);
      const aaReduction = Math.min(0.45, defAir.aaPower / 1200);
      const effectivePower =
        atkAir.attackPower * atkReconMult * (1 - capReduction) * (1 - aaReduction);

      // Plane losses on carrier snapshots
      const lossRatio = Math.min(0.42, 0.08 + capReduction * 0.35 + aaReduction * 0.25);
      for (const sn of next.attackerShips) {
        if (!sn.sunk && sn.planesAfter > 0) {
          sn.planesAfter = Math.max(0, Math.round(sn.planesAfter * (1 - lossRatio)));
        }
      }

      if (next.defenderShips.length > 0) {
        const hits = dealDamageToTargets(
          effectivePower,
          next.defenderShips,
          state.ships,
          next.attackerShips,
          false,
          rng
        );
        const totalDmg = hits.reduce((a, b) => a + b.dmg, 0);
        const sunkList = hits.filter((h) => h.sunk).map((h) => getShipNameByString(h.targetName));
        const sunkPart =
          sunkList.length > 0
            ? i18n.t('battle.logs.sunkSuffix', {
                ships: sunkList.join(i18n.t('battle.logs.listSep')),
              })
            : '';
        next.logs.push({
          phase: 'AIR',
          text: i18n.t('battle.logs.airAtkShips', {
            faction: next.attackerFaction,
            dmg: totalDmg,
            sunkPart,
          }),
          highlight: sunkList.length > 0 ? 'CRITICAL' : next.attackerFaction,
        });
      } else if (base) {
        const baseDmg = Math.round(effectivePower * 0.55);
        const garrisonDmg = Math.round(baseDmg * 0.45);
        next.garrisonDamageDealt += garrisonDmg;
        next.baseDamageDealt += baseDmg;
        next.logs.push({
          phase: 'AIR',
          text: i18n.t('battle.logs.airAtkBase', {
            faction: next.attackerFaction,
            base: getBaseName(base),
            garrisonDmg,
          }),
          highlight: next.attackerFaction,
        });
      }
    }

    // Defender Air Counter-Strike
    if (defAir.bombers > 0) {
      const capReduction = Math.min(0.65, atkAir.fighters / Math.max(20, defAir.fighters + defAir.bombers) * 0.55);
      const aaReduction = Math.min(0.45, atkAir.aaPower / 1200);
      const effectivePower =
        defAir.attackPower * defReconMult * (1 - capReduction) * (1 - aaReduction);

      const lossRatio = Math.min(0.42, 0.08 + capReduction * 0.35 + aaReduction * 0.25);
      for (const sn of next.defenderShips) {
        if (!sn.sunk && sn.planesAfter > 0) {
          sn.planesAfter = Math.max(0, Math.round(sn.planesAfter * (1 - lossRatio)));
        }
      }

      const hits = dealDamageToTargets(
        effectivePower,
        next.attackerShips,
        state.ships,
        next.defenderShips,
        false,
        rng
      );
      const totalDmg = hits.reduce((a, b) => a + b.dmg, 0);
      const sunkList = hits.filter((h) => h.sunk).map((h) => getShipNameByString(h.targetName));
      const sunkPart =
        sunkList.length > 0
          ? i18n.t('battle.logs.sunkSuffix', {
              ships: sunkList.join(i18n.t('battle.logs.listSep')),
            })
          : '';
      next.logs.push({
        phase: 'AIR',
        text: i18n.t('battle.logs.airDefShips', {
          faction: next.defenderFaction,
          dmg: totalDmg,
          sunkPart,
        }),
        highlight: sunkList.length > 0 ? 'CRITICAL' : next.defenderFaction,
      });
    }

    return next;
  }

  // ---------------- PHASE: AIR -> SURFACE ----------------
  if (next.phase === 'AIR') {
    next.phase = 'SURFACE';
    const stance = next.stance;

    if (stance === 'RETREAT') {
      next.logs.push({
        phase: 'SURFACE',
        text: i18n.t('battle.logs.retreat'),
        highlight: 'NEUTRAL',
      });
      next.phase = 'RESULT';
      return next;
    }

    if (stance === 'CARRIER_STANDOFF') {
      next.logs.push({
        phase: 'SURFACE',
        text: i18n.t('battle.logs.standoffStart'),
        highlight: 'NEUTRAL',
      });
      const atkAirPower = next.attackerShips
        .filter((s) => !s.sunk)
        .reduce((acc, s) => acc + s.planesAfter * 4.5, 0);
      if (atkAirPower > 0 && next.defenderShips.some((s) => !s.sunk)) {
        const hits = dealDamageToTargets(
          atkAirPower * (1 + atkTech.airAttack / 100),
          next.defenderShips,
          state.ships,
          next.attackerShips,
          false,
          rng
        );
        const totalDmg = hits.reduce((a, b) => a + b.dmg, 0);
        next.logs.push({
          phase: 'SURFACE',
          text: i18n.t('battle.logs.standoffHit', { dmg: totalDmg }),
          highlight: next.attackerFaction,
        });
      }
      return next;
    }

    next.isNight = stance === 'NIGHT_TORPEDO';

    const atkAsw = calcFleetAsw(
      next.attackerShips,
      state.ships,
      next.attackerFaction,
      state.factions[next.attackerFaction].completedTechIds
    );
    const defAsw = calcFleetAsw(
      next.defenderShips,
      state.ships,
      next.defenderFaction,
      state.factions[next.defenderFaction].completedTechIds
    );

    const calcSurfacePower = (
      snaps: BattleShipSnapshot[],
      adm: Admiral | null,
      tech: TechBonusSummary,
      isNight: boolean,
      enemyAswPower: number
    ) => {
      let gunPower = 0;
      let torpPower = 0;
      const subSuppression = Math.min(0.45, enemyAswPower / 180);
      for (const sn of snaps) {
        if (sn.sunk) continue;
        const sh = state.ships[sn.shipId];
        if (!sh || sh.ammo <= 5) continue;
        const hpFactor = 0.45 + 0.55 * (sn.hp / sn.maxHp);
        gunPower += sh.firepower * hpFactor;
        const torpMult = sh.shipClass === 'SS' ? 1 - subSuppression : 1;
        torpPower += sh.torpedo * hpFactor * torpMult;
      }
      const admMult = adm ? 0.85 + adm.surface / 200 : 1;
      const commsAmbushMult = 1 + tech.command * 0.004 + tech.ambush * 0.004;
      const nightGunMult = isNight ? 0.85 + tech.nightCombat / 100 : 1.0;
      const nightTorpMult = isNight ? 1.55 + tech.nightCombat / 100 : 0.7;

      return {
        gun: gunPower * 1.9 * admMult * commsAmbushMult * (1 + tech.firepower / 100) * nightGunMult,
        torp: torpPower * 1.75 * admMult * commsAmbushMult * (1 + tech.torpedo / 100) * nightTorpMult,
      };
    };

    const atkSurf = calcSurfacePower(next.attackerShips, atkAdm, atkTech, next.isNight, defAsw.aswPower);
    const defSurf = calcSurfacePower(next.defenderShips, defAdm, defTech, next.isNight, atkAsw.aswPower);

    if (next.isNight) {
      next.logs.push({
        phase: 'SURFACE',
        text: i18n.t('battle.logs.nightStart'),
        highlight: 'CRITICAL',
      });
    } else {
      next.logs.push({
        phase: 'SURFACE',
        text: i18n.t('battle.logs.dayStart'),
        highlight: 'NEUTRAL',
      });
    }

    // Attacker surface salvo
    if (next.defenderShips.some((s) => !s.sunk)) {
      const gunHits = dealDamageToTargets(
        atkSurf.gun,
        next.defenderShips,
        state.ships,
        next.attackerShips,
        false,
        rng
      );
      const torpHits = dealDamageToTargets(
        atkSurf.torp,
        next.defenderShips,
        state.ships,
        next.attackerShips,
        true,
        rng
      );
      const allHits = [...gunHits, ...torpHits];
      const totalDmg = allHits.reduce((a, b) => a + b.dmg, 0);
      const sunkList = allHits.filter((h) => h.sunk).map((h) => getShipNameByString(h.targetName));
      const sunkPart =
        sunkList.length > 0
          ? i18n.t('battle.logs.sunkEnemySuffix', {
              ships: sunkList.join(i18n.t('battle.logs.listSep')),
            })
          : '';
      next.logs.push({
        phase: 'SURFACE',
        text: i18n.t('battle.logs.surfaceAtk', {
          faction: next.attackerFaction,
          dmg: totalDmg,
          sunkPart,
        }),
        highlight: sunkList.length > 0 ? 'CRITICAL' : next.attackerFaction,
      });
    }

    // Defender surface salvo
    if (next.defenderShips.some((s) => !s.sunk) && next.attackerShips.some((s) => !s.sunk)) {
      const gunHits = dealDamageToTargets(
        defSurf.gun,
        next.attackerShips,
        state.ships,
        next.defenderShips,
        false,
        rng
      );
      const torpHits = dealDamageToTargets(
        defSurf.torp,
        next.attackerShips,
        state.ships,
        next.defenderShips,
        true,
        rng
      );
      const allHits = [...gunHits, ...torpHits];
      const totalDmg = allHits.reduce((a, b) => a + b.dmg, 0);
      const sunkList = allHits.filter((h) => h.sunk).map((h) => getShipNameByString(h.targetName));
      const sunkPart =
        sunkList.length > 0
          ? i18n.t('battle.logs.sunkShortSuffix', {
              ships: sunkList.join(i18n.t('battle.logs.listSep')),
            })
          : '';
      next.logs.push({
        phase: 'SURFACE',
        text: i18n.t('battle.logs.surfaceDef', {
          faction: next.defenderFaction,
          dmg: totalDmg,
          sunkPart,
        }),
        highlight: sunkList.length > 0 ? 'CRITICAL' : next.defenderFaction,
      });
    }

    // Anti-Submarine Warfare (ASW) sweeps by seaplanes & destroyers against surviving enemy submarines
    const runAswSweep = (
      asw: { aswPower: number; seaplaneCount: number; ddCount: number },
      actingFaction: Faction,
      enemySnaps: BattleShipSnapshot[],
      ownSnaps: BattleShipSnapshot[]
    ) => {
      const aliveSubs = enemySnaps.filter((s) => !s.sunk && s.shipClass === 'SS');
      if (asw.aswPower <= 0 || aliveSubs.length === 0) return;
      const totalAswDmg = asw.aswPower * (0.75 + rng() * 0.45);
      const aswHits = dealDamageToTargets(totalAswDmg, aliveSubs, state.ships, ownSnaps, false, rng);
      const dmgSum = aswHits.reduce((a, b) => a + b.dmg, 0);
      if (dmgSum <= 0) return;
      const sunkList = aswHits.filter((h) => h.sunk).map((h) => getShipNameByString(h.targetName));
      const sunkPart =
        sunkList.length > 0
          ? i18n.t('battle.logs.sunkShortSuffix', {
              ships: sunkList.join(i18n.t('battle.logs.listSep')),
            })
          : '';
      next.logs.push({
        phase: 'SURFACE',
        text: i18n.t('battle.logs.aswStrike', {
          faction: actingFaction,
          seaplanes: asw.seaplaneCount,
          dds: asw.ddCount,
          dmg: dmgSum,
          sunkPart,
        }),
        highlight: sunkList.length > 0 ? 'CRITICAL' : actingFaction,
      });
    };

    runAswSweep(atkAsw, next.attackerFaction, next.defenderShips, next.attackerShips);
    runAswSweep(defAsw, next.defenderFaction, next.attackerShips, next.defenderShips);

    // Shore bombardment / Pre-landing barrage if attacking an enemy base
    if (base && base.faction === next.defenderFaction && atkFleet) {
      const defFleetAlive = next.defenderShips.some((s) => !s.sunk);
      if (!defFleetAlive || atkFleet.mission === 'BOMBARD' || atkFleet.mission === 'INVADE') {
        const bombardPower = Math.round(atkSurf.gun * 0.45);
        const rawGarrisonDmg =
          atkFleet.mission === 'INVADE'
            ? Math.round(bombardPower * 0.55 + next.attackerShips.filter((s) => !s.sunk).length * 16)
            : Math.round(bombardPower * 0.45);
        // For INVADE without defending fleet, leave surviving defenders for the dedicated LAND phase
        const defDivHp = getBaseDivisionDefenseHp(state, base.id);
        const garrisonDmg =
          atkFleet.mission === 'INVADE' && !defFleetAlive && defDivHp > 40
            ? Math.min(rawGarrisonDmg, Math.max(0, defDivHp - 40))
            : rawGarrisonDmg;
        next.baseDamageDealt += bombardPower;
        next.garrisonDamageDealt += garrisonDmg;

        // Shore battery return fire
        const shoreFire = base.fortLevel * 42;
        const shoreHits = dealDamageToTargets(
          shoreFire,
          next.attackerShips,
          state.ships,
          [],
          false,
          rng
        );
        const shoreDmg = shoreHits.reduce((a, b) => a + b.dmg, 0);

        next.logs.push({
          phase: 'SURFACE',
          text: i18n.t(
            atkFleet.mission === 'INVADE' ? 'battle.logs.shoreInvade' : 'battle.logs.shoreBombard',
            {
              fleet: getFleetName(atkFleet),
              base: getBaseName(base),
              garrisonDmg,
              shoreDmg,
            }
          ),
          highlight: next.attackerFaction,
        });
      }
    }

    return next;
  }

  // ---------------- PHASE: SURFACE -> LAND or RESULT ----------------
  if (next.phase === 'SURFACE') {
    if (canEnterLandPhase(state, next) && base) {
      next.phase = 'LAND';
      next.landBattle = createAmphibiousLandBattle(state, next, base, atkAdm);
      next.logs.push({
        phase: 'LAND',
        text: i18n.t('battle.logs.landingStart', {
          base: getBaseName(base),
          atkTroops: next.landBattle.attackerTroops,
          defTroops: next.landBattle.defenderTroops,
          fortHp: next.landBattle.fortHp,
        }),
        highlight: next.attackerFaction,
      });
      return next;
    }

    next.phase = 'RESULT';
    const atkSunk = next.attackerShips.filter((s) => s.sunk).length;
    const defSunk = next.defenderShips.filter((s) => s.sunk).length;
    next.logs.push({
      phase: 'RESULT',
      text: i18n.t('battle.logs.resultSummary', {
        atkFaction: next.attackerFaction,
        atkSunk,
        defFaction: next.defenderFaction,
        defSunk,
      }),
      highlight: 'NEUTRAL',
    });
    return next;
  }

  // ---------------- PHASE: LAND (multi-round ground combat) ----------------
  if (next.phase === 'LAND' && next.landBattle && base) {
    const lb = next.landBattle;
    const tactic: LandTactic = chosenLandTactic ?? 'SHORE_BARRAGE';
    lb.lastTactic = tactic;

    if (tactic === 'WITHDRAW') {
      lb.outcome = 'WITHDRAWN';
      next.phase = 'RESULT';
      next.logs.push({
        phase: 'LAND',
        text: i18n.t('battle.logs.landWithdraw', {
          faction: next.attackerFaction,
          base: getBaseName(base),
          troops: lb.attackerTroops,
        }),
        highlight: 'NEUTRAL',
      });
      return next;
    }

    const armyMult = 1.0;
    const weatherAirMult = next.weather === 'SQUALL' ? 0.6 : 1;

    let atkMult = 1.0;
    let fortDmgMult = 1.0;
    let defFireMult = 1.0;
    let fortBypass = 0.45;
    let supportBonus = 0;

    if (tactic === 'SHORE_BARRAGE') {
      atkMult = 1.25;
      fortDmgMult = 1.55;
      defFireMult = 1.18;
      supportBonus =
        lb.mode === 'AMPHIBIOUS'
          ? Math.round(lb.navalSupportPower * 0.65)
          : Math.round(lb.attackerTroops * 0.08 + 20);
    } else if (tactic === 'AIR_SUPPORT') {
      atkMult = 1.05;
      fortDmgMult = 1.05;
      defFireMult = 0.85;
      supportBonus = Math.round(lb.airSupportPower * 0.85 * weatherAirMult);
    } else if (tactic === 'ENCIRCLE') {
      atkMult = 0.95;
      fortDmgMult = 0.8;
      defFireMult = 0.65;
      fortBypass = 0.28;
    }

    const fortMitigation = Math.max(0.5, 1 - (lb.fortHp / 500) * fortBypass);
    const varianceAtk = 0.85 + rng() * 0.3;
    const varianceDef = 0.85 + rng() * 0.3;

    const rawFortDmg = Math.round(
      ((lb.attackerTroops * 0.14 + supportBonus * 0.7 + 22) * fortDmgMult) * varianceAtk
    );
    const fortDmg = Math.min(lb.fortHp, Math.max(0, rawFortDmg));
    lb.fortHp = Math.max(0, lb.fortHp - fortDmg);

    const atkGroundMult = 1 + (atkTech.groundAttack + atkTech.command * 0.2) / 100;
    const defGroundArmorMit = Math.max(0.55, 1 - defTech.groundArmor * 0.005);
    const defGroundMult = 1 + (defTech.groundAttack + defTech.command * 0.2) / 100;
    const atkGroundArmorMit = Math.max(0.55, 1 - atkTech.groundArmor * 0.005);

    const rawDefLoss = Math.round(
      ((lb.attackerTroops * 0.36 + 38) * atkMult * armyMult * atkGroundMult * defGroundArmorMit * fortMitigation + supportBonus) *
        varianceAtk
    );
    const defLoss = Math.min(lb.defenderTroops, Math.max(12, rawDefLoss));
    lb.defenderTroops = Math.max(0, lb.defenderTroops - defLoss);

    const rawAtkLoss = Math.round(
      (lb.defenderTroops * 0.26 + lb.fortHp * 0.14 + 14) * defFireMult * defGroundMult * atkGroundArmorMit * varianceDef
    );
    const atkLoss =
      lb.defenderTroops <= 0 && lb.fortHp <= 0
        ? Math.min(lb.attackerTroops, Math.round(rawAtkLoss * 0.4))
        : Math.min(lb.attackerTroops, Math.max(8, rawAtkLoss));
    lb.attackerTroops = Math.max(0, lb.attackerTroops - atkLoss);

    next.garrisonDamageDealt += defLoss;
    next.baseDamageDealt += fortDmg;

    next.logs.push({
      phase: 'LAND',
      text: i18n.t('battle.logs.landRound', {
        round: lb.round,
        tactic: i18n.t(`battle.landTactics.${tactic}.label`),
        defLoss,
        fortDmg,
        atkLoss,
      }),
      highlight: defLoss >= atkLoss ? next.attackerFaction : next.defenderFaction,
    });

    if (lb.defenderTroops <= 0) {
      lb.outcome = 'CAPTURED';
      next.baseCaptured = true;
      next.phase = 'RESULT';
      next.logs.push({
        phase: 'LAND',
        text: i18n.t('battle.logs.baseCaptured', {
          base: getBaseName(base),
          faction: next.attackerFaction,
        }),
        highlight: 'CRITICAL',
      });
    } else if (lb.attackerTroops <= 0 || lb.round >= lb.maxRounds) {
      lb.outcome = 'REPULSED';
      next.phase = 'RESULT';
      next.logs.push({
        phase: 'LAND',
        text: i18n.t('battle.logs.landRepulsed', {
          base: getBaseName(base),
          defFaction: next.defenderFaction,
          remDef: lb.defenderTroops,
        }),
        highlight: next.defenderFaction,
      });
    } else {
      lb.round += 1;
    }

    return next;
  }

  return next;
}

export function canEnterLandPhase(state: GameState, battle: BattleState): boolean {
  if (!battle.baseId || battle.baseCaptured || battle.stance === 'RETREAT') return false;
  const base = state.bases[battle.baseId];
  const atkFleet = battle.attackerFleetId ? state.fleets[battle.attackerFleetId] : null;
  if (!base || !atkFleet) return false;
  const hasSurvivingTransport = battle.attackerShips.some(
    (s) => !s.sunk && s.hp > 0 && s.shipClass === 'AO'
  );
  const hasEmbarkedDivision = getEmbarkedDivisionHp(state, battle.attackerFleetId) > 0;
  return (
    base.faction === battle.defenderFaction &&
    (atkFleet.mission === 'INVADE' || atkFleet.mission === 'BOMBARD') &&
    hasSurvivingTransport &&
    hasEmbarkedDivision &&
    battle.attackerShips.some((s) => !s.sunk) &&
    !battle.defenderShips.some((s) => !s.sunk)
  );
}

/**
 * Applies finished BattleState back into main GameState (updates HP, ammo, planes, sinks ships, captures base).
 */
export function applyBattleResult(state: GameState): GameState {
  const battle = state.activeBattle;
  if (!battle) return state;

  // Already-applied tactical strikes (AIRSTRIKE / SHELL) already updated state when executed
  if (battle.alreadyApplied) {
    const factions = { ...state.factions };
    for (const fac of ALL_FACTIONS) {
      const vp = Object.values(state.bases)
        .filter((b) => b.faction === fac)
        .reduce((acc, b) => acc + b.strategicValue, 0);
      factions[fac] = { ...factions[fac], victoryPoints: vp };
    }
    return {
      ...state,
      factions,
      activeBattle: null,
    };
  }

  // Interactive Tactical Airstrike (AIRSTRIKE) result application
  if (battle.battleType === 'AIRSTRIKE') {
    const ships = { ...state.ships };
    const fleets = { ...state.fleets };
    const bases = { ...state.bases };
    const regiments = { ...(state.regiments ?? {}) };
    const divisions = { ...(state.divisions ?? {}) };
    const admirals = { ...state.admirals };

    const av = battle.airstrikeVisual;
    const cfg = battle.airstrikeConfig;
    const planesLostTotal = av?.planesLost ?? 0;

    // 1. Deduct attacker carrier ammo & aircraft losses OR origin base aircraft losses
    if (cfg?.sourceKind === 'CARRIER' && battle.attackerFleetId && fleets[battle.attackerFleetId]) {
      const atkFleet = fleets[battle.attackerFleetId];
      const facState = state.factions[atkFleet.faction];
      const techIds = facState?.completedTechIds ?? [];
      const customModels = facState?.customAircraftModels;
      const activeCustomIds = facState?.activeCustomAircraftIds;

      const carriers: Ship[] = [];
      for (const sid of atkFleet.shipIds) {
        const raw = ships[sid];
        if (!raw || raw.status !== 'ACTIVE' || raw.hp <= 0 || raw.airWing.maxCapacity <= 0) continue;
        const cloned: Ship = {
          ...raw,
          ammo: Math.max(0, raw.ammo - 22),
          airWing: {
            ...raw.airWing,
            ...(raw.airWing.stock ? { stock: { ...raw.airWing.stock } } : {}),
          },
        };
        const hydrated = cloned.airWing.stock
          ? cloned
          : hydrateShipAirWingStock(cloned, techIds, customModels, activeCustomIds);
        ships[sid] = hydrated;
        carriers.push(hydrated);
      }

      if (planesLostTotal > 0 && carriers.length > 0) {
        const sortieTotal = Object.values(cfg.sortieStock).reduce((a, b) => a + b, 0);
        let remaining = planesLostTotal;
        for (const [mid, sentCnt] of Object.entries(cfg.sortieStock)) {
          if (remaining <= 0 || sentCnt <= 0) continue;
          const share = Math.min(
            remaining,
            Math.max(1, Math.round((planesLostTotal * sentCnt) / Math.max(1, sortieTotal)))
          );
          let toLose = Math.min(sentCnt, share);
          for (const sh of carriers) {
            if (toLose <= 0) break;
            const avail = sh.airWing.stock?.[mid] ?? 0;
            if (avail <= 0) continue;
            const take = Math.min(avail, toLose);
            sh.airWing.stock![mid] = avail - take;
            toLose -= take;
            remaining -= take;
          }
        }
        for (const sh of carriers) {
          sh.airWing = syncAirWingCounts(sh.airWing, customModels);
          ships[sh.id] = sh;
        }
      }
    } else if (cfg?.sourceKind === 'BASE' && battle.attackerBaseId && bases[battle.attackerBaseId]) {
      const originRaw = bases[battle.attackerBaseId];
      const facState = state.factions[originRaw.faction];
      const techIds = facState?.completedTechIds ?? [];
      const customModels = facState?.customAircraftModels;
      const activeCustomIds = facState?.activeCustomAircraftIds;
      let origin = hydrateBaseAircraftStock(
        {
          ...originRaw,
          ...(originRaw.aircraftStock ? { aircraftStock: { ...originRaw.aircraftStock } } : {}),
        },
        techIds,
        customModels,
        activeCustomIds
      );
      if (planesLostTotal > 0) {
        const sortieTotal = Object.values(cfg.sortieStock).reduce((a, b) => a + b, 0);
        const stock = { ...(origin.aircraftStock ?? {}) };
        let remaining = planesLostTotal;
        for (const [mid, sentCnt] of Object.entries(cfg.sortieStock)) {
          if (remaining <= 0 || sentCnt <= 0) continue;
          const m = findAircraftModel(mid, customModels);
          if (!m) continue;
          const share = Math.min(
            remaining,
            Math.max(1, Math.round((planesLostTotal * sentCnt) / Math.max(1, sortieTotal)))
          );
          const avail = stock[mid] ?? 0;
          const take = Math.min(avail, Math.min(sentCnt, share));
          if (take > 0) {
            stock[mid] = avail - take;
            remaining -= take;
          }
        }
        origin = syncBaseAircraftCounts({ ...origin, aircraftStock: stock }, customModels);
      }
      bases[origin.id] = origin;
    }

    // 2. Apply defender ship damages (both fleet at sea AND docked ships in harbor)
    const affectedFleetIds = new Set<string>();
    if (battle.defenderFleetId) affectedFleetIds.add(battle.defenderFleetId);
    for (const fid of cfg?.dockedFleetIds ?? []) affectedFleetIds.add(fid);

    for (const sn of battle.defenderShips) {
      const sh = ships[sn.shipId];
      if (!sh) continue;
      const updated = { ...sh, hp: sn.sunk ? 0 : Math.max(0, sn.hp) };
      if (sn.sunk || updated.hp <= 0) {
        updated.hp = 0;
        updated.status = 'SUNK';
        if (updated.fleetId) affectedFleetIds.add(updated.fleetId);
        updated.fleetId = null;
        updated.baseId = null;
      }
      ships[sh.id] = updated;
    }

    // Deduct defender CAP fighter losses if attacking a fleet at sea
    if (cfg?.targetKind === 'FLEET' && (av?.enemyFightersLost ?? 0) > 0) {
      const defCustom = state.factions[battle.defenderFaction]?.customAircraftModels;
      let remCap = av!.enemyFightersLost!;
      for (const sn of battle.defenderShips) {
        if (remCap <= 0) break;
        const sh = ships[sn.shipId];
        if (!sh || sh.status !== 'ACTIVE' || sh.airWing.fighters <= 0) continue;
        const take = Math.min(sh.airWing.fighters, remCap);
        const withLoss = applyRoleLossesToShip(sh, take, 0, 0, defCustom);
        ships[sh.id] = { ...sh, airWing: withLoss.airWing };
        remCap -= take;
      }
    }

    for (const fid of affectedFleetIds) {
      const fl = fleets[fid];
      if (!fl) continue;
      const survivingIds = fl.shipIds.filter((sid) => ships[sid] && ships[sid].status !== 'SUNK');
      if (survivingIds.length === 0) {
        if (fl.admiralId && admirals[fl.admiralId]) {
          admirals[fl.admiralId] = { ...admirals[fl.admiralId], assignedFleetId: null };
        }
        delete fleets[fid];
      } else {
        fleets[fid] = { ...fl, shipIds: survivingIds };
      }
    }

    // 3. Apply target base damages (fuel/ammo depots, parked aircraft, fort, garrison regiments)
    if (battle.baseId && bases[battle.baseId]) {
      const defCustom = state.factions[bases[battle.baseId].faction]?.customAircraftModels;
      let b = { ...bases[battle.baseId] };
      if ((av?.fuelBurned ?? 0) > 0) b.fuel = Math.max(0, b.fuel - av!.fuelBurned);
      if ((av?.ammoBurned ?? 0) > 0) b.ammo = Math.max(0, b.ammo - av!.ammoBurned);
      if ((av?.enemyFightersLost ?? 0) > 0 || (av?.enemyBombersLost ?? 0) > 0) {
        const afterAir = applyLossesToBaseAircraft(
          b,
          av?.enemyFightersLost ?? 0,
          av?.enemyBombersLost ?? 0,
          defCustom
        );
        b = {
          ...b,
          landFighters: afterAir.landFighters,
          landBombers: afterAir.landBombers,
          ...(afterAir.aircraftStock ? { aircraftStock: afterAir.aircraftStock } : {}),
        };
      }
      if (av?.fortDegraded && b.fortLevel > 1) {
        b.fortLevel = Math.max(1, b.fortLevel - 1);
      }
      bases[b.id] = b;

      // Apply garrison casualties
      let remainingGarrison = Math.max(0, Math.round(battle.garrisonDamageDealt));
      if (remainingGarrison > 0) {
        for (const div of Object.values(divisions)) {
          if (div.baseId !== b.id || div.faction !== b.faction) continue;
          for (const rid of div.regimentIds) {
            if (remainingGarrison <= 0) break;
            const r = regiments[rid];
            if (!r || r.status !== 'ACTIVE' || r.hp <= 0) continue;
            const take = Math.min(Math.max(0, r.hp - 1), remainingGarrison);
            if (take > 0) {
              regiments[rid] = {
                ...r,
                hp: r.hp - take,
                org: Math.max(10, r.org - Math.round(take * 0.25)),
              };
              remainingGarrison -= take;
            }
          }
        }
      }
    }

    // 4. Record battle telegram
    const dateStr = formatGameDate(state.startDate, state.dayCount);
    const sunkNote =
      av && av.sunkNames.length > 0
        ? i18n.t('tactical.telegrams.sunkNote', { ships: av.sunkNames.join('、') })
        : '';
    const title =
      cfg?.sourceKind === 'BASE'
        ? cfg.targetKind === 'BASE'
          ? i18n.t('tactical.telegrams.baseAirstrikeBaseTitle', {
              origin: av?.sourceName ?? '',
              base: av?.targetName ?? battle.locationName,
            })
          : i18n.t('tactical.telegrams.baseAirstrikeFleetTitle', {
              origin: av?.sourceName ?? '',
              target: av?.targetName ?? battle.locationName,
            })
        : cfg?.targetKind === 'BASE'
        ? i18n.t('tactical.telegrams.airstrikeBaseTitle', {
            fleet: av?.sourceName ?? '',
            base: av?.targetName ?? battle.locationName,
          })
        : i18n.t('tactical.telegrams.airstrikeFleetTitle', {
            fleet: av?.sourceName ?? '',
            target: av?.targetName ?? battle.locationName,
          });
    const body =
      cfg?.targetKind === 'BASE'
        ? i18n.t('battle.logs.airstrikeTacticalCompleteBase', {
            source: av?.sourceName ?? '',
            target: av?.targetName ?? battle.locationName,
            dmg: av?.totalDamage ?? 0,
            garrison: av?.garrisonDamage ?? 0,
            fuel: av?.fuelBurned ?? 0,
            ammo: av?.ammoBurned ?? 0,
            enemyAirLost: av?.enemyPlanesLost ?? 0,
            planesLost: planesLostTotal,
            sunkNote,
          })
        : i18n.t('battle.logs.airstrikeTacticalCompleteFleet', {
            source: av?.sourceName ?? '',
            target: av?.targetName ?? battle.locationName,
            dmg: av?.totalDamage ?? 0,
            sunkNote,
            planesLost: planesLostTotal,
          });

    const telegram = {
      id: `tg_airstrike_${state.dayCount}_${Date.now()}`,
      day: state.dayCount,
      dateStr,
      title,
      body,
      category: 'BATTLE' as const,
      read: false,
    };

    return {
      ...state,
      ships,
      fleets,
      bases,
      regiments,
      divisions,
      admirals,
      telegrams: [telegram, ...state.telegrams].slice(0, 60),
      activeBattle: null,
    };
  }

  const ships = { ...state.ships };
  const fleets = { ...state.fleets };
  const bases = { ...state.bases };
  const admirals = { ...state.admirals };

  const syncSnapshots = (snaps: BattleShipSnapshot[], fleetId: string | null) => {
    const survivingIds: string[] = [];
    for (const sn of snaps) {
      const sh = ships[sn.shipId];
      if (!sh) continue;
      const updated = { ...sh };
      updated.hp = sn.hp;
      updated.ammo = Math.max(0, updated.ammo - Math.round(updated.maxAmmo * 0.28));
      updated.fuel = Math.max(0, updated.fuel - Math.round(updated.maxFuel * 0.08));
      updated.exp = Math.min(100, updated.exp + (sn.sunk ? 0 : 8));

      // Scale air wing proportionally to planesAfter; seaplanes only suffer attrition on heavy hull damage
      const totalBefore = Math.max(1, sn.planesBefore);
      const ratio = sn.planesAfter / totalBefore;
      const curSeaplanes = updated.airWing.seaplanes ?? 0;
      const hpLostRatio = Math.max(0, (sn.hpBefore - sn.hp) / Math.max(1, sn.maxHp));
      const seaplanesAfter =
        sn.sunk || sn.hp <= 0
          ? 0
          : hpLostRatio > 0.35
            ? Math.max(0, curSeaplanes - Math.floor(curSeaplanes * hpLostRatio * 0.5))
            : curSeaplanes;
      const fLoss = Math.max(0, updated.airWing.fighters - Math.round(updated.airWing.fighters * ratio));
      const dLoss = Math.max(0, updated.airWing.diveBombers - Math.round(updated.airWing.diveBombers * ratio));
      const tLoss = Math.max(0, updated.airWing.torpedoBombers - Math.round(updated.airWing.torpedoBombers * ratio));
      const customModels = state.factions[updated.faction]?.customAircraftModels;
      const withAirLoss = applyRoleLossesToShip(updated, fLoss, dLoss, tLoss, customModels);
      updated.airWing = {
        ...withAirLoss.airWing,
        seaplanes: seaplanesAfter,
      };

      if (sn.sunk || sn.hp <= 0) {
        updated.status = 'SUNK';
        updated.fleetId = null;
        updated.baseId = null;
      } else {
        survivingIds.push(sh.id);
      }
      ships[sh.id] = updated;
    }

    if (fleetId && fleets[fleetId]) {
      const fl = { ...fleets[fleetId], shipIds: survivingIds };
      if (fl.admiralId && admirals[fl.admiralId]) {
        admirals[fl.admiralId] = {
          ...admirals[fl.admiralId],
          exp: Math.min(100, admirals[fl.admiralId].exp + 6),
        };
      }
      if (survivingIds.length === 0) {
        if (fl.admiralId && admirals[fl.admiralId]) {
          admirals[fl.admiralId] = {
            ...admirals[fl.admiralId],
            assignedFleetId: null,
          };
        }
        delete fleets[fleetId];
      } else {
        fleets[fleetId] = fl;
      }
    }
  };

  if (battle.attackerFleetId) {
    syncSnapshots(battle.attackerShips, battle.attackerFleetId);
  }
  if (battle.defenderFleetId) {
    syncSnapshots(battle.defenderShips, battle.defenderFleetId);
  }

  // Apply base damage or capture (using defending divisions instead of legacy garrison)
  const regiments = { ...(state.regiments ?? {}) };
  const divisions = { ...(state.divisions ?? {}) };

  if (battle.baseId && bases[battle.baseId]) {
    const b = { ...bases[battle.baseId] };
    const lb = battle.landBattle;

    // Distribute ground/bombardment casualties to defending divisions stationed at this base
    const defendingRegs = Object.values(divisions)
      .filter((d) => d.baseId === b.id && d.faction === b.faction)
      .flatMap((d) => d.regimentIds)
      .map((id) => regiments[id])
      .filter((r) => Boolean(r && r.status === 'ACTIVE'));

    if (defendingRegs.length > 0 && battle.garrisonDamageDealt > 0) {
      const dmgPerReg = Math.max(1, Math.round(battle.garrisonDamageDealt / defendingRegs.length));
      for (const r of defendingRegs) {
        const nextHp = battle.baseCaptured ? 0 : Math.max(0, r.hp - dmgPerReg);
        regiments[r.id] = {
          ...r,
          hp: nextHp,
          org: battle.baseCaptured ? 0 : Math.max(0, r.org - Math.round(dmgPerReg * 0.8)),
          status: nextHp <= 0 ? 'DESTROYED' : 'ACTIVE',
        };
      }
    }

    const defCustomModels = state.factions[b.faction]?.customAircraftModels;
    if (lb && ((lb.landFightersLost ?? 0) > 0 || (lb.landBombersLost ?? 0) > 0)) {
      const afterLoss = applyLossesToBaseAircraft(
        b,
        lb.landFightersLost ?? 0,
        lb.landBombersLost ?? 0,
        defCustomModels
      );
      b.landFighters = afterLoss.landFighters;
      b.landBombers = afterLoss.landBombers;
      if (afterLoss.aircraftStock) b.aircraftStock = afterLoss.aircraftStock;
    } else if (battle.baseDamageDealt > 120) {
      const afterLoss = applyLossesToBaseAircraft(
        b,
        Math.round(battle.baseDamageDealt / 25),
        Math.round(battle.baseDamageDealt / 30),
        defCustomModels
      );
      b.landFighters = afterLoss.landFighters;
      b.landBombers = afterLoss.landBombers;
      if (afterLoss.aircraftStock) b.aircraftStock = afterLoss.aircraftStock;
    }
    if (battle.baseCaptured) {
      b.landFighters = 0;
      b.landBombers = 0;
      b.aircraftStock = {};
    }
    if (lb && lb.fortHp <= 0 && b.fortLevel > 1) {
      b.fortLevel = Math.max(1, b.fortLevel - 1);
    }
    if (battle.battleType === 'SHORE_BOMBARD' && battle.baseDamageDealt > 0) {
      const fuelBurn = Math.min(b.fuel, Math.round(battle.baseDamageDealt * 1.6));
      const ammoBurn = Math.min(b.ammo, Math.round(battle.baseDamageDealt * 1.2));
      b.fuel -= fuelBurn;
      b.ammo -= ammoBurn;
    }

    // Handle embarked attacking divisions (casualties, transport loss, and disembarkation on capture)
    const atkFleetAfter = battle.attackerFleetId ? fleets[battle.attackerFleetId] : null;
    const survivingTransportCount = atkFleetAfter
      ? atkFleetAfter.shipIds.filter((sid) => ships[sid]?.status === 'ACTIVE' && ships[sid]?.shipClass === 'AO').length
      : 0;
    const embarkedIds = atkFleetAfter?.embarkedDivisionIds ?? [];

    if (embarkedIds.length > 0 && lb) {
      const lossRatio = lb.attackerMaxTroops > 0
        ? Math.max(0, Math.min(1, (lb.attackerMaxTroops - lb.attackerTroops) / lb.attackerMaxTroops))
        : 0;
      for (const divId of embarkedIds) {
        const d = divisions[divId];
        if (!d) continue;
        for (const rid of d.regimentIds) {
          const r = regiments[rid];
          if (!r || r.status !== 'ACTIVE') continue;
          const nextHp = Math.max(0, Math.round(r.hp * (1 - lossRatio)));
          regiments[rid] = {
            ...r,
            hp: nextHp,
            org: Math.max(0, Math.round(r.org * (1 - lossRatio * 0.8))),
            status: nextHp <= 0 ? 'DESTROYED' : 'ACTIVE',
          };
        }
      }
    }

    // If all Transport Ships (AO) were sunk at sea before landing, embarked divisions are lost
    if (embarkedIds.length > 0 && survivingTransportCount === 0 && !battle.baseCaptured && atkFleetAfter) {
      for (const divId of embarkedIds) {
        const d = divisions[divId];
        if (!d) continue;
        for (const rid of d.regimentIds) {
          if (regiments[rid]) {
            regiments[rid] = { ...regiments[rid], hp: 0, org: 0, status: 'DESTROYED', baseId: null };
          }
        }
        divisions[divId] = { ...d, embarkedFleetId: null, baseId: null };
      }
      fleets[atkFleetAfter.id] = { ...atkFleetAfter, embarkedDivisionIds: [] };
    }

    // Handle attacking Army Division in OVERLAND / AIRBORNE battles
    const atkDivId = battle.attackerDivisionId;
    if (battle.battleType === 'OVERLAND' && atkDivId && divisions[atkDivId] && lb) {
      const div = { ...divisions[atkDivId] };
      const lossRatio =
        lb.attackerMaxTroops > 0
          ? Math.max(0, Math.min(1, (lb.attackerMaxTroops - lb.attackerTroops) / lb.attackerMaxTroops))
          : 0;
      for (const rid of div.regimentIds) {
        const r = regiments[rid];
        if (!r || r.status !== 'ACTIVE') continue;
        const nextHp = Math.max(0, Math.round(r.hp * (1 - lossRatio)));
        regiments[rid] = {
          ...r,
          hp: nextHp,
          org: Math.max(0, Math.round(r.org * (1 - lossRatio * 0.75))),
          status: nextHp <= 0 ? 'DESTROYED' : 'ACTIVE',
        };
      }
      div.fuel = Math.max(0, div.fuel - 35);
      div.ammo = Math.max(0, div.ammo - 50);

      const fallbackBaseId = battle.attackerBaseId ?? div.originBaseId ?? div.baseId;
      const destBaseId = battle.baseCaptured ? b.id : fallbackBaseId;
      div.baseId = destBaseId;
      div.originBaseId = destBaseId ?? div.originBaseId;
      div.targetBaseId = null;
      div.activeLineId = null;
      div.route = [];
      div.mission = 'IDLE';
      if (destBaseId) {
        for (const rid of div.regimentIds) {
          if (regiments[rid] && regiments[rid].status === 'ACTIVE') {
            regiments[rid] = { ...regiments[rid], baseId: destBaseId };
          }
        }
      }
      divisions[atkDivId] = div;
    }

    const canCapture =
      battle.baseCaptured &&
      (!battle.attackerFleetId ||
        (survivingTransportCount > 0 && embarkedIds.length > 0) ||
        battle.landBattle === null);

    if (canCapture) {
      b.faction = battle.attackerFaction;
      // Disembark surviving embarked divisions onto the newly captured base!
      if (atkFleetAfter && embarkedIds.length > 0) {
        for (const divId of embarkedIds) {
          const d = divisions[divId];
          if (!d) continue;
          divisions[divId] = {
            ...d,
            baseId: b.id,
            originBaseId: b.id,
            embarkedFleetId: null,
            mission: 'IDLE',
          };
          for (const rid of d.regimentIds) {
            if (regiments[rid] && regiments[rid].status === 'ACTIVE') {
              regiments[rid] = { ...regiments[rid], baseId: b.id };
            }
          }
        }
        fleets[atkFleetAfter.id] = {
          ...atkFleetAfter,
          embarkedDivisionIds: [],
          baseId: b.id,
          originBaseId: b.id,
          targetBaseId: null,
          route: [],
          mission: 'IDLE',
          x: b.x,
          y: b.y,
          progress: 0,
        };
      } else if (battle.attackerFleetId && fleets[battle.attackerFleetId]) {
        fleets[battle.attackerFleetId] = {
          ...fleets[battle.attackerFleetId],
          baseId: b.id,
          originBaseId: b.id,
          targetBaseId: null,
          route: [],
          mission: 'IDLE',
          x: b.x,
          y: b.y,
          progress: 0,
        };
      }
    } else if (
      battle.attackerFleetId &&
      fleets[battle.attackerFleetId] &&
      battle.stance === 'RETREAT'
    ) {
      // Return attacker to origin base (or friendly port if HQ is inland) if retreating
      const fl = fleets[battle.attackerFleetId];
      const hqId = FACTION_META[fl.faction].hqBaseId;
      const home =
        (fl.originBaseId && bases[fl.originBaseId]?.portLevel > 0 ? fl.originBaseId : null) ??
        (bases[hqId]?.portLevel > 0 ? hqId : null) ??
        Object.values(bases).find((cand) => cand.faction === fl.faction && cand.portLevel > 0)?.id ??
        hqId;
      if (bases[home] && bases[home].portLevel > 0) {
        fleets[battle.attackerFleetId] = {
          ...fl,
          targetBaseId: home,
          route: [home],
          mission: 'MOVE',
        };
      }
    }
    bases[b.id] = b;
  }

  // Recompute VP for all factions
  const factions = { ...state.factions };
  for (const fac of ALL_FACTIONS) {
    const vp = Object.values(bases)
      .filter((b) => b.faction === fac)
      .reduce((acc, b) => acc + b.strategicValue, 0);
    factions[fac] = { ...factions[fac], victoryPoints: vp };
  }

  const lostAllHQs = (side: Alliance) => ALL_FACTIONS
    .filter((fac) => getAlliance(fac) === side)
    .every((fac) => getAlliance(bases[FACTION_META[fac].hqBaseId].faction) !== side);
  let winner = state.winner;
  if (lostAllHQs('AXIS')) winner = 'ALLIES';
  if (lostAllHQs('ALLIES')) winner = 'AXIS';

  return {
    ...state,
    ships,
    fleets,
    regiments,
    divisions,
    bases,
    admirals,
    factions,
    activeBattle: null,
    winner,
  };
}
