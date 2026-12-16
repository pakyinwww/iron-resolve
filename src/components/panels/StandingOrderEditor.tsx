import React, { useState } from 'react';
import { Repeat } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ALL_CARGO_RESOURCES } from '../../engine/standingOrders';
import { getBaseName } from '../../i18n/helpers';
import { Base, CargoResourceKey, Faction, FACTION_META, StandingOrder } from '../../types/game';

interface StandingOrderEditorProps {
  faction: Faction;
  currentBaseId: string | null;
  eligibleBases: Base[];
  order: StandingOrder | null | undefined;
  onSave: (order: StandingOrder | null) => void;
}

export const StandingOrderEditor: React.FC<StandingOrderEditorProps> = ({
  faction,
  currentBaseId,
  eligibleBases,
  order,
  onSave,
}) => {
  const { t } = useTranslation();
  const hqId = FACTION_META[faction].hqBaseId;
  const fallbackOrigin = currentBaseId ?? eligibleBases[0]?.id ?? hqId;
  const fallbackDest =
    eligibleBases.find((b) => b.id === hqId && b.id !== fallbackOrigin)?.id ??
    eligibleBases.find((b) => b.id !== fallbackOrigin)?.id ??
    hqId;

  const [mode, setMode] = useState<'EXPORT_EXCESS' | 'SUPPLY_DEFICIT'>(
    order?.mode ?? 'EXPORT_EXCESS'
  );
  const [originBaseId, setOriginBaseId] = useState(order?.originBaseId ?? fallbackOrigin);
  const [destinationBaseId, setDestinationBaseId] = useState(order?.destinationBaseId ?? fallbackDest);
  const [triggerResource, setTriggerResource] = useState<CargoResourceKey | 'ANY'>(
    order?.triggerResource ?? 'ANY'
  );
  const [triggerThreshold, setTriggerThreshold] = useState(order?.triggerThreshold ?? 600);
  const [reserveAtOrigin, setReserveAtOrigin] = useState(order?.reserveAtOrigin ?? 300);
  const [cargoFilter, setCargoFilter] = useState<CargoResourceKey[]>(
    order?.cargoFilter ?? ['steel', 'oil', 'aluminum']
  );

  const toggleCargo = (key: CargoResourceKey) => {
    setCargoFilter((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const applyQuickHq = () => {
    const dest = eligibleBases.some((b) => b.id === hqId) ? hqId : fallbackDest;
    const orig = currentBaseId && currentBaseId !== dest ? currentBaseId : fallbackOrigin;
    const quick: StandingOrder = {
      enabled: true,
      mode: 'EXPORT_EXCESS',
      originBaseId: orig,
      destinationBaseId: dest,
      triggerResource: 'ANY',
      triggerThreshold: 500,
      reserveAtOrigin: 250,
      cargoFilter: ['steel', 'oil', 'aluminum'],
      pauseOnDanger: true,
    };
    setMode(quick.mode);
    setOriginBaseId(quick.originBaseId);
    setDestinationBaseId(quick.destinationBaseId);
    setTriggerResource(quick.triggerResource);
    setTriggerThreshold(quick.triggerThreshold);
    setReserveAtOrigin(quick.reserveAtOrigin);
    setCargoFilter(quick.cargoFilter);
    onSave(quick);
  };

  return (
    <div className="rounded border border-[#1f6aa5]/40 bg-[#f0f7fc] p-2.5 text-[11px] text-[#102136]">
      <div className="mb-2 flex items-center justify-between gap-1">
        <div className="flex items-center gap-1.5 font-bold">
          <Repeat className="h-3.5 w-3.5 text-[#1f6aa5]" />
          <span>{t('standingOrder.title')}</span>
        </div>
        <span
          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
            order?.enabled ? 'bg-[#2e8b57] text-white' : 'bg-[#d9ccb2] text-[#5e4d36]'
          }`}
        >
          {order?.enabled ? t('standingOrder.enabled') : t('standingOrder.disabled')}
        </span>
      </div>

      <button
        type="button"
        onClick={applyQuickHq}
        className="brass-btn mb-2 w-full rounded px-2 py-1 text-[10px] font-bold"
      >
        {t('standingOrder.quickHqBtn')}
      </button>

      <div className="space-y-1.5">
        <div>
          <label className="block text-[10px] text-[#453a2c]">{t('standingOrder.modeLabel')}</label>
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as 'EXPORT_EXCESS' | 'SUPPLY_DEFICIT')}
            className="mt-0.5 w-full rounded border border-[#8c6d3f]/60 bg-white px-2 py-1 text-[11px]"
          >
            <option value="EXPORT_EXCESS">{t('standingOrder.modeExport')}</option>
            <option value="SUPPLY_DEFICIT">{t('standingOrder.modeDeficit')}</option>
          </select>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <div>
            <label className="block text-[10px] text-[#453a2c]">{t('standingOrder.originLabel')}</label>
            <select
              value={originBaseId}
              onChange={(e) => setOriginBaseId(e.target.value)}
              className="mt-0.5 w-full rounded border border-[#8c6d3f]/60 bg-white px-1.5 py-1 text-[11px]"
            >
              {eligibleBases.map((b) => (
                <option key={b.id} value={b.id}>
                  {getBaseName(b)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] text-[#453a2c]">{t('standingOrder.destLabel')}</label>
            <select
              value={destinationBaseId}
              onChange={(e) => setDestinationBaseId(e.target.value)}
              className="mt-0.5 w-full rounded border border-[#8c6d3f]/60 bg-white px-1.5 py-1 text-[11px]"
            >
              {eligibleBases.map((b) => (
                <option key={b.id} value={b.id}>
                  {getBaseName(b)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <div>
            <label className="block text-[10px] text-[#453a2c]">{t('standingOrder.triggerResLabel')}</label>
            <select
              value={triggerResource}
              onChange={(e) => setTriggerResource(e.target.value as CargoResourceKey | 'ANY')}
              className="mt-0.5 w-full rounded border border-[#8c6d3f]/60 bg-white px-1 py-1 text-[10px]"
            >
              <option value="ANY">{t('standingOrder.triggerAny')}</option>
              {ALL_CARGO_RESOURCES.map((k) => (
                <option key={k} value={k}>
                  {t(`standingOrder.resNames.${k}`)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] text-[#453a2c]">{t('standingOrder.thresholdLabel')}</label>
            <input
              type="number"
              min={50}
              step={50}
              value={triggerThreshold}
              onChange={(e) => setTriggerThreshold(Math.max(0, Number(e.target.value) || 0))}
              className="mt-0.5 w-full rounded border border-[#8c6d3f]/60 bg-white px-1.5 py-1 font-mono text-[10px]"
            />
          </div>
          <div>
            <label className="block text-[10px] text-[#453a2c]">{t('standingOrder.reserveLabel')}</label>
            <input
              type="number"
              min={0}
              step={50}
              value={reserveAtOrigin}
              onChange={(e) => setReserveAtOrigin(Math.max(0, Number(e.target.value) || 0))}
              className="mt-0.5 w-full rounded border border-[#8c6d3f]/60 bg-white px-1.5 py-1 font-mono text-[10px]"
            />
          </div>
        </div>

        <div>
          <span className="block text-[10px] text-[#453a2c]">{t('standingOrder.cargoFilterLabel')}</span>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {ALL_CARGO_RESOURCES.map((key) => (
              <label key={key} className="flex cursor-pointer items-center gap-1 rounded bg-white px-1.5 py-0.5 text-[10px]">
                <input
                  type="checkbox"
                  checked={cargoFilter.includes(key)}
                  onChange={() => toggleCargo(key)}
                />
                {t(`standingOrder.resNames.${key}`)}
              </label>
            ))}
          </div>
        </div>

        <div className="flex gap-1.5 pt-1">
          <button
            type="button"
            disabled={originBaseId === destinationBaseId || cargoFilter.length === 0}
            onClick={() =>
              onSave({
                enabled: true,
                mode,
                originBaseId,
                destinationBaseId,
                triggerResource,
                triggerThreshold,
                reserveAtOrigin,
                cargoFilter,
                pauseOnDanger: true,
              })
            }
            className="navy-btn flex-1 rounded px-2 py-1 text-[11px] font-bold disabled:opacity-45"
          >
            {t('standingOrder.saveBtn')}
          </button>
          {order && (
            <button
              type="button"
              onClick={() => onSave(null)}
              className="rounded border border-[#8c1925]/40 bg-white px-2 py-1 text-[11px] font-bold text-[#8c1925]"
            >
              {t('standingOrder.clearBtn')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
