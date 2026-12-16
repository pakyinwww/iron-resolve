import React, { useState } from 'react';
import { Globe, Handshake, Shield, Swords } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { getBaseName, getFactionName } from '../../i18n/helpers';
import { useGameStore } from '../../store/gameStore';
import {
  ALL_FACTIONS,
  FACTION_META,
  Faction,
  getAlliance,
  isNeutral,
} from '../../types/game';

export const DiplomacyPanel: React.FC = () => {
  const { t } = useTranslation();
  const playerFaction = useGameStore((s) => s.playerFaction);
  const scenarioId = useGameStore((s) => s.scenarioId);
  const diplomacyMode = useGameStore((s) => s.diplomacyMode ?? 'HISTORICAL');
  const warPairs = useGameStore((s) => s.warPairs);
  const bases = useGameStore((s) => s.bases);
  const ships = useGameStore((s) => s.ships);
  const divisions = useGameStore((s) => s.divisions);
  const selectBase = useGameStore((s) => s.selectBase);
  const declareWar = useGameStore((s) => s.declareWar);
  const [confirmTarget, setConfirmTarget] = useState<Faction | null>(null);

  const playerAlliance = getAlliance(playerFaction);
  const neutralityPactActive = isNeutral('IJN', 'USSR', scenarioId, warPairs);

  const getFactionStats = (faction: Faction) => {
    const ownedBases = Object.values(bases).filter((b) => b.faction === faction);
    const vp = ownedBases.reduce((sum, b) => sum + b.strategicValue, 0);
    const activeShips = Object.values(ships).filter(
      (s) => s.faction === faction && s.status !== 'SUNK' && s.status !== 'BUILDING'
    ).length;
    const activeDivs = Object.values(divisions).filter((d) => d.faction === faction).length;
    const hqBase = bases[FACTION_META[faction].hqBaseId];
    const hqIntact = Boolean(hqBase && hqBase.faction === faction);
    return { baseCount: ownedBases.length, vp, activeShips, activeDivs, hqBase, hqIntact };
  };

  const axisVp = Object.values(bases)
    .filter((b) => getAlliance(b.faction) === 'AXIS')
    .reduce((sum, b) => sum + b.strategicValue, 0);
  const alliesVp = Object.values(bases)
    .filter((b) => getAlliance(b.faction) === 'ALLIES')
    .reduce((sum, b) => sum + b.strategicValue, 0);
  const totalVp = Math.max(1, axisVp + alliesVp);
  const axisPct = Math.round((axisVp / totalVp) * 100);

  const myStats = getFactionStats(playerFaction);
  const myMeta = FACTION_META[playerFaction];

  const otherFactions = ALL_FACTIONS.filter((f) => f !== playerFaction).sort((a, b) => {
    const rank = (f: Faction) => {
      if (getAlliance(f) === playerAlliance) return 0;
      if (isNeutral(playerFaction, f, scenarioId, warPairs)) return 1;
      return 2;
    };
    return rank(a) - rank(b);
  });

  return (
    <div className="space-y-4">
      {/* Player Government & Global Balance */}
      <div className="rounded border border-[#8c6d3f]/50 bg-[#fffaf0] p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="flex items-center gap-1.5 font-bold text-[#102136]">
            <Globe className="h-4 w-4 text-[#8c6d3f]" />
            {t('panels.diplomacy.yourGovernment')}
          </span>
          <div className="flex items-center gap-1.5">
            <span className="rounded border border-[#8c6d3f]/50 bg-[#f3e6c8] px-1.5 py-0.5 text-[10px] font-bold text-[#4a3e2e]">
              {diplomacyMode === 'HISTORICAL'
                ? t('panels.diplomacy.modeHistorical')
                : t('panels.diplomacy.modeAhistorical')}
            </span>
            <span
              className="rounded px-2 py-0.5 text-[10px] font-bold text-white"
              style={{ backgroundColor: myMeta.badgeBg }}
            >
              {playerAlliance === 'AXIS'
                ? t('panels.diplomacy.allianceAxis')
                : t('panels.diplomacy.allianceAllies')}
            </span>
          </div>
        </div>

        <div className="text-sm font-bold text-[#102136]">{getFactionName(playerFaction)}</div>
        <div className="mt-1 font-mono text-[11px] text-[#5e4d36]">
          {t('panels.diplomacy.statsLine', {
            bases: myStats.baseCount,
            vp: myStats.vp,
            ships: myStats.activeShips,
            divs: myStats.activeDivs,
          })}
        </div>

        <div className="mt-3">
          <div className="mb-1 flex items-center justify-between text-[10px] font-semibold text-[#5e4d36]">
            <span>
              {t('panels.diplomacy.globalBalance', { axis: axisVp, allies: alliesVp })}
            </span>
          </div>
          <div className="flex h-2 w-full overflow-hidden rounded bg-[#ddd0b6]">
            <div
              className="h-full bg-[#b82936] transition-all"
              style={{ width: `${axisPct}%` }}
            />
            <div
              className="h-full bg-[#1f6aa5] transition-all"
              style={{ width: `${100 - axisPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Diplomatic Relations */}
      <div>
        <div className="mb-2 flex items-center gap-1.5 font-bold text-[#102136]">
          <Handshake className="h-4 w-4 text-[#8c6d3f]" />
          {t('panels.diplomacy.relationsTitle')}
        </div>

        <div className="space-y-2">
          {otherFactions.map((faction) => {
            const meta = FACTION_META[faction];
            const stats = getFactionStats(faction);
            const allied = getAlliance(faction) === playerAlliance;
            const neutral = isNeutral(playerFaction, faction, scenarioId, warPairs);
            const isSovietJapanesePair =
              (playerFaction === 'IJN' && faction === 'USSR') ||
              (playerFaction === 'USSR' && faction === 'IJN');

            const statusBadge = allied
              ? {
                  label: t('panels.diplomacy.statusAlly'),
                  cls: 'bg-[#2e6f40] text-white',
                  note: t('panels.diplomacy.noteAlly'),
                  Icon: Shield,
                }
              : neutral
              ? {
                  label: t('panels.diplomacy.statusNeutral'),
                  cls: 'bg-[#b58900] text-white',
                  note: isSovietJapanesePair
                    ? t('panels.diplomacy.noteNeutral')
                    : t('panels.diplomacy.noteNeutralGeneral'),
                  Icon: Handshake,
                }
              : {
                  label: t('panels.diplomacy.statusWar'),
                  cls: 'bg-[#b82936] text-white',
                  note: t('panels.diplomacy.noteWar'),
                  Icon: Swords,
                };

            const StatusIcon = statusBadge.Icon;

            return (
              <div
                key={faction}
                className="rounded border border-[#8c6d3f]/40 bg-[#fffaf0] p-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: meta.color }}
                    />
                    <span className="truncate font-bold text-[#102136]">
                      {getFactionName(faction)}
                    </span>
                  </div>
                  <span
                    className={`flex shrink-0 items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold ${statusBadge.cls}`}
                  >
                    <StatusIcon className="h-3 w-3" />
                    {statusBadge.label}
                  </span>
                </div>

                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[10px] text-[#5e4d36]">
                  <span className="font-mono">
                    {t('panels.diplomacy.statsLine', {
                      bases: stats.baseCount,
                      vp: stats.vp,
                      ships: stats.activeShips,
                      divs: stats.activeDivs,
                    })}
                  </span>
                  {stats.hqBase && (
                    <button
                      onClick={() => selectBase(stats.hqBase!.id)}
                      className="underline decoration-dotted hover:text-[#102136]"
                    >
                      {t('panels.diplomacy.hqLabel', { base: getBaseName(stats.hqBase) })} ·{' '}
                      <span
                        className={
                          stats.hqIntact
                            ? 'font-semibold text-[#2e6f40]'
                            : 'font-semibold text-[#b82936]'
                        }
                      >
                        {stats.hqIntact
                          ? t('panels.diplomacy.hqIntact')
                          : t('panels.diplomacy.hqFallen')}
                      </span>
                    </button>
                  )}
                </div>

                <p className="mt-1.5 text-[10px] leading-relaxed text-[#4a3e2e]">
                  {statusBadge.note}
                </p>

                {neutral && (
                  <div className="mt-2 flex items-center justify-end gap-1.5">
                    {confirmTarget === faction ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            declareWar(faction);
                            setConfirmTarget(null);
                          }}
                          className="flex items-center gap-1 rounded bg-[#b82936] px-2.5 py-1 text-[10px] font-bold text-white hover:bg-[#991f2a]"
                        >
                          <Swords className="h-3 w-3" />
                          {t('panels.diplomacy.confirmWarBtn')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmTarget(null)}
                          className="rounded border border-[#8c6d3f]/50 bg-[#f3e6c8] px-2 py-1 text-[10px] font-semibold text-[#4a3e2e] hover:bg-[#e8d7b3]"
                        >
                          {t('panels.diplomacy.cancelBtn')}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmTarget(faction)}
                        className="flex items-center gap-1 rounded border border-[#b82936]/60 bg-[#fff2f2] px-2.5 py-1 text-[10px] font-bold text-[#b82936] hover:bg-[#b82936] hover:text-white"
                      >
                        <Swords className="h-3 w-3" />
                        {t('panels.diplomacy.declareWarBtn')}
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Active Treaties & Global Pacts */}
      <div>
        <div className="mb-2 flex items-center gap-1.5 font-bold text-[#102136]">
          <Shield className="h-4 w-4 text-[#8c6d3f]" />
          {t('panels.diplomacy.treatiesTitle')}
        </div>

        <div className="space-y-2">
          <div className="rounded border border-[#8c6d3f]/40 bg-[#faf3e3] p-2.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#102136]">
                {t('panels.diplomacy.pactAxisName')}
              </span>
              <span className="rounded bg-[#b82936]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#b82936]">
                {t('panels.diplomacy.activeTag')}
              </span>
            </div>
            <p className="mt-1 text-[10px] text-[#5e4d36]">
              {t('panels.diplomacy.pactAxisMembers')}
            </p>
          </div>

          <div className="rounded border border-[#8c6d3f]/40 bg-[#faf3e3] p-2.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#102136]">
                {t('panels.diplomacy.pactAlliesName')}
              </span>
              <span className="rounded bg-[#1f6aa5]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#1f6aa5]">
                {t('panels.diplomacy.activeTag')}
              </span>
            </div>
            <p className="mt-1 text-[10px] text-[#5e4d36]">
              {t('panels.diplomacy.pactAlliesMembers')}
            </p>
          </div>

          <div className="rounded border border-[#8c6d3f]/40 bg-[#faf3e3] p-2.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#102136]">
                {t('panels.diplomacy.pactNeutralityName')}
              </span>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                  neutralityPactActive
                    ? 'bg-[#b58900]/20 text-[#8a6500]'
                    : 'bg-[#b82936]/15 text-[#b82936]'
                }`}
              >
                {neutralityPactActive
                  ? t('panels.diplomacy.activeTag')
                  : t('panels.diplomacy.brokenTag')}
              </span>
            </div>
            <p className="mt-1 text-[10px] text-[#5e4d36]">
              {neutralityPactActive
                ? t('panels.diplomacy.pactNeutralityActive')
                : t('panels.diplomacy.pactNeutralityBroken')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
