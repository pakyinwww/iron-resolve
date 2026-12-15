import React, { useState } from 'react';
import {
  Calendar,
  Coins,
  Cpu,
  Droplets,
  FastForward,
  Flag,
  Hammer,
  LogOut,
  Pause,
  Play,
  Save,
  Target,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatGameDate } from '../../data/scenarios';
import { getOperationTitle } from '../../i18n/helpers';
import { useGameStore } from '../../store/gameStore';
import { GameSpeed } from '../../types/game';
import { LanguageSwitcher } from '../common/LanguageSwitcher';

export const TopCommandBar: React.FC = () => {
  const { t, i18n } = useTranslation();
  const startDate = useGameStore((s) => s.startDate);
  const dayCount = useGameStore((s) => s.dayCount);
  const speed = useGameStore((s) => s.speed);
  const setSpeed = useGameStore((s) => s.setSpeed);
  const playerFaction = useGameStore((s) => s.playerFaction);
  const factions = useGameStore((s) => s.factions);
  const bases = useGameStore((s) => s.bases);
  const saveGame = useGameStore((s) => s.saveGame);
  const returnToTitle = useGameStore((s) => s.returnToTitle);

  const [saveToast, setSaveToast] = useState(false);

  const pf = factions[playerFaction];
  const dateStr = formatGameDate(startDate, dayCount, i18n.language);
  const numLocale = i18n.language === 'en' ? 'en-US' : 'zh-Hant';
  const axisVP = factions.IJN.victoryPoints + factions.KMS.victoryPoints;
  const alliesVP = factions.USN.victoryPoints + factions.RN.victoryPoints + factions.USSR.victoryPoints;
  const totalVP = Math.max(1, axisVP + alliesVP);
  const axisPct = Math.round((axisVP / totalVP) * 100);

  const handleSave = () => {
    if (saveGame()) {
      setSaveToast(true);
      setTimeout(() => setSaveToast(false), 1800);
    }
  };

  return (
    <header className="dossier-header z-30 flex h-14 shrink-0 items-center justify-between gap-2 overflow-x-auto px-3 shadow-md">
      {/* Left: Date & Speed Controls */}
      <div className="flex shrink-0 items-center gap-2">
        <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded border border-[#c5a059]/60 bg-[#0b1726] px-2.5 py-1">
          <Calendar className="h-3.5 w-3.5 shrink-0 text-[#d4b26a]" />
          <span className="font-mono text-xs font-bold tracking-wide text-[#f6ebd4]">
            {dateStr}
          </span>
          <span className="font-mono text-[11px] text-[#9eb5cc]">
            ({t('hud.dayLabel', { day: dayCount })})
          </span>
        </div>

        <div className="flex shrink-0 items-center whitespace-nowrap rounded border border-[#c5a059]/50 bg-[#0b1726] p-0.5">
          {(
            [
              { v: 0 as GameSpeed, label: t('hud.pause'), icon: Pause },
              { v: 1 as GameSpeed, label: '1x', icon: Play },
              { v: 2 as GameSpeed, label: '2x', icon: FastForward },
              { v: 4 as GameSpeed, label: '4x', icon: FastForward },
            ] as const
          ).map(({ v, label, icon: Icon }) => (
            <button
              key={v}
              onClick={() => setSpeed(v)}
              className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded px-2 py-1 text-xs font-bold transition-colors ${
                speed === v
                  ? 'bg-[#c5a059] text-[#102136]'
                  : 'text-[#c9d6e3] hover:bg-white/10'
              }`}
            >
              <Icon className="h-3 w-3 shrink-0" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Center: National Resources */}
      <div className="flex shrink-0 items-center gap-3 whitespace-nowrap font-mono text-xs">
        <div className="flex shrink-0 items-center gap-1" title={t('hud.resources.fundsTitle')}>
          <Coins className="h-3.5 w-3.5 shrink-0 text-[#f0c75e]" />
          <span className="text-[#a8bdd1]">{t('hud.resources.fundsShort')}</span>
          <span className="font-bold text-white">{pf.resources.funds.toLocaleString(numLocale)}</span>
        </div>
        <div className="flex shrink-0 items-center gap-1" title={t('hud.resources.steelTitle')}>
          <Hammer className="h-3.5 w-3.5 shrink-0 text-[#9fb6c9]" />
          <span className="text-[#a8bdd1]">{t('hud.resources.steelShort')}</span>
          <span className="font-bold text-white">{pf.resources.steel.toLocaleString(numLocale)}</span>
        </div>
        <div className="flex shrink-0 items-center gap-1" title={t('hud.resources.oilTitle')}>
          <Droplets className="h-3.5 w-3.5 shrink-0 text-[#e89c4a]" />
          <span className="text-[#a8bdd1]">{t('hud.resources.oilShort')}</span>
          <span className="font-bold text-white">{pf.resources.oil.toLocaleString(numLocale)}</span>
        </div>
        <div className="flex shrink-0 items-center gap-1" title={t('hud.resources.aluminumTitle')}>
          <Cpu className="h-3.5 w-3.5 shrink-0 text-[#7cc4e8]" />
          <span className="text-[#a8bdd1]">{t('hud.resources.aluminumShort')}</span>
          <span className="font-bold text-white">
            {pf.resources.aluminum.toLocaleString(numLocale)}
          </span>
        </div>
        <div className="hidden h-4 w-px bg-[#c5a059]/40 xl:block" />
        <div className="hidden shrink-0 items-center gap-1 xl:flex" title={t('hud.resources.politicsTitle')}>
          <Flag className="h-3.5 w-3.5 shrink-0 text-[#d4b26a]" />
          <span className="text-[#a8bdd1]">{t('hud.resources.politicsShort')}</span>
          <span className="font-bold text-[#f5d57a]">{pf.politicalCapital}</span>
          <span className="text-[#8ba3ba]">({pf.navyBudgetShare}%)</span>
        </div>
      </div>

      {/* Right: Operation Badge, VP Bar, Language, Save/Exit */}
      <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">
        {pf.currentOperation && pf.currentOperation.status === 'ACTIVE' && (
          <div className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded border border-[#d4b26a]/50 bg-[#1a2f4a] px-2.5 py-1 text-xs lg:flex">
            <Target className="h-3.5 w-3.5 shrink-0 text-[#f5c542]" />
            <span className="font-semibold text-[#f7e8c4]">
              {getOperationTitle(pf.currentOperation, bases)}
            </span>
            <span className="font-mono text-[10px] text-[#9eb5cc]">
              ({t('hud.daysShort', { days: Math.max(0, pf.currentOperation.deadlineDay - dayCount) })})
            </span>
          </div>
        )}

        {/* VP Bar (Axis vs Allies) */}
        <div className="hidden w-28 shrink-0 flex-col gap-0.5 2xl:flex" title={t('hud.vpTitle')}>
          <div className="flex justify-between font-mono text-[10px]">
            <span className="text-[#f07b85]">
              {t('hud.axis')} {axisVP}
            </span>
            <span className="text-[#7bc0f0]">
              {t('hud.allies')} {alliesVP}
            </span>
          </div>
          <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#1f6aa5]">
            <div className="h-full bg-[#b82936]" style={{ width: `${axisPct}%` }} />
          </div>
        </div>

        <LanguageSwitcher compact />

        <button
          onClick={handleSave}
          className="navy-btn flex shrink-0 items-center gap-1 whitespace-nowrap rounded px-2.5 py-1 text-xs"
        >
          <Save className="h-3.5 w-3.5 shrink-0" />
          {saveToast ? t('hud.saved') : t('hud.save')}
        </button>

        <button
          onClick={returnToTitle}
          className="shrink-0 rounded border border-white/20 p-1.5 text-[#b8c7d9] hover:bg-white/10 hover:text-white"
          title={t('hud.returnToTitle')}
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
};
