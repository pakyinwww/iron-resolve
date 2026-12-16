import React from 'react';
import {
  Anchor,
  Eye,
  FlaskConical,
  Handshake,
  MapPin,
  Radio,
  Shield,
  Swords,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useGameStore } from '../../store/gameStore';
import { GameState } from '../../types/game';

export const LeftSidebar: React.FC = () => {
  const { t } = useTranslation();
  const activePanel = useGameStore((s) => s.activePanel);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const selectedBaseId = useGameStore((s) => s.selectedBaseId);
  const selectedFleetId = useGameStore((s) => s.selectedFleetId);
  const selectedDivisionId = useGameStore((s) => s.selectedDivisionId);
  const telegrams = useGameStore((s) => s.telegrams);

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
    { id: 'TECH', label: t('hud.nav.TECH'), icon: FlaskConical },
    { id: 'DIPLOMACY', label: t('hud.nav.DIPLOMACY'), icon: Handshake },
    { id: 'INTELLIGENCE', label: t('hud.nav.INTELLIGENCE'), icon: Eye },
    { id: 'TELEGRAM', label: t('hud.nav.TELEGRAM'), icon: Radio, badge: unreadCount },
    { id: 'ADMIRAL', label: t('hud.nav.ADMIRAL'), icon: Shield },
  ];

  return (
    <aside className="z-20 flex w-56 shrink-0 flex-col border-r-2 border-[#8c6d3f] bg-[#102136]/95 text-[#f3e6c8] shadow-xl">
      {/* Command Navigation */}
      <div className="p-2.5">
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
      </div>
    </aside>
  );
};
