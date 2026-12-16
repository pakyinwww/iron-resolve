import React, { useMemo, useState } from 'react';
import { LandTransport } from './LandTransport';
import { ArmyDivisionsPanel } from './ArmyDivisionsPanel';
import { StandingOrderEditor } from './StandingOrderEditor';
import {
  Anchor,
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Compass,
  Crosshair,
  Droplets,
  Flame,
  FlaskConical,
  Navigation,
  Package,
  Plane,
  Plus,
  Radio,
  Shield,
  Ship,
  Sparkles,
  Swords,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { getFleetAirGroupInfo } from '../../data/aircraft';
import { SHIP_BLUEPRINTS } from '../../data/ships';
import { TECH_TREE } from '../../data/tech';
import { estimateRouteDays, findSeaRoute } from '../../engine/pathfinding';
import { getFleetCargoCapacity, getFleetLstCapacity, getFleetSpeed } from '../../engine/simulation';
import { getFleetBombardRange } from '../../engine/tacticalStrike';
import {
  getBaseDailyFoodOutput,
  getBaseEffectiveDailyOutput,
  getFacilityUpgradeCost,
  getRequiredPortLevel,
} from '../../engine/economy';
import { BaseFacilityKey } from '../../types/game';
import {
  getAdmiralBio,
  getAdmiralName,
  getAdmiralRank,
  getBaseName,
  getBaseRegion,
  getBlueprintName,
  getFleetName,
  getMissionLabel,
  getShipClassLabel,
  getShipClassName,
  getShipName,
  getTechDescription,
  getTechName,
} from '../../i18n/helpers';
import { useGameStore } from '../../store/gameStore';
import { AirstrikeMode, FACTION_META, FleetMission, isHostile, isNeutral } from '../../types/game';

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
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const divisions = useGameStore((s) => s.divisions);
  const upgradeBaseFacility = useGameStore((s) => s.upgradeBaseFacility);
  const recruitBaseAircraft = useGameStore((s) => s.recruitBaseAircraft);
  const createFleet = useGameStore((s) => s.createFleet);

  const base = selectedBaseId ? bases[selectedBaseId] : null;
  if (!base) return <div className="text-[#5e4d36]">{t('panels.base.selectPrompt')}</div>;

  const isFriendly = base.faction === playerFaction;
  const factions = useGameStore((s) => s.factions);
  const pf = factions[playerFaction];
  const dockedFleets = Object.values(fleets).filter((f) => f.baseId === base.id);
  const stationedDivisions = Object.values(divisions ?? {}).filter((d) => d.baseId === base.id);
  const locBaseName = getBaseName(base);
  const effOutput = getBaseEffectiveDailyOutput(base);
  const stock = base.stockpile ?? { steel: 0, oil: 0, aluminum: 0 };
  const maxStock = base.maxStockpile ?? { steel: 1, oil: 1, aluminum: 1 };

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
            <div className="flex justify-between text-[11px]">
              <span>
                {t('panels.base.foodStock')} (+{getBaseDailyFoodOutput(base)}/d)
              </span>
              <span className={(base.food ?? 0) <= 0 ? 'font-bold text-[#b82936]' : ''}>
                {base.food ?? 0} / {base.maxFood ?? 4000}
              </span>
            </div>
            <div className="mt-0.5 h-2 overflow-hidden rounded bg-[#d9ccb2]">
              <div
                className="h-full bg-[#7aa340]"
                style={{
                  width: `${Math.min(100, ((base.food ?? 0) / Math.max(1, base.maxFood ?? 4000)) * 100)}%`,
                }}
              />
            </div>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-4 gap-1.5 rounded bg-[#efe4cc] p-2 text-center font-mono text-[10px]">
          <div>{t('panels.base.dailyFunds', { val: effOutput.funds })}</div>
          <div>{t('panels.base.dailySteel', { val: effOutput.steel })}</div>
          <div>{t('panels.base.dailyOil', { val: effOutput.oil })}</div>
          <div>{t('panels.base.dailyAluminum', { val: effOutput.aluminum })}</div>
        </div>

        {/* Local Strategic Resource Warehouse */}
        <div className="mt-3 space-y-1.5 rounded border border-[#8c6d3f]/30 bg-[#f7eedb] p-2.5 font-mono text-[10px]">
          <div className="font-sans text-[11px] font-bold text-[#102136]">
            {t('panels.base.localWarehouse')}
          </div>
          {(
            [
              { key: 'steel', label: t('panels.base.stockSteel'), val: stock.steel, max: maxStock.steel, color: '#5c7080' },
              { key: 'oil', label: t('panels.base.stockOil'), val: stock.oil, max: maxStock.oil, color: '#c47b2b' },
              { key: 'aluminum', label: t('panels.base.stockAluminum'), val: stock.aluminum, max: maxStock.aluminum, color: '#3b82a6' },
            ] as const
          ).map((item) => {
            const isFull = item.val >= item.max;
            return (
              <div key={item.key}>
                <div className="flex justify-between">
                  <span>{item.label}</span>
                  <span className={isFull ? 'font-bold text-[#c2591a]' : ''}>
                    {item.val} / {item.max} {isFull ? `[${t('panels.base.stockFull')}]` : ''}
                  </span>
                </div>
                <div className="mt-0.5 h-1.5 overflow-hidden rounded bg-[#d9ccb2]">
                  <div
                    className="h-full"
                    style={{
                      width: `${Math.min(100, (item.val / Math.max(1, item.max)) * 100)}%`,
                      backgroundColor: isFull ? '#d97706' : item.color,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {isFriendly && <LandTransport baseId={base.id} />}
      {/* Facilities & Airbase */}
      <div className="rounded border border-[#8c6d3f]/40 bg-[#faf3e3] p-3">
        <div className="mb-2 font-bold text-[#102136]">{t('panels.base.facilitiesTitle')}</div>
        <div className="space-y-2">
          {(
            [
              ...(base.baseType !== 'INLAND_CITY' && base.baseType !== 'STRONGPOINT'
                ? [{ key: 'portLevel' as BaseFacilityKey, label: t('panels.base.portLevel'), val: base.portLevel }]
                : []),
              { key: 'airfieldLevel' as BaseFacilityKey, label: t('panels.base.airfieldLevel'), val: base.airfieldLevel },
              { key: 'fortLevel' as BaseFacilityKey, label: t('panels.base.fortLevel'), val: base.fortLevel },
              { key: 'industryLevel' as BaseFacilityKey, label: t('panels.base.industryLevel'), val: base.industryLevel ?? 1 },
              { key: 'depotLevel' as BaseFacilityKey, label: t('panels.base.depotLevel'), val: base.depotLevel ?? 1 },
              { key: 'factoryLevel' as BaseFacilityKey, label: t('panels.base.factoryLevel'), val: base.factoryLevel ?? 0 },
            ]
          ).map((f) => {
            const cost = getFacilityUpgradeCost(base, f.key);
            const canAfford =
              cost !== null && pf.resources.funds >= cost.funds && stock.steel >= cost.steel;
            return (
              <div key={f.key} className="flex items-center justify-between gap-2">
                <span>
                  {f.label}: <strong className="font-mono">Lv.{f.val}</strong> / 5
                </span>
                {isFriendly && cost && (
                  <button
                    disabled={!canAfford}
                    onClick={() => upgradeBaseFacility(base.id, f.key)}
                    className="navy-btn rounded px-2 py-0.5 text-[10px] disabled:opacity-45"
                  >
                    {t('panels.base.upgradeCost', {
                      funds: cost.funds,
                      steel: cost.steel,
                    })}
                  </button>
                )}
              </div>
            );
          })}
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

      {/* Stationed Army Divisions */}
      <div className="rounded border border-[#3a6b4c]/40 bg-[#f4f8f3] p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="font-bold text-[#102136]">
            {t('panels.base.stationedDivisions', { count: stationedDivisions.length })}
          </span>
          {isFriendly && (
            <button
              onClick={() => setActivePanel('ARMY')}
              className="brass-btn rounded px-2 py-0.5 text-[10px] font-bold"
            >
              {t('panels.base.manageArmyBtn')}
            </button>
          )}
        </div>
        {stationedDivisions.length === 0 ? (
          <div className="text-[11px] text-[#6b5a42]">{t('panels.base.noStationedDivisions')}</div>
        ) : (
          <div className="space-y-1.5">
            {stationedDivisions.map((div) => (
              <button
                key={div.id}
                onClick={() => setActivePanel('ARMY')}
                className="flex w-full items-center justify-between rounded border border-[#3a6b4c]/30 bg-white px-2.5 py-1.5 hover:border-[#102136]"
              >
                <span className="font-bold text-[#102136]">{div.name}</span>
                <span className="font-mono text-[11px] text-[#2b5239]">
                  {t('panels.base.regimentsArrow', { count: div.regimentIds.length })}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Docked Fleets */}
      {base.portLevel > 0 && (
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
      )}
    </div>
  );
};

/* ==================== FLEET LIST VIEW ==================== */
const FleetListView: React.FC = () => {
  const { t } = useTranslation();
  const fleets = useGameStore((s) => s.fleets);
  const ships = useGameStore((s) => s.ships);
  const bases = useGameStore((s) => s.bases);
  const admirals = useGameStore((s) => s.admirals);
  const playerFaction = useGameStore((s) => s.playerFaction);
  const selectFleet = useGameStore((s) => s.selectFleet);

  const playerFleets = Object.values(fleets).filter((f) => f.faction === playerFaction);
  const totalShips = playerFleets.reduce((sum, fl) => sum + fl.shipIds.length, 0);

  return (
    <div className="space-y-3">
      <div className="rounded border border-[#8c6d3f]/50 bg-[#fffaf0] p-3">
        <div className="flex items-center justify-between font-bold text-[#102136]">
          <span className="flex items-center gap-1.5 text-sm">
            <Anchor className="h-4 w-4 text-[#8c6d3f]" />
            {t('panels.fleet.listTitle', { count: playerFleets.length })}
          </span>
          <span className="font-mono text-[11px] text-[#5e4d36]">
            {t('panels.fleet.listSummary', { fleets: playerFleets.length, ships: totalShips })}
          </span>
        </div>
        <p className="mt-1.5 text-[11px] text-[#5e4d36]">{t('panels.fleet.listHint')}</p>
      </div>

      {playerFleets.length === 0 ? (
        <div className="rounded border border-[#8c6d3f]/30 bg-[#faf3e3] p-3 text-[11px] text-[#5e4d36]">
          {t('panels.fleet.noFleets')}
        </div>
      ) : (
        <div className="space-y-2">
          {playerFleets.map((fl) => {
            const dockedBase = fl.baseId ? bases[fl.baseId] : null;
            const targetBase = fl.targetBaseId ? bases[fl.targetBaseId] : null;
            const locName = fl.baseId
              ? dockedBase
                ? getBaseName(dockedBase)
                : t('hud.inPort')
              : fl.targetBaseId
              ? t('hud.sailingTo', {
                  base: targetBase ? getBaseName(targetBase) : t('hud.seaFallback'),
                })
              : fl.targetX != null && fl.targetY != null
              ? t('hud.sailingToSea', {
                  x: Math.round(fl.targetX),
                  y: Math.round(fl.targetY),
                })
              : fl.mission === 'PATROL'
              ? t('hud.patrollingSea')
              : t('hud.openSea');
            const adm = fl.admiralId ? admirals[fl.admiralId] : null;
            const speed = getFleetSpeed(fl, ships);

            return (
              <button
                key={fl.id}
                onClick={() => selectFleet(fl.id)}
                className="group w-full rounded border border-[#8c6d3f]/45 bg-[#fffaf0] p-3 text-left transition-all hover:border-[#102136] hover:bg-[#faf3e3] hover:shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 truncate text-sm font-bold text-[#102136]">
                    <Ship className="h-4 w-4 shrink-0 text-[#8c6d3f]" />
                    <span className="truncate" style={{ fontFamily: 'var(--font-serif)' }}>
                      {getFleetName(fl)}
                    </span>
                  </span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                        fl.mission === 'IDLE'
                          ? 'bg-[#e6dac3] text-[#4f4331]'
                          : fl.mission === 'SUPPLY'
                          ? 'bg-[#d9a441]/30 text-[#7a5200]'
                          : 'bg-[#b82936]/15 text-[#9e1f2b]'
                      }`}
                    >
                      {getMissionLabel(fl.mission)}
                    </span>
                    <ChevronRight className="h-4 w-4 text-[#8c6d3f] transition-transform group-hover:translate-x-0.5 group-hover:text-[#102136]" />
                  </div>
                </div>

                <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#5e4d36]">
                  <span className="truncate">{locName}</span>
                  <span className="shrink-0 font-mono">
                    {t('hud.shipCount', { count: fl.shipIds.length })} ·{' '}
                    {t('panels.fleet.speedKnots', { speed })}
                  </span>
                </div>

                <div className="mt-1 flex items-center justify-between text-[10px] text-[#6b5a42]">
                  <span>
                    {t('panels.fleet.commander')}
                    <strong className="text-[#102136]">
                      {adm ? getAdmiralName(adm) : t('panels.fleet.noCommander')}
                    </strong>
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

/* ==================== FLEET PANEL ==================== */
const FleetPanel: React.FC = () => {
  const { t, i18n } = useTranslation();
  const selectedFleetId = useGameStore((s) => s.selectedFleetId);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const fleets = useGameStore((s) => s.fleets);
  const ships = useGameStore((s) => s.ships);
  const bases = useGameStore((s) => s.bases);
  const admirals = useGameStore((s) => s.admirals);
  const factions = useGameStore((s) => s.factions);
  const dayCount = useGameStore((s) => s.dayCount);
  const playerFaction = useGameStore((s) => s.playerFaction);
  const scenarioId = useGameStore((s) => s.scenarioId);
  const tacticalTargeting = useGameStore((s) => s.tacticalTargeting);
  const startTacticalTargeting = useGameStore((s) => s.startTacticalTargeting);
  const setTacticalAirstrikeMode = useGameStore((s) => s.setTacticalAirstrikeMode);
  const cancelTacticalTargeting = useGameStore((s) => s.cancelTacticalTargeting);
  const dispatchFleet = useGameStore((s) => s.dispatchFleet);
  const setFleetStandingOrder = useGameStore((s) => s.setFleetStandingOrder);
  const embarkDivision = useGameStore((s) => s.embarkDivision);
  const disembarkDivision = useGameStore((s) => s.disembarkDivision);
  const divisions = useGameStore((s) => s.divisions);
  const assignAdmiral = useGameStore((s) => s.assignAdmiral);
  const repairShip = useGameStore((s) => s.repairShip);
  const transferShipToFleet = useGameStore((s) => s.transferShipToFleet);

  const fleet = selectedFleetId ? fleets[selectedFleetId] : null;
  const [targetBaseId, setTargetBaseId] = useState<string>('');
  const [mission, setMission] = useState<FleetMission>('MOVE');
  const [autoLoop, setAutoLoop] = useState(false);
  const [preferredAirMode, setPreferredAirMode] = useState<AirstrikeMode>('ALL');

  const factionBases = Object.values(bases).filter((b) => !isNeutral(b.faction, playerFaction, scenarioId));
  const effectiveTarget = targetBaseId || factionBases.find((b) => b.id !== fleet?.baseId)?.id || '';

  const estDays = useMemo(() => {
    if (!fleet || !effectiveTarget) return 0;
    const origin = fleet.baseId ?? fleet.originBaseId;
    if (!origin) return 0;
    const route = findSeaRoute(bases, origin, effectiveTarget, playerFaction, scenarioId);
    return estimateRouteDays(bases, origin, route, getFleetSpeed(fleet, ships));
  }, [fleet, effectiveTarget, bases, ships, playerFaction, scenarioId]);

  if (!fleet) return <FleetListView />;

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
      <button
        onClick={() => setActivePanel('FLEET')}
        className="flex items-center gap-1 rounded border border-[#8c6d3f]/50 bg-[#faf3e3] px-2.5 py-1 text-[11px] font-bold text-[#102136] transition-colors hover:bg-[#efe4cc]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        {t('panels.fleet.backToList')}
      </button>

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

      {/* Direct Tactical Actions (Bombard / Air Strike — no delegation required) */}
      {isFriendly && (() => {
        const completedTechIds = factions[fleet.faction]?.completedTechIds ?? [];
        const isThisTargeting = tacticalTargeting?.fleetId === fleet.id;
        const activeAirMode: AirstrikeMode =
          isThisTargeting && tacticalTargeting.type === 'AIRSTRIKE'
            ? tacticalTargeting.airstrikeMode
            : preferredAirMode;
        const bombardInfo = getFleetBombardRange(fleet, ships, completedTechIds);
        const airInfo = getFleetAirGroupInfo(fleet, ships, completedTechIds, activeAirMode);
        const bombardUsedToday = fleet.lastBombardDay === dayCount;
        const airUsedToday = fleet.lastAirstrikeDay === dayCount;
        const canBombard = bombardInfo.firepower > 0 && bombardInfo.hasAmmo && !bombardUsedToday;
        const hasAnyBombers = airInfo.diveBombers + airInfo.torpedoBombers > 0;
        const hasCarrierAmmo = fleetShips.some(
          (sh) =>
            sh.status === 'ACTIVE' &&
            sh.hp > 0 &&
            sh.ammo >= 10 &&
            (activeAirMode === 'DIVE_BOMBER'
              ? sh.airWing.diveBombers > 0
              : activeAirMode === 'TORPEDO_BOMBER'
                ? sh.airWing.torpedoBombers > 0
                : sh.airWing.diveBombers + sh.airWing.torpedoBombers > 0)
        );
        const canAirstrike = airInfo.strikeBombers > 0 && hasCarrierAmmo && !airUsedToday;
        const isShellActive = isThisTargeting && tacticalTargeting.type === 'SHELL';
        const isShoreBombardActive = isThisTargeting && tacticalTargeting.type === 'SHORE_BOMBARD';
        const isAirstrikeActive = isThisTargeting && tacticalTargeting.type === 'AIRSTRIKE';

        const handleAirModeChange = (nextMode: AirstrikeMode) => {
          setPreferredAirMode(nextMode);
          if (isAirstrikeActive) {
            setTacticalAirstrikeMode(nextMode);
          }
        };

        const dbModelName =
          i18n.language === 'en'
            ? airInfo.diveBomberModel.englishName
            : airInfo.diveBomberModel.name;
        const tbModelName =
          i18n.language === 'en'
            ? airInfo.torpedoBomberModel.englishName
            : airInfo.torpedoBomberModel.name;

        return (
          <div className="rounded border border-[#8c6d3f]/65 bg-[#fff8e8] p-3 shadow-sm">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-bold text-[#102136]">
                <Crosshair className="h-4 w-4 text-[#b82936]" />
                {t('tactical.panelTitle')}
              </div>
              <span className="rounded bg-[#efe4cc] px-1.5 py-0.5 text-[10px] font-semibold text-[#5e4d36]">
                {t('tactical.noDelegationBadge')}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                disabled={!canBombard && !isShellActive}
                onClick={() =>
                  isShellActive
                    ? cancelTacticalTargeting()
                    : startTacticalTargeting(fleet.id, 'SHELL')
                }
                className={`flex flex-col items-center justify-center rounded border px-1.5 py-2 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                  isShellActive
                    ? 'border-[#d97706] bg-[#d97706] text-white shadow-inner'
                    : 'border-[#8c6d3f] bg-[#102136] text-[#f5d57a] hover:bg-[#193250]'
                }`}
              >
                <span className="flex items-center gap-1">
                  <Swords className="h-3.5 w-3.5 shrink-0" />
                  {isShellActive ? t('tactical.shellActiveBtn') : t('tactical.shellBtn')}
                </span>
                <span className="mt-0.5 font-mono text-[10px] font-normal opacity-90">
                  {bombardUsedToday
                    ? t('tactical.usedToday')
                    : bombardInfo.firepower <= 0
                      ? t('tactical.noGuns')
                      : !bombardInfo.hasAmmo
                        ? t('tactical.noAmmo')
                        : t('tactical.rangeKm', { km: bombardInfo.radiusKm })}
                </span>
              </button>

              <button
                disabled={!canBombard && !isShoreBombardActive}
                onClick={() =>
                  isShoreBombardActive
                    ? cancelTacticalTargeting()
                    : startTacticalTargeting(fleet.id, 'SHORE_BOMBARD')
                }
                className={`flex flex-col items-center justify-center rounded border px-1.5 py-2 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                  isShoreBombardActive
                    ? 'border-[#b82936] bg-[#b82936] text-white shadow-inner'
                    : 'border-[#9e3b2e] bg-[#361616] text-[#fecaca] hover:bg-[#4c1d1d]'
                }`}
              >
                <span className="flex items-center gap-1">
                  <Flame className="h-3.5 w-3.5 shrink-0" />
                  {isShoreBombardActive
                    ? t('tactical.shoreBombardActiveBtn')
                    : t('tactical.shoreBombardBtn')}
                </span>
                <span className="mt-0.5 font-mono text-[10px] font-normal opacity-90">
                  {bombardUsedToday
                    ? t('tactical.usedToday')
                    : bombardInfo.firepower <= 0
                      ? t('tactical.noGuns')
                      : !bombardInfo.hasAmmo
                        ? t('tactical.noAmmo')
                        : t('tactical.rangeKm', { km: bombardInfo.radiusKm })}
                </span>
              </button>

              <button
                disabled={!canAirstrike && !isAirstrikeActive}
                onClick={() =>
                  isAirstrikeActive
                    ? cancelTacticalTargeting()
                    : startTacticalTargeting(fleet.id, 'AIRSTRIKE', activeAirMode)
                }
                className={`flex flex-col items-center justify-center rounded border px-1.5 py-2 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                  isAirstrikeActive
                    ? 'border-[#0ea5e9] bg-[#0369a1] text-white shadow-inner'
                    : 'border-[#2d6a9f] bg-[#163a5c] text-[#bae6fd] hover:bg-[#1d4b75]'
                }`}
              >
                <span className="flex items-center gap-1">
                  <Plane className="h-3.5 w-3.5 shrink-0" />
                  {isAirstrikeActive ? t('tactical.airstrikeActiveBtn') : t('tactical.airstrikeBtn')}
                </span>
                <span className="mt-0.5 font-mono text-[10px] font-normal opacity-90">
                  {airUsedToday
                    ? t('tactical.usedToday')
                    : !hasAnyBombers
                      ? t('tactical.noCarrierPlanes')
                      : !hasCarrierAmmo
                        ? t('tactical.noAmmo')
                        : t('tactical.radiusKm', { km: airInfo.radiusKm })}
                </span>
              </button>
            </div>

            {hasAnyBombers && (
              <div className="mt-2.5 rounded border border-[#2d6a9f]/30 bg-[#eef6fb] p-2 text-[10px] text-[#102136]">
                <div className="mb-1 flex items-center justify-between font-bold text-[#163a5c]">
                  <span>{t('tactical.aircraftRadiusTitle')}</span>
                  <span className="font-mono text-[#0369a1]">
                    {t('tactical.radiusKm', { km: airInfo.radiusKm })}
                  </span>
                </div>
                <div className="space-y-0.5 font-mono text-[10px] text-[#2c4a66]">
                  <div>
                    {t('tactical.diveBomberLine', {
                      model: dbModelName,
                      km: airInfo.diveBomberModel.combatRadiusKm,
                      count: airInfo.diveBombers,
                    })}
                  </div>
                  <div>
                    {t('tactical.torpedoBomberLine', {
                      model: tbModelName,
                      km: airInfo.torpedoBomberModel.combatRadiusKm,
                      count: airInfo.torpedoBombers,
                    })}
                  </div>
                </div>
                <div className="mt-1.5 grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'ALL', label: t('tactical.airModeAll'), count: airInfo.diveBombers + airInfo.torpedoBombers },
                      { id: 'DIVE_BOMBER', label: t('tactical.airModeDive'), count: airInfo.diveBombers },
                      { id: 'TORPEDO_BOMBER', label: t('tactical.airModeTorpedo'), count: airInfo.torpedoBombers },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      disabled={opt.count === 0}
                      onClick={() => handleAirModeChange(opt.id)}
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-bold transition-colors disabled:opacity-40 ${
                        activeAirMode === opt.id
                          ? 'border-[#0369a1] bg-[#0369a1] text-white'
                          : 'border-[#2d6a9f]/40 bg-white text-[#163a5c] hover:bg-[#dbeafe]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {isThisTargeting && (
              <div className="mt-2 flex items-center justify-between rounded bg-[#102136] px-2.5 py-1.5 text-[11px] text-[#f5d57a]">
                <span>
                  {isShellActive
                    ? t('tactical.selectShellHint')
                    : isShoreBombardActive
                      ? t('tactical.selectShoreBombardHint')
                      : t('tactical.selectAirstrikeHint')}
                </span>
                <button
                  onClick={cancelTacticalTargeting}
                  className="ml-2 shrink-0 rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-bold text-white hover:bg-white/25"
                >
                  {t('tactical.cancelBtn')}
                </button>
              </div>
            )}
          </div>
        );
      })()}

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
                  .filter((b) => b.id !== fleet.baseId && b.portLevel > 0)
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

      {/* Amphibious LST Division Embarkation */}
      {isFriendly && (() => {
        const lstCap = getFleetLstCapacity(fleet, ships);
        const embarkedIds = fleet.embarkedDivisionIds ?? [];
        const availableHere = fleet.baseId
          ? Object.values(divisions ?? {}).filter(
              (d) => d.faction === playerFaction && d.baseId === fleet.baseId && !d.embarkedFleetId
            )
          : [];
        if (lstCap === 0 && embarkedIds.length === 0) return null;
        return (
          <div className="rounded border border-[#3a6b4c]/50 bg-[#f4f8f3] p-2.5 text-[11px]">
            <div className="mb-1.5 flex items-center justify-between font-bold text-[#102136]">
              <span>
                {t('panels.fleet.amphibiousTitle', { used: embarkedIds.length, cap: lstCap })}
              </span>
            </div>
            {embarkedIds.length === 0 ? (
              <div className="text-[10px] leading-relaxed text-[#5e4d36]">
                {t('panels.fleet.noEmbarkedDivs')}
              </div>
            ) : (
              <div className="space-y-1">
                {embarkedIds.map((divId) => {
                  const div = divisions?.[divId];
                  if (!div) return null;
                  return (
                    <div
                      key={divId}
                      className="flex items-center justify-between rounded bg-white px-2 py-1"
                    >
                      <span className="font-bold text-[#102136]">
                        {div.name} ({div.regimentIds.length}團)
                      </span>
                      {fleet.baseId && bases[fleet.baseId]?.faction === playerFaction && (
                        <button
                          onClick={() => disembarkDivision(fleet.id, divId)}
                          className="brass-btn rounded px-2 py-0.5 text-[10px] font-bold"
                        >
                          {t('panels.fleet.disembarkBtn')}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            {fleet.baseId && embarkedIds.length < lstCap && availableHere.length > 0 && (
              <div className="mt-2 border-t border-[#3a6b4c]/25 pt-1.5">
                <div className="mb-1 text-[10px] text-[#453a2c]">
                  {t('panels.fleet.availableDivsToEmbark')}
                </div>
                <div className="space-y-1">
                  {availableHere.map((div) => (
                    <div
                      key={div.id}
                      className="flex items-center justify-between rounded bg-white/80 px-2 py-1"
                    >
                      <span className="font-semibold text-[#102136]">
                        {div.name} ({div.regimentIds.length}團)
                      </span>
                      <button
                        onClick={() => embarkDivision(fleet.id, div.id)}
                        className="navy-btn rounded px-2 py-0.5 text-[10px] font-bold"
                      >
                        {t('panels.fleet.embarkBtn')}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Standing Logistics Order (for fleets with transport / cargo ships) */}
      {isFriendly && getFleetCargoCapacity(fleet, ships) > 0 && (
        <StandingOrderEditor
          faction={playerFaction}
          currentBaseId={fleet.baseId}
          eligibleBases={Object.values(bases).filter((b) => b.faction === playerFaction && b.portLevel > 0)}
          order={fleet.standingOrder}
          onSave={(order) => setFleetStandingOrder(fleet.id, order)}
        />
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

  const eligiblePorts = Object.values(bases)
    .filter((b) => b.faction === playerFaction && b.portLevel >= 2)
    .sort((a, b) => (b.isHQ ? 1 : 0) - (a.isHQ ? 1 : 0) || b.portLevel - a.portLevel);

  const defaultPortId =
    eligiblePorts.find((b) => b.id === hqId)?.id ?? eligiblePorts[0]?.id ?? '';
  const [buildBaseId, setBuildBaseId] = useState<string>(defaultPortId);
  const activeBuildBase =
    eligiblePorts.find((b) => b.id === buildBaseId) ?? eligiblePorts[0] ?? null;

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
          {t('panels.shipyard.buildBaseLabel')}
        </label>
        {eligiblePorts.length === 0 ? (
          <div className="mt-1 rounded border border-[#8c1925]/40 bg-[#fff5f2] px-2.5 py-1.5 text-[11px] text-[#8c1925]">
            {t('panels.shipyard.noEligiblePort')}
          </div>
        ) : (
          <select
            value={activeBuildBase?.id ?? ''}
            onChange={(e) => setBuildBaseId(e.target.value)}
            className="mt-1 w-full rounded border border-[#8c6d3f] bg-white px-2.5 py-1.5 text-xs"
          >
            {eligiblePorts.map((port) => {
              const s = port.stockpile ?? { steel: 0, oil: 0, aluminum: 0 };
              return (
                <option key={port.id} value={port.id}>
                  {t('panels.shipyard.buildBaseOption', {
                    name: getBaseName(port),
                    port: port.portLevel,
                    steel: s.steel,
                    oil: s.oil,
                    aluminum: s.aluminum,
                  })}
                </option>
              );
            })}
          </select>
        )}
      </div>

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
          const reqPort = getRequiredPortLevel(bp.shipClass);
          const localStock = activeBuildBase?.stockpile ?? { steel: 0, oil: 0, aluminum: 0 };
          const hasPortLevel = (activeBuildBase?.portLevel ?? 0) >= reqPort;
          const canAfford =
            activeBuildBase !== null &&
            hasPortLevel &&
            fState.resources.funds >= bp.buildCost.funds &&
            localStock.steel >= bp.buildCost.steel &&
            localStock.oil >= bp.buildCost.oil &&
            localStock.aluminum >= bp.buildCost.aluminum;

          return (
            <div
              key={bp.id}
              className={`rounded border p-3 ${
                bp.isAltHistory
                  ? 'border-[#8c1925] bg-[#fff5f2]'
                  : 'border-[#8c6d3f]/40 bg-[#fffaf0]'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <div className="flex items-center gap-1.5">
                  <span className="rounded bg-[#102136] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#f3d286]">
                    {getShipClassLabel(bp.shipClass)}
                  </span>
                  <span className="font-bold text-[#102136]">{getBlueprintName(bp)}</span>
                </div>
                <div className="flex items-center gap-1">
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                      hasPortLevel
                        ? 'bg-[#e6dec8] text-[#102136]'
                        : 'bg-[#8c1925]/15 text-[#8c1925]'
                    }`}
                  >
                    {t('panels.shipyard.reqPortLevel', { level: reqPort })}
                  </span>
                  {bp.isAltHistory && (
                    <span className="flex items-center gap-0.5 rounded bg-[#8c1925] px-1.5 py-0.5 text-[10px] font-bold text-white">
                      <Sparkles className="h-3 w-3" /> {t('panels.shipyard.altHistoryBadge')}
                    </span>
                  )}
                </div>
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
                    if (!activeBuildBase) return;
                    buildShip(bp.id, customName, activeBuildBase.id);
                    setCustomName('');
                  }}
                  className="brass-btn rounded px-2.5 py-1 text-[11px] disabled:opacity-45"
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
  const divisions = useGameStore((s) => s.divisions);
  const playerFaction = useGameStore((s) => s.playerFaction);
  const selectBase = useGameStore((s) => s.selectBase);
  const selectFleet = useGameStore((s) => s.selectFleet);
  const setActivePanel = useGameStore((s) => s.setActivePanel);

  const friendlyBases = Object.values(bases)
    .filter((b) => b.faction === playerFaction)
    .sort((a, b) => a.fuel / a.maxFuel - b.fuel / b.maxFuel);

  const fullWarehouseBases = friendlyBases.filter((b) => {
    const st = b.stockpile;
    const cap = b.maxStockpile;
    return Boolean(st && cap && (st.steel >= cap.steel || st.oil >= cap.oil || st.aluminum >= cap.aluminum));
  });

  const activeFleetOrders = Object.values(fleets).filter(
    (f) => f.faction === playerFaction && f.standingOrder?.enabled
  );
  const activeDivOrders = Object.values(divisions ?? {}).filter(
    (d) => d.faction === playerFaction && d.standingOrder?.enabled
  );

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

      {/* Full Warehouse Alerts */}
      {fullWarehouseBases.length > 0 && (
        <div className="rounded border border-[#d97706]/60 bg-[#fff7ed] p-3 text-[11px]">
          <div className="mb-1.5 font-bold text-[#b45309]">
            {t('panels.logistics.fullWarehouseTitle', { count: fullWarehouseBases.length })}
          </div>
          <div className="space-y-1">
            {fullWarehouseBases.map((b) => (
              <button
                key={b.id}
                onClick={() => selectBase(b.id)}
                className="flex w-full items-center justify-between rounded bg-white px-2 py-1 text-left hover:bg-[#fef3c7]"
              >
                <span className="font-bold text-[#102136]">{getBaseName(b)}</span>
                <span className="font-mono text-[10px] text-[#b45309]">
                  STL {b.stockpile?.steel}/{b.maxStockpile?.steel} · OIL {b.stockpile?.oil}/{b.maxStockpile?.oil}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Active Sea & Land Standing Orders */}
      {(activeFleetOrders.length > 0 || activeDivOrders.length > 0) && (
        <div className="rounded border border-[#1f6aa5]/40 bg-[#f0f7fc] p-3 text-[11px]">
          <div className="mb-1.5 font-bold text-[#102136]">
            {t('panels.logistics.activeStandingOrders', {
              count: activeFleetOrders.length + activeDivOrders.length,
            })}
          </div>
          <div className="space-y-1.5">
            {activeFleetOrders.map((fl) => {
              const ord = fl.standingOrder!;
              const orig = bases[ord.originBaseId];
              const dest = bases[ord.destinationBaseId];
              return (
                <button
                  key={fl.id}
                  onClick={() => selectFleet(fl.id)}
                  className="flex w-full items-center justify-between rounded border border-[#1f6aa5]/30 bg-white px-2 py-1 text-left hover:border-[#102136]"
                >
                  <span className="font-bold text-[#102136]">⚓ {getFleetName(fl)}</span>
                  <span className="font-mono text-[10px] text-[#1f6aa5]">
                    {orig ? getBaseName(orig) : ord.originBaseId} → {dest ? getBaseName(dest) : ord.destinationBaseId}
                  </span>
                </button>
              );
            })}
            {activeDivOrders.map((div) => {
              const ord = div.standingOrder!;
              const orig = bases[ord.originBaseId];
              const dest = bases[ord.destinationBaseId];
              return (
                <button
                  key={div.id}
                  onClick={() => setActivePanel('ARMY')}
                  className="flex w-full items-center justify-between rounded border border-[#3a6b4c]/30 bg-white px-2 py-1 text-left hover:border-[#102136]"
                >
                  <span className="font-bold text-[#102136]">🚛 {div.name}</span>
                  <span className="font-mono text-[10px] text-[#2b5239]">
                    {orig ? getBaseName(orig) : ord.originBaseId} → {dest ? getBaseName(dest) : ord.destinationBaseId}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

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
  const factions = useGameStore((s) => s.factions);
  const playerFaction = useGameStore((s) => s.playerFaction);
  const divisions = useGameStore((s) => s.divisions);
  const regiments = useGameStore((s) => s.regiments);

  const myDivs = Object.values(divisions ?? {}).filter((d) => d.faction === playerFaction);
  const activeRegCount = Object.values(regiments ?? {}).filter(
    (r) => r.faction === playerFaction && r.status === 'ACTIVE'
  ).length;
  const armyShare = 100 - (factions[playerFaction]?.navyBudgetShare ?? 50);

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
            {myDivs.length} 師 / {activeRegCount} 團
          </span>
        </div>
        <div className="mt-2 rounded bg-white/80 p-2 font-mono text-[11px] text-[#3a2220]">
          {t('panels.army.budgetShare', { share: armyShare })}
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-[#5c3633]">
          {t('panels.army.guideBody')}
        </p>
      </div>

      {/* Army Divisions, Regiments & Truck Standing Orders */}
      <ArmyDivisionsPanel />
    </div>
  );
};
