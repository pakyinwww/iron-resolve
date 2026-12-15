import { TrainFront } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { controlsLine, LAND_LINES, quoteShipment } from '../../engine/landTransport';
import { getBaseName } from '../../i18n/helpers';
import { useGameStore } from '../../store/gameStore';

export function LandTransport({ baseId }: { baseId?: string }) {
  const { t } = useTranslation();
  const state = useGameStore();
  const { bases, playerFaction, landShipments, dayCount, sendLand } = state;
  const lines = LAND_LINES.filter(line =>
    (!baseId || baseId === line.to || baseId === line.from) &&
    (controlsLine(line, bases, playerFaction) || landShipments.some(job => job.lineId === line.id)));
  if (!lines.length) return null;
  const name = (id: string) => bases[id] ? getBaseName(bases[id]) : t('rail.' + id);
  return (
    <section className="rounded border border-[#8c6d3f]/50 bg-[#fffaf0] p-3 text-[11px] text-[#453a2c]">
      <h4 className="flex items-center gap-2 text-sm font-bold text-[#102136]">
        <TrainFront size={16} />{t('rail.title')}
      </h4>
      <p className="my-2 leading-relaxed">{t('rail.help')}</p>
      {lines.map(line => {
        const job = landShipments.find(item => item.lineId === line.id);
        const remaining = job ? job.arrival - dayCount : line.days;
        return (
          <div key={line.id} className="border-t border-[#8c6d3f]/30 py-2 last:pb-0">
            <div className="flex items-center justify-between gap-1 font-bold">
              <span>{name(job?.from ?? line.from)} {job || line.depot ? '→' : '↔'} {name(job?.to ?? line.to)}</span>
              <span className="shrink-0 text-[#865323]">{t(job ? 'rail.eta' : 'rail.days', { days: remaining })}</span>
            </div>
            {job ? <>
              <div className="my-1.5 h-1.5 overflow-hidden rounded bg-[#ded2b8]">
                <div className="h-full bg-[#397556]" style={{ width: (1 - remaining / line.days) * 100 + '%' }} />
              </div>
              {t('rail.cargo', { fuel: job.fuel, ammo: job.ammo })}
            </> : (line.depot ? [false] : [false, true]).map(reverse => {
              const quote = quoteShipment(state, line, reverse);
              return (
                <button key={String(reverse)} disabled={!quote} onClick={() => sendLand(line.id, reverse)}
                  className="mt-1.5 flex w-full flex-wrap justify-between gap-1 rounded bg-[#19344a] px-2 py-1.5 text-[#fff4d9] hover:bg-[#28506b] disabled:bg-[#766f63]">
                  <span>{t('rail.send', { base: name(reverse ? line.from : line.to) })}</span>
                  <span>{quote ? t(line.depot ? 'rail.cost' : 'rail.cargo', { fuel: quote.fuel, ammo: quote.ammo }) : t('rail.full')}</span>
                </button>
              );
            })}
          </div>
        );
      })}
    </section>
  );
}
