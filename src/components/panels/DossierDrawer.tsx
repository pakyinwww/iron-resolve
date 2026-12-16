import React, { useMemo, useState } from 'react';
import { BaseLogisticsPanel } from './BaseLogisticsPanel';
import { ArmyDivisionsPanel } from './ArmyDivisionsPanel';
import { BaseProductionPanel } from './BaseProductionPanel';
import { StandingOrderEditor } from './StandingOrderEditor';
import { DiplomacyPanel } from './DiplomacyPanel';
import { IntelligencePanel } from './IntelligencePanel';
import { TechPanel } from './TechPanel';
import {
  Anchor,
  ArrowLeft,
  ChevronRight,
  Compass,
  Crosshair,
  Flame,
  MapPin,
  Navigation,
  Package,
  Plane,
  Plus,
  Radio,
  Shield,
  Ship,
  Swords,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  composeSortiePackage,
  findAircraftModel,
  getAircraftStockTotal,
  getBaseAirGroupInfo,
  getFleetAirGroupInfo,
  getFleetCombatAircraftStock,
  getFleetTransportAircraftCapacity,
} from '../../data/aircraft';
import { estimateRouteDays, findSeaRoute } from '../../engine/pathfinding';
import { LAND_LINES } from '../../engine/landTransport';
import { getFleetCargoCapacity, getFleetLstCapacity, getFleetSpeed } from '../../engine/simulation';
import {
  BASE_AIRSTRIKE_AMMO_COST,
  BASE_AIRSTRIKE_FUEL_COST,
  getFleetBombardRange,
} from '../../engine/tacticalStrike';
import {
  getBaseDailyFoodOutput,
  getBaseEffectiveDailyOutput,
  getFacilityUpgradeCost,
} from '../../engine/economy';
import { BaseFacilityKey } from '../../types/game';
import {
  getAdmiralBio,
  getAdmiralName,
  getAdmiralRank,
  getBaseName,
  getBaseRegion,
  getFleetName,
  getMissionLabel,
  getShipClassName,
  getShipName,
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
        {activePanel === 'TECH' && <TechPanel />}
        {activePanel === 'DIPLOMACY' && <DiplomacyPanel />}
        {activePanel === 'INTELLIGENCE' && <IntelligencePanel />}
        {activePanel === 'TELEGRAM' && <TelegramPanel />}
        {activePanel === 'ADMIRAL' && <AdmiralPanel />}
      </div>
    </aside>
  );
};

/* ==================== BASE LIST VIEW ==================== */
const BaseListView: React.FC = () => {
  const { t } = useTranslation();
  const bases = useGameStore((s) => s.bases);
  const fleets = useGameStore((s) => s.fleets);
  const divisions = useGameStore((s) => s.divisions);
  const playerFaction = useGameStore((s) => s.playerFaction);
  const scenarioId = useGameStore((s) => s.scenarioId);
  const selectBase = useGameStore((s) => s.selectBase);

  const [filter, setFilter] = useState<'ALL' | 'FRONTLINE' | 'LOW_SUPPLY'>('ALL');

  const isFrontlineBase = (baseId: string): boolean => {
    const b = bases[baseId];
    if (!b) return false;
    const hostileLand = LAND_LINES.some((l) => {
      if (l.depot) return false;
      const otherId = l.from === baseId ? l.to : l.to === baseId ? l.from : null;
      if (!otherId) return false;
      const other = bases[otherId];
      return Boolean(other && isHostile(other.faction, playerFaction, scenarioId));
    });
    if (hostileLand) return true;
    return b.neighbors.some((nId) => {
      const other = bases[nId];
      return Boolean(other && isHostile(other.faction, playerFaction, scenarioId));
    });
  };

  const playerBases = Object.values(bases)
    .filter((b) => b.faction === playerFaction)
    .map((b) => {
      const fuelPct = Math.round((b.fuel / Math.max(1, b.maxFuel)) * 100);
      const ammoPct = Math.round((b.ammo / Math.max(1, b.maxAmmo)) * 100);
      const foodPct = Math.round(((b.food ?? 0) / Math.max(1, b.maxFood ?? 4000)) * 100);
      const st = b.stockpile;
      const cap = b.maxStockpile;
      const warehouseFull = Boolean(
        st && cap && (st.steel >= cap.steel || st.oil >= cap.oil || st.aluminum >= cap.aluminum)
      );
      const lowSupply = fuelPct < 30 || ammoPct < 30 || foodPct < 30 || warehouseFull;
      return { base: b, frontline: isFrontlineBase(b.id), warehouseFull, lowSupply };
    })
    .sort((a, b) => {
      if (a.base.isHQ !== b.base.isHQ) return a.base.isHQ ? -1 : 1;
      if (a.frontline !== b.frontline) return a.frontline ? -1 : 1;
      return b.base.strategicValue - a.base.strategicValue;
    });

  const frontlineCount = playerBases.filter((item) => item.frontline).length;
  const lowSupplyCount = playerBases.filter((item) => item.lowSupply).length;
  const totalVp = playerBases.reduce((sum, item) => sum + item.base.strategicValue, 0);
  const visibleBases =
    filter === 'FRONTLINE'
      ? playerBases.filter((item) => item.frontline)
      : filter === 'LOW_SUPPLY'
      ? playerBases.filter((item) => item.lowSupply)
      : playerBases;

  return (
    <div className="space-y-3">
      <div className="rounded border border-[#8c6d3f]/50 bg-[#fffaf0] p-3">
        <div className="flex items-center justify-between font-bold text-[#102136]">
          <span className="flex items-center gap-1.5 text-sm">
            <MapPin className="h-4 w-4 text-[#8c6d3f]" />
            {t('panels.base.listTitle', { count: playerBases.length })}
          </span>
          <span className="font-mono text-[11px] text-[#5e4d36]">
            {t('panels.base.listSummary', { count: playerBases.length, vp: totalVp })}
          </span>
        </div>
        <p className="mt-1.5 text-[11px] text-[#5e4d36]">{t('panels.base.listHint')}</p>

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setFilter('ALL')}
            className={`rounded px-2.5 py-1 text-[11px] font-bold transition-colors ${
              filter === 'ALL'
                ? 'bg-[#102136] text-[#f5d57a]'
                : 'border border-[#8c6d3f]/40 bg-[#faf3e3] text-[#5e4d36] hover:bg-[#efe4cc]'
            }`}
          >
            {t('panels.base.filterAll', { count: playerBases.length })}
          </button>
          <button
            type="button"
            onClick={() => setFilter('FRONTLINE')}
            className={`rounded px-2.5 py-1 text-[11px] font-bold transition-colors ${
              filter === 'FRONTLINE'
                ? 'bg-[#8c1925] text-white'
                : 'border border-[#8c6d3f]/40 bg-[#faf3e3] text-[#5e4d36] hover:bg-[#efe4cc]'
            }`}
          >
            {t('panels.base.filterFrontline', { count: frontlineCount })}
          </button>
          <button
            type="button"
            onClick={() => setFilter('LOW_SUPPLY')}
            className={`rounded px-2.5 py-1 text-[11px] font-bold transition-colors ${
              filter === 'LOW_SUPPLY'
                ? 'bg-[#b45309] text-white'
                : 'border border-[#8c6d3f]/40 bg-[#faf3e3] text-[#5e4d36] hover:bg-[#efe4cc]'
            }`}
          >
            {t('panels.base.filterLowSupply', { count: lowSupplyCount })}
          </button>
        </div>
      </div>

      {visibleBases.length === 0 ? (
        <div className="rounded border border-[#8c6d3f]/30 bg-[#faf3e3] p-3 text-[11px] text-[#5e4d36]">
          {t('panels.base.noBases')}
        </div>
      ) : (
        <div className="space-y-2">
          {visibleBases.map(({ base: b, frontline, warehouseFull }) => {
            const divCount = Object.values(divisions ?? {}).filter((d) => d.baseId === b.id).length;
            const fleetCount = Object.values(fleets).filter((f) => f.baseId === b.id).length;
            const fuelPct = Math.round((b.fuel / Math.max(1, b.maxFuel)) * 100);
            const ammoPct = Math.round((b.ammo / Math.max(1, b.maxAmmo)) * 100);
            const foodPct = Math.round(((b.food ?? 0) / Math.max(1, b.maxFood ?? 4000)) * 100);

            return (
              <button
                key={b.id}
                onClick={() => selectBase(b.id)}
                className="group w-full rounded border border-[#8c6d3f]/45 bg-[#fffaf0] p-3 text-left transition-all hover:border-[#102136] hover:bg-[#faf3e3] hover:shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 truncate text-sm font-bold text-[#102136]">
                    <MapPin className="h-4 w-4 shrink-0 text-[#8c6d3f]" />
                    <span className="truncate" style={{ fontFamily: 'var(--font-serif)' }}>
                      {getBaseName(b)}
                    </span>
                    {b.isHQ && (
                      <span className="rounded bg-[#c5a059] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#102136]">
                        {t('panels.base.hqBadge')}
                      </span>
                    )}
                    {frontline && (
                      <span className="rounded bg-[#b82936]/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#9e1f2b]">
                        {t('panels.base.frontlineBadge')}
                      </span>
                    )}
                    {warehouseFull && (
                      <span className="rounded bg-[#d97706]/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#b45309]">
                        {t('panels.base.warehouseFullBadge')}
                      </span>
                    )}
                  </span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="rounded bg-[#efe4cc] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#5e4d36]">
                      {b.strategicValue} VP
                    </span>
                    <ChevronRight className="h-4 w-4 text-[#8c6d3f] transition-transform group-hover:translate-x-0.5 group-hover:text-[#102136]" />
                  </div>
                </div>

                <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#5e4d36]">
                  <span className="truncate">{getBaseRegion(b)}</span>
                  <span className="shrink-0 font-mono text-[10px]">
                    {t('panels.base.listUnitsSummary', {
                      divs: divCount,
                      fleets: fleetCount,
                    })}
                  </span>
                </div>

                <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-[#6b5a42]">
                  <span>
                    {b.portLevel > 0
                      ? t('panels.base.listFacilityPort', {
                          port: b.portLevel,
                          air: b.airfieldLevel,
                          factory: b.factoryLevel ?? 0,
                        })
                      : t('panels.base.listFacilityInland', {
                          air: b.airfieldLevel,
                          factory: b.factoryLevel ?? 0,
                        })}
                  </span>
                  <span
                    className={
                      fuelPct < 30 || ammoPct < 30 || foodPct < 30
                        ? 'font-bold text-[#b82936]'
                        : 'text-[#3a6b4c]'
                    }
                  >
                    {t('panels.base.listSupplyPct', {
                      fuel: fuelPct,
                      ammo: ammoPct,
                      food: foodPct,
                    })}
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

/* ==================== BASE PANEL ==================== */
const BasePanel: React.FC = () => {
  const { t, i18n } = useTranslation();
  const selectedBaseId = useGameStore((s) => s.selectedBaseId);
  const bases = useGameStore((s) => s.bases);
  const fleets = useGameStore((s) => s.fleets);
  const ships = useGameStore((s) => s.ships);
  const playerFaction = useGameStore((s) => s.playerFaction);
  const dayCount = useGameStore((s) => s.dayCount);
  const selectFleet = useGameStore((s) => s.selectFleet);
  const selectDivision = useGameStore((s) => s.selectDivision);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const divisions = useGameStore((s) => s.divisions);
  const factions = useGameStore((s) => s.factions);
  const upgradeBaseFacility = useGameStore((s) => s.upgradeBaseFacility);
  const createFleet = useGameStore((s) => s.createFleet);
  const repairShip = useGameStore((s) => s.repairShip);
  const transferShipToFleet = useGameStore((s) => s.transferShipToFleet);
  const tacticalTargeting = useGameStore((s) => s.tacticalTargeting);
  const startBaseAirstrikeTargeting = useGameStore((s) => s.startBaseAirstrikeTargeting);
  const startBaseFerryTargeting = useGameStore((s) => s.startBaseFerryTargeting);
  const setBaseFerryParams = useGameStore((s) => s.setBaseFerryParams);
  const setTacticalAirstrikeMode = useGameStore((s) => s.setTacticalAirstrikeMode);
  const cancelTacticalTargeting = useGameStore((s) => s.cancelTacticalTargeting);

  const [preferredAirMode, setPreferredAirMode] = useState<AirstrikeMode>('ALL');
  const [selectedFerryModelId, setSelectedFerryModelId] = useState<string>('');
  const [ferryAmountMode, setFerryAmountMode] = useState<'TEN' | 'ALL'>('ALL');

  const base = selectedBaseId ? bases[selectedBaseId] : null;
  if (!base) return <BaseListView />;

  const isFriendly = base.faction === playerFaction;
  const pf = factions[playerFaction];
  const dockedFleets = Object.values(fleets).filter((f) => f.baseId === base.id);
  const friendlyDockedFleets = dockedFleets.filter((f) => f.faction === playerFaction);
  const reserveShips = Object.values(ships).filter(
    (s) =>
      s.baseId === base.id &&
      !s.fleetId &&
      s.status !== 'SUNK' &&
      s.status !== 'BUILDING' &&
      s.faction === base.faction
  );
  const stationedDivisions = Object.values(divisions ?? {}).filter((d) => d.baseId === base.id);
  const locBaseName = getBaseName(base);
  const effOutput = getBaseEffectiveDailyOutput(base);
  const stock = base.stockpile ?? { steel: 0, oil: 0, aluminum: 0 };
  const maxStock = base.maxStockpile ?? { steel: 1, oil: 1, aluminum: 1 };

  return (
    <div className="space-y-4">
      <button
        onClick={() => setActivePanel('BASE')}
        className="flex items-center gap-1 rounded border border-[#8c6d3f]/50 bg-[#faf3e3] px-2.5 py-1 text-[11px] font-bold text-[#102136] transition-colors hover:bg-[#efe4cc]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        {t('panels.base.backToList')}
      </button>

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

      {isFriendly && <BaseLogisticsPanel key={base.id} base={base} />}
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
        </div>
      </div>

      {/* Base Air Corps Operations (Airstrike & Map Ferry) */}
      {isFriendly && (() => {
        const isEn = i18n.language === 'en';
        const completedTechIds = pf.completedTechIds ?? [];
        const isThisBaseTargeting = tacticalTargeting?.baseId === base.id;
        const isBaseAirActive = isThisBaseTargeting && tacticalTargeting.type === 'BASE_AIRSTRIKE';
        const isBaseFerryActive = isThisBaseTargeting && tacticalTargeting.type === 'BASE_FERRY';
        const activeAirMode: AirstrikeMode = isBaseAirActive
          ? tacticalTargeting.airstrikeMode
          : preferredAirMode;

        const baseAirInfo = getBaseAirGroupInfo(
          base,
          completedTechIds,
          activeAirMode,
          pf.customAircraftModels,
          pf.activeCustomAircraftIds
        );
        const airUsedToday = base.lastAirstrikeDay === dayCount;
        const hasAnyBombers = baseAirInfo.diveBombers + baseAirInfo.torpedoBombers > 0;
        const hasEnoughAmmo = base.ammo >= BASE_AIRSTRIKE_AMMO_COST;
        const hasEnoughFuel = base.fuel >= BASE_AIRSTRIKE_FUEL_COST;
        const canBaseAirstrike =
          base.airfieldLevel >= 1 &&
          baseAirInfo.strikeBombers > 0 &&
          hasEnoughAmmo &&
          hasEnoughFuel &&
          !airUsedToday;

        const hangarEntries = Object.entries(base.aircraftStock ?? {})
          .filter(([, cnt]) => cnt > 0)
          .map(([mid, cnt]) => ({
            mid,
            cnt,
            model: findAircraftModel(mid, pf.customAircraftModels),
          }))
          .filter((e) => Boolean(e.model) && e.model!.role !== 'SEAPLANE');

        const activeFerryModelId =
          hangarEntries.some((e) => e.mid === selectedFerryModelId)
            ? selectedFerryModelId
            : (hangarEntries[0]?.mid ?? '');
        const activeFerryEntry = hangarEntries.find((e) => e.mid === activeFerryModelId);
        const desiredFerryCount = activeFerryEntry
          ? ferryAmountMode === 'TEN'
            ? Math.min(10, activeFerryEntry.cnt)
            : activeFerryEntry.cnt
          : 0;
        const canBaseFerry =
          base.airfieldLevel >= 1 && Boolean(activeFerryEntry) && base.fuel >= 2;

        const handleAirModeChange = (nextMode: AirstrikeMode) => {
          setPreferredAirMode(nextMode);
          if (isBaseAirActive) {
            setTacticalAirstrikeMode(nextMode);
          }
        };

        const handleFerryModelChange = (nextModelId: string) => {
          setSelectedFerryModelId(nextModelId);
          if (isBaseFerryActive) {
            const entry = hangarEntries.find((e) => e.mid === nextModelId);
            const cnt = entry
              ? ferryAmountMode === 'TEN'
                ? Math.min(10, entry.cnt)
                : entry.cnt
              : 0;
            setBaseFerryParams(nextModelId, cnt);
          }
        };

        const handleFerryAmountChange = (nextMode: 'TEN' | 'ALL') => {
          setFerryAmountMode(nextMode);
          if (isBaseFerryActive && activeFerryEntry) {
            const cnt =
              nextMode === 'TEN'
                ? Math.min(10, activeFerryEntry.cnt)
                : activeFerryEntry.cnt;
            setBaseFerryParams(activeFerryEntry.mid, cnt);
          }
        };

        const roleLabel = (role: string) =>
          role === 'FIGHTER'
            ? t('panels.hangar.roleFighter')
            : role === 'DIVE_BOMBER'
              ? t('panels.hangar.roleDive')
              : t('panels.hangar.roleTorpedo');

        return (
          <div className="rounded border border-[#2d6a9f]/55 bg-[#f4f9fd] p-3 shadow-sm">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-bold text-[#102136]">
                <Plane className="h-4 w-4 text-[#0369a1]" />
                {t('tactical.baseAirPanelTitle')}
              </div>
              <span className="rounded bg-[#dbeafe] px-1.5 py-0.5 text-[10px] font-semibold text-[#163a5c]">
                {t('tactical.noDelegationBadge')}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={!canBaseAirstrike && !isBaseAirActive}
                onClick={() =>
                  isBaseAirActive
                    ? cancelTacticalTargeting()
                    : startBaseAirstrikeTargeting(base.id, activeAirMode)
                }
                className={`flex flex-col items-center justify-center rounded border px-2 py-2 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                  isBaseAirActive
                    ? 'border-[#0ea5e9] bg-[#0369a1] text-white shadow-inner'
                    : 'border-[#2d6a9f] bg-[#163a5c] text-[#bae6fd] hover:bg-[#1d4b75]'
                }`}
              >
                <span className="flex items-center gap-1">
                  <Crosshair className="h-3.5 w-3.5 shrink-0" />
                  {isBaseAirActive
                    ? t('tactical.baseAirstrikeActiveBtn')
                    : t('tactical.baseAirstrikeBtn')}
                </span>
                <span className="mt-0.5 font-mono text-[10px] font-normal opacity-90">
                  {base.airfieldLevel < 1
                    ? t('tactical.noAirfield')
                    : airUsedToday
                      ? t('tactical.usedToday')
                      : !hasAnyBombers
                        ? t('tactical.noBaseBombers')
                        : !hasEnoughAmmo
                          ? t('tactical.noAmmo')
                          : !hasEnoughFuel
                            ? t('tactical.noFuel')
                            : t('tactical.radiusKm', { km: baseAirInfo.radiusKm })}
                </span>
              </button>

              <button
                type="button"
                disabled={!canBaseFerry && !isBaseFerryActive}
                onClick={() =>
                  isBaseFerryActive
                    ? cancelTacticalTargeting()
                    : activeFerryEntry &&
                      startBaseFerryTargeting(base.id, activeFerryEntry.mid, desiredFerryCount)
                }
                className={`flex flex-col items-center justify-center rounded border px-2 py-2 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                  isBaseFerryActive
                    ? 'border-[#10b981] bg-[#047857] text-white shadow-inner'
                    : 'border-[#2f7d57] bg-[#134e3a] text-[#a7f3d0] hover:bg-[#1a634a]'
                }`}
              >
                <span className="flex items-center gap-1">
                  <Navigation className="h-3.5 w-3.5 shrink-0" />
                  {isBaseFerryActive
                    ? t('tactical.baseFerryActiveBtn')
                    : t('tactical.baseFerryBtn')}
                </span>
                <span className="mt-0.5 font-mono text-[10px] font-normal opacity-90">
                  {base.airfieldLevel < 1
                    ? t('tactical.noAirfield')
                    : !activeFerryEntry
                      ? t('tactical.noBasePlanes')
                      : base.fuel < 2
                        ? t('tactical.noFuel')
                        : t('tactical.radiusKm', {
                            km: activeFerryEntry.model!.combatRadiusKm,
                          })}
                </span>
              </button>
            </div>

            {/* Airstrike Mode Selector */}
            {hasAnyBombers && (
              <div className="mt-2 rounded border border-[#2d6a9f]/30 bg-white/80 p-2 text-[10px] text-[#102136]">
                <div className="mb-1 flex items-center justify-between font-bold text-[#163a5c]">
                  <span>{t('tactical.baseAirRadiusTitle')}</span>
                  <span className="font-mono text-[#0369a1]">
                    {t('tactical.radiusKm', { km: baseAirInfo.radiusKm })}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      {
                        id: 'ALL',
                        label: t('tactical.airModeAll'),
                        count: baseAirInfo.diveBombers + baseAirInfo.torpedoBombers,
                      },
                      {
                        id: 'DIVE_BOMBER',
                        label: t('tactical.airModeDive'),
                        count: baseAirInfo.diveBombers,
                      },
                      {
                        id: 'TORPEDO_BOMBER',
                        label: t('tactical.airModeTorpedo'),
                        count: baseAirInfo.torpedoBombers,
                      },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={opt.count === 0}
                      onClick={() => handleAirModeChange(opt.id)}
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-bold transition-colors disabled:opacity-40 ${
                        activeAirMode === opt.id
                          ? 'border-[#0369a1] bg-[#0369a1] text-white'
                          : 'border-[#2d6a9f]/40 bg-white text-[#163a5c] hover:bg-[#dbeafe]'
                      }`}
                    >
                      {opt.label} ({opt.count})
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Map Ferry Aircraft Selector */}
            {hangarEntries.length > 0 && (
              <div className="mt-2 rounded border border-[#10b981]/35 bg-[#ecfdf5] p-2 text-[10px] text-[#064e3b]">
                <div className="mb-1 flex items-center justify-between font-bold">
                  <span>{t('tactical.baseFerrySelectTitle')}</span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => handleFerryAmountChange('TEN')}
                      className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                        ferryAmountMode === 'TEN'
                          ? 'bg-[#047857] text-white'
                          : 'bg-white text-[#065f46] border border-[#10b981]/40'
                      }`}
                    >
                      {t('panels.hangar.ferryTenBtn')}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleFerryAmountChange('ALL')}
                      className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                        ferryAmountMode === 'ALL'
                          ? 'bg-[#047857] text-white'
                          : 'bg-white text-[#065f46] border border-[#10b981]/40'
                      }`}
                    >
                      {t('panels.hangar.ferryAllBtn')}
                    </button>
                  </div>
                </div>
                <select
                  value={activeFerryModelId}
                  onChange={(e) => handleFerryModelChange(e.target.value)}
                  className="w-full rounded border border-[#10b981]/50 bg-white px-2 py-1 text-[10px] text-[#102136]"
                >
                  {hangarEntries.map((e) => (
                    <option key={e.mid} value={e.mid}>
                      [{roleLabel(e.model!.role)}]{' '}
                      {isEn ? e.model!.englishName : e.model!.name} ({e.cnt}) ·{' '}
                      {e.model!.combatRadiusKm}km
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        );
      })()}

      {/* Base Production & Shipyard (Ships, Aircraft, Ammo/Fuel, Army Regiments) */}
      {isFriendly && <BaseProductionPanel key={base.id} base={base} />}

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
                onClick={() => selectDivision(div.id)}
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

      {/* Unassigned / Reserve Ships at Naval Base */}
      {base.portLevel > 0 && (
      <div className="rounded border border-[#8c6d3f]/40 bg-[#faf3e3] p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="font-bold text-[#102136]">
            {t('panels.base.reserveShips', { count: reserveShips.length })}
          </span>
        </div>
        {reserveShips.length === 0 ? (
          <div className="text-[11px] text-[#6b5a42]">{t('panels.base.noReserveShips')}</div>
        ) : (
          <div className="space-y-1.5">
            {reserveShips.map((sh) => {
              const hpPct = Math.round((sh.hp / sh.maxHp) * 100);
              const planes =
                sh.airWing.fighters + sh.airWing.diveBombers + sh.airWing.torpedoBombers;
              return (
                <div
                  key={sh.id}
                  className="rounded border border-[#8c6d3f]/35 bg-[#fffaf0] px-2.5 py-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-[#102136] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#f3d286]">
                        {sh.shipClass}
                      </span>
                      <span className="font-bold text-[#102136]">{getShipName(sh)}</span>
                      <span className="font-mono text-[10px] text-[#5e4d36]">{hpPct}%</span>
                    </div>
                    <div className="flex items-center gap-1">
                      {isFriendly && sh.hp < sh.maxHp && sh.status === 'ACTIVE' && (
                        <button
                          onClick={() => repairShip(sh.id)}
                          className="navy-btn rounded px-2 py-0.5 text-[10px]"
                        >
                          {t('panels.fleet.repairBtn')}
                        </button>
                      )}
                      {isFriendly && sh.status === 'ACTIVE' && friendlyDockedFleets.length > 0 && (
                        <select
                          defaultValue=""
                          onChange={(e) => {
                            if (e.target.value) {
                              transferShipToFleet(sh.id, e.target.value);
                              e.target.value = '';
                            }
                          }}
                          className="rounded border border-[#8c6d3f]/60 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[#102136]"
                        >
                          <option value="">{t('panels.base.assignToFleetPlaceholder')}</option>
                          {friendlyDockedFleets.map((fl) => (
                            <option key={fl.id} value={fl.id}>
                              {getFleetName(fl)}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>
                  {(sh.airWing.maxCapacity > 0 || (sh.airWing.maxSeaplanes ?? 0) > 0 || sh.status === 'REPAIRING') && (
                    <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[10px]">
                      {sh.airWing.maxCapacity > 0 && (
                        <span className="text-[#2c4f73]">
                          {t('panels.fleet.airWingStat', {
                            total: planes,
                            max: sh.airWing.maxCapacity,
                            f: sh.airWing.fighters,
                            db: sh.airWing.diveBombers,
                            tb: sh.airWing.torpedoBombers,
                          })}
                        </span>
                      )}
                      {(sh.airWing.maxSeaplanes ?? 0) > 0 && (
                        <span className="text-[#2c5e3f]">
                          {t('panels.fleet.seaplaneStat', {
                            total: sh.airWing.seaplanes ?? 0,
                            max: sh.airWing.maxSeaplanes ?? 0,
                          })}
                        </span>
                      )}
                      {sh.status === 'REPAIRING' && (
                        <span className="font-bold text-[#b82936]">
                          {t('panels.fleet.repairingStatus', { days: sh.daysRemaining })}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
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
  const setTacticalCustomSortie = useGameStore((s) => s.setTacticalCustomSortie);
  const cancelTacticalTargeting = useGameStore((s) => s.cancelTacticalTargeting);
  const autoRefillCarrierFromBase = useGameStore((s) => s.autoRefillCarrierFromBase);
  const transferShipAircraft = useGameStore((s) => s.transferShipAircraft);
  const transferTransportAircraft = useGameStore((s) => s.transferTransportAircraft);
  const dispatchFleet = useGameStore((s) => s.dispatchFleet);
  const setFleetStandingOrder = useGameStore((s) => s.setFleetStandingOrder);
  const embarkDivision = useGameStore((s) => s.embarkDivision);
  const disembarkDivision = useGameStore((s) => s.disembarkDivision);
  const divisions = useGameStore((s) => s.divisions);
  const assignAdmiral = useGameStore((s) => s.assignAdmiral);
  const repairShip = useGameStore((s) => s.repairShip);
  const disbandFleet = useGameStore((s) => s.disbandFleet);
  const transferShipToFleet = useGameStore((s) => s.transferShipToFleet);

  const fleet = selectedFleetId ? fleets[selectedFleetId] : null;
  const [targetBaseId, setTargetBaseId] = useState<string>('');
  const [mission, setMission] = useState<FleetMission>('MOVE');
  const [autoLoop, setAutoLoop] = useState(false);
  const [preferredAirMode, setPreferredAirMode] = useState<AirstrikeMode>('ALL');
  const [showCustomSortie, setShowCustomSortie] = useState(false);
  const [showCarrierManualTransfer, setShowCarrierManualTransfer] = useState(false);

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
  const isAtOwnPort = Boolean(fleet.baseId && bases[fleet.baseId]?.faction === playerFaction);
  const fleetShips = fleet.shipIds.map((id) => ships[id]).filter(Boolean);
  const unassignedShipsAtBase = isAtOwnPort && fleet.baseId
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

        {isFriendly && isAtOwnPort && (
          <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#8c6d3f]/30 pt-2">
            <span className="text-[10px] text-[#6b5a42]">{t('panels.fleet.disbandHint')}</span>
            <button
              onClick={() => disbandFleet(fleet.id)}
              className="shrink-0 rounded border border-[#b82936]/60 bg-[#fdf2f2] px-2.5 py-1 text-[11px] font-bold text-[#9e1f2b] transition-colors hover:bg-[#f9e1e1]"
            >
              {t('panels.fleet.disbandBtn')}
            </button>
          </div>
        )}
      </div>

      {/* Direct Tactical Actions (Bombard / Air Strike — no delegation required) */}
      {isFriendly && (() => {
        const facSt = factions[fleet.faction];
        const completedTechIds = facSt?.completedTechIds ?? [];
        const isThisTargeting = tacticalTargeting?.fleetId === fleet.id;
        const activeAirMode: AirstrikeMode =
          isThisTargeting && tacticalTargeting.type === 'AIRSTRIKE'
            ? tacticalTargeting.airstrikeMode
            : preferredAirMode;
        const bombardInfo = getFleetBombardRange(fleet, ships, completedTechIds);
        const airInfo = getFleetAirGroupInfo(
          fleet,
          ships,
          completedTechIds,
          activeAirMode,
          facSt?.customAircraftModels,
          facSt?.activeCustomAircraftIds
        );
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
        const seaplaneModelName =
          i18n.language === 'en'
            ? airInfo.seaplaneModel.englishName
            : airInfo.seaplaneModel.name;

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
                        activeAirMode === opt.id && !(isAirstrikeActive && tacticalTargeting?.customSortieStock)
                          ? 'border-[#0369a1] bg-[#0369a1] text-white'
                          : 'border-[#2d6a9f]/40 bg-white text-[#163a5c] hover:bg-[#dbeafe]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {/* Expandable Custom Sortie Squadron Composer */}
                <div className="mt-1.5 border-t border-[#2d6a9f]/20 pt-1.5">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setShowCustomSortie((v) => !v)}
                      className="text-[10px] font-bold text-[#0369a1] underline-offset-2 hover:underline"
                    >
                      {showCustomSortie
                        ? t('panels.hangar.hideCustomSortie')
                        : t('panels.hangar.showCustomSortie')}
                    </button>
                    {isAirstrikeActive && tacticalTargeting?.customSortieStock && (
                      <button
                        type="button"
                        onClick={() => setTacticalCustomSortie(null)}
                        className="rounded bg-[#163a5c]/10 px-1.5 py-0.5 text-[9px] font-bold text-[#163a5c] hover:bg-[#163a5c]/20"
                      >
                        {t('panels.hangar.resetAutoSortie')}
                      </button>
                    )}
                  </div>

                  {showCustomSortie && (() => {
                    const embarkedStock = getFleetCombatAircraftStock(
                      fleet,
                      ships,
                      completedTechIds,
                      facSt?.customAircraftModels,
                      facSt?.activeCustomAircraftIds
                    );
                    const autoPkg = composeSortiePackage(fleet, ships, completedTechIds, activeAirMode, {
                      customModels: facSt?.customAircraftModels,
                      activeCustomIds: facSt?.activeCustomAircraftIds,
                    });
                    const activeStock =
                      isAirstrikeActive && tacticalTargeting?.customSortieStock
                        ? tacticalTargeting.customSortieStock
                        : autoPkg.stock;

                    const updateModelCount = (mid: string, nextVal: number) => {
                      const avail = embarkedStock[mid] ?? 0;
                      const clamped = Math.max(0, Math.min(avail, nextVal));
                      const nextMap = { ...activeStock, [mid]: clamped };
                      if (!isAirstrikeActive) {
                        startTacticalTargeting(fleet.id, 'AIRSTRIKE', activeAirMode);
                      }
                      setTacticalCustomSortie(nextMap);
                    };

                    const entries = Object.entries(embarkedStock)
                      .filter(([, cnt]) => cnt > 0)
                      .map(([mid, cnt]) => ({
                        mid,
                        avail: cnt,
                        selected: activeStock[mid] ?? 0,
                        model: findAircraftModel(mid, facSt?.customAircraftModels),
                      }))
                      .filter((e) => Boolean(e.model));

                    return (
                      <div className="mt-1.5 space-y-1">
                        {entries.map((e) => (
                          <div
                            key={e.mid}
                            className="flex items-center justify-between gap-1 rounded bg-white/80 px-1.5 py-1 font-mono text-[9px]"
                          >
                            <div className="min-w-0 truncate">
                              <span className="font-bold text-[#102136]">
                                {i18n.language === 'en' ? e.model!.englishName : e.model!.name}
                              </span>{' '}
                              <span className="text-[#5e4d36]">
                                ({e.selected}/{e.avail} · {e.model!.combatRadiusKm}km)
                              </span>
                            </div>
                            <div className="flex shrink-0 items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => updateModelCount(e.mid, e.selected - 5)}
                                className="rounded border border-[#2d6a9f]/40 bg-[#eef6fb] px-1 py-0.5 text-[9px] font-bold"
                              >
                                -5
                              </button>
                              <button
                                type="button"
                                onClick={() => updateModelCount(e.mid, e.selected + 5)}
                                className="rounded border border-[#2d6a9f]/40 bg-[#eef6fb] px-1 py-0.5 text-[9px] font-bold"
                              >
                                +5
                              </button>
                              <button
                                type="button"
                                onClick={() => updateModelCount(e.mid, e.avail)}
                                className="rounded border border-[#2d6a9f]/40 bg-[#dbeafe] px-1 py-0.5 text-[9px] font-bold"
                              >
                                MAX
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

            {airInfo.seaplanes > 0 && (
              <div className="mt-2 rounded border border-[#3a6b4c]/30 bg-[#eef7f1] p-2 text-[10px] text-[#1a3d28]">
                <div className="font-bold">{t('tactical.seaplaneInfoTitle')}</div>
                <div className="mt-0.5 font-mono text-[10px] text-[#2c5e3f]">
                  {t('tactical.seaplaneLine', {
                    model: seaplaneModelName,
                    count: airInfo.seaplanes,
                  })}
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

      {/* Docked Carrier Hangar Refill & Manual Transfer */}
      {isFriendly && fleet.baseId && (() => {
        const dockBase = bases[fleet.baseId];
        const carriers = fleetShips.filter((s) => s.status === 'ACTIVE' && s.airWing.maxCapacity > 0);
        if (!dockBase || dockBase.faction !== playerFaction || carriers.length === 0) return null;
        const facState = factions[playerFaction];
        const baseStock = dockBase.aircraftStock ?? {};
        const baseTotal = getAircraftStockTotal(baseStock);
        const isEn = i18n.language === 'en';

        return (
          <div className="rounded border border-[#2d6a9f]/45 bg-[#eef6fb] p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-[#102136]">
                <Plane className="h-4 w-4 text-[#0369a1]" />
                <span>{t('panels.hangar.carrierHangarTitle')}</span>
              </div>
              <span className="font-mono text-[10px] text-[#2c4a66]">
                {t('panels.hangar.baseAvailable', { count: baseTotal })}
              </span>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => autoRefillCarrierFromBase(fleet.id)}
                className="navy-btn flex-1 rounded px-2.5 py-1.5 text-[10px] font-bold"
              >
                {t('panels.hangar.autoRefillUpgradeBtn')}
              </button>
              <button
                type="button"
                onClick={() => setShowCarrierManualTransfer((v) => !v)}
                className="rounded border border-[#2d6a9f]/50 bg-white px-2 py-1.5 text-[10px] font-bold text-[#163a5c] hover:bg-[#dbeafe]"
              >
                {showCarrierManualTransfer
                  ? t('panels.hangar.hideManualTransfer')
                  : t('panels.hangar.showManualTransfer')}
              </button>
            </div>

            {showCarrierManualTransfer && (
              <div className="mt-2 space-y-2 border-t border-[#2d6a9f]/25 pt-2">
                {carriers.map((cv) => {
                  const cvStock = cv.airWing.stock ?? {};
                  const cvTotal = getAircraftStockTotal(cvStock);
                  const allModelIds = Array.from(
                    new Set([...Object.keys(cvStock), ...Object.keys(baseStock)])
                  ).filter((mid) => (cvStock[mid] ?? 0) > 0 || (baseStock[mid] ?? 0) > 0);

                  return (
                    <div key={cv.id} className="rounded border border-[#2d6a9f]/30 bg-white p-2">
                      <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-[#102136]">
                        <span>{getShipName(cv)}</span>
                        <span className="font-mono text-[#0369a1]">
                          {cvTotal}/{cv.airWing.maxCapacity}
                        </span>
                      </div>
                      {allModelIds.length === 0 ? (
                        <div className="text-[9px] text-[#5e4d36]">
                          {t('panels.hangar.noAircraftAvailable')}
                        </div>
                      ) : (
                        <div className="space-y-1">
                          {allModelIds.map((mid) => {
                            const m = findAircraftModel(mid, facState?.customAircraftModels);
                            if (!m) return null;
                            const onShip = cvStock[mid] ?? 0;
                            const inBase = baseStock[mid] ?? 0;
                            return (
                              <div
                                key={mid}
                                className="flex items-center justify-between gap-1 font-mono text-[9px]"
                              >
                                <span className="min-w-0 truncate text-[#102136]">
                                  {isEn ? m.englishName : m.name} ({onShip} / {t('panels.hangar.baseShort')}:{inBase})
                                </span>
                                <div className="flex shrink-0 gap-1">
                                  <button
                                    type="button"
                                    disabled={onShip <= 0}
                                    onClick={() => transferShipAircraft(cv.id, dockBase.id, mid, -5)}
                                    className="rounded border border-[#8c6d3f]/50 bg-[#faf3e3] px-1.5 py-0.5 font-bold disabled:opacity-35"
                                  >
                                    -5
                                  </button>
                                  <button
                                    type="button"
                                    disabled={inBase <= 0 || cvTotal >= cv.airWing.maxCapacity}
                                    onClick={() => transferShipAircraft(cv.id, dockBase.id, mid, 5)}
                                    className="rounded border border-[#2d6a9f]/50 bg-[#eef6fb] px-1.5 py-0.5 font-bold disabled:opacity-35"
                                  >
                                    +5
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* AO Transport Aircraft Cargo (Crated aircraft — transport only, cannot sortie) */}
      {isFriendly && (() => {
        const transportCap = getFleetTransportAircraftCapacity(fleet, ships);
        if (transportCap <= 0) return null;
        const facState = factions[playerFaction];
        const cargoStock = fleet.cargoAircraft ?? {};
        const cargoTotal = getAircraftStockTotal(cargoStock);
        const dockBase = fleet.baseId ? bases[fleet.baseId] : null;
        const canTransfer = Boolean(dockBase && dockBase.faction === playerFaction);
        const baseStock = canTransfer ? (dockBase!.aircraftStock ?? {}) : {};
        const isEn = i18n.language === 'en';
        const allModelIds = Array.from(
          new Set([...Object.keys(cargoStock), ...Object.keys(baseStock)])
        ).filter((mid) => (cargoStock[mid] ?? 0) > 0 || (baseStock[mid] ?? 0) > 0);

        return (
          <div className="rounded border border-[#8c6d3f]/50 bg-[#faf3e3] p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-[#102136]">
                <Package className="h-4 w-4 text-[#8c6d3f]" />
                <span>{t('panels.hangar.transportAircraftTitle')}</span>
              </div>
              <span className="font-mono text-[10px] font-bold text-[#5e4d36]">
                {cargoTotal}/{transportCap}
              </span>
            </div>
            <div className="mt-0.5 text-[9px] text-[#6b5a42]">
              {t('panels.hangar.transportNoSortieNote')}
            </div>

            {allModelIds.length === 0 ? (
              <div className="mt-1.5 text-[10px] text-[#5e4d36]">
                {t('panels.hangar.noAircraftAvailable')}
              </div>
            ) : (
              <div className="mt-1.5 space-y-1">
                {allModelIds.map((mid) => {
                  const m = findAircraftModel(mid, facState?.customAircraftModels);
                  if (!m) return null;
                  const onAo = cargoStock[mid] ?? 0;
                  const inBase = baseStock[mid] ?? 0;
                  return (
                    <div
                      key={mid}
                      className="flex items-center justify-between gap-1 rounded bg-[#fffaf0] px-2 py-1 font-mono text-[9px]"
                    >
                      <span className="min-w-0 truncate text-[#102136]">
                        {isEn ? m.englishName : m.name} ({onAo}
                        {canTransfer ? ` / ${t('panels.hangar.baseShort')}:${inBase}` : ''})
                      </span>
                      {canTransfer && dockBase && (
                        <div className="flex shrink-0 gap-1">
                          <button
                            type="button"
                            disabled={onAo <= 0}
                            onClick={() => transferTransportAircraft(fleet.id, dockBase.id, mid, -5)}
                            className="rounded border border-[#8c6d3f]/50 bg-[#faf3e3] px-1.5 py-0.5 font-bold disabled:opacity-35"
                          >
                            -5
                          </button>
                          <button
                            type="button"
                            disabled={inBase <= 0 || cargoTotal >= transportCap}
                            onClick={() => transferTransportAircraft(fleet.id, dockBase.id, mid, 5)}
                            className="rounded border border-[#2d6a9f]/50 bg-[#eef6fb] px-1.5 py-0.5 font-bold disabled:opacity-35"
                          >
                            +5
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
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
                <div className="flex items-center gap-1">
                  {isFriendly && fleet.baseId && sh.hp < sh.maxHp && sh.status === 'ACTIVE' && (
                    <button
                      onClick={() => repairShip(sh.id)}
                      className="navy-btn rounded px-2 py-0.5 text-[10px]"
                    >
                      {t('panels.fleet.repairBtn')}
                    </button>
                  )}
                  {isFriendly && isAtOwnPort && sh.status === 'ACTIVE' && (
                    <button
                      onClick={() => transferShipToFleet(sh.id, null)}
                      className="rounded border border-[#8c6d3f]/60 bg-[#faf3e3] px-2 py-0.5 text-[10px] font-bold text-[#5e4d36] hover:bg-[#efe4cc]"
                    >
                      {t('panels.fleet.moveToReserveBtn')}
                    </button>
                  )}
                </div>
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
              {(sh.airWing.maxSeaplanes ?? 0) > 0 && (
                <div className="mt-1 font-mono text-[10px] text-[#2c5e3f]">
                  {t('panels.fleet.seaplaneStat', {
                    total: sh.airWing.seaplanes ?? 0,
                    max: sh.airWing.maxSeaplanes ?? 0,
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

/* ==================== TELEGRAM PANEL ==================== */
const TelegramPanel: React.FC = () => {
  const { t } = useTranslation();
  const telegrams = useGameStore((s) => s.telegrams);

  return (
    <div className="space-y-2">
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
  );
};

/* ==================== ADMIRAL PANEL ==================== */
const AdmiralPanel: React.FC = () => {
  const { t } = useTranslation();
  const admirals = useGameStore((s) => s.admirals);
  const playerFaction = useGameStore((s) => s.playerFaction);

  const myAdmirals = Object.values(admirals).filter((a) => a.faction === playerFaction);

  return (
    <div className="space-y-2">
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
  );
};

/* ==================== ARMY COMMAND PANEL ==================== */
const ArmyCommandPanel: React.FC = () => {
  return <ArmyDivisionsPanel />;
};
