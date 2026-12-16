import { describe, expect, it } from 'vitest';
import { getAircraftStockTotal } from '../../data/aircraft';
import { createInitialGameState } from '../../data/scenarios';
import { createShipFromBlueprint } from '../../data/ships';
import { disbandFleetToReserve, transferShipToFleetState } from '../fleetReserve';
import { GameState } from '../../types/game';

describe('Fleet Disband & Naval Base Reserve Ships', () => {
  it('disbands a docked fleet: deletes fleet, moves all ships to reserve, preserves ship airWings/fuel/ammo, and unloads fleet cargo, crated aircraft, embarked divisions, and admiral', () => {
    const baseState = createInitialGameState('tora_1941', 'IJN');
    const kure = baseState.bases['kure'];

    // Build a test fleet docked at Kure with a carrier + transport AO
    const cv = createShipFromBlueprint('ijn_shokaku', '翔鶴測試', {
      id: 'cv_test',
      baseId: 'kure',
      fleetId: 'fleet_test',
    });
    const ao = createShipFromBlueprint('ijn_ao', '運輸艦測試', {
      id: 'ao_test',
      baseId: 'kure',
      fleetId: 'fleet_test',
    });

    // Pick an IJN admiral and a division stationed at Kure
    const adm = Object.values(baseState.admirals).find((a) => a.faction === 'IJN')!;
    const div = Object.values(baseState.divisions).find((d) => d.faction === 'IJN')!;

    const state: GameState = {
      ...baseState,
      selectedFleetId: 'fleet_test',
      activePanel: 'FLEET',
      ships: {
        ...baseState.ships,
        [cv.id]: { ...cv, status: 'ACTIVE', fleetId: 'fleet_test', baseId: 'kure' },
        [ao.id]: { ...ao, status: 'ACTIVE', fleetId: 'fleet_test', baseId: 'kure' },
      },
      admirals: {
        ...baseState.admirals,
        [adm.id]: { ...adm, assignedFleetId: 'fleet_test' },
      },
      divisions: {
        ...baseState.divisions,
        [div.id]: { ...div, baseId: null, embarkedFleetId: 'fleet_test' },
      },
      fleets: {
        ...baseState.fleets,
        fleet_test: {
          id: 'fleet_test',
          name: 'Test Task Force',
          faction: 'IJN',
          admiralId: adm.id,
          shipIds: [cv.id, ao.id],
          mission: 'IDLE',
          baseId: 'kure',
          originBaseId: 'kure',
          targetBaseId: null,
          x: kure.x,
          y: kure.y,
          progress: 0,
          route: [],
          cargoFuel: 300,
          cargoAmmo: 200,
          cargo: { steel: 400, oil: 150, food: 100 },
          cargoAircraft: { ijn_a6m2: 12 },
          embarkedDivisionIds: [div.id],
          detected: true,
        },
      },
    };

    const beforeKureFuel = kure.fuel;
    const beforeKureAmmo = kure.ammo;
    const beforeKureFood = kure.food ?? 0;
    const beforeKureSteel = kure.stockpile?.steel ?? 0;
    const beforeKureOil = kure.stockpile?.oil ?? 0;
    const beforeKurePlanes = getAircraftStockTotal(kure.aircraftStock);
    const beforeCvAirWing = { ...cv.airWing };

    const patch = disbandFleetToReserve(state, 'fleet_test');
    expect(patch).not.toBeNull();

    // Fleet is deleted completely
    expect(patch!.fleets!['fleet_test']).toBeUndefined();

    // Selection shifts cleanly to base
    expect(patch!.selectedFleetId).toBeNull();
    expect(patch!.selectedBaseId).toBe('kure');
    expect(patch!.activePanel).toBe('BASE');

    // All ships moved to reserve at Kure, preserving ship-level airWing / fuel / ammo
    const nextCv = patch!.ships![cv.id];
    const nextAo = patch!.ships![ao.id];
    expect(nextCv.fleetId).toBeNull();
    expect(nextCv.baseId).toBe('kure');
    expect(nextCv.airWing.fighters).toBe(beforeCvAirWing.fighters);
    expect(nextCv.airWing.diveBombers).toBe(beforeCvAirWing.diveBombers);
    expect(nextCv.airWing.torpedoBombers).toBe(beforeCvAirWing.torpedoBombers);
    expect(nextCv.fuel).toBe(cv.fuel);
    expect(nextCv.ammo).toBe(cv.ammo);
    expect(nextAo.fleetId).toBeNull();
    expect(nextAo.baseId).toBe('kure');

    // Admiral is unassigned
    expect(patch!.admirals![adm.id].assignedFleetId).toBeNull();

    // Cargo supplies & crated transport aircraft unloaded to Kure
    const nextKure = patch!.bases!['kure'];
    expect(nextKure.fuel).toBe(beforeKureFuel + 300);
    expect(nextKure.ammo).toBe(beforeKureAmmo + 200);
    expect(nextKure.food).toBe(beforeKureFood + 100);
    expect(nextKure.stockpile!.steel).toBe(beforeKureSteel + 400);
    expect(nextKure.stockpile!.oil).toBe(beforeKureOil + 150);
    expect(getAircraftStockTotal(nextKure.aircraftStock)).toBe(beforeKurePlanes + 12);
    expect(nextKure.landFighters).toBe(kure.landFighters + 12);

    // Embarked division disembarked to Kure
    const nextDiv = patch!.divisions![div.id];
    expect(nextDiv.baseId).toBe('kure');
    expect(nextDiv.embarkedFleetId).toBeNull();
    for (const rid of nextDiv.regimentIds) {
      expect(patch!.regiments![rid].baseId).toBe('kure');
    }
  });

  it('refuses to disband a fleet that is at sea', () => {
    const baseState = createInitialGameState('tora_1941', 'IJN');
    const fleet = Object.values(baseState.fleets).find((f) => f.faction === 'IJN')!;
    const seaState: GameState = {
      ...baseState,
      fleets: {
        ...baseState.fleets,
        [fleet.id]: { ...fleet, baseId: null },
      },
    };
    expect(disbandFleetToReserve(seaState, fleet.id)).toBeNull();
  });

  it('unloads excess fleet cargo and crated aircraft when a transport ship is moved to reserve', () => {
    const baseState = createInitialGameState('tora_1941', 'IJN');
    const kure = baseState.bases['kure'];
    const dd = createShipFromBlueprint('ijn_kagero', '陽炎測試', {
      id: 'dd_keep',
      baseId: 'kure',
      fleetId: 'fleet_mix',
    });
    const ao = createShipFromBlueprint('ijn_ao', '運輸艦撤編', {
      id: 'ao_leave',
      baseId: 'kure',
      fleetId: 'fleet_mix',
    });

    const state: GameState = {
      ...baseState,
      ships: {
        ...baseState.ships,
        [dd.id]: { ...dd, status: 'ACTIVE', fleetId: 'fleet_mix', baseId: 'kure' },
        [ao.id]: { ...ao, status: 'ACTIVE', fleetId: 'fleet_mix', baseId: 'kure' },
      },
      fleets: {
        ...baseState.fleets,
        fleet_mix: {
          id: 'fleet_mix',
          name: 'Mixed Convoy',
          faction: 'IJN',
          admiralId: null,
          shipIds: [dd.id, ao.id],
          mission: 'IDLE',
          baseId: 'kure',
          originBaseId: 'kure',
          targetBaseId: null,
          x: kure.x,
          y: kure.y,
          progress: 0,
          route: [],
          cargoFuel: 0,
          cargoAmmo: 0,
          cargo: { steel: 500 },
          cargoAircraft: { ijn_a6m2: 10 },
          detected: true,
        },
      },
    };

    const beforeSteel = kure.stockpile?.steel ?? 0;
    const beforePlanes = getAircraftStockTotal(kure.aircraftStock);

    // Move the AO transport to reserve; remaining DD has 0 cargo/aircraft transport capacity
    const patch = transferShipToFleetState(state, ao.id, null);
    expect(patch).not.toBeNull();
    expect(patch!.ships![ao.id].fleetId).toBeNull();
    expect(patch!.ships![ao.id].baseId).toBe('kure');
    expect(patch!.fleets!['fleet_mix'].shipIds).toEqual([dd.id]);
    expect(patch!.fleets!['fleet_mix'].cargo).toBeUndefined();
    expect(patch!.fleets!['fleet_mix'].cargoAircraft).toBeUndefined();
    expect(patch!.bases!['kure'].stockpile!.steel).toBe(beforeSteel + 500);
    expect(getAircraftStockTotal(patch!.bases!['kure'].aircraftStock)).toBe(beforePlanes + 10);
  });

  it('refuses to disband a fleet or move a ship to reserve when docked at an allied (non-own) port', () => {
    const baseState = createInitialGameState('tora_1941', 'IJN');
    const alliedPort = Object.values(baseState.bases).find(
      (b) => b.faction === 'KMS' && b.portLevel > 0
    )!;
    const dd = createShipFromBlueprint('ijn_kagero', '陽炎盟港', {
      id: 'dd_allied',
      baseId: alliedPort.id,
      fleetId: 'fleet_allied_dock',
    });

    const state: GameState = {
      ...baseState,
      ships: {
        ...baseState.ships,
        [dd.id]: { ...dd, status: 'ACTIVE', fleetId: 'fleet_allied_dock', baseId: alliedPort.id },
      },
      fleets: {
        ...baseState.fleets,
        fleet_allied_dock: {
          id: 'fleet_allied_dock',
          name: 'Docked At Ally',
          faction: 'IJN',
          admiralId: null,
          shipIds: [dd.id],
          mission: 'IDLE',
          baseId: alliedPort.id,
          originBaseId: alliedPort.id,
          targetBaseId: null,
          x: alliedPort.x,
          y: alliedPort.y,
          progress: 0,
          route: [],
          cargoFuel: 0,
          cargoAmmo: 0,
          detected: true,
        },
      },
    };

    expect(disbandFleetToReserve(state, 'fleet_allied_dock')).toBeNull();
    expect(transferShipToFleetState(state, dd.id, null)).toBeNull();
  });

  it('prevents assigning a reserve ship into a fleet docked at a different base', () => {
    const baseState = createInitialGameState('tora_1941', 'IJN');
    const dd = createShipFromBlueprint('ijn_kagero', '預備驅逐', {
      id: 'dd_res',
      baseId: 'kure',
      fleetId: null,
    });
    const otherBase = Object.values(baseState.bases).find(
      (b) => b.faction === 'IJN' && b.portLevel > 0 && b.id !== 'kure'
    )!;

    const state: GameState = {
      ...baseState,
      ships: {
        ...baseState.ships,
        [dd.id]: { ...dd, status: 'ACTIVE', fleetId: null, baseId: 'kure' },
      },
      fleets: {
        ...baseState.fleets,
        fleet_other: {
          id: 'fleet_other',
          name: 'Remote Fleet',
          faction: 'IJN',
          admiralId: null,
          shipIds: [],
          mission: 'IDLE',
          baseId: otherBase.id,
          originBaseId: otherBase.id,
          targetBaseId: null,
          x: otherBase.x,
          y: otherBase.y,
          progress: 0,
          route: [],
          cargoFuel: 0,
          cargoAmmo: 0,
          detected: true,
        },
      },
    };

    expect(transferShipToFleetState(state, dd.id, 'fleet_other')).toBeNull();
  });
});
