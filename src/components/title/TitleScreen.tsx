import React, { useState } from 'react';
import { Anchor, Compass, Flame, Play, RotateCcw, Shield } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SCENARIOS } from '../../data/scenarios';
import {
  getScenarioDescription,
  getScenarioDifficulty,
  getScenarioSubtitle,
  getScenarioTitle,
} from '../../i18n/helpers';
import { useGameStore } from '../../store/gameStore';
import { DiplomacyMode, Faction } from '../../types/game';
import { LanguageSwitcher } from '../common/LanguageSwitcher';

export const TitleScreen: React.FC = () => {
  const { t } = useTranslation();
  const [selectedScenario, setSelectedScenario] = useState(SCENARIOS[0].id);
  const [selectedFaction, setSelectedFaction] = useState<Faction>('IJN');
  const [diplomacyMode, setDiplomacyMode] = useState<DiplomacyMode>('HISTORICAL');
  const startScenario = useGameStore((s) => s.startScenario);
  const loadGame = useGameStore((s) => s.loadGame);
  const hasSavedGame = useGameStore((s) => s.hasSavedGame);

  const canContinue = hasSavedGame();

  return (
    <div className="relative h-full w-full overflow-y-auto bg-[#0b1929] text-[#f3e6c8]">
      {/* Vintage Nautical Grid Background */}
      <div
        className="pointer-events-none fixed inset-0 opacity-20"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(197,160,89,0.28) 1px, transparent 1px), linear-gradient(to bottom, rgba(197,160,89,0.28) 1px, transparent 1px)',
          backgroundSize: '64px 64px',
        }}
      />
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_50%_20%,rgba(41,92,140,0.35),rgba(7,15,25,0.92))]" />

      <div className="relative z-10 mx-auto flex min-h-full max-w-6xl flex-col justify-center px-6 py-6">
        {/* Language Switcher Top-Right */}
        <div className="mb-3 flex justify-end">
          <LanguageSwitcher />
        </div>

        {/* Header Crest */}
        <div className="mb-6 text-center">
          <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-[#c5a059]/60 bg-[#102136]/80 px-4 py-1 text-xs tracking-[0.25em] text-[#d9bc7a] uppercase">
            <Compass className="h-4 w-4" />
            {t('title.eyebrow')}
          </div>
          <h1
            className="text-4xl font-black tracking-[0.12em] text-[#f6ebd4] drop-shadow-[0_4px_12px_rgba(0,0,0,0.8)] md:text-5xl"
            style={{ fontFamily: 'var(--font-serif)' }}
          >
            {t('title.mainTitleZh')} <span className="text-[#c5a059]">{t('title.mainTitleEn')}</span>
          </h1>
          <p className="mt-2 text-xs tracking-widest text-[#b8c7d9] md:text-sm">
            {t('title.subtitle')}
          </p>
        </div>

        {/* Main Selection Dossier */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Scenario Selection */}
          <div className="dossier-panel rounded-lg p-5 lg:col-span-7">
            <div className="mb-4 flex items-center justify-between border-b-2 border-[#8c6d3f]/40 pb-2">
              <h2
                className="flex items-center gap-2 text-lg font-bold text-[#102136]"
                style={{ fontFamily: 'var(--font-serif)' }}
              >
                <Anchor className="h-5 w-5 text-[#8c6d3f]" />
                {t('title.selectScenario')}
              </h2>
              <span className="font-mono text-xs font-semibold text-[#6b532e]">
                {t('title.scenarioCount', { count: SCENARIOS.length })}
              </span>
            </div>

            <div className="space-y-3">
              {SCENARIOS.map((sc) => {
                const active = selectedScenario === sc.id;
                return (
                  <button
                    key={sc.id}
                    onClick={() => setSelectedScenario(sc.id)}
                    className={`w-full rounded border-2 p-4 text-left transition-all ${
                      active
                        ? 'border-[#102136] bg-[#fffaf0] shadow-md'
                        : 'border-[#8c6d3f]/40 bg-[#f2e8d2]/70 hover:border-[#8c6d3f]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="text-base font-bold text-[#102136]"
                          style={{ fontFamily: 'var(--font-serif)' }}
                        >
                          {getScenarioTitle(sc)}
                        </span>
                        <span className="text-xs font-medium text-[#5a4a35]">
                          — {getScenarioSubtitle(sc)}
                        </span>
                      </div>
                      <span
                        className={`rounded px-2 py-0.5 text-xs font-bold ${
                          sc.isAltHistory
                            ? 'bg-[#7f1c29] text-[#fdf5e6]'
                            : 'bg-[#102136] text-[#e6cf9b]'
                        }`}
                      >
                        {getScenarioDifficulty(sc)}
                      </span>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-[#3d3428]">
                      {getScenarioDescription(sc)}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Faction Selection & Launch */}
          <div className="dossier-panel flex flex-col justify-between rounded-lg p-5 lg:col-span-5">
            <div>
              <div className="mb-4 flex items-center justify-between border-b-2 border-[#8c6d3f]/40 pb-2">
                <h2
                  className="flex items-center gap-2 text-lg font-bold text-[#102136]"
                  style={{ fontFamily: 'var(--font-serif)' }}
                >
                  <Shield className="h-5 w-5 text-[#8c6d3f]" />
                  {t('title.selectFaction')}
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(
                  [
                    {
                      id: 'IJN' as Faction,
                      tagBg: 'bg-[#b82936]',
                      activeBorder: 'border-[#9e1f2d] bg-[#fff6f4]',
                    },
                    {
                      id: 'KMS' as Faction,
                      tagBg: 'bg-[#464f59]',
                      activeBorder: 'border-[#333c45] bg-[#f4f6f8]',
                    },
                    {
                      id: 'RM' as Faction,
                      tagBg: 'bg-[#55701c]',
                      activeBorder: 'border-[#4a6318] bg-[#f5f9ee]',
                    },
                    {
                      id: 'USN' as Faction,
                      tagBg: 'bg-[#1f6aa5]',
                      activeBorder: 'border-[#184e77] bg-[#f2f8fc]',
                    },
                    {
                      id: 'RN' as Faction,
                      tagBg: 'bg-[#257047]',
                      activeBorder: 'border-[#1e5c3a] bg-[#f1faf4]',
                    },
                    {
                      id: 'USSR' as Faction,
                      tagBg: 'bg-[#a94c08]',
                      activeBorder: 'border-[#a94c08] bg-[#fff7e8]',
                    },
                    {
                      id: 'ROC' as Faction,
                      tagBg: 'bg-[#0e7490]',
                      activeBorder: 'border-[#0e7490] bg-[#eefafd]',
                    },
                    {
                      id: 'FRA' as Faction,
                      tagBg: 'bg-[#3730a3]',
                      activeBorder: 'border-[#3730a3] bg-[#eef2ff]',
                    },
                  ] as const
                ).map((fac) => (
                  <button
                    key={fac.id}
                    onClick={() => setSelectedFaction(fac.id)}
                    className={`w-full rounded border-2 p-3 text-left transition-all ${
                      selectedFaction === fac.id
                        ? `${fac.activeBorder} shadow-md`
                        : 'border-[#8c6d3f]/40 bg-[#f2e8d2]/70 hover:border-[#8c6d3f]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="text-sm font-bold text-[#102136]"
                        style={{ fontFamily: 'var(--font-serif)' }}
                      >
                        {t(`title.factionCards.${fac.id}.title`)}
                      </span>
                      <span
                        className={`shrink-0 rounded px-2 py-0.5 font-mono text-[10px] font-bold text-white ${fac.tagBg}`}
                      >
                        {t(`title.factionCards.${fac.id}.tag`)}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-[#42352c]">
                      {fac.id === 'USSR' && selectedScenario === 'iron_ocean_1943'
                        ? t('title.factionCards.USSR.altDesc')
                        : t(`title.factionCards.${fac.id}.desc`)}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 rounded border border-[#8c6d3f]/40 bg-[#f6ecd7] p-3">
              <div className="mb-2 text-xs font-bold text-[#102136]">
                {t('title.diplomacyModeTitle')}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(['HISTORICAL', 'AHISTORICAL'] as const).map((mode) => {
                  const active = diplomacyMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setDiplomacyMode(mode)}
                      className={`rounded border-2 px-2.5 py-2 text-left transition-all ${
                        active
                          ? 'border-[#102136] bg-[#fffaf0] shadow-sm'
                          : 'border-[#8c6d3f]/40 bg-[#f2e8d2]/70 hover:border-[#8c6d3f]'
                      }`}
                    >
                      <div className="text-xs font-bold text-[#102136]">
                        {mode === 'HISTORICAL'
                          ? t('title.modeHistorical')
                          : t('title.modeAhistorical')}
                      </div>
                      <p className="mt-0.5 text-[10px] leading-snug text-[#4a3e2e]">
                        {mode === 'HISTORICAL'
                          ? t('title.modeHistoricalDesc')
                          : t('title.modeAhistoricalDesc')}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-4 space-y-2.5 border-t border-[#8c6d3f]/40 pt-4">
              <button
                onClick={() => startScenario(selectedScenario, selectedFaction, diplomacyMode)}
                className="brass-btn flex w-full items-center justify-center gap-2 rounded py-3 text-base shadow-md"
              >
                <Play className="h-5 w-5 fill-current" />
                {t('title.startGame')}
              </button>

              {canContinue && (
                <button
                  onClick={() => loadGame()}
                  className="navy-btn flex w-full items-center justify-center gap-2 rounded py-2.5 text-sm"
                >
                  <RotateCcw className="h-4 w-4" />
                  {t('title.loadGame')}
                </button>
              )}

              <div className="flex items-center justify-center gap-1.5 pt-1 text-[11px] text-[#5e4d36]">
                <Flame className="h-3.5 w-3.5 text-[#9e1f2d]" />
                <span>{t('title.footerFeatures')}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
