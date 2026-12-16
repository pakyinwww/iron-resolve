import React, { useMemo, useState } from 'react';
import { Crosshair, Navigation, Plane, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { isBomberRole, isFighterRole } from '../../data/aircraft';
import { AircraftModel, AircraftStock } from '../../types/game';

export interface EligibleAircraftEntry {
  model: AircraftModel;
  count: number;
}

export interface BaseAircraftPickerModalProps {
  mode: 'BASE_AIRSTRIKE' | 'BASE_FERRY';
  originName: string;
  targetName: string;
  entries: EligibleAircraftEntry[];
  /** For BASE_FERRY: remaining hangar slots at destination base. */
  destRoom?: number;
  /** For BASE_FERRY: available fuel at origin base (2 fuel per aircraft). */
  originFuel?: number;
  onConfirm: (selectedStock: AircraftStock) => void;
  onCancel: () => void;
}

export const BaseAircraftPickerModal: React.FC<BaseAircraftPickerModalProps> = ({
  mode,
  originName,
  targetName,
  entries,
  destRoom = Infinity,
  originFuel = Infinity,
  onConfirm,
  onCancel,
}) => {
  const { t, i18n } = useTranslation();
  const isEn = i18n.language === 'en';
  const isFerry = mode === 'BASE_FERRY';

  const maxFerryTotal = useMemo(() => {
    if (!isFerry) return Infinity;
    const byFuel = Number.isFinite(originFuel) ? Math.floor(originFuel / 2) : Infinity;
    return Math.max(0, Math.min(destRoom, byFuel));
  }, [isFerry, destRoom, originFuel]);

  const [counts, setCounts] = useState<AircraftStock>(() => {
    const init: AircraftStock = {};
    if (!isFerry) {
      // Airstrike: pre-select all in-range bombers and escort fighters
      for (const e of entries) {
        init[e.model.id] = e.count;
      }
    } else if (entries.length === 1) {
      // Ferry with single eligible model: pre-select up to maxFerryTotal
      const only = entries[0];
      init[only.model.id] = Math.min(only.count, maxFerryTotal);
    } else {
      for (const e of entries) {
        init[e.model.id] = 0;
      }
    }
    return init;
  });

  const totalSelected = useMemo(
    () => Object.values(counts).reduce((acc, v) => acc + Math.max(0, Math.floor(v || 0)), 0),
    [counts]
  );

  const selectedBombers = useMemo(() => {
    let sum = 0;
    for (const e of entries) {
      if (isBomberRole(e.model.role)) {
        sum += counts[e.model.id] ?? 0;
      }
    }
    return sum;
  }, [entries, counts]);

  const selectedFighters = useMemo(() => {
    let sum = 0;
    for (const e of entries) {
      if (isFighterRole(e.model.role)) {
        sum += counts[e.model.id] ?? 0;
      }
    }
    return sum;
  }, [entries, counts]);

  const setModelCount = (modelId: string, avail: number, desired: number) => {
    setCounts((prev) => {
      const otherTotal = Object.entries(prev).reduce(
        (acc, [k, v]) => (k === modelId ? acc : acc + Math.max(0, Math.floor(v || 0))),
        0
      );
      const capForThis = isFerry ? Math.max(0, maxFerryTotal - otherTotal) : avail;
      const clamped = Math.max(0, Math.min(avail, capForThis, Math.floor(desired)));
      return { ...prev, [modelId]: clamped };
    });
  };

  const handleSelectAll = () => {
    const next: AircraftStock = {};
    let rem = isFerry ? maxFerryTotal : Infinity;
    for (const e of entries) {
      const take = Math.min(e.count, rem);
      next[e.model.id] = take;
      if (Number.isFinite(rem)) rem -= take;
    }
    setCounts(next);
  };

  const handleClearAll = () => {
    const next: AircraftStock = {};
    for (const e of entries) next[e.model.id] = 0;
    setCounts(next);
  };

  const roleLabel = (role: AircraftModel['role']) => {
    switch (role) {
      case 'FIGHTER':
        return t('panels.hangar.roleFighter');
      case 'DIVE_BOMBER':
        return t('panels.hangar.roleDive');
      case 'TORPEDO_BOMBER':
        return t('panels.hangar.roleTorpedo');
      case 'LAND_FIGHTER':
        return t('panels.hangar.roleLandFighter');
      case 'LAND_BOMBER':
        return t('panels.hangar.roleLandBomber');
      case 'ARMY_FIGHTER':
        return t('panels.hangar.roleArmyFighter');
      case 'ARMY_BOMBER':
        return t('panels.hangar.roleArmyBomber');
      case 'TRANSPORT':
        return t('panels.hangar.roleTransport');
      default:
        return role;
    }
  };

  const roleBadgeClass = (role: AircraftModel['role']) => {
    switch (role) {
      case 'FIGHTER':
        return 'bg-[#0ea5e9]/20 text-[#7dd3fc] border-[#0ea5e9]/40';
      case 'DIVE_BOMBER':
        return 'bg-[#f59e0b]/20 text-[#fcd34d] border-[#f59e0b]/40';
      case 'TORPEDO_BOMBER':
        return 'bg-[#ef4444]/20 text-[#fca5a5] border-[#ef4444]/40';
      case 'LAND_FIGHTER':
        return 'bg-[#06b6d4]/20 text-[#67e8f9] border-[#06b6d4]/40';
      case 'LAND_BOMBER':
        return 'bg-[#f97316]/20 text-[#fdba74] border-[#f97316]/40';
      case 'ARMY_FIGHTER':
        return 'bg-[#84cc16]/20 text-[#bef264] border-[#84cc16]/40';
      case 'ARMY_BOMBER':
        return 'bg-[#eab308]/20 text-[#fef08a] border-[#eab308]/40';
      case 'TRANSPORT':
        return 'bg-[#10b981]/20 text-[#6ee7b7] border-[#10b981]/40';
      default:
        return 'bg-white/10 text-white border-white/20';
    }
  };

  const canConfirm = isFerry ? totalSelected > 0 : selectedBombers > 0;
  const fuelNeeded = isFerry ? totalSelected * 2 : 0;

  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => e.stopPropagation()}
      onMouseUp={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div
        className={`w-full max-w-md rounded-lg border bg-[#0c1b2e] text-[#f3e6c8] shadow-2xl ${
          isFerry ? 'border-[#10b981]/80' : 'border-[#38bdf8]/80'
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-start justify-between border-b px-4 py-3 ${
            isFerry ? 'border-[#10b981]/30 bg-[#0b221e]' : 'border-[#38bdf8]/30 bg-[#0d2238]'
          }`}
        >
          <div>
            <div className="flex items-center gap-2 text-sm font-bold">
              {isFerry ? (
                <Navigation className="h-4 w-4 text-[#34d399]" />
              ) : (
                <Crosshair className="h-4 w-4 text-[#38bdf8]" />
              )}
              <span className={isFerry ? 'text-[#a7f3d0]' : 'text-[#bae6fd]'}>
                {isFerry
                  ? t('tactical.baseAirPicker.ferryTitle')
                  : t('tactical.baseAirPicker.airstrikeTitle')}
              </span>
            </div>
            <div className="mt-0.5 text-[11px] text-[#cbd5e1]">
              {t('tactical.baseAirPicker.subtitle', {
                origin: originName,
                target: targetName,
              })}
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded p-1 text-[#94a3b8] hover:bg-white/10 hover:text-white"
            aria-label={t('tactical.baseAirPicker.backBtn')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="max-h-[55vh] overflow-y-auto px-4 py-3">
          {entries.length === 0 ? (
            <div className="rounded border border-white/10 bg-white/5 px-3 py-4 text-center text-xs text-[#cbd5e1]">
              {t('tactical.baseAirPicker.noEligiblePlanes')}
            </div>
          ) : (
            <>
              <div className="mb-2 flex items-center justify-between text-[11px]">
                <span className="flex items-center gap-1 text-[#cbd5e1]">
                  <Plane className="h-3.5 w-3.5 text-[#c5a059]" />
                  {isFerry
                    ? t('tactical.baseAirPicker.selectedSummaryFerry', {
                        selected: totalSelected,
                        room: Number.isFinite(destRoom) ? destRoom : '∞',
                        fuel: fuelNeeded,
                        availFuel: Number.isFinite(originFuel) ? Math.floor(originFuel) : '∞',
                      })
                    : t('tactical.baseAirPicker.selectedSummaryAir', {
                        bombers: selectedBombers,
                        fighters: selectedFighters,
                      })}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleSelectAll}
                    className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold text-[#f3e6c8] hover:bg-white/20"
                  >
                    {t('tactical.baseAirPicker.selectAll')}
                  </button>
                  <button
                    type="button"
                    onClick={handleClearAll}
                    className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold text-[#cbd5e1] hover:bg-white/20"
                  >
                    {t('tactical.baseAirPicker.clearAll')}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                {entries.map(({ model, count }) => {
                  const sel = counts[model.id] ?? 0;
                  const active = sel > 0;
                  return (
                    <div
                      key={model.id}
                      className={`flex items-center justify-between gap-2 rounded border px-2.5 py-2 transition-colors ${
                        active
                          ? isFerry
                            ? 'border-[#10b981]/60 bg-[#0b2a22]'
                            : 'border-[#38bdf8]/60 bg-[#102a46]'
                          : 'border-white/10 bg-white/5'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[9px] font-bold ${roleBadgeClass(
                              model.role
                            )}`}
                          >
                            {roleLabel(model.role)}
                          </span>
                          <span className="truncate text-xs font-bold text-[#f3e6c8]">
                            {isEn ? model.englishName : model.name}
                          </span>
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-[#94a3b8]">
                          {t('tactical.baseAirPicker.rangeKm', { km: model.combatRadiusKm })} ·{' '}
                          {t('tactical.baseAirPicker.availCount', { count })}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1 font-mono text-[10px]">
                        <button
                          type="button"
                          onClick={() => setModelCount(model.id, count, sel - 10)}
                          disabled={sel <= 0}
                          className="rounded border border-white/15 bg-white/10 px-1.5 py-0.5 font-bold hover:bg-white/20 disabled:opacity-30"
                        >
                          -10
                        </button>
                        <button
                          type="button"
                          onClick={() => setModelCount(model.id, count, sel - 1)}
                          disabled={sel <= 0}
                          className="rounded border border-white/15 bg-white/10 px-1.5 py-0.5 font-bold hover:bg-white/20 disabled:opacity-30"
                        >
                          -1
                        </button>
                        <span className="w-10 text-center text-xs font-bold text-[#f6d98c]">
                          {sel}/{count}
                        </span>
                        <button
                          type="button"
                          onClick={() => setModelCount(model.id, count, sel + 1)}
                          disabled={sel >= count || (isFerry && totalSelected >= maxFerryTotal)}
                          className="rounded border border-white/15 bg-white/10 px-1.5 py-0.5 font-bold hover:bg-white/20 disabled:opacity-30"
                        >
                          +1
                        </button>
                        <button
                          type="button"
                          onClick={() => setModelCount(model.id, count, sel + 10)}
                          disabled={sel >= count || (isFerry && totalSelected >= maxFerryTotal)}
                          className="rounded border border-white/15 bg-white/10 px-1.5 py-0.5 font-bold hover:bg-white/20 disabled:opacity-30"
                        >
                          +10
                        </button>
                        <button
                          type="button"
                          onClick={() => setModelCount(model.id, count, sel > 0 ? 0 : count)}
                          className={`rounded border px-1.5 py-0.5 font-bold ${
                            sel > 0
                              ? 'border-[#c5a059]/60 bg-[#c5a059]/25 text-[#fde68a]'
                              : 'border-white/15 bg-white/10 text-[#cbd5e1] hover:bg-white/20'
                          }`}
                        >
                          {sel > 0 ? '0' : 'MAX'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {!canConfirm && entries.length > 0 && (
            <div className="mt-2 rounded border border-[#f59e0b]/40 bg-[#f59e0b]/10 px-2.5 py-1.5 text-[11px] text-[#fde68a]">
              {isFerry
                ? t('tactical.baseAirPicker.needPlaneHint')
                : t('tactical.baseAirPicker.needBomberHint')}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-white/10 px-4 py-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="rounded border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-bold text-[#e2e8f0] hover:bg-white/20"
          >
            {t('tactical.baseAirPicker.backBtn')}
          </button>
          <button
            type="button"
            disabled={!canConfirm}
            onClick={() => onConfirm(counts)}
            className={`rounded px-3.5 py-1.5 text-xs font-bold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
              isFerry
                ? 'bg-[#059669] hover:bg-[#047857]'
                : 'bg-[#0284c7] hover:bg-[#0369a1]'
            }`}
          >
            {isFerry
              ? t('tactical.baseAirPicker.confirmFerry')
              : t('tactical.baseAirPicker.confirmAirstrike')}
          </button>
        </div>
      </div>
    </div>
  );
};
