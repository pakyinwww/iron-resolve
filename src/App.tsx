import React, { useEffect } from 'react';
import { Trophy } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BattleModal } from './components/battle/BattleModal';
import { LeftSidebar } from './components/hud/LeftSidebar';
import { TopCommandBar } from './components/hud/TopCommandBar';
import { PacificMapCanvas } from './components/map/PacificMapCanvas';
import { DossierDrawer } from './components/panels/DossierDrawer';
import { TitleScreen } from './components/title/TitleScreen';
import { useGameStore } from './store/gameStore';

export const App: React.FC = () => {
  const { t } = useTranslation();
  const screen = useGameStore((s) => s.screen);
  const speed = useGameStore((s) => s.speed);
  const tickDay = useGameStore((s) => s.tickDay);
  const winner = useGameStore((s) => s.winner);
  const returnToTitle = useGameStore((s) => s.returnToTitle);

  // Daily real-time simulation loop
  useEffect(() => {
    if (screen !== 'PLAYING' || speed === 0) return;
    const intervalMs = speed === 1 ? 1200 : speed === 2 ? 550 : 240;
    const timer = window.setInterval(() => {
      tickDay();
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [screen, speed, tickDay]);

  if (screen === 'TITLE') {
    return <TitleScreen />;
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#0d1b2a]">
      <TopCommandBar />
      <div className="relative flex flex-1 overflow-hidden">
        <LeftSidebar />
        <main className="relative flex-1 overflow-hidden">
          <PacificMapCanvas />
        </main>
        <DossierDrawer />
      </div>

      {/* Overlays */}
      <BattleModal />

      {/* Victory Modal */}
      {winner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="dossier-panel max-w-md rounded-lg p-6 text-center">
            <Trophy className="mx-auto mb-3 h-12 w-12 text-[#c5a059]" />
            <h2
              className="text-2xl font-black text-[#102136]"
              style={{ fontFamily: 'var(--font-serif)' }}
            >
              {winner === 'AXIS' ? t('app.victoryAxis') : t('app.victoryAllies')}
            </h2>
            <p className="mt-2 text-xs text-[#453a2c]">{t('app.victoryDesc')}</p>
            <button
              onClick={returnToTitle}
              className="brass-btn mt-5 rounded px-6 py-2.5 text-sm"
            >
              {t('app.returnToTitle')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
