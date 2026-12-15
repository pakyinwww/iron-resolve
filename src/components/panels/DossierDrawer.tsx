import React, { useMemo, useState } from 'react';
import { LandTransport, OverlandAssaultPanel } from './LandTransport';
import {
  Anchor,
  CheckCircle2,
  Compass,
  Droplets,
  FlaskConical,
  Navigation,
  Package,
  Plane,
  Plus,
  Radio,
  Shield,
  Sparkles,
  Swords,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SHIP_BLUEPRINTS } from '../../data/ships';
import { TECH_TREE } from '../../data/tech';
import {
  controlsLine,
  getOverlandAssaultOptions,
  LAND_LINES,
  MIN_OVERLAND_GARRISON,
} from '../../engine/landTransport';
import { estimateRouteDays, findSeaRoute } from '../../engine/pathfinding';
import { getFleetSpeed } from '../../engine/simulation';
import {
  getAdmiralBio,
  getAdmiralName,
  getAdmiralRank,
  getBaseName,
  getBaseRegion,
  getBlueprintName,
  getFleetName,
  getShipClassLabel,
  getShipClassName,
  getShipName,
  getTechDescription,
  getTechName,
} from '../../i18n/helpers';
import { useGameStore } from '../../store/gameStore';
import { FACTION_META, FleetMission, isHostile, isNeutral } from '../../types/game';

export const DossierDrawer: React.FC = () => {
  const { t } = useTranslation();
  const activePanel = useGameStore((s) => s.activePanel);
  const setActivePanel = useGameStore((s) => s.setActivePanel);

  if (activePanel === 'NONE') return null;

  return (
    <aside className="dossier-panel z-20 flex h-full w-[420px] max-w-[92vw] shrink-0 flex-col overflow-hidden border-l-2 border-[#8c6d3f]">
      <div className="dossier-header flex items-center justify-between px-4 py-2.5">
        <span className="text-sm font-bold tracking-wider">
          {t(`panels.headers.${activePanel}`)}
        </span>
        <button
          onClick={() => setActivePanel('NONE')}
          className="rounded p-1 text-[#d9bc7a] hover:bg-white/10"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 text-xs">
        {activePanel === 'BASE' && <BasePanel />}
        {activePanel === 'ARMY' && <ArmyCommandPanel />}
        {activePanel === 'FLEET' && <FleetPanel />}
        {activePanel === 'SHIPYARD' && <ShipyardPanel />}
        {activePanel === 'LOGISTICS' && <LogisticsPanel />}
        {activePanel === 'TECH' && <TechPanel />}
        {activePanel === 'INTEL' && <IntelPanel />}
      </div>
    </aside>
  );
};

/* ==================== BASE PANEL ==================== */
const BasePanel: React.FC = () => {
  const { t } = useTranslation();
  const selectedBaseId = useGameStore((s) => s.selectedBaseId);
  const bases = useGameStore((s) => s.bases);
  const fleets = useGameStore((s) => s.fleets);
  const playerFaction = useGameStore((s) => s.playerFaction);
  const selectFleet = useGameStore((s) => s.selectFleet);
  const upgradeBaseFacility = useGameStore((s) => s.upgradeBaseFacility);
  const recruitBaseAircraft = useGameStore((s) => s.recruitBaseAircraft);
  const recruitBaseGarrison = useGameStore((s) => s.recruitBaseGarrison);
  const createFleet = useGameStore((s) => s.createFleet);

  const base = selectedBaseId ? bases[selectedBaseId] : null;
  if (!base) return <div className="text-[#5e4d36]">{t('panels.base.selectPrompt')}</div>;

  const isFriendly = base.faction === playerFaction;
  const dockedFleets = Object.values(fleets).filter((f) => f.baseId === base.id);
  const locBaseName = getBaseName(base);

  return (
    <div className="space-y-4">
      <div className="rounded border border-[#8c6d3f]/50 bg-[#fffaf0] p-3">
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-lg font-bold text-[#102136]" style={{ fontFamily: 'var(--font-serif)' }}>
              {locBaseName}{' '}
              {locBaseName !== base.englishName && (
                <span className="text-xs font-normal text-[#6b532e]">{base.englishName}</span>
              )}
            </h3>
            <div className="text-[11px] text-[#5e4d36]">
              {t('panels.base.regionVp', {
                region: getBaseRegion(base),
                vp: base.strategicValue,
              })}
            </div>
          </div>
          <span
            className="rounded px-2 py-0.5 font-mono text-xs font-bold text-white"
            style={{ backgroundColor: FACTION_META[base.faction].badgeBg }}
          >
            {base.faction} {base.isHQ ? t('panels.base.hqBadge') : ''}
          </span>
        </div>

        {/* Fuel / Ammo / Garrison Bars */}
        <div className="mt-3 space-y-2 font-mono">
          <div>
            <div className="flex justify-between text-[11px]">
              <span>{t('panels.base.fuelStock')}</span>
              <span>
                {base.fuel} / {base.maxFuel}
              </span>
            </div>
            <div className="mt-0.5 h-2 overflow-hidden rounded bg-[#d9ccb2]">
              <div
                className="h-full bg-[#d48b28]"
                style={{ width: `${Math.min(100, (base.fuel / base.maxFuel) * 100)}%` }}
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between text-[11px]">
              <span>{t('panels.base.ammoStock')}</span>
              <span>
                {base.ammo} / {base.maxAmmo}
              </span>
            </div>
            <div className="mt-0.5 h-2 overflow-hidden rounded bg-[#d9ccb2]">
              <div
                className="h-full bg-[#3a6b4c]"
                style={{ width: `${Math.min(100, (base.ammo / base.maxAmmo) * 100)}%` }}
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-[11px]">
              <span>{t('panels.base.garrisonTroops')}</span>
              <div className="flex items-center gap-1.5">
                <span>
                  {base.garrison} / {base.maxGarrison}
                </span>
                {isFriendly && base.garrison < base.maxGarrison && (
                  <button
                    onClick={() => recruitBaseGarrison(base.id, 100)}
                    className="brass-btn rounded px-1.5 py-0.5 font-sans text-[10px]"
                    title={t('panels.base.recruitArmyTitle')}
                  >
                    {t('panels.base.recruitArmyBtn')}
                  </button>
                )}
              </div>
            </div>
            <div className="mt-0.5 h-2 overflow-hidden rounded bg-[#d9ccb2]">
              <div
                className="h-full bg-[#8c2d38]"
                style={{ width: `${Math.min(100, (base.garrison / base.maxGarrison) * 100)}%` }}
              />
            </div>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-4 gap-1.5 rounded bg-[#efe4cc] p-2 text-center font-mono text-[10px]">
          <div>{t('panels.base.dailyFunds', { val: base.dailyOutput.funds })}</div>
          <div>{t('panels.base.dailySteel', { val: base.dailyOutput.steel })}</div>
          <div>{t('panels.base.dailyOil', { val: base.dailyOutput.oil })}</div>
          <div>{t('panels.base.dailyAluminum', { val: base.dailyOutput.aluminum })}</div>
        </div>
      </div>

      {isFriendly && <LandTransport baseId={base.id} />}
      <OverlandAssaultPanel baseId={base.id} />
      {/* Facilities & Airbase */}
      <div className="rounded border border-[#8c6d3f]/40 bg-[#faf3e3] p-3">
        <div className="mb-2 font-bold text-[#102136]">{t('panels.base.facilitiesTitle')}</div>
        <div className="space-y-2">
          {(
            [
              { key: 'portLevel', label: t('panels.base.portLevel'), val: base.portLevel },
              { key: 'airfieldLevel', label: t('panels.base.airfieldLevel'), val: base.airfieldLevel },
              { key: 'fortLevel', label: t('panels.base.fortLevel'), val: base.fortLevel },
            ] as const
          ).map((f) => (
            <div key={f.key} className="flex items-center justify-between">
              <span>
                {f.label}: <strong className="font-mono">Lv.{f.val}</strong> / 5
              </span>
              {isFriendly && f.val < 5 && (
                <button
                  onClick={() => upgradeBaseFacility(base.id, f.key)}
                  className="navy-btn rounded px-2 py-0.5 text-[11px]"
                >
                  {t('panels.base.upgradeCost', {
                    funds: 900 * f.val,
                    steel: 650 * f.val,
                  })}
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-[#8c6d3f]/30 pt-2.5">
          <div className="flex items-center gap-1.5">
            <Plane className="h-4 w-4 text-[#102136]" />
            <span>
              {t('panels.base.landAir')} <strong>{base.landFighters}</strong> /{' '}
              {t('panels.base.bombers')} <strong>{base.landBombers}</strong>
            </span>
          </div>
          {isFriendly && (
            <div className="flex gap-1">
              <button
                onClick={() => recruitBaseAircraft(base.id, 'fighters', 10)}
                className="brass-btn rounded px-2 py-0.5 text-[10px]"
              >
                {t('panels.base.addFighters')}
              </button>
              <button
                onClick={() => recruitBaseAircraft(base.id, 'bombers', 10)}
                className="brass-btn rounded px-2 py-0.5 text-[10px]"
              >
                {t('panels.base.addBombers')}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Docked Fleets */}
      <div className="rounded border border-[#8c6d3f]/40 bg-[#faf3e3] p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="font-bold text-[#102136]">
            {t('panels.base.dockedFleets', { count: dockedFleets.length })}
          </span>
          {isFriendly && (
            <button
              onClick={() =>
                createFleet(
                  t('panels.base.newFleetDefaultName', { base: locBaseName }),
                  base.id
                )
              }
              className="navy-btn flex items-center gap-1 rounded px-2 py-0.5 text-[11px]"
            >
              <Plus className="h-3 w-3" /> {t('panels.base.newFleetBtn')}
            </button>
          )}
        </div>
        {dockedFleets.length === 0 ? (
          <div className="text-[11px] text-[#6b5a42]">{t('panels.base.noDockedFleets')}</div>
        ) : (
          <div className="space-y-1.5">
            {dockedFleets.map((fl) => (
              <button
                key={fl.id}
                onClick={() => selectFleet(fl.id)}
                className="flex w-full items-center justify-between rounded border border-[#8c6d3f]/40 bg-[#fffaf0] px-2.5 py-1.5 hover:border-[#102136]"
              >
                <span className="font-bold text-[#102136]">{getFleetName(fl)}</span>
                <span className="font-mono text-[11px] text-[#5e4d36]">
                  {t('panels.base.shipsArrow', { count: fl.shipIds.length })}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

/* ==================== FLEET PANEL ==================== */
const FleetPanel: React.FC = () => {
  const { t } = useTranslation();
  const selectedFleetId = useGameStore((s) => s.selectedFleetId);
  const fleets = useGameStore((s) => s.fleets);
  const ships = useGameStore((s) => s.ships);
  const bases = useGameStore((s) => s.bases);
  const admirals = useGameStore((s) => s.admirals);
  const playerFaction = useGameStore((s) => s.playerFaction);
  const scenarioId = useGameStore((s) => s.scenarioId);
  const dispatchFleet = useGameStore((s) => s.dispatchFleet);
  const assignAdmiral = useGameStore((s) => s.assignAdmiral);
  const repairShip = useGameStore((s) => s.repairShip);
  const transferShipToFleet = useGameStore((s) => s.transferShipToFleet);

  const fleet = selectedFleetId ? fleets[selectedFleetId] : null;
  const [targetBaseId, setTargetBaseId] = useState<string>('');
  const [mission, setMission] = useState<FleetMission>('MOVE');
  const [autoLoop, setAutoLoop] = useState(false);

  const factionBases = Object.values(bases).filter((b) => !isNeutral(b.faction, playerFaction, scenarioId));
  const effectiveTarget = targetBaseId || factionBases.find((b) => b.id !== fleet?.baseId)?.id || '';

  const estDays = useMemo(() => {
    if (!fleet || !effectiveTarget) return 0;
    const origin = fleet.baseId ?? fleet.originBaseId;
    if (!origin) return 0;
    const route = findSeaRoute(bases, origin, effectiveTarget, playerFaction, scenarioId);
    return estimateRouteDays(bases, origin, route, getFleetSpeed(fleet, ships));
  }, [fleet, effectiveTarget, bases, ships, playerFaction, scenarioId]);

  if (!fleet) return <div className="text-[#5e4d36]">{t('panels.fleet.selectPrompt')}</div>;

  const isFriendly = fleet.faction === playerFaction;
  const fleetShips = fleet.shipIds.map((id) => ships[id]).filter(Boolean);
  const unassignedShipsAtBase = fleet.baseId
    ? Object.values(ships).filter(
        (s) =>
          s.faction === playerFaction &&
          s.status === 'ACTIVE' &&
          !s.fleetId &&
          s.baseId === fleet.baseId
      )
    : [];
  const factionAdmirals = Object.values(admirals).filter((a) => a.faction === fleet.faction);
  const currentAdm = fleet.admiralId ? admirals[fleet.admiralId] : null;

  return (
    <div className="space-y-4">
      {/* Fleet Header & Admiral */}
      <div className="rounded border border-[#8c6d3f]/50 bg-[#fffaf0] p-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-[#102136]" style={{ fontFamily: 'var(--font-serif)' }}>
            {getFleetName(fleet)}
          </h3>
          <span className="font-mono text-[11px] font-bold text-[#6b532e]">
            {t('panels.fleet.speedKnots', { speed: getFleetSpeed(fleet, ships) })}
          </span>
        </div>

        <div className="mt-2 flex items-center justify-between gap-2 border-t border-[#8c6d3f]/30 pt-2">
          <span className="text-[11px] font-semibold">{t('panels.fleet.commander')}</span>
          {isFriendly ? (
            <select
              value={fleet.admiralId ?? ''}
              onChange={(e) => assignAdmiral(fleet.id, e.target.value || null)}
              className="rounded border border-[#8c6d3f] bg-[#faf3e3] px-2 py-1 text-xs font-semibold text-[#102136]"
            >
              <option value="">{t('panels.fleet.noCommander')}</option>
              {factionAdmirals.map((a) => (
                <option key={a.id} value={a.id}>
                  {t('panels.fleet.admiralOption', {
                    name: getAdmiralName(a),
                    command: a.command,
                    surface: a.surface,
                    air: a.air,
                  })}
                </option>
              ))}
            </select>
          ) : (
            <span className="font-bold">
              {currentAdm ? getAdmiralName(currentAdm) : t('panels.fleet.unknown')}
            </span>
          )}
        </div>
      </div>

      {/* Dispatch Order Form */}
      {isFriendly && (
        <div className="rounded border border-[#8c6d3f]/50 bg-[#faf3e3] p-3">
          <div className="mb-2 flex items-center gap-1.5 font-bold text-[#102136]">
            <Navigation className="h-4 w-4 text-[#8c6d3f]" />
            {t('panels.fleet.dispatchTitle')}
          </div>

          <div className="space-y-2">
            <div>
              <label className="block text-[11px] text-[#5e4d36]">
                {t('panels.fleet.targetBase')}
              </label>
              <select
                value={effectiveTarget}
                onChange={(e) => setTargetBaseId(e.target.value)}
                className="mt-0.5 w-full rounded border border-[#8c6d3f] bg-white px-2 py-1.5 text-xs font-semibold"
              >
                {factionBases
                  .filter((b) => b.id !== fleet.baseId)
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      [
                      {b.faction === playerFaction
                        ? t('panels.fleet.tagOwn')
                        : !isHostile(b.faction, playerFaction, scenarioId)
                        ? t('panels.fleet.tagAlly')
                        : t('panels.fleet.tagEnemy')}
                      ] {getBaseName(b)} ({getBaseRegion(b)})
                    </option>
                  ))}
              </select>
            </div>

            <div className="grid grid-cols-4 gap-1">
              {(
                [
                  { id: 'MOVE', label: t('panels.fleet.missionMove') },
                  { id: 'SUPPLY', label: t('panels.fleet.missionSupply') },
                  { id: 'BOMBARD', label: t('panels.fleet.missionBombard') },
                  { id: 'INVADE', label: t('panels.fleet.missionInvade') },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  onClick={() => setMission(m.id)}
                  className={`rounded border py-1 text-xs font-bold ${
                    mission === m.id
                      ? 'border-[#102136] bg-[#102136] text-[#f5d57a]'
                      : 'border-[#8c6d3f]/50 bg-white text-[#3b3022]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {mission === 'SUPPLY' && (
              <label className="flex items-center gap-2 text-[11px] text-[#3b3022]">
                <input
                  type="checkbox"
                  checked={autoLoop}
                  onChange={(e) => setAutoLoop(e.target.checked)}
                />
                {t('panels.fleet.autoSupplyLoop')}
              </label>
            )}

            <button
              disabled={!effectiveTarget || fleet.shipIds.length === 0}
              onClick={() => dispatchFleet(fleet.id, effectiveTarget, mission, autoLoop)}
              className="brass-btn flex w-full items-center justify-center gap-1.5 rounded py-2 text-xs"
            >
              <Compass className="h-4 w-4" />
              {t('panels.fleet.dispatchBtn', { days: estDays })}
            </button>
          </div>
        </div>
      )}

      {/* Ship Roster */}
      <div className="space-y-2">
        <div className="font-bold text-[#102136]">
          {t('panels.fleet.rosterTitle', { count: fleetShips.length })}
        </div>
        {fleetShips.map((sh) => {
          const hpPct = Math.round((sh.hp / sh.maxHp) * 100);
          const planes =
            sh.airWing.fighters + sh.airWing.diveBombers + sh.airWing.torpedoBombers;
          return (
            <div
              key={sh.id}
              className="rounded border border-[#8c6d3f]/40 bg-[#fffaf0] p-2.5"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="rounded bg-[#102136] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#f3d286]">
                    {sh.shipClass}
                  </span>
                  <span className="font-bold text-[#102136]">{getShipName(sh)}</span>
                  <span className="text-[10px] text-[#6b5a42]">{getShipClassName(sh)}</span>
                </div>
                {isFriendly && fleet.baseId && sh.hp < sh.maxHp && sh.status === 'ACTIVE' && (
                  <button
                    onClick={() => repairShip(sh.id)}
                    className="navy-btn rounded px-2 py-0.5 text-[10px]"
                  >
                    {t('panels.fleet.repairBtn')}
                  </button>
                )}
              </div>

              <div className="mt-1.5 grid grid-cols-3 gap-2 font-mono text-[10px] text-[#453a2c]">
                <div>
                  {t('panels.fleet.hpStat', { hp: sh.hp, maxHp: sh.maxHp, pct: hpPct })}
                </div>
                <div>
                  {t('panels.fleet.fuelStat', { fuel: sh.fuel, maxFuel: sh.maxFuel })}
                </div>
                <div>
                  {t('panels.fleet.ammoStat', { ammo: sh.ammo, maxAmmo: sh.maxAmmo })}
                </div>
              </div>

              <div className="mt-1 h-1.5 w-full overflow-hidden rounded bg-[#ddd0b6]">
                <div
                  className={`h-full ${
                    hpPct > 60 ? 'bg-[#3a6b4c]' : hpPct > 30 ? 'bg-[#d48b28]' : 'bg-[#b82936]'
                  }`}
                  style={{ width: `${hpPct}%` }}
                />
              </div>

              {sh.airWing.maxCapacity > 0 && (
                <div className="mt-1 font-mono text-[10px] text-[#2c4f73]">
                  {t('panels.fleet.airWingStat', {
                    total: planes,
                    max: sh.airWing.maxCapacity,
                    f: sh.airWing.fighters,
                    db: sh.airWing.diveBombers,
                    tb: sh.airWing.torpedoBombers,
                  })}
                </div>
              )}
              {sh.status === 'REPAIRING' && (
                <div className="mt-1 text-[10px] font-bold text-[#b82936]">
                  {t('panels.fleet.repairingStatus', { days: sh.daysRemaining })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Add unassigned ships at same base */}
      {isFriendly && unassignedShipsAtBase.length > 0 && (
        <div className="rounded border border-[#8c6d3f]/40 bg-[#faf3e3] p-3">
          <div className="mb-1.5 font-bold text-[#102136]">
            {t('panels.fleet.reserveShipsTitle')}
          </div>
          <div className="space-y-1">
            {unassignedShipsAtBase.map((sh) => (
              <button
                key={sh.id}
                onClick={() => transferShipToFleet(sh.id, fleet.id)}
                className="flex w-full items-center justify-between rounded border border-[#8c6d3f]/40 bg-white px-2.5 py-1.5 hover:bg-[#f5ebd6]"
              >
                <span className="font-semibold">
                  [{sh.shipClass}] {getShipName(sh)}
                </span>
                <span className="text-[11px] font-bold text-[#1f6aa5]">
                  {t('panels.fleet.assignShipBtn')}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

/* ==================== SHIPYARD PANEL ==================== */
const ShipyardPanel: React.FC = () => {
  const { t } = useTranslation();
  const playerFaction = useGameStore((s) => s.playerFaction);
  const factions = useGameStore((s) => s.factions);
  const ships = useGameStore((s) => s.ships);
  const bases = useGameStore((s) => s.bases);
  const buildShip = useGameStore((s) => s.buildShip);

  const fState = factions[playerFaction];
  const hqId = FACTION_META[playerFaction].hqBaseId;
  const [customName, setCustomName] = useState('');

  const blueprints = SHIP_BLUEPRINTS.filter(
    (bp) =>
      bp.faction === playerFaction &&
      (!bp.requiredTechId || fState.completedTechIds.includes(bp.requiredTechId))
  );

  const buildingShips = Object.values(ships).filter(
    (s) => s.faction === playerFaction && (s.status === 'BUILDING' || s.status === 'REPAIRING')
  );

  return (
    <div className="space-y-4">
      {buildingShips.length > 0 && (
        <div className="rounded border border-[#8c6d3f]/50 bg-[#fffaf0] p-3">
          <div className="mb-2 flex items-center gap-1.5 font-bold text-[#102136]">
            <Wrench className="h-4 w-4 text-[#8c6d3f]" />
            {t('panels.shipyard.dockTitle', { count: buildingShips.length })}
          </div>
          <div className="space-y-1.5">
            {buildingShips.map((sh) => (
              <div
                key={sh.id}
                className="flex items-center justify-between rounded bg-[#efe4cc] px-2.5 py-1.5 font-mono text-[11px]"
              >
                <span className="font-bold">
                  [{sh.shipClass}] {getShipName(sh)}
                </span>
                <span className="text-[#8c1925]">
                  {sh.status === 'BUILDING'
                    ? t('panels.shipyard.building')
                    : t('panels.shipyard.repairing')}
                  ・{t('panels.shipyard.daysLeft', { days: sh.daysRemaining })}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div>
        <label className="block text-[11px] font-bold text-[#102136]">
          {t('panels.shipyard.customNameLabel')}
        </label>
        <input
          type="text"
          value={customName}
          onChange={(e) => setCustomName(e.target.value)}
          placeholder={
            playerFaction === 'IJN'
              ? t('panels.shipyard.placeholderIJN')
              : t('panels.shipyard.placeholderOther')
          }
          className="mt-1 w-full rounded border border-[#8c6d3f] bg-white px-2.5 py-1.5 text-xs"
        />
      </div>

      <div className="space-y-2.5">
        {blueprints.map((bp) => {
          const r = fState.resources;
          const canAfford =
            r.funds >= bp.buildCost.funds &&
            r.steel >= bp.buildCost.steel &&
            r.oil >= bp.buildCost.oil &&
            r.aluminum >= bp.buildCost.aluminum;

          return (
            <div
              key={bp.id}
              className={`rounded border p-3 ${
                bp.isAltHistory
                  ? 'border-[#8c1925] bg-[#fff5f2]'
                  : 'border-[#8c6d3f]/40 bg-[#fffaf0]'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="rounded bg-[#102136] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#f3d286]">
                    {getShipClassLabel(bp.shipClass)}
                  </span>
                  <span className="font-bold text-[#102136]">{getBlueprintName(bp)}</span>
                </div>
                {bp.isAltHistory && (
                  <span className="flex items-center gap-0.5 rounded bg-[#8c1925] px-1.5 py-0.5 text-[10px] font-bold text-white">
                    <Sparkles className="h-3 w-3" /> {t('panels.shipyard.altHistoryBadge')}
                  </span>
                )}
              </div>

              <div className="mt-1.5 grid grid-cols-4 gap-1 font-mono text-[10px] text-[#453a2c]">
                <div>{t('panels.shipyard.statHp', { val: bp.maxHp })}</div>
                <div>{t('panels.shipyard.statFirepower', { val: bp.firepower })}</div>
                <div>{t('panels.shipyard.statTorpedo', { val: bp.torpedo })}</div>
                <div>{t('panels.shipyard.statAir', { val: bp.airCapacity })}</div>
              </div>

              <div className="mt-2 flex items-center justify-between border-t border-[#8c6d3f]/25 pt-2">
                <span className="font-mono text-[10px] text-[#5e4d36]">
                  {t('panels.shipyard.buildCostLine', {
                    funds: bp.buildCost.funds,
                    steel: bp.buildCost.steel,
                    oil: bp.buildCost.oil,
                    aluminum: bp.buildCost.aluminum,
                    days: bp.buildDays,
                  })}
                </span>
                <button
                  disabled={!canAfford}
                  onClick={() => {
                    buildShip(
                      bp.id,
                      customName,
                      bases[hqId]?.faction === playerFaction
                        ? hqId
                        : Object.values(bases).find((b) => b.faction === playerFaction)?.id ?? hqId
                    );
                    setCustomName('');
                  }}
                  className="brass-btn rounded px-2.5 py-1 text-[11px]"
                >
                  {t('panels.shipyard.buildBtn')}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ==================== LOGISTICS PANEL ==================== */
const LogisticsPanel: React.FC = () => {
  const { t } = useTranslation();
  const bases = useGameStore((s) => s.bases);
  const fleets = useGameStore((s) => s.fleets);
  const playerFaction = useGameStore((s) => s.playerFaction);
  const selectBase = useGameStore((s) => s.selectBase);
  const selectFleet = useGameStore((s) => s.selectFleet);

  const friendlyBases = Object.values(bases)
    .filter((b) => b.faction === playerFaction)
    .sort((a, b) => a.fuel / a.maxFuel - b.fuel / b.maxFuel);

  const supplyFleets = Object.values(fleets).filter(
    (f) => f.faction === playerFaction && (f.mission === 'SUPPLY' || f.name.includes('補給'))
  );

  return (
    <div className="space-y-4">
      <div className="rounded border border-[#8c6d3f]/50 bg-[#fffaf0] p-3 text-[11px] leading-relaxed text-[#453a2c]">
        <div className="mb-1 flex items-center gap-1.5 font-bold text-[#102136]">
          <Package className="h-4 w-4 text-[#8c6d3f]" />
          {t('panels.logistics.guideTitle')}
        </div>
        {t('panels.logistics.guideBody')}
      </div>

      <LandTransport />
      {supplyFleets.length > 0 && (
        <div className="rounded border border-[#8c6d3f]/40 bg-[#faf3e3] p-3">
          <div className="mb-2 font-bold text-[#102136]">
            {t('panels.logistics.supplyFleetsTitle')}
          </div>
          <div className="space-y-1.5">
            {supplyFleets.map((fl) => (
              <button
                key={fl.id}
                onClick={() => selectFleet(fl.id)}
                className="flex w-full items-center justify-between rounded border border-[#8c6d3f]/40 bg-white px-2.5 py-1.5 text-left hover:border-[#102136]"
              >
                <span className="font-bold text-[#102136]">{getFleetName(fl)}</span>
                <span className="font-mono text-[10px] text-[#6b532e]">
                  {t('panels.logistics.cargoStat', {
                    fuel: fl.cargoFuel,
                    ammo: fl.cargoAmmo,
                  })}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-2">
        <div className="font-bold text-[#102136]">{t('panels.logistics.baseStockTitle')}</div>
        {friendlyBases.map((b) => {
          const fuelPct = Math.round((b.fuel / b.maxFuel) * 100);
          const ammoPct = Math.round((b.ammo / b.maxAmmo) * 100);
          return (
            <button
              key={b.id}
              onClick={() => selectBase(b.id)}
              className="w-full rounded border border-[#8c6d3f]/40 bg-[#fffaf0] p-2.5 text-left hover:border-[#102136]"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#102136]">{getBaseName(b)}</span>
                <span
                  className={`flex items-center gap-1 font-mono text-[11px] font-bold ${
                    fuelPct < 30 ? 'text-[#b82936]' : 'text-[#3a6b4c]'
                  }`}
                >
                  <Droplets className="h-3.5 w-3.5" />
                  {t('panels.logistics.fuelAmmoPct', { fuel: fuelPct, ammo: ammoPct })}
                </span>
              </div>
              <div className="mt-1 flex gap-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded bg-[#ddd0b6]">
                  <div className="h-full bg-[#d48b28]" style={{ width: `${fuelPct}%` }} />
                </div>
                <div className="h-1.5 flex-1 overflow-hidden rounded bg-[#ddd0b6]">
                  <div className="h-full bg-[#3a6b4c]" style={{ width: `${ammoPct}%` }} />
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

/* ==================== TECH PANEL ==================== */
const TechPanel: React.FC = () => {
  const { t } = useTranslation();
  const playerFaction = useGameStore((s) => s.playerFaction);
  const factions = useGameStore((s) => s.factions);
  const startResearch = useGameStore((s) => s.startResearch);

  const fState = factions[playerFaction];
  const categories = [
    { key: 'RADAR', title: t('panels.tech.categories.RADAR') },
    { key: 'AVIATION', title: t('panels.tech.categories.AVIATION') },
    { key: 'ORDNANCE', title: t('panels.tech.categories.ORDNANCE') },
  ] as const;

  const activeNode = fState.activeResearch
    ? TECH_TREE.find((n) => n.id === fState.activeResearch?.techId)
    : null;

  return (
    <div className="space-y-4">
      {fState.activeResearch && activeNode && (
        <div className="rounded border-2 border-[#102136] bg-[#fffaf0] p-3">
          <div className="flex items-center gap-1.5 font-bold text-[#102136]">
            <FlaskConical className="h-4 w-4 text-[#8c6d3f]" />
            {t('panels.tech.researching', { name: getTechName(activeNode) })}
          </div>
          {(() => {
            const pct = Math.round(
              (fState.activeResearch!.progressDays / activeNode.researchDays) * 100
            );
            return (
              <div className="mt-2">
                <div className="flex justify-between font-mono text-[10px]">
                  <span>{t('panels.tech.progress', { pct })}</span>
                  <span>
                    {t('panels.tech.progressDays', {
                      current: fState.activeResearch!.progressDays,
                      total: activeNode.researchDays,
                    })}
                  </span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded bg-[#d9ccb2]">
                  <div className="h-full bg-[#1f6aa5]" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {categories.map((cat) => (
        <div key={cat.key} className="space-y-2">
          <div className="border-b border-[#8c6d3f]/40 pb-1 font-bold text-[#102136]">
            {cat.title}
          </div>
          {TECH_TREE.filter((node) => node.category === cat.key).map((node) => {
            const done = fState.completedTechIds.includes(node.id);
            const inProg = fState.activeResearch?.techId === node.id;
            const prereqMet =
              !node.prereqId || fState.completedTechIds.includes(node.prereqId);
            const canStart =
              !done &&
              !inProg &&
              !fState.activeResearch &&
              prereqMet &&
              fState.resources.funds >= node.costFunds;

            return (
              <div
                key={node.id}
                className={`rounded border p-2.5 ${
                  done
                    ? 'border-[#3a6b4c] bg-[#edf6ef]'
                    : node.isAltHistory
                    ? 'border-[#8c1925]/60 bg-[#fff5f2]'
                    : 'border-[#8c6d3f]/40 bg-[#fffaf0]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#102136]">{getTechName(node)}</span>
                  {done ? (
                    <span className="flex items-center gap-1 text-[11px] font-bold text-[#2d6a4f]">
                      <CheckCircle2 className="h-3.5 w-3.5" /> {t('panels.tech.completed')}
                    </span>
                  ) : inProg ? (
                    <span className="font-mono text-[11px] font-bold text-[#1f6aa5]">
                      {t('panels.tech.inProgress')}
                    </span>
                  ) : (
                    <button
                      disabled={!canStart}
                      onClick={() => startResearch(node.id)}
                      className="brass-btn rounded px-2 py-0.5 text-[11px]"
                    >
                      {t('panels.tech.startBtn', {
                        funds: node.costFunds,
                        days: node.researchDays,
                      })}
                    </button>
                  )}
                </div>
                <p className="mt-1 text-[11px] text-[#4a3e2e]">{getTechDescription(node)}</p>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
};

/* ==================== INTEL / TELEGRAM PANEL ==================== */
const IntelPanel: React.FC = () => {
  const { t } = useTranslation();
  const telegrams = useGameStore((s) => s.telegrams);
  const admirals = useGameStore((s) => s.admirals);
  const playerFaction = useGameStore((s) => s.playerFaction);

  const myAdmirals = Object.values(admirals).filter((a) => a.faction === playerFaction);

  return (
    <div className="space-y-4">
      <div>
        <div className="mb-2 flex items-center gap-1.5 font-bold text-[#102136]">
          <Radio className="h-4 w-4 text-[#8c6d3f]" />
          {t('panels.intel.latestTelegrams', { count: telegrams.length })}
        </div>
        <div className="space-y-2">
          {telegrams.slice(0, 15).map((tg) => (
            <div
              key={tg.id}
              className="rounded border border-[#8c6d3f]/40 bg-[#fffaf0] p-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#102136]">{tg.title}</span>
                <span className="font-mono text-[10px] text-[#6b5a42]">{tg.dateStr}</span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-[#453a2c]">{tg.body}</p>
            </div>
          ))}
        </div>
      </div>

      <div>
        <div className="mb-2 flex items-center gap-1.5 font-bold text-[#102136]">
          <Shield className="h-4 w-4 text-[#8c6d3f]" />
          {t('panels.intel.admiralsDossier')}
        </div>
        <div className="space-y-2">
          {myAdmirals.map((a) => (
            <div
              key={a.id}
              className="rounded border border-[#8c6d3f]/40 bg-[#faf3e3] p-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#102136]">
                  {getAdmiralName(a)}{' '}
                  <span className="font-normal text-[#6b532e]">({getAdmiralRank(a)})</span>
                </span>
                <span className="font-mono text-[10px] text-[#5e4d36]">
                  {t('panels.intel.admiralStats', {
                    command: a.command,
                    surface: a.surface,
                    air: a.air,
                    politics: a.politics,
                  })}
                </span>
              </div>
              <p className="mt-1 text-[10px] text-[#4a3e2e]">{getAdmiralBio(a)}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ==================== ARMY COMMAND PANEL ==================== */
const ArmyCommandPanel: React.FC = () => {
  const { t } = useTranslation();
  const state = useGameStore();
  const {
    bases,
    factions,
    playerFaction,
    recruitBaseGarrison,
    redeployGarrisonOverland,
    launchOverlandAssault,
    selectBase,
  } = state;

  const friendlyBases = Object.values(bases)
    .filter((b) => b.faction === playerFaction)
    .sort((a, b) => b.strategicValue - a.strategicValue);

  const totalTroops = friendlyBases.reduce((sum, b) => sum + b.garrison, 0);
  const totalMaxTroops = friendlyBases.reduce((sum, b) => sum + b.maxGarrison, 0);
  const armyShare = 100 - (factions[playerFaction]?.navyBudgetShare ?? 50);
  const dailyRecruit = Math.max(3, Math.round(2 + (armyShare / 100) * 6));

  // Deduplicated active overland assault fronts across all friendly bases
  const activeFronts = useMemo(() => {
    const seen = new Set<string>();
    const list: ReturnType<typeof getOverlandAssaultOptions> = [];
    for (const b of friendlyBases) {
      for (const opt of getOverlandAssaultOptions(state, b.id)) {
        const key = `${opt.fromBaseId}_${opt.toBaseId}`;
        if (!seen.has(key)) {
          seen.add(key);
          list.push(opt);
        }
      }
    }
    return list;
  }, [friendlyBases, state]);

  // Friendly overland lines for troop redeployment
  const friendlyRailLines = LAND_LINES.filter(
    (line) => !line.depot && controlsLine(line, bases, playerFaction)
  );

  return (
    <div className="space-y-4">
      {/* High Command Ground Forces Overview */}
      <div className="rounded border border-[#8c2d38]/50 bg-[#fdf3f2] p-3">
        <div className="flex items-center justify-between font-bold text-[#7f1c29]">
          <span className="flex items-center gap-1.5 text-sm">
            <Users className="h-4 w-4" />
            {t('panels.army.overviewTitle')}
          </span>
          <span className="font-mono text-xs">
            {totalTroops.toLocaleString()} / {totalMaxTroops.toLocaleString()}
          </span>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2 rounded bg-white/80 p-2 font-mono text-[11px] text-[#3a2220]">
          <div>{t('panels.army.budgetShare', { share: armyShare })}</div>
          <div>{t('panels.army.dailyReplenish', { val: dailyRecruit })}</div>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-[#5c3633]">
          {t('panels.army.guideBody')}
        </p>
      </div>

      {/* Active Overland Fronts */}
      <div className="rounded border border-[#8c6d3f]/50 bg-[#fffaf0] p-3">
        <div className="mb-2 flex items-center gap-1.5 font-bold text-[#102136]">
          <Swords className="h-4 w-4 text-[#b82936]" />
          {t('panels.army.frontsTitle', { count: activeFronts.length })}
        </div>
        {activeFronts.length === 0 ? (
          <div className="text-[11px] text-[#6b5a42]">{t('panels.army.noFronts')}</div>
        ) : (
          <div className="space-y-2">
            {activeFronts.map((opt) => {
              const from = bases[opt.fromBaseId];
              const to = bases[opt.toBaseId];
              if (!from || !to) return null;
              return (
                <div
                  key={`${opt.fromBaseId}_${opt.toBaseId}`}
                  className="rounded border border-[#8c2d38]/35 bg-[#fdf6f5] p-2"
                >
                  <div className="flex items-center justify-between font-bold text-[#102136]">
                    <span>
                      {getBaseName(from)} → {getBaseName(to)}
                    </span>
                    <span className="font-mono text-[10px] text-[#7f1c29]">
                      {t('landAssault.enemyDef', { garrison: to.garrison, fort: to.fortLevel })}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[10px] text-[#5e4d36]">
                    <span>{t('landAssault.atkForce', { troops: opt.assaultTroops })}</span>
                    <span>{t('landAssault.supplyCost')}</span>
                  </div>
                  <button
                    disabled={!opt.canLaunch}
                    onClick={() => launchOverlandAssault(opt.fromBaseId, opt.toBaseId)}
                    className="crimson-btn mt-1.5 flex w-full items-center justify-center gap-1 rounded py-1.5 text-[11px] font-bold disabled:opacity-50"
                  >
                    <Swords className="h-3.5 w-3.5" />
                    {opt.canLaunch
                      ? t('landAssault.launchBtn', { target: getBaseName(to) })
                      : t('landAssault.needGarrison', { min: MIN_OVERLAND_GARRISON })}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Friendly Overland Troop Redeployment */}
      {friendlyRailLines.length > 0 && (
        <div className="rounded border border-[#8c6d3f]/50 bg-[#faf3e3] p-3">
          <div className="mb-2 font-bold text-[#102136]">{t('panels.army.redeployTitle')}</div>
          <div className="space-y-2">
            {friendlyRailLines.map((line) => {
              const a = bases[line.from];
              const b = bases[line.to];
              if (!a || !b) return null;
              return (
                <div
                  key={line.id}
                  className="rounded border border-[#8c6d3f]/30 bg-white p-2 text-[11px]"
                >
                  <div className="mb-1.5 flex justify-between font-bold text-[#102136]">
                    <span>
                      {getBaseName(a)} ({a.garrison})
                    </span>
                    <span>↔</span>
                    <span>
                      {getBaseName(b)} ({b.garrison})
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      disabled={a.garrison <= 100 || b.garrison >= b.maxGarrison}
                      onClick={() => redeployGarrisonOverland(a.id, b.id, 100)}
                      className="navy-btn rounded px-2 py-1 text-[10px] disabled:opacity-45"
                    >
                      {t('panels.army.transferTo', { base: getBaseName(b) })}
                    </button>
                    <button
                      disabled={b.garrison <= 100 || a.garrison >= a.maxGarrison}
                      onClick={() => redeployGarrisonOverland(b.id, a.id, 100)}
                      className="navy-btn rounded px-2 py-1 text-[10px] disabled:opacity-45"
                    >
                      {t('panels.army.transferTo', { base: getBaseName(a) })}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Friendly Base Garrisons Roster */}
      <div className="rounded border border-[#8c6d3f]/50 bg-[#fffaf0] p-3">
        <div className="mb-2 font-bold text-[#102136]">
          {t('panels.army.garrisonsTitle', { count: friendlyBases.length })}
        </div>
        <div className="space-y-1.5">
          {friendlyBases.map((b) => (
            <div
              key={b.id}
              className="rounded border border-[#8c6d3f]/30 bg-white px-2.5 py-2"
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  onClick={() => selectBase(b.id)}
                  className="text-left font-bold text-[#102136] hover:underline"
                >
                  {getBaseName(b)}{' '}
                  <span className="font-mono text-[10px] font-normal text-[#6b532e]">
                    Fort Lv.{b.fortLevel}
                  </span>
                </button>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[10px]">
                    {b.garrison}/{b.maxGarrison}
                  </span>
                  {b.garrison < b.maxGarrison && (
                    <button
                      onClick={() => recruitBaseGarrison(b.id, 100)}
                      className="brass-btn rounded px-1.5 py-0.5 text-[10px]"
                      title={t('panels.base.recruitArmyTitle')}
                    >
                      {t('panels.base.recruitArmyBtn')}
                    </button>
                  )}
                </div>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded bg-[#e2d6be]">
                <div
                  className="h-full bg-[#8c2d38]"
                  style={{ width: `${Math.min(100, (b.garrison / b.maxGarrison) * 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
