import React, { useState } from 'react';
import { HelpCircle, Package } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { controlsLine, LAND_LINES } from '../../engine/landTransport';
import { getFleetCargoCapacity } from '../../engine/simulation';
import { getBaseName, getFleetName } from '../../i18n/helpers';
import { useGameStore } from '../../store/gameStore';
import { Base } from '../../types/game';
import { LandTransport } from './LandTransport';

interface BaseLogisticsPanelProps {
  base: Base;
}

export const BaseLogisticsPanel: React.FC<BaseLogisticsPanelProps> = ({ base }) => {
  const { t } = useTranslation();
  const bases = useGameStore((s) => s.bases);
  const fleets = useGameStore((s) => s.fleets);
  const ships = useGameStore((s) => s.ships);
  const divisions = useGameStore((s) => s.divisions);
  const landShipments = useGameStore((s) => s.landShipments);
  const playerFaction = useGameStore((s) => s.playerFaction);
  const selectFleet = useGameStore((s) => s.selectFleet);
  const selectDivision = useGameStore((s) => s.selectDivision);

  const [showGuide, setShowGuide] = useState(false);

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

      {/* Land & Rail Transport connected to this base */}
      <LandTransport baseId={base.id} embedded />
    </div>
  );
};
