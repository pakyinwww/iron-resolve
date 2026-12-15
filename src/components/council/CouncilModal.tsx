import React, { useState } from 'react';
import { Check, Handshake, Landmark, MessageSquare, ShieldAlert, Target } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { getBaseName, getBaseRegion } from '../../i18n/helpers';
import { useGameStore } from '../../store/gameStore';
import { isHostile } from '../../types/game';

export const CouncilModal: React.FC = () => {
  const { t, i18n } = useTranslation();
  const council = useGameStore((s) => s.council);
  const scenarioId = useGameStore((s) => s.scenarioId);
  const playerFaction = useGameStore((s) => s.playerFaction);
  const factions = useGameStore((s) => s.factions);
  const bases = useGameStore((s) => s.bases);
  const negotiate = useGameStore((s) => s.negotiate);
  const confirmCouncil = useGameStore((s) => s.confirmCouncil);

  const [selectedTarget, setSelectedTarget] = useState<string>(
    council?.proposedOperationTargetId ?? ''
  );

  if (!council || !council.isOpen) return null;

  const pf = factions[playerFaction];
  const enemyBases = Object.values(bases)
    .filter((b) => isHostile(b.faction, playerFaction, scenarioId))
    .sort((a, b) => b.strategicValue - a.strategicValue);

  const effectiveTarget = selectedTarget || enemyBases[0]?.id || '';
  const ratio = council.navyShare / 100;
  const numLocale = i18n.language === 'en' ? 'en-US' : 'zh-Hant';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
      <div className="dossier-panel flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg">
        {/* Header */}
        <div className="dossier-header flex items-center justify-between px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Landmark className="h-5 w-5 text-[#f0c75e]" />
            <div>
              <h2 className="text-lg font-bold tracking-wider">
                {t(`council.headers.${playerFaction}`, { quarter: council.quarter })}
              </h2>
              <p className="text-[11px] text-[#b8c7d9]">{t('council.subtitle')}</p>
            </div>
          </div>
          <div className="rounded border border-[#c5a059]/60 bg-[#0b1726] px-3 py-1 font-mono text-xs text-[#f5d57a]">
            {t('council.statusBadge', {
              politics: pf.politicalCapital,
              attempts: council.negotiationAttemptsLeft,
            })}
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
          {/* Army vs Navy Budget Tug-of-War */}
          <div className="rounded border border-[#8c6d3f]/50 bg-[#fffaf0] p-4">
            <div className="mb-2 flex items-center justify-between font-bold text-[#102136]">
              <span>{t('council.navyShare', { share: council.navyShare })}</span>
              <span className="text-[#7c6135]">{t('council.budgetTugOfWar')}</span>
              <span>{t('council.armyShare', { share: council.armyShare })}</span>
            </div>
            <div className="flex h-5 w-full overflow-hidden rounded border border-[#102136] bg-[#5e6e58]">
              <div
                className="flex items-center justify-center bg-[#184e77] font-mono text-[11px] font-bold text-white transition-all duration-300"
                style={{ width: `${council.navyShare}%` }}
              >
                {t('council.navyBar', { share: council.navyShare })}
              </div>
              <div className="flex flex-1 items-center justify-center font-mono text-[11px] font-bold text-white">
                {t('council.armyBar', { share: council.armyShare })}
              </div>
            </div>

            {/* Estimated Naval Resource Grant */}
            <div className="mt-3 grid grid-cols-4 gap-2 rounded bg-[#efe4cc] p-2.5 text-center font-mono text-[11px]">
              <div>
                <div className="text-[#6b532e]">{t('council.grantFunds')}</div>
                <div className="font-bold text-[#102136]">
                  +{Math.round(council.quarterlyPool.funds * ratio).toLocaleString(numLocale)}
                </div>
              </div>
              <div>
                <div className="text-[#6b532e]">{t('council.grantSteel')}</div>
                <div className="font-bold text-[#102136]">
                  +{Math.round(council.quarterlyPool.steel * ratio).toLocaleString(numLocale)}
                </div>
              </div>
              <div>
                <div className="text-[#6b532e]">{t('council.grantOil')}</div>
                <div className="font-bold text-[#102136]">
                  +{Math.round(council.quarterlyPool.oil * ratio).toLocaleString(numLocale)}
                </div>
              </div>
              <div>
                <div className="text-[#6b532e]">{t('council.grantAluminum')}</div>
                <div className="font-bold text-[#102136]">
                  +{Math.round(council.quarterlyPool.aluminum * ratio).toLocaleString(numLocale)}
                </div>
              </div>
            </div>

            {/* Negotiation Buttons */}
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button
                disabled={council.negotiationAttemptsLeft <= 0}
                onClick={() => negotiate('PERSUADE')}
                className="navy-btn flex items-center justify-center gap-1.5 rounded px-3 py-2 text-xs"
              >
                <MessageSquare className="h-4 w-4" />
                {t('council.btnPersuade')}
              </button>
              <button
                disabled={council.negotiationAttemptsLeft <= 0 || pf.politicalCapital < 15}
                onClick={() => negotiate('POLITICAL_PRESSURE')}
                className="crimson-btn flex items-center justify-center gap-1.5 rounded px-3 py-2 text-xs"
              >
                <ShieldAlert className="h-4 w-4" />
                {t('council.btnPressure')}
              </button>
              <button
                disabled={council.negotiationAttemptsLeft <= 0}
                onClick={() => negotiate('COMPROMISE')}
                className="brass-btn flex items-center justify-center gap-1.5 rounded px-3 py-2 text-xs"
              >
                <Handshake className="h-4 w-4" />
                {t('council.btnCompromise')}
              </button>
            </div>
          </div>

          {/* Meeting Minutes Log */}
          <div className="rounded border border-[#8c6d3f]/40 bg-[#faf3e3] p-3">
            <div className="mb-1.5 font-bold text-[#102136]">{t('council.minutesTitle')}</div>
            <div className="max-h-28 space-y-1 overflow-y-auto text-[11px] text-[#3d3428]">
              {council.negotiationLog.map((line, i) => (
                <div key={i} className="border-l-2 border-[#8c6d3f] pl-2">
                  {line}
                </div>
              ))}
            </div>
          </div>

          {/* Next Operation Proposal */}
          <div className="rounded border border-[#8c6d3f]/50 bg-[#fffaf0] p-4">
            <div className="mb-2 flex items-center gap-1.5 font-bold text-[#102136]">
              <Target className="h-4 w-4 text-[#b82936]" />
              {t('council.nextOpTitle')}
            </div>
            <select
              value={effectiveTarget}
              onChange={(e) => setSelectedTarget(e.target.value)}
              className="w-full rounded border border-[#8c6d3f] bg-white px-3 py-2 text-xs font-bold text-[#102136]"
            >
              {enemyBases.map((b) => (
                <option key={b.id} value={b.id}>
                  {t('council.targetOption', {
                    base: getBaseName(b),
                    region: getBaseRegion(b),
                    vp: b.strategicValue,
                  })}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Footer Confirm */}
        <div className="flex justify-end border-t border-[#8c6d3f]/40 bg-[#e8dcc0] px-5 py-3">
          <button
            onClick={() => confirmCouncil(effectiveTarget || null)}
            className="brass-btn flex items-center gap-2 rounded px-6 py-2.5 text-sm shadow"
          >
            <Check className="h-4 w-4" />
            {t('council.confirmBtn')}
          </button>
        </div>
      </div>
    </div>
  );
};
