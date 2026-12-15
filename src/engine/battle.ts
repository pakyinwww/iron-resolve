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
}

export function getFactionTechBonuses(completedTechIds: string[]): TechBonusSummary {
  const sum: TechBonusSummary = {
    recon: 0,
    nightCombat: 0,
    airAttack: 0,
    aa: 0,
    firepower: 0,
    torpedo: 0,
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
  base: Base | null
): number {
  let score = 15;
  for (const s of ships) {
    if (s.status !== 'ACTIVE' || s.hp <= 0) continue;
    if (s.shipClass === 'CV' || s.shipClass === 'CVL') score += 18;
    else if (s.shipClass === 'CA' || s.shipClass === 'CL') score += 8;
    else if (s.shipClass === 'SS') score += 10;
    else score += 4;
  }
  if (admiral) {
    score += Math.round(admiral.command * 0.25 + admiral.air * 0.15);
  }
  if (base) {
    score += base.airfieldLevel * 10;
  }
  score = Math.round(score * (1 + tech.recon / 100));
  return score;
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

  const atkRecon = calcFleetRecon(atkShips, atkAdmiral, atkTech, null);
  const defRecon = calcFleetRecon(
    defShips,
    defAdmiral,
    defTech,
    base && base.faction === defenderFaction ? base : null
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
    locationName,
    locationX: base ? base.x : atkFleet.x,
    locationY: base ? base.y : atkFleet.y,
    baseId,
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
    logs,
    animationSeed: Date.now() % 10000,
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

export function advanceBattlePhase(
  state: GameState,
  chosenStance?: TacticalStance
): BattleState {
  const battle = state.activeBattle;
  if (!battle) throw new Error('No active battle');

  // Deep clone battle state
  const next: BattleState = {
    ...battle,
    stance: chosenStance ?? battle.stance,
    attackerShips: battle.attackerShips.map((s) => ({ ...s })),
    defenderShips: battle.defenderShips.map((s) => ({ ...s })),
    logs: [...battle.logs],
    animationSeed: battle.animationSeed + 137,
  };

  let seed = next.animationSeed;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const atkFleet = state.fleets[next.attackerFleetId];
  const defFleet = next.defenderFleetId ? state.fleets[next.defenderFleetId] : null;
  const base = next.baseId ? state.bases[next.baseId] : null;

  const atkAdm = atkFleet.admiralId ? state.admirals[atkFleet.admiralId] : null;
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
        (1 + tech.airAttack / 100) * (adm ? 0.85 + adm.air / 200 : 1);
      const aaMult = 1 + tech.aa / 100;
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

    const calcSurfacePower = (
      snaps: BattleShipSnapshot[],
      adm: Admiral | null,
      tech: TechBonusSummary,
      isNight: boolean
    ) => {
      let gunPower = 0;
      let torpPower = 0;
      for (const sn of snaps) {
        if (sn.sunk) continue;
        const sh = state.ships[sn.shipId];
        if (!sh || sh.ammo <= 5) continue;
        const hpFactor = 0.45 + 0.55 * (sn.hp / sn.maxHp);
        gunPower += sh.firepower * hpFactor;
        torpPower += sh.torpedo * hpFactor;
      }
      const admMult = adm ? 0.85 + adm.surface / 200 : 1;
      const nightGunMult = isNight ? 0.85 + tech.nightCombat / 100 : 1.0;
      const nightTorpMult = isNight ? 1.55 + tech.nightCombat / 100 : 0.7;

      return {
        gun: gunPower * 1.9 * admMult * (1 + tech.firepower / 100) * nightGunMult,
        torp: torpPower * 1.75 * admMult * (1 + tech.torpedo / 100) * nightTorpMult,
      };
    };

    const atkSurf = calcSurfacePower(next.attackerShips, atkAdm, atkTech, next.isNight);
    const defSurf = calcSurfacePower(next.defenderShips, defAdm, defTech, next.isNight);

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

    // Shore bombardment / Amphibious invasion if attacking an enemy base
    if (base && base.faction === next.defenderFaction) {
      const defFleetAlive = next.defenderShips.some((s) => !s.sunk);
      if (!defFleetAlive || atkFleet.mission === 'BOMBARD' || atkFleet.mission === 'INVADE') {
        const bombardPower = Math.round(atkSurf.gun * 0.45);
        const garrisonDmg =
          atkFleet.mission === 'INVADE'
            ? Math.round(bombardPower * 0.85 + next.attackerShips.filter((s) => !s.sunk).length * 28)
            : Math.round(bombardPower * 0.45);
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

        if (
          atkFleet.mission === 'INVADE' &&
          !defFleetAlive &&
          base.garrison - next.garrisonDamageDealt <= 0
        ) {
          next.baseCaptured = true;
          next.logs.push({
            phase: 'SURFACE',
            text: i18n.t('battle.logs.baseCaptured', {
              base: getBaseName(base),
              faction: next.attackerFaction,
            }),
            highlight: 'CRITICAL',
          });
        }
      }
    }

    return next;
  }

  // ---------------- PHASE: SURFACE -> PURSUIT / RESULT ----------------
  if (next.phase === 'SURFACE') {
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

  return next;
}

/**
 * Applies finished BattleState back into main GameState (updates HP, ammo, planes, sinks ships, captures base).
 */
export function applyBattleResult(state: GameState): GameState {
  const battle = state.activeBattle;
  if (!battle) return state;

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

      // Scale air wing proportionally to planesAfter
      const totalBefore = Math.max(1, sn.planesBefore);
      const ratio = sn.planesAfter / totalBefore;
      updated.airWing = {
        ...updated.airWing,
        fighters: Math.round(updated.airWing.fighters * ratio),
        diveBombers: Math.round(updated.airWing.diveBombers * ratio),
        torpedoBombers: Math.round(updated.airWing.torpedoBombers * ratio),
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

  syncSnapshots(battle.attackerShips, battle.attackerFleetId);
  if (battle.defenderFleetId) {
    syncSnapshots(battle.defenderShips, battle.defenderFleetId);
  }

  // Apply base damage or capture
  if (battle.baseId && bases[battle.baseId]) {
    const b = { ...bases[battle.baseId] };
    b.garrison = Math.max(0, b.garrison - battle.garrisonDamageDealt);
    if (battle.baseDamageDealt > 120) {
      b.landFighters = Math.max(0, b.landFighters - Math.round(battle.baseDamageDealt / 25));
      b.landBombers = Math.max(0, b.landBombers - Math.round(battle.baseDamageDealt / 30));
    }
    if (battle.baseCaptured) {
      b.faction = battle.attackerFaction;
      b.garrison = Math.round(b.maxGarrison * 0.45);
      // Dock attacker fleet if still alive
      if (fleets[battle.attackerFleetId]) {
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
    } else if (fleets[battle.attackerFleetId] && battle.stance === 'RETREAT') {
      // Return attacker to origin base if retreating
      const fl = fleets[battle.attackerFleetId];
      const home = fl.originBaseId ?? FACTION_META[fl.faction].hqBaseId;
      if (bases[home]) {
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
    bases,
    admirals,
    factions,
    activeBattle: null,
    winner,
  };
}
