import React from 'react';
import {
  Anchor,
  FlaskConical,
  Landmark,
  MapPin,
  Package,
  Radio,
  Ship,
  Swords,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { getBaseName, getFleetName, getMissionLabel } from '../../i18n/helpers';
import { useGameStore } from '../../store/gameStore';
import { GameState } from '../../types/game';

export const LeftSidebar: React.FC = () => {
  const { t } = useTranslation();
  const activePanel = useGameStore((s) => s.activePanel);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const playerFaction = useGameStore((s) => s.playerFaction);
  const fleets = useGameStore((s) => s.fleets);
  const bases = useGameStore((s) => s.bases);
  const selectedBaseId = useGameStore((s) => s.selectedBaseId);
  const selectedFleetId = useGameStore((s) => s.selectedFleetId);
  const selectedDivisionId = useGameStore((s) => s.selectedDivisionId);
  const selectFleet = useGameStore((s) => s.selectFleet);
  const openEmergencyCouncil = useGameStore((s) => s.openEmergencyCouncil);
  const telegrams = useGameStore((s) => s.telegrams);

  const playerFleets = Object.values(fleets).filter((f) => f.faction === playerFaction);
  const unreadCount = telegrams.filter((t) => !t.read).length;

  const navItems: Array<{
    id: GameState['activePanel'];
    label: string;
    icon: React.FC<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'ARMY', label: t('hud.nav.ARMY'), icon: Swords },
    { id: 'BASE', label: t('hud.nav.BASE'), icon: MapPin },
    { id: 'FLEET', label: t('hud.nav.FLEET'), icon: Anchor },
    { id: 'LOGISTICS', label: t('hud.nav.LOGISTICS'), icon: Package },
    { id: 'TECH', label: t('hud.nav.TECH'), icon: FlaskConical },
    { id: 'INTEL', label: t('hud.nav.INTEL'), icon: Radio, badge: unreadCount },
  ];

  return (
    <aside className="z-20 flex w-56 shrink-0 flex-col border-r-2 border-[#8c6d3f] bg-[#102136]/95 text-[#f3e6c8] shadow-xl">
      {/* Command Navigation */}
      <div className="border-b border-[#c5a059]/30 p-2.5">
        <div className="mb-2 px-1 text-[10px] font-bold tracking-[0.2em] text-[#c5a059] uppercase">
          {t('hud.navalHighCommand')}
        </div>
        <div className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activePanel === item.id;
            const isListPanel =
              item.id === 'FLEET' || item.id === 'ARMY' || item.id === 'BASE';
            const hasSelectedItem =
              item.id === 'FLEET'
                ? Boolean(selectedFleetId)
                : item.id === 'ARMY'
                ? Boolean(selectedDivisionId)
                : item.id === 'BASE'
                ? Boolean(selectedBaseId)
                : false;
            const isListOpen = isListPanel && active && !hasSelectedItem;
            return (
              <button
                key={item.id}
                onClick={() => {
                  if (isListPanel) {
                    setActivePanel(isListOpen ? 'NONE' : item.id);
                  } else {
                    setActivePanel(active ? 'NONE' : item.id);
                  }
                }}
                className={`flex w-full items-center justify-between rounded px-3 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#c5a059] text-[#102136]'
                    : 'text-[#dce6f0] hover:bg-white/10'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Icon className="h-4 w-4" />
                  {item.label}
                </span>
                {item.badge ? (
                  <span className="rounded-full bg-[#b82936] px-1.5 py-0.5 font-mono text-[10px] text-white">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <button
          onClick={openEmergencyCouncil}
          className="brass-btn mt-2.5 flex w-full items-center justify-center gap-1.5 rounded py-2 text-xs"
        >
          <Landmark className="h-4 w-4" />
          {t(`hud.councilBtn.${playerFaction}`)}
        </button>
      </div>

      {/* Quick Fleet Roster */}
      <div className="flex flex-1 flex-col overflow-hidden p-2.5">
        <div className="mb-2 flex items-center justify-between px-1">
          <span className="text-[10px] font-bold tracking-[0.18em] text-[#c5a059] uppercase">
            {t('hud.activeFleets', { count: playerFleets.length })}
          </span>
        </div>
        <div className="flex-1 space-y-1.5 overflow-y-auto pr-1">
          {playerFleets.map((fl) => {
            const isSel = fl.id === selectedFleetId && activePanel === 'FLEET';
            const dockedBase = fl.baseId ? bases[fl.baseId] : null;
            const targetBase = fl.targetBaseId ? bases[fl.targetBaseId] : null;
            const locName = fl.baseId
              ? dockedBase
                ? getBaseName(dockedBase)
                : t('hud.inPort')
              : fl.targetBaseId
              ? t('hud.sailingTo', {
                  base: targetBase ? getBaseName(targetBase) : t('hud.seaFallback'),
                })
              : fl.targetX != null && fl.targetY != null
              ? t('hud.sailingToSea', {
                  x: Math.round(fl.targetX),
                  y: Math.round(fl.targetY),
                })
              : fl.mission === 'PATROL'
              ? t('hud.patrollingSea')
              : t('hud.openSea');

            return (
              <button
                key={fl.id}
                onClick={() => selectFleet(fl.id)}
                className={`w-full rounded border px-2.5 py-2 text-left transition-all ${
                  isSel
                    ? 'border-[#f5d57a] bg-[#1e3c5e]'
                    : 'border-[#c5a059]/25 bg-[#0c1929]/80 hover:border-[#c5a059]/60'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 truncate text-xs font-bold text-[#f7ecd5]">
                    <Ship className="h-3.5 w-3.5 shrink-0 text-[#c5a059]" />
                    <span className="truncate">{getFleetName(fl)}</span>
                  </span>
                  <span className="font-mono text-[10px] text-[#9eb5cc]">
                    {t('hud.shipCount', { count: fl.shipIds.length })}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[10px] text-[#a5bbd0]">
                  <span className="truncate">{locName}</span>
                  <span
                    className={`rounded px-1 font-mono ${
                      fl.mission === 'IDLE'
                        ? 'bg-white/10 text-[#b8c7d9]'
                        : fl.mission === 'SUPPLY'
                        ? 'bg-[#b58900]/40 text-[#ffe07d]'
                        : 'bg-[#b82936]/50 text-[#ffb3ba]'
                    }`}
                  >
                    {getMissionLabel(fl.mission)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
};
