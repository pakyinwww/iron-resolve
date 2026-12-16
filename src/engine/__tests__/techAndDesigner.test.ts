import { describe, expect, it } from 'vitest';
import { getActiveAircraftModel } from '../../data/aircraft';
import { TECH_TREE } from '../../data/tech';
import { getFactionTechBonuses } from '../battle';
import {
  getAircraftDesignBudget,
  getShipDesignBudget,
  getTankDesignBudget,
  previewAircraftDesign,
  previewShipDesign,
  previewTankDesign,
} from '../designer';
import { useGameStore } from '../../store/gameStore';
import { ALL_TECH_CATEGORIES } from '../../types/game';

describe('Expanded Tech Tree & P.T.O. II Weapon Designer', () => {
  it('defines all 7 tech categories with 3 tiers each and valid prerequisites', () => {
    expect(ALL_TECH_CATEGORIES).toEqual([
      'RADAR',
      'COMMS',
      'CRYPTO',
      'AVIATION',
      'ORDNANCE',
      'ARMOR',
      'INDUSTRY',
    ]);
    const idSet = new Set(TECH_TREE.map((t) => t.id));
    for (const cat of ALL_TECH_CATEGORIES) {
      const nodes = TECH_TREE.filter((t) => t.category === cat);
      expect(nodes.length).toBe(3);
      for (const node of nodes) {
        if (node.prereqId) {
          expect(idSet.has(node.prereqId)).toBe(true);
        }
      }
    }
  });

  it('aggregates all new tech bonuses in getFactionTechBonuses', () => {
    const bonuses = getFactionTechBonuses([
      'comms_1',
      'crypto_2',
      'armor_1',
      'ind_1',
      'ind_2',
    ]);
    expect(bonuses.command).toBe(10);
    expect(bonuses.intel).toBe(25);
    expect(bonuses.ambush).toBe(15);
    expect(bonuses.groundAttack).toBe(15);
    expect(bonuses.groundArmor).toBe(15);
    expect(bonuses.productionCost).toBe(20);
    expect(bonuses.buildSpeed).toBe(15);
    expect(bonuses.economyOutput).toBe(15);
  });

  it('scales ship, aircraft, and tank design point budgets with tech progress', () => {
    const baseShip = getShipDesignBudget('BB', []);
    const upgradedShip = getShipDesignBudget('BB', ['ord_1', 'ord_2', 'radar_1', 'ind_1']);
    expect(upgradedShip).toBeGreaterThan(baseShip);

    const baseAir = getAircraftDesignBudget([]);
    const upgradedAir = getAircraftDesignBudget(['air_1', 'air_2', 'radar_1']);
    expect(upgradedAir).toBeGreaterThan(baseAir);

    const baseTank = getTankDesignBudget([]);
    const upgradedTank = getTankDesignBudget(['armor_1', 'armor_2', 'comms_1']);
    expect(upgradedTank).toBeGreaterThan(baseTank);
  });

  it('enforces budget limits and SUPER_HEAVY tank tech lock', () => {
    const overBudgetShip = previewShipDesign(
      'IJN',
      {
        name: '超限界戰艦',
        className: '超限界',
        shipClass: 'BB',
        firepowerPts: 10,
        armorPts: 10,
        torpedoPts: 0,
        aaPts: 10,
        speedPts: 10,
        specialPts: 10,
      },
      []
    );
    expect(overBudgetShip.valid).toBe(false);

    const lockedTank = previewTankDesign(
      'KMS',
      {
        name: 'E-100',
        chassis: 'SUPER_HEAVY',
        hardAttackPts: 4,
        softAttackPts: 2,
        armorPts: 4,
        speedPts: 2,
        siegePts: 2,
      },
      ['armor_1']
    );
    expect(lockedTank.valid).toBe(false);
    expect(lockedTank.requiresTechId).toBe('armor_2');

    const unlockedTank = previewTankDesign(
      'KMS',
      {
        name: 'E-100',
        chassis: 'SUPER_HEAVY',
        hardAttackPts: 4,
        softAttackPts: 2,
        armorPts: 4,
        speedPts: 2,
        siegePts: 2,
      },
      ['armor_1', 'armor_2']
    );
    expect(unlockedTank.valid).toBe(true);
    expect(unlockedTank.blueprint.armor).toBeGreaterThan(100);

    const validAir = previewAircraftDesign(
      'USN',
      {
        name: 'F8F Bearcat',
        role: 'FIGHTER',
        firepowerPts: 4,
        rangePts: 4,
        airframePts: 4,
      },
      ['air_1']
    );
    expect(validAir.valid).toBe(true);
    expect(validAir.model.combatRadiusKm).toBeGreaterThan(900);
  });

  it('supports end-to-end custom ship, aircraft, and tank design & production in gameStore', () => {
    const store = useGameStore.getState();
    store.startScenario('tora_1941', 'IJN');

    // Give enough funds and ensure HQ has high port/industry/factory & stockpile
    useGameStore.setState((s) => ({
      factions: {
        ...s.factions,
        IJN: {
          ...s.factions.IJN,
          resources: { ...s.factions.IJN.resources, funds: 50000 },
        },
      },
      bases: {
        ...s.bases,
        kure: {
          ...s.bases.kure,
          portLevel: 5,
          industryLevel: 5,
          factoryLevel: 5,
          stockpile: { steel: 20000, oil: 20000, aluminum: 20000 },
        },
      },
    }));

    // 1. Design and build custom ship
    const shipBp = useGameStore.getState().designShip({
      name: '改大和試作艦',
      className: '改大和型',
      shipClass: 'BB',
      firepowerPts: 6,
      armorPts: 6,
      torpedoPts: 0,
      aaPts: 4,
      speedPts: 2,
      specialPts: 0,
    });
    expect(shipBp).not.toBeNull();
    const shipsBefore = Object.keys(useGameStore.getState().ships).length;
    useGameStore.getState().buildShip(shipBp!.id, '紀伊', 'kure');
    const shipsAfter = Object.values(useGameStore.getState().ships);
    expect(shipsAfter.length).toBe(shipsBefore + 1);
    const builtShip = shipsAfter.find((sh) => sh.blueprintId === shipBp!.id);
    expect(builtShip?.name).toBe('紀伊');
    expect(builtShip?.status).toBe('BUILDING');

    // 2. Design and auto-adopt custom aircraft
    const airModel = useGameStore.getState().designAircraft({
      name: '震電改',
      role: 'FIGHTER',
      firepowerPts: 5,
      rangePts: 4,
      airframePts: 3,
    });
    expect(airModel).not.toBeNull();
    const facAfterAir = useGameStore.getState().factions.IJN;
    const activeFighter = getActiveAircraftModel(
      'IJN',
      'FIGHTER',
      facAfterAir.completedTechIds,
      facAfterAir.customAircraftModels,
      facAfterAir.activeCustomAircraftIds
    );
    expect(activeFighter.id).toBe(airModel!.id);
    expect(activeFighter.name).toBe('震電改');

    // 3. Design and recruit custom tank regiment
    const tankBp = useGameStore.getState().designTank({
      name: '四式中戰車 チト',
      chassis: 'MEDIUM',
      hardAttackPts: 5,
      softAttackPts: 4,
      armorPts: 4,
      speedPts: 3,
      siegePts: 0,
    });
    expect(tankBp).not.toBeNull();
    const regsBefore = Object.keys(useGameStore.getState().regiments).length;
    useGameStore.getState().buildCustomTankRegiment(tankBp!.id, 'kure');
    const regsAfter = Object.values(useGameStore.getState().regiments);
    expect(regsAfter.length).toBe(regsBefore + 1);
    const builtReg = regsAfter.find((r) => r.blueprintId === tankBp!.id);
    expect(builtReg?.type).toBe('ARMOR');
    expect(builtReg?.hardAttack).toBe(tankBp!.hardAttack);
    expect(builtReg?.status).toBe('BUILDING');
  });
});
