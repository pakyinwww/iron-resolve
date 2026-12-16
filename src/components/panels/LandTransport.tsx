import { Hammer, TrainFront } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  controlsLine,
  getEffectiveLineDays,
  getLineRailLevel,
  getRailUpgradeCost,
  LAND_LINES,
  quoteShipment,
} from '../../engine/landTransport';
import { getBaseName } from '../../i18n/helpers';
import { useGameStore } from '../../store/gameStore';

export function LandTransport({ baseId, embedded = false }: { baseId?: string; embedded?: boolean }) {
  const { t } = useTranslation();
  const state = useGameStore();
  const { bases, factions, playerFaction, landShipments, landLineStates, dayCount, sendLand, upgradeLandLineRail } =
    state;
  const pf = factions[playerFaction];
  const lines = LAND_LINES.filter(
    (line) =>
      (!baseId || baseId === line.to || baseId === line.from) &&
      (controlsLine(line, bases, playerFaction) || landShipments.some((job) => job.lineId === line.id))
  );
  if (!lines.length) return null;
  const name = (id: string) => (bases[id] ? getBaseName(bases[id]) : t('rail.' + id));

  return (
    <section
      className={
        embedded
          ? 'rounded border border-[#8c6d3f]/40 bg-[#fffaf0] p-2.5 text-[11px] text-[#453a2c]'
          : 'rounded border border-[#8c6d3f]/50 bg-[#fffaf0] p-3 text-[11px] text-[#453a2c]'
      }
    >
      <h4 className={`flex items-center gap-2 font-bold text-[#102136] ${embedded ? 'text-xs' : 'text-sm'}`}>
        <TrainFront size={embedded ? 14 : 16} />
        {t('rail.title')}
      </h4>
      <p className="my-2 leading-relaxed">{t('rail.help')}</p>
      {lines.map((line) => {
        const job = landShipments.find((item) => item.lineId === line.id);
        const railLevel = getLineRailLevel(landLineStates, line.id);
        const effectiveDays = getEffectiveLineDays(line, railLevel);
        const remaining = job ? Math.max(1, job.arrival - dayCount) : effectiveDays;
        const upgradingDays = landLineStates?.[line.id]?.upgradingDaysLeft ?? 0;
        const upgradeCost = getRailUpgradeCost(line, railLevel);
        const availSteel =
          (bases[line.from]?.stockpile?.steel ?? 0) + (bases[line.to]?.stockpile?.steel ?? 0);
        const canUpgradeRail =
          !line.depot &&
          controlsLine(line, bases, playerFaction) &&
          upgradingDays <= 0 &&
          upgradeCost !== null &&
          pf.resources.funds >= upgradeCost.funds &&
          availSteel >= upgradeCost.steel;

        return (
          <div key={line.id} className="border-t border-[#8c6d3f]/30 py-2 last:pb-0">
            <div className="flex items-center justify-between gap-1 font-bold">
              <span>
                {name(job?.from ?? line.from)} {job || line.depot ? '→' : '↔'} {name(job?.to ?? line.to)}
              </span>
              <span className="shrink-0 text-[#865323]">
                {t(job ? 'rail.eta' : 'rail.days', { days: remaining })}
              </span>
            </div>

            <div className="mt-1 flex flex-wrap items-center justify-between gap-1 text-[10px]">
              <div className="flex items-center gap-1.5">
                <span className="rounded bg-[#e6dec8] px-1.5 py-0.5 font-semibold text-[#3f3120]">
                  {t(`rail.terrains.${line.terrain}`)}
                </span>
                <span className="rounded bg-[#102136]/10 px-1.5 py-0.5 font-mono font-bold text-[#102136]">
                  {t(`rail.railLevels.${railLevel}`)}
                </span>
              </div>
              {upgradingDays > 0 ? (
                <span className="font-mono text-[#1f6aa5]">
                  {t('rail.upgrading', { days: upgradingDays })}
                </span>
              ) : (
                upgradeCost &&
                controlsLine(line, bases, playerFaction) && (
                  <button
                    disabled={!canUpgradeRail}
                    onClick={() => upgradeLandLineRail(line.id)}
                    className="brass-btn flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] disabled:opacity-45"
                  >
                    <Hammer size={11} />
                    {t('rail.upgradeBtn', {
                      level: upgradeCost.nextLevel,
                      funds: upgradeCost.funds,
                      steel: upgradeCost.steel,
                      days: upgradeCost.buildDays,
                    })}
                  </button>
                )
              )}
            </div>

            {job ? (
              <>
                <div className="my-1.5 h-1.5 overflow-hidden rounded bg-[#ded2b8]">
                  <div
                    className="h-full bg-[#397556]"
                    style={{ width: `${Math.min(100, Math.max(5, (1 - remaining / effectiveDays) * 100))}%` }}
                  />
                </div>
                {t('rail.cargo', { fuel: job.fuel, ammo: job.ammo })}
              </>
            ) : (
              (line.depot ? [false] : [false, true]).map((reverse) => {
                const quote = quoteShipment(state, line, reverse);
                return (
                  <button
                    key={String(reverse)}
                    disabled={!quote}
                    onClick={() => sendLand(line.id, reverse)}
                    className="mt-1.5 flex w-full flex-wrap justify-between gap-1 rounded bg-[#19344a] px-2 py-1.5 text-[#fff4d9] hover:bg-[#28506b] disabled:bg-[#766f63]"
                  >
                    <span>{t('rail.send', { base: name(reverse ? line.from : line.to) })}</span>
                    <span>
                      {quote
                        ? t(line.depot ? 'rail.cost' : 'rail.cargo', { fuel: quote.fuel, ammo: quote.ammo })
                        : t('rail.full')}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        );
      })}
    </section>
  );
}
