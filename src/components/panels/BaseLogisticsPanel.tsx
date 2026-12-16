import React, { useState } from 'react';
import { HelpCircle, Package, Plane, Pause, Play, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { getBaseTransportInfo } from '../../data/aircraft';
import { estimateAirliftRisk, getAirliftPlan } from '../../engine/airTransport';
import { controlsLine, LAND_LINES } from '../../engine/landTransport';
import { getDistance } from '../../engine/pathfinding';
import { getFleetCargoCapacity } from '../../engine/simulation';
import { getBaseName, getFleetName } from '../../i18n/helpers';
import { useGameStore } from '../../store/gameStore';
import { Base, CargoResourceKey, getAlliance } from '../../types/game';
import { LandTransport } from './LandTransport';

const AIRLIFT_CARGO_KEYS: CargoResourceKey[] = [
  'fuel',
  'ammo',
  'food',
  'steel',
  'oil',
  'aluminum',
];

interface BaseLogisticsPanelProps {
  base: Base;
}

export const BaseLogisticsPanel: React.FC<BaseLogisticsPanelProps> = ({ base }) => {
  const { t } = useTranslation();
  const state = useGameStore();
  const {
    bases,
    fleets,
    ships,
    divisions,
    factions,
    landShipments,
    airBridges,
    playerFaction,
    selectFleet,
    selectDivision,
    executeBaseAirlift,
    upsertAirBridge,
    removeAirBridge,
    toggleAirBridge,
  } = state;

  const [showGuide, setShowGuide] = useState(false);
  const [airTargetId, setAirTargetId] = useState('');
  const [airCargo, setAirCargo] = useState<CargoResourceKey[]>(['fuel', 'ammo', 'food']);
  const [airEscort, setAirEscort] = useState(0);
  const [airPauseOnDanger, setAirPauseOnDanger] = useState(true);
  const [airFeedback, setAirFeedback] = useState<string | null>(null);

  const customModels = factions[base.faction]?.customAircraftModels;
  const transportInfo = getBaseTransportInfo(base, customModels);
  const reachableAirTargets =
    base.airfieldLevel >= 1 && transportInfo.totalTransports > 0
      ? Object.values(bases)
          .filter((b) => {
            if (b.id === base.id) return false;
            if (getAlliance(b.faction) !== getAlliance(base.faction)) return false;
            return getDistance(base.x, base.y, b.x, b.y) <= transportInfo.maxRadiusPx;
          })
          .sort(
            (a, b) =>
              getDistance(base.x, base.y, a.x, a.y) - getDistance(base.x, base.y, b.x, b.y)
          )
      : [];

  const activeAirTargetId = reachableAirTargets.some((b) => b.id === airTargetId)
    ? airTargetId
    : (reachableAirTargets[0]?.id ?? '');
  const activeAirTarget = activeAirTargetId ? bases[activeAirTargetId] : null;
  const airPlan = activeAirTarget
    ? getAirliftPlan(state, base.id, activeAirTarget.id, 0)
    : null;
  const airRisk = activeAirTarget
    ? estimateAirliftRisk(state, base, activeAirTarget, airEscort, false)
    : null;

  const connectedAirBridges = (airBridges ?? []).filter(
    (ab) =>
      ab.faction === playerFaction &&
      (ab.fromBaseId === base.id || ab.toBaseId === base.id)
  );

  const toggleCargoKey = (key: CargoResourceKey) => {
    setAirCargo((prev) =>
      prev.includes(key)
        ? prev.length > 1
          ? prev.filter((k) => k !== key)
          : prev
        : [...prev, key]
    );
  };

  const st = base.stockpile;
  const cap = base.maxStockpile;
  const isWarehouseFull = Boolean(
    st && cap && (st.steel >= cap.steel || st.oil >= cap.oil || st.aluminum >= cap.aluminum)
  );

  const activeFleetOrders = Object.values(fleets).filter(
    (f) =>
      f.faction === playerFaction &&
      f.standingOrder?.enabled &&
      (f.standingOrder.originBaseId === base.id || f.standingOrder.destinationBaseId === base.id)
  );

  const activeDivOrders = Object.values(divisions ?? {}).filter(
    (d) =>
      d.faction === playerFaction &&
      d.standingOrder?.enabled &&
      (d.standingOrder.originBaseId === base.id || d.standingOrder.destinationBaseId === base.id)
  );

  const supplyFleets = Object.values(fleets).filter(
    (f) =>
      f.faction === playerFaction &&
      (f.mission === 'SUPPLY' || f.name.includes('補給') || getFleetCargoCapacity(f, ships) > 0) &&
      (f.baseId === base.id || f.targetBaseId === base.id || f.originBaseId === base.id)
  );

  const hasLandLines = LAND_LINES.some(
    (line) =>
      (base.id === line.to || base.id === line.from) &&
      (controlsLine(line, bases, playerFaction) || landShipments.some((job) => job.lineId === line.id))
  );

  const hasAnyActivity =
    isWarehouseFull ||
    activeFleetOrders.length > 0 ||
    activeDivOrders.length > 0 ||
    supplyFleets.length > 0 ||
    connectedAirBridges.length > 0 ||
    transportInfo.totalTransports > 0 ||
    hasLandLines;

  return (
    <div className="space-y-2.5 rounded border border-[#8c6d3f]/50 bg-[#faf3e3] p-3 text-[11px] text-[#453a2c]">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-bold text-[#102136]">
          <Package className="h-4 w-4 text-[#8c6d3f]" />
          {t('panels.base.logisticsTitle')}
        </span>
        <button
          type="button"
          onClick={() => setShowGuide((prev) => !prev)}
          className="flex items-center gap-1 rounded border border-[#8c6d3f]/40 bg-[#fffaf0] px-1.5 py-0.5 text-[10px] font-semibold text-[#5e4d36] hover:border-[#102136] hover:text-[#102136]"
        >
          <HelpCircle className="h-3 w-3" />
          {t('panels.logistics.guideToggle')}
        </button>
      </div>

      {(showGuide || !hasAnyActivity) && (
        <div className="rounded border border-[#8c6d3f]/35 bg-[#fffaf0] p-2.5 text-[11px] leading-relaxed text-[#453a2c]">
          <div className="mb-0.5 font-bold text-[#102136]">{t('panels.logistics.guideTitle')}</div>
          {t('panels.logistics.guideBody')}
        </div>
      )}

      {/* Full Warehouse Alert for this base */}
      {isWarehouseFull && st && cap && (
        <div className="rounded border border-[#d97706]/60 bg-[#fff7ed] p-2.5">
          <div className="font-bold text-[#b45309]">{t('panels.logistics.baseWarehouseFull')}</div>
          <div className="mt-1 font-mono text-[10px] text-[#9a3412]">
            STL {st.steel}/{cap.steel} · OIL {st.oil}/{cap.oil} · ALU {st.aluminum}/{cap.aluminum}
          </div>
        </div>
      )}

      {/* Active Sea & Land Standing Orders connected to this base */}
      {(activeFleetOrders.length > 0 || activeDivOrders.length > 0) && (
        <div className="rounded border border-[#1f6aa5]/40 bg-[#f0f7fc] p-2.5">
          <div className="mb-1.5 font-bold text-[#102136]">
            {t('panels.logistics.activeStandingOrders', {
              count: activeFleetOrders.length + activeDivOrders.length,
            })}
          </div>
          <div className="space-y-1">
            {activeFleetOrders.map((fl) => {
              const ord = fl.standingOrder!;
              const orig = bases[ord.originBaseId];
              const dest = bases[ord.destinationBaseId];
              return (
                <button
                  key={fl.id}
                  onClick={() => selectFleet(fl.id)}
                  className="flex w-full items-center justify-between gap-2 rounded border border-[#1f6aa5]/30 bg-white px-2 py-1 text-left hover:border-[#102136]"
                >
                  <span className="truncate font-bold text-[#102136]">⚓ {getFleetName(fl)}</span>
                  <span className="shrink-0 font-mono text-[10px] text-[#1f6aa5]">
                    {orig ? getBaseName(orig) : ord.originBaseId} →{' '}
                    {dest ? getBaseName(dest) : ord.destinationBaseId}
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
                  onClick={() => selectDivision(div.id)}
                  className="flex w-full items-center justify-between gap-2 rounded border border-[#3a6b4c]/30 bg-white px-2 py-1 text-left hover:border-[#102136]"
                >
                  <span className="truncate font-bold text-[#102136]">🚛 {div.name}</span>
                  <span className="shrink-0 font-mono text-[10px] text-[#2b5239]">
                    {orig ? getBaseName(orig) : ord.originBaseId} →{' '}
                    {dest ? getBaseName(dest) : ord.destinationBaseId}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Supply / Cargo Fleets related to this base */}
      {supplyFleets.length > 0 && (
        <div className="rounded border border-[#8c6d3f]/40 bg-[#fffaf0] p-2.5">
          <div className="mb-1.5 font-bold text-[#102136]">
            {t('panels.logistics.supplyFleetsTitle')} ({supplyFleets.length})
          </div>
          <div className="space-y-1">
            {supplyFleets.map((fl) => {
              const statusLabel =
                fl.baseId === base.id
                  ? t('panels.logistics.fleetDocked')
                  : fl.targetBaseId === base.id
                  ? t('panels.logistics.fleetInbound')
                  : t('panels.logistics.fleetOutbound');
              return (
                <button
                  key={fl.id}
                  onClick={() => selectFleet(fl.id)}
                  className="flex w-full items-center justify-between gap-2 rounded border border-[#8c6d3f]/35 bg-white px-2 py-1.5 text-left hover:border-[#102136]"
                >
                  <div className="min-w-0">
                    <span className="font-bold text-[#102136]">{getFleetName(fl)}</span>
                    <span className="ml-1.5 rounded bg-[#efe4cc] px-1 py-0.5 font-mono text-[9px] font-semibold text-[#5e4d36]">
                      {statusLabel}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] text-[#6b532e]">
                    {t('panels.logistics.cargoStat', {
                      fuel: fl.cargoFuel,
                      ammo: fl.cargoAmmo,
                    })}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Air Transport & Automated Air Bridges */}
      <div className="rounded border border-[#0284c7]/40 bg-[#f0f9ff] p-2.5 text-[10px] text-[#102136]">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="flex items-center gap-1 font-bold text-[#0c4a6e]">
            <Plane className="h-3.5 w-3.5 text-[#0284c7]" />
            {t('airlift.panelTitle')}
          </span>
          <span className="rounded bg-[#e0f2fe] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#0369a1]">
            {t('airlift.transportsBadge', {
              count: transportInfo.totalTransports,
              cap: transportInfo.totalCargoCapacity,
            })}
          </span>
        </div>

        {transportInfo.totalTransports === 0 ? (
          <div className="text-[10px] text-[#475569]">{t('airlift.noTransportsHint')}</div>
        ) : reachableAirTargets.length === 0 ? (
          <div className="text-[10px] text-[#475569]">{t('airlift.noTargetsInRange')}</div>
        ) : (
          <div className="space-y-1.5">
            <select
              value={activeAirTargetId}
              onChange={(e) => {
                setAirTargetId(e.target.value);
                setAirFeedback(null);
              }}
              className="w-full rounded border border-[#0284c7]/45 bg-white px-2 py-1 text-[10px]"
            >
              {reachableAirTargets.map((b) => (
                <option key={b.id} value={b.id}>
                  {getBaseName(b)}
                  {b.faction !== base.faction ? ` [${b.faction}]` : ''}
                </option>
              ))}
            </select>

            <div className="flex flex-wrap gap-1">
              {AIRLIFT_CARGO_KEYS.map((key) => {
                const active = airCargo.includes(key);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleCargoKey(key)}
                    className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold ${
                      active
                        ? 'bg-[#0369a1] text-white'
                        : 'border border-[#0284c7]/30 bg-white text-[#475569]'
                    }`}
                  >
                    {t(`standingOrder.res.${key}`)}
                  </button>
                );
              })}
            </div>

            {base.landFighters > 0 && (
              <div className="flex items-center justify-between gap-2 text-[9px] text-[#334155]">
                <span>{t('airlift.escortLabel', { max: base.landFighters })}</span>
                <input
                  type="number"
                  min={0}
                  max={base.landFighters}
                  value={Math.min(airEscort, base.landFighters)}
                  onChange={(e) =>
                    setAirEscort(Math.max(0, Math.min(base.landFighters, Number(e.target.value) || 0)))
                  }
                  className="w-14 rounded border border-[#0284c7]/40 bg-white px-1.5 py-0.5 text-right font-mono text-[10px]"
                />
              </div>
            )}

            {airPlan && airRisk && (
              <div className="flex flex-wrap items-center justify-between gap-1 rounded bg-white/80 px-2 py-1 font-mono text-[9px] text-[#334155]">
                <span>
                  {t('airlift.planSummary', {
                    planes: airPlan.usedTransports,
                    cap: airPlan.totalCapacity,
                    fuel: airPlan.fuelCost,
                  })}
                </span>
                <span className={airRisk.riskPct >= 20 ? 'font-bold text-[#b91c1c]' : 'text-[#0369a1]'}>
                  {t('airlift.riskLabel', { pct: airRisk.riskPct })}
                </span>
              </div>
            )}

            <label className="flex items-center gap-1.5 text-[9px] text-[#334155]">
              <input
                type="checkbox"
                checked={airPauseOnDanger}
                onChange={(e) => setAirPauseOnDanger(e.target.checked)}
              />
              {t('airlift.pauseOnDanger')}
            </label>

            <div className="flex gap-1.5">
              <button
                type="button"
                disabled={!activeAirTarget || !airPlan || airPlan.usedTransports <= 0 || base.fuel < airPlan.fuelCost}
                onClick={() => {
                  if (!activeAirTarget) return;
                  const res = executeBaseAirlift(
                    base.id,
                    activeAirTarget.id,
                    airCargo,
                    0,
                    Math.min(airEscort, base.landFighters)
                  );
                  if (res.ok) {
                    setAirFeedback(
                      t('airlift.manualSuccess', {
                        amount: res.deliveredTotal,
                        target: getBaseName(activeAirTarget),
                        losses: res.transportLosses,
                      })
                    );
                  } else {
                    setAirFeedback(t('airlift.manualNothing'));
                  }
                }}
                className="navy-btn flex-1 rounded px-2 py-1 text-[10px] font-bold disabled:opacity-40"
              >
                {t('airlift.sendNowBtn')}
              </button>
              <button
                type="button"
                disabled={!activeAirTarget}
                onClick={() => {
                  if (!activeAirTarget) return;
                  upsertAirBridge({
                    faction: playerFaction,
                    fromBaseId: base.id,
                    toBaseId: activeAirTarget.id,
                    enabled: true,
                    allocatedTransports: 0,
                    escortFighters: Math.min(airEscort, base.landFighters),
                    cargoFilter: [...airCargo],
                    pauseOnDanger: airPauseOnDanger,
                  });
                  setAirFeedback(
                    t('airlift.bridgeCreated', { target: getBaseName(activeAirTarget) })
                  );
                }}
                className="brass-btn flex-1 rounded px-2 py-1 text-[10px] font-bold disabled:opacity-40"
              >
                {t('airlift.createBridgeBtn')}
              </button>
            </div>

            {airFeedback && (
              <div className="rounded bg-[#e0f2fe] px-2 py-1 text-[9px] font-semibold text-[#0c4a6e]">
                {airFeedback}
              </div>
            )}
          </div>
        )}

        {connectedAirBridges.length > 0 && (
          <div className="mt-2 space-y-1 border-t border-[#0284c7]/25 pt-2">
            <div className="font-bold text-[#0c4a6e]">
              {t('airlift.activeBridgesTitle', { count: connectedAirBridges.length })}
            </div>
            {connectedAirBridges.map((ab) => {
              const orig = bases[ab.fromBaseId];
              const dest = bases[ab.toBaseId];
              return (
                <div
                  key={ab.id}
                  className="flex items-center justify-between gap-1.5 rounded border border-[#0284c7]/30 bg-white px-2 py-1"
                >
                  <div className="min-w-0">
                    <div className="truncate font-bold text-[#102136]">
                      ✈ {orig ? getBaseName(orig) : ab.fromBaseId} →{' '}
                      {dest ? getBaseName(dest) : ab.toBaseId}
                    </div>
                    <div className="font-mono text-[9px] text-[#475569]">
                      {ab.enabled ? t('airlift.statusActive') : t('airlift.statusPaused')}
                      {ab.lastRunDay
                        ? ` · ${t('airlift.lastDelivery', {
                            amt: ab.lastDelivered ?? 0,
                            loss: ab.lastLosses ?? 0,
                          })}`
                        : ''}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => toggleAirBridge(ab.id)}
                      className="rounded border border-[#0284c7]/40 p-1 text-[#0369a1] hover:bg-[#e0f2fe]"
                      title={ab.enabled ? t('airlift.statusPaused') : t('airlift.statusActive')}
                    >
                      {ab.enabled ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeAirBridge(ab.id)}
                      className="rounded border border-[#b91c1c]/35 p-1 text-[#b91c1c] hover:bg-[#fee2e2]"
                      title={t('airlift.removeBridgeBtn')}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Land & Rail Transport connected to this base */}
      <LandTransport baseId={base.id} embedded />
    </div>
  );
};
