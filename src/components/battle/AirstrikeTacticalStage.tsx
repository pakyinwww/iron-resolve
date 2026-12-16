import React, { useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  FastForward,
  Package,
  Pause,
  Plane,
  Play,
  Radio,
  Shield,
  Ship as ShipIcon,
  Sliders,
  Sparkles,
  Swords,
  Wind,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  AIR_H,
  AIR_W,
  AIR_WAVE_DURATION_SEC,
  AirstrikeTacticalState,
  AirstrikeTargetEntity,
  autoResolveAirstrikeTactical,
  createAirstrikeTacticalState,
  focusAllBombersOnKey,
  HARBOR_COAST_Y,
  setAllocationMode,
  setManualAllocation,
  setManualEscortCount,
  splitAllocationsEvenly,
  stepAirstrikeTactical,
} from '../../engine/airstrikeBattle';
import { useGameStore } from '../../store/gameStore';
import { AirstrikeTargetCategory, BattleState, FACTION_META } from '../../types/game';

interface Props {
  battle: BattleState;
}

export const AirstrikeTacticalStage: React.FC<Props> = ({ battle }) => {
  const { t } = useTranslation();
  const state = useGameStore();
  const commitAirstrikeBattle = state.commitAirstrikeBattle;

  const [sim, setSim] = useState<AirstrikeTacticalState>(() =>
    createAirstrikeTacticalState(state, battle)
  );
  const simRef = useRef<AirstrikeTacticalState>(sim);
  simRef.current = sim;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const initial = createAirstrikeTacticalState(useGameStore.getState(), battle);
    simRef.current = initial;
    setSim(initial);
  }, [battle.id]);

  // Keyboard shortcut: Space to Play/Pause
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && e.target === document.body) {
        e.preventDefault();
        setSim((prev) =>
          prev.outcome === 'ONGOING' ? { ...prev, paused: !prev.paused } : prev
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Main animation & simulation loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let uiSyncAccum = 0;
    let animFrame = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;
      animFrame += 1;

      let current = simRef.current;
      if (!current.paused && current.outcome === 'ONGOING') {
        current = stepAirstrikeTactical(current, dt);
        simRef.current = current;
        uiSyncAccum += dt;
        if (uiSyncAccum >= 0.08 || current.paused || current.outcome !== 'ONGOING') {
          uiSyncAccum = 0;
          setSim(current);
        }
      }

      drawAirstrikeStage(canvasRef.current, current, battle, animFrame);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [battle]);

  // Click directly on canvas to focus a target
  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * AIR_W;
    const y = ((e.clientY - rect.top) / rect.height) * AIR_H;

    const clicked = simRef.current.targets.find(
      (tgt) => !tgt.destroyed && Math.hypot(tgt.x - x, tgt.y - y) <= 46
    );
    if (clicked) {
      setSim((prev) => ({
        ...prev,
        focusedTargetId: clicked.id,
      }));
    }
  };

  const handleAutoResolve = () => {
    const resolved = autoResolveAirstrikeTactical(simRef.current);
    simRef.current = resolved;
    setSim(resolved);
  };

  const handleAbort = () => {
    const aborted: AirstrikeTacticalState = {
      ...simRef.current,
      outcome: 'ABORTED',
      paused: true,
    };
    simRef.current = aborted;
    setSim(aborted);
  };

  const assignedTotal = sim.allocationKeys.reduce(
    (sum, k) => sum + Math.max(0, Math.floor(sim.allocations[k] ?? 0)),
    0
  );
  const unassignedBombers = Math.max(0, sim.bombers - assignedTotal);
  const waveProgressPct = Math.min(
    100,
    Math.round((sim.waveElapsed / AIR_WAVE_DURATION_SEC) * 100)
  );

  const getCategoryIcon = (cat: AirstrikeTargetCategory) => {
    switch (cat) {
      case 'ARMY':
        return Swords;
      case 'SHIPS':
        return ShipIcon;
      case 'DEPOT':
        return Package;
      case 'AIRFIELD':
        return Plane;
      case 'BATTERY':
        return Shield;
    }
  };

  const getAllocCardMeta = (key: string) => {
    const matching = sim.targets.filter((tgt) => tgt.allocKey === key);
    const alive = matching.filter((tgt) => !tgt.destroyed && tgt.hp > 0);
    const totalHp = matching.reduce((s, tgt) => s + Math.max(0, Math.round(tgt.hp)), 0);
    const totalMaxHp = Math.max(1, matching.reduce((s, tgt) => s + tgt.maxHp, 0));
    const category = matching[0]?.category ?? 'SHIPS';
    const isFleetShip = sim.targetKind === 'FLEET';
    const title = isFleetShip
      ? `[${matching[0]?.shipClass ?? 'SHIP'}] ${matching[0]?.label ?? key}`
      : t(`battle.airstrikeTactical.targets.${key as AirstrikeTargetCategory}`);
    const subInfo =
      !isFleetShip && key === 'SHIPS'
        ? t('battle.airstrikeTactical.shipCount', { alive: alive.length, total: matching.length })
        : !isFleetShip && key === 'DEPOT'
        ? t('battle.airstrikeTactical.depotInfo', {
            fuel: Math.max(0, sim.baseFuelAvailable - sim.fuelBurned),
            ammo: Math.max(0, sim.baseAmmoAvailable - sim.ammoBurned),
          })
        : !isFleetShip && key === 'AIRFIELD'
        ? t('battle.airstrikeTactical.airfieldInfo', {
            f: sim.enemyFighters,
            b: sim.enemyParkedBombers,
          })
        : `${totalHp}/${totalMaxHp}`;

    return {
      matching,
      aliveCount: alive.length,
      destroyed: alive.length === 0,
      hpPct: Math.round((totalHp / totalMaxHp) * 100),
      category,
      title,
      subInfo,
      isFocused: matching.some((m) => m.id === sim.focusedTargetId),
    };
  };

  const sunkShipCount = sim.targets.filter((tgt) => tgt.shipId && tgt.destroyed).length;

  return (
    <div className="flex flex-col">
      {/* Interactive Tactical Airspace & Target Canvas */}
      <div className="relative w-full border-b-2 border-[#8c6d3f] bg-[#0b1c2e]">
        <canvas
          ref={canvasRef}
          onClick={handleCanvasClick}
          className="block h-[310px] w-full cursor-crosshair select-none"
        />

        {/* Top HUD Strip */}
        <div className="pointer-events-none absolute inset-x-0 top-2 flex flex-wrap items-center justify-between gap-2 px-3 font-mono text-[11px] text-[#f6ebd4]">
          <div className="flex items-center gap-2 rounded bg-[#102136]/85 px-2.5 py-1 shadow">
            <span className="font-bold text-[#f0c772]">
              {battle.attackerFaction} ✈ {sim.fighters}F / {sim.bombers}B
            </span>
            <span className="text-[#fca5a5]">
              {t('battle.airstrikeTactical.hudLost', { lost: sim.planesLost })}
            </span>
          </div>

          <div className="flex items-center gap-2 rounded bg-[#7f1c29]/90 px-2.5 py-1 font-bold shadow">
            <span>
              {t('battle.airstrikeTactical.waveLabel', { wave: sim.wave, max: sim.maxWaves })}
            </span>
            <span className="text-[10px] text-[#f6ebd4]/90">
              {sim.outcome !== 'ONGOING'
                ? t(`battle.airstrikeTactical.outcome.${sim.outcome}`)
                : sim.paused
                ? t('battle.amphib.pausedTag')
                : t('battle.amphib.liveTag', { speed: sim.speed })}
            </span>
          </div>

          <div className="flex items-center gap-2 rounded bg-[#102136]/85 px-2.5 py-1 shadow">
            <span className="font-bold text-[#9bd1ff]">
              {battle.defenderFaction} CAP {sim.enemyFighters}F
            </span>
            <span
              className={`flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                sim.defenderRadarLevel > 0
                  ? 'bg-[#b45309]/80 text-[#fef3c7]'
                  : 'bg-[#1e3a5f] text-[#bae6fd]'
              }`}
            >
              <Radio className="h-3 w-3" />
              {sim.defenderRadarLevel > 0
                ? t('battle.airstrikeTactical.radarWarnBadge', {
                    lv: sim.defenderRadarLevel,
                    sec: sim.capScrambleDelaySec.toFixed(1),
                  })
                : t('battle.airstrikeTactical.radarNoneBadge', {
                    sec: sim.capScrambleDelaySec.toFixed(1),
                  })}
            </span>
            {sim.enemyFighters > 0 && sim.waveLaunched === sim.wave && !sim.capScrambledThisWave && (
              <span className="text-[10px] text-[#86efac]">
                {t('battle.airstrikeTactical.capScrambling', {
                  sec: Math.max(0, sim.capScrambleDelaySec - sim.waveElapsed).toFixed(1),
                })}
              </span>
            )}
            <span className="text-[#f0c772]">
              {t('battle.airstrikeTactical.hudDamage', { dmg: Math.round(sim.totalDamageDealt) })}
            </span>
          </div>
        </div>

        {/* Click Hint */}
        {sim.outcome === 'ONGOING' && (
          <div className="pointer-events-none absolute bottom-2 left-3 rounded bg-[#102136]/75 px-2 py-0.5 text-[10px] text-[#d5c5a1]">
            {t('battle.airstrikeTactical.clickHint')}
          </div>
        )}

        {/* Outcome Overlay Banner */}
        {sim.outcome !== 'ONGOING' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0b1c2e]/70 backdrop-blur-[1px]">
            <div className="rounded-lg border-2 border-[#c5a059] bg-[#102136]/95 px-6 py-4 text-center shadow-xl">
              <div className="text-lg font-bold tracking-wider text-[#f0c772]">
                {t(`battle.airstrikeTactical.outcome.${sim.outcome}`)}
              </div>
              <div className="mt-1 font-mono text-xs text-[#d5c5a1]">
                {sim.targetKind === 'BASE'
                  ? t('battle.airstrikeTactical.summaryBase', {
                      dmg: Math.round(sim.totalDamageDealt),
                      garrison: Math.round(sim.garrisonDamageDealt),
                      fuel: Math.round(sim.fuelBurned),
                      ammo: Math.round(sim.ammoBurned),
                      sunk: sunkShipCount,
                      lost: sim.planesLost,
                    })
                  : t('battle.airstrikeTactical.summaryFleet', {
                      dmg: Math.round(sim.totalDamageDealt),
                      sunk: sunkShipCount,
                      enemyAirLost: sim.enemyFightersLost,
                      lost: sim.planesLost,
                    })}
              </div>
              <button
                onClick={() => commitAirstrikeBattle(sim)}
                className="crimson-btn mt-3 rounded px-5 py-1.5 text-xs font-bold shadow"
              >
                {t('battle.amphib.btnCommitResult')}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* WEGO Command & Aircraft Allocation Console */}
      <div className="border-b border-[#8c6d3f]/50 bg-[#f6eedb] px-4 py-2.5 text-xs">
        {/* Row 1: Playback, Mode Toggle (Auto/Manual), Quick Auto-Resolve */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#8c6d3f]/30 pb-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              disabled={sim.outcome !== 'ONGOING'}
              onClick={() => setSim((p) => ({ ...p, paused: !p.paused }))}
              className={`flex items-center gap-1 rounded px-3 py-1 font-bold shadow-xs transition disabled:opacity-50 ${
                sim.paused
                  ? 'bg-[#2f6f44] text-white hover:bg-[#255936]'
                  : 'bg-[#b82936] text-white hover:bg-[#991f2b]'
              }`}
            >
              {sim.paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              {sim.paused ? t('battle.airstrikeTactical.btnLaunch') : t('battle.amphib.btnPause')}
            </button>

            <button
              disabled={sim.outcome !== 'ONGOING'}
              onClick={() => setSim((p) => ({ ...p, speed: p.speed === 1 ? 2 : 1 }))}
              className={`flex items-center gap-1 rounded border px-2.5 py-1 font-mono font-bold transition disabled:opacity-50 ${
                sim.speed === 2
                  ? 'border-[#7f1c29] bg-[#fdf0f1] text-[#7f1c29]'
                  : 'border-[#8c6d3f]/50 bg-white text-[#102136]'
              }`}
            >
              <FastForward className="h-3.5 w-3.5" />
              {sim.speed}x
            </button>

            <label className="ml-1 flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[#102136]">
              <input
                type="checkbox"
                checked={sim.autoPausePerWave}
                onChange={(e) =>
                  setSim((p) => ({ ...p, autoPausePerWave: e.target.checked }))
                }
                className="accent-[#7f1c29]"
              />
              {t('battle.amphib.autoPauseWave')}
            </label>

            {/* Wave Progress Bar */}
            <div className="ml-1 hidden items-center gap-1.5 sm:flex">
              <div className="h-2 w-20 overflow-hidden rounded bg-[#dfd2b5]">
                <div
                  className="h-full bg-[#c5a059] transition-all"
                  style={{ width: `${waveProgressPct}%` }}
                />
              </div>
              <span className="font-mono text-[10px] text-[#5e4d36]">
                W{sim.wave}/{sim.maxWaves}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* Auto vs Manual Allocation Toggle */}
            <div className="flex overflow-hidden rounded border border-[#8c6d3f]/60 bg-white">
              <button
                disabled={sim.outcome !== 'ONGOING'}
                onClick={() => setSim((p) => setAllocationMode(p, 'AUTO'))}
                className={`flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold transition disabled:opacity-50 ${
                  sim.allocationMode === 'AUTO'
                    ? 'bg-[#1f5c8a] text-white'
                    : 'text-[#102136] hover:bg-[#f0e6d2]'
                }`}
              >
                <Sparkles className="h-3 w-3" />
                {t('battle.airstrikeTactical.modeAuto')}
              </button>
              <button
                disabled={sim.outcome !== 'ONGOING'}
                onClick={() => setSim((p) => setAllocationMode(p, 'MANUAL'))}
                className={`flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold transition disabled:opacity-50 ${
                  sim.allocationMode === 'MANUAL'
                    ? 'bg-[#7f1c29] text-white'
                    : 'text-[#102136] hover:bg-[#f0e6d2]'
                }`}
              >
                <Sliders className="h-3 w-3" />
                {t('battle.airstrikeTactical.modeManual')}
              </button>
            </div>

            <button
              disabled={sim.outcome !== 'ONGOING'}
              onClick={handleAutoResolve}
              className="brass-btn rounded px-3 py-1 text-[11px] font-bold disabled:opacity-50"
            >
              {t('battle.amphib.btnAutoResolve')}
            </button>
            <button
              disabled={sim.outcome !== 'ONGOING'}
              onClick={handleAbort}
              className="flex items-center gap-1 rounded border border-[#8c6d3f]/60 bg-white px-2.5 py-1 text-[11px] font-bold text-[#5e4d36] hover:bg-[#f0e6d2] disabled:opacity-50"
            >
              <Wind className="h-3 w-3" />
              {t('battle.airstrikeTactical.btnEndRaid')}
            </button>
          </div>
        </div>

        {/* Row 2: Bomber Allocation Per Target Category / Ship */}
        <div className="mt-2">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-2 font-bold text-[#102136]">
              <Crosshair className="h-3.5 w-3.5 text-[#7f1c29]" />
              <span>{t('battle.airstrikeTactical.allocationTitle')}</span>
              <span className="rounded bg-[#102136]/10 px-1.5 py-0.5 font-mono text-[10px] text-[#102136]">
                {t('battle.airstrikeTactical.bomberPool', {
                  assigned: assignedTotal,
                  total: sim.bombers,
                  unassigned: unassignedBombers,
                })}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                disabled={sim.outcome !== 'ONGOING'}
                onClick={() => setSim((p) => splitAllocationsEvenly(p))}
                className="rounded border border-[#8c6d3f]/50 bg-white px-2 py-0.5 text-[10px] font-bold text-[#102136] hover:bg-[#f0e6d2] disabled:opacity-45"
              >
                {t('battle.airstrikeTactical.btnEvenSplit')}
              </button>
              <button
                disabled={sim.outcome !== 'ONGOING'}
                onClick={() => setSim((p) => setAllocationMode(p, 'AUTO'))}
                className="rounded border border-[#1f5c8a]/50 bg-[#eef5fb] px-2 py-0.5 text-[10px] font-bold text-[#1f5c8a] hover:bg-[#dcebf7] disabled:opacity-45"
              >
                {t('battle.airstrikeTactical.btnAutoBalance')}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {/* Escort Fighter Control Card */}
            <div
              className={`rounded border p-2 transition ${
                sim.fighters <= 0
                  ? 'border-[#8c6d3f]/25 bg-[#eee6d5] opacity-65'
                  : sim.escortAssigned > 0
                  ? 'border-[#1f5c8a]/70 bg-[#eef6fc]'
                  : 'border-[#1f5c8a]/35 bg-white'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="flex min-w-0 items-center gap-1 truncate text-[11px] font-bold text-[#102136]">
                  <Plane className="h-3.5 w-3.5 shrink-0 text-[#1f5c8a]" />
                  <span className="truncate">{t('battle.airstrikeTactical.escortTitle')}</span>
                </span>
                <span className="shrink-0 font-mono text-[10px] text-[#1f5c8a]">
                  {t('battle.airstrikeTactical.escortAvail', {
                    avail: sim.fighters,
                    max: sim.fightersMax,
                  })}
                </span>
              </div>
              <div className="mt-1 text-[10px] text-[#4b5c6b]">
                {sim.enemyFighters > 0
                  ? t('battle.airstrikeTactical.escortHintActive', { enemyCap: sim.enemyFighters })
                  : t('battle.airstrikeTactical.escortHintClear')}
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-1 font-mono text-[10px]">
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    disabled={sim.outcome !== 'ONGOING' || sim.escortAssigned <= 0}
                    onClick={() => setSim((p) => setManualEscortCount(p, p.escortAssigned - 10))}
                    className="rounded border border-[#8c6d3f]/40 bg-white px-1.5 py-0.5 font-bold text-[#102136] hover:bg-[#f0e6d2] disabled:opacity-35"
                  >
                    -10
                  </button>
                  <button
                    type="button"
                    disabled={sim.outcome !== 'ONGOING' || sim.escortAssigned <= 0}
                    onClick={() => setSim((p) => setManualEscortCount(p, p.escortAssigned - 1))}
                    className="rounded border border-[#8c6d3f]/40 bg-white px-1.5 py-0.5 font-bold text-[#102136] hover:bg-[#f0e6d2] disabled:opacity-35"
                  >
                    -1
                  </button>
                </div>

                <span className="rounded bg-[#1f5c8a]/15 px-2 py-0.5 text-[11px] font-bold text-[#1f5c8a]">
                  ✈ {sim.escortAssigned}
                </span>

                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    disabled={sim.outcome !== 'ONGOING' || sim.escortAssigned >= sim.fighters}
                    onClick={() => setSim((p) => setManualEscortCount(p, p.escortAssigned + 1))}
                    className="rounded border border-[#8c6d3f]/40 bg-white px-1.5 py-0.5 font-bold text-[#102136] hover:bg-[#f0e6d2] disabled:opacity-35"
                  >
                    +1
                  </button>
                  <button
                    type="button"
                    disabled={sim.outcome !== 'ONGOING' || sim.escortAssigned >= sim.fighters}
                    onClick={() => setSim((p) => setManualEscortCount(p, p.escortAssigned + 10))}
                    className="rounded border border-[#8c6d3f]/40 bg-white px-1.5 py-0.5 font-bold text-[#102136] hover:bg-[#f0e6d2] disabled:opacity-35"
                  >
                    +10
                  </button>
                  <button
                    type="button"
                    disabled={sim.outcome !== 'ONGOING' || sim.fighters <= 0}
                    onClick={() =>
                      setSim((p) =>
                        setManualEscortCount(p, p.escortAssigned > 0 ? 0 : p.fighters)
                      )
                    }
                    className="rounded border border-[#1f5c8a]/40 bg-[#e6f2fb] px-1.5 py-0.5 font-bold text-[#1f5c8a] hover:bg-[#d1e7f8] disabled:opacity-35"
                  >
                    {sim.escortAssigned > 0 ? '0' : 'MAX'}
                  </button>
                </div>
              </div>
            </div>

            {sim.allocationKeys.map((key) => {
              const meta = getAllocCardMeta(key);
              const Icon = getCategoryIcon(meta.category);
              const count = Math.max(0, Math.floor(sim.allocations[key] ?? 0));
              const canAdd = !meta.destroyed && unassignedBombers > 0 && sim.outcome === 'ONGOING';
              const canSub = !meta.destroyed && count > 0 && sim.outcome === 'ONGOING';

              return (
                <div
                  key={key}
                  className={`rounded border p-2 transition ${
                    meta.destroyed
                      ? 'border-[#8c6d3f]/25 bg-[#eee6d5] opacity-60'
                      : meta.isFocused || count > 0
                      ? 'border-[#7f1c29]/60 bg-[#fffaf0]'
                      : 'border-[#8c6d3f]/40 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="flex min-w-0 items-center gap-1 truncate text-[11px] font-bold text-[#102136]">
                      <Icon className="h-3.5 w-3.5 shrink-0 text-[#7f1c29]" />
                      <span className="truncate">{meta.title}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-[#5e4d36]">
                      {meta.destroyed ? t('battle.airstrikeTactical.destroyedTag') : meta.subInfo}
                    </span>
                  </div>

                  {/* Target HP Bar */}
                  <div className="mt-1 h-1.5 overflow-hidden rounded bg-[#dfd2b5]">
                    <div
                      className={`h-full transition-all ${
                        meta.hpPct > 50
                          ? 'bg-[#2f6f44]'
                          : meta.hpPct > 20
                          ? 'bg-[#d97706]'
                          : 'bg-[#b82936]'
                      }`}
                      style={{ width: `${meta.hpPct}%` }}
                    />
                  </div>

                  {/* Per-target bomber count controls */}
                  <div className="mt-1.5 flex items-center justify-between gap-1 font-mono text-[10px]">
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        disabled={!canSub}
                        onClick={() => setSim((p) => setManualAllocation(p, key, count - 10))}
                        className="rounded border border-[#8c6d3f]/40 bg-white px-1.5 py-0.5 font-bold text-[#102136] hover:bg-[#f0e6d2] disabled:opacity-35"
                      >
                        -10
                      </button>
                      <button
                        type="button"
                        disabled={!canSub}
                        onClick={() => setSim((p) => setManualAllocation(p, key, count - 1))}
                        className="rounded border border-[#8c6d3f]/40 bg-white px-1.5 py-0.5 font-bold text-[#102136] hover:bg-[#f0e6d2] disabled:opacity-35"
                      >
                        -1
                      </button>
                    </div>

                    <span className="rounded bg-[#7f1c29]/10 px-2 py-0.5 text-[11px] font-bold text-[#7f1c29]">
                      ✈ {count}
                    </span>

                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        disabled={!canAdd}
                        onClick={() => setSim((p) => setManualAllocation(p, key, count + 1))}
                        className="rounded border border-[#8c6d3f]/40 bg-white px-1.5 py-0.5 font-bold text-[#102136] hover:bg-[#f0e6d2] disabled:opacity-35"
                      >
                        +1
                      </button>
                      <button
                        type="button"
                        disabled={!canAdd}
                        onClick={() => setSim((p) => setManualAllocation(p, key, count + 10))}
                        className="rounded border border-[#8c6d3f]/40 bg-white px-1.5 py-0.5 font-bold text-[#102136] hover:bg-[#f0e6d2] disabled:opacity-35"
                      >
                        +10
                      </button>
                      <button
                        type="button"
                        disabled={meta.destroyed || sim.outcome !== 'ONGOING' || sim.bombers <= 0}
                        onClick={() => setSim((p) => focusAllBombersOnKey(p, key, meta.matching[0]?.id))}
                        className="rounded border border-[#7f1c29]/40 bg-[#fdf0f1] px-1.5 py-0.5 font-bold text-[#7f1c29] hover:bg-[#f9dde0] disabled:opacity-35"
                      >
                        {t('battle.airstrikeTactical.btnFocusAll')}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

// ======================== CANVAS RENDERER ========================

function drawAirstrikeStage(
  canvas: HTMLCanvasElement | null,
  sim: AirstrikeTacticalState,
  battle: BattleState,
  frame: number
) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const dpr = window.devicePixelRatio || 1;
  const displayW = canvas.clientWidth || 880;
  const displayH = canvas.clientHeight || 310;
  if (canvas.width !== Math.round(displayW * dpr) || canvas.height !== Math.round(displayH * dpr)) {
    canvas.width = Math.round(displayW * dpr);
    canvas.height = Math.round(displayH * dpr);
  }

  ctx.save();
  ctx.scale((displayW * dpr) / AIR_W, (displayH * dpr) / AIR_H);

  const atkColor = FACTION_META[battle.attackerFaction]?.color ?? '#ef4444';
  const defColor = FACTION_META[battle.defenderFaction]?.color ?? '#3b82f6';

  if (sim.targetKind === 'BASE') {
    // Top half: Land terrain
    const landGrad = ctx.createLinearGradient(0, 0, 0, HARBOR_COAST_Y);
    landGrad.addColorStop(0, '#2a3a26');
    landGrad.addColorStop(0.7, '#3c4c2f');
    landGrad.addColorStop(1, '#8c7a52');
    ctx.fillStyle = landGrad;
    ctx.fillRect(0, 0, AIR_W, HARBOR_COAST_Y);

    // Subtle terrain contour lines
    ctx.strokeStyle = 'rgba(255,245,220,0.06)';
    ctx.lineWidth = 1.5;
    for (let y = 55; y < HARBOR_COAST_Y - 20; y += 45) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= AIR_W; x += 60) {
        ctx.lineTo(x, y + Math.sin(x * 0.012 + y) * 8);
      }
      ctx.stroke();
    }

    // Bottom half: Harbor & Sea
    const seaGrad = ctx.createLinearGradient(0, HARBOR_COAST_Y, 0, AIR_H);
    seaGrad.addColorStop(0, '#184463');
    seaGrad.addColorStop(0.3, '#0e304c');
    seaGrad.addColorStop(1, '#081b2e');
    ctx.fillStyle = seaGrad;
    ctx.fillRect(0, HARBOR_COAST_Y, AIR_W, AIR_H - HARBOR_COAST_Y);

    // Coastline & harbor piers
    ctx.strokeStyle = '#d4c39a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, HARBOR_COAST_Y);
    for (let x = 0; x <= AIR_W; x += 40) {
      ctx.lineTo(x, HARBOR_COAST_Y + Math.sin(x * 0.025) * 4);
    }
    ctx.stroke();
  } else {
    // Open Ocean
    const seaGrad = ctx.createLinearGradient(0, 0, 0, AIR_H);
    seaGrad.addColorStop(0, '#0a2239');
    seaGrad.addColorStop(0.5, '#0e3150');
    seaGrad.addColorStop(1, '#071828');
    ctx.fillStyle = seaGrad;
    ctx.fillRect(0, 0, AIR_W, AIR_H);
  }

  // Animated sea ripples
  ctx.strokeStyle = 'rgba(170, 215, 255, 0.08)';
  ctx.lineWidth = 1.2;
  const seaStartY = sim.targetKind === 'BASE' ? HARBOR_COAST_Y + 18 : 40;
  for (let y = seaStartY; y < AIR_H; y += 34) {
    const offset = ((frame * 0.5 + y * 2) % 80) - 40;
    ctx.beginPath();
    for (let x = -40; x < AIR_W + 40; x += 80) {
      ctx.moveTo(x + offset, y);
      ctx.lineTo(x + offset + 32, y);
    }
    ctx.stroke();
  }

  // Enemy Radar Early-Warning Sweep Visualization
  if (sim.defenderRadarLevel > 0) {
    const radarX = 500;
    const radarY = sim.targetKind === 'BASE' ? 110 : 185;
    const maxR = 115 + sim.defenderRadarLevel * 55;
    ctx.save();
    for (let r = 65; r <= maxR; r += 65) {
      ctx.strokeStyle = 'rgba(74, 222, 128, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(radarX, radarY, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    const sweepAngle = (frame * 0.03) % (Math.PI * 2);
    ctx.fillStyle = 'rgba(74, 222, 128, 0.09)';
    ctx.beginPath();
    ctx.moveTo(radarX, radarY);
    ctx.arc(radarX, radarY, maxR, sweepAngle, sweepAngle + 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Preview dashed strike vectors when paused so player sees their allocation plan
  if (sim.paused && sim.outcome === 'ONGOING') {
    if (sim.escortAssigned > 0) {
      ctx.save();
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(500, AIR_H - 16);
      ctx.lineTo(500, 220);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(12, 34, 58, 0.88)';
      ctx.fillRect(466, 232, 68, 18);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1;
      ctx.strokeRect(466, 232, 68, 18);
      ctx.fillStyle = '#bae6fd';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`CAP ✈${sim.escortAssigned}`, 500, 245);
      ctx.restore();
    }

    for (const key of sim.allocationKeys) {
      const cnt = Math.max(0, Math.floor(sim.allocations[key] ?? 0));
      if (cnt <= 0) continue;
      const tgt = sim.targets.find((t) => t.allocKey === key && !t.destroyed && t.hp > 0);
      if (!tgt) continue;
      ctx.save();
      ctx.setLineDash([7, 6]);
      ctx.strokeStyle = 'rgba(240, 199, 114, 0.55)';
      ctx.lineWidth = Math.min(3.5, 1.2 + cnt / 16);
      ctx.beginPath();
      ctx.moveTo(tgt.x, AIR_H - 18);
      ctx.lineTo(tgt.x, tgt.y + 24);
      ctx.stroke();

      // Allocation badge along vector
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(16, 33, 54, 0.85)';
      ctx.fillRect(tgt.x - 24, AIR_H - 54, 48, 18);
      ctx.strokeStyle = '#f0c772';
      ctx.lineWidth = 1;
      ctx.strokeRect(tgt.x - 24, AIR_H - 54, 48, 18);
      ctx.fillStyle = '#f0c772';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`✈ ${cnt}`, tgt.x, AIR_H - 41);
      ctx.restore();
    }
  }

  // Draw target entities
  for (const tgt of sim.targets) {
    drawTargetEntity(ctx, tgt, defColor, tgt.id === sim.focusedTargetId);
  }

  // Draw squadrons
  for (const sq of sim.squadrons) {
    const color = sq.side === 'ATTACKER' ? atkColor : defColor;
    ctx.save();
    ctx.translate(sq.x, sq.y);
    const angle =
      sq.state === 'INGRESS'
        ? Math.atan2(sq.targetY - sq.y, sq.targetX - sq.x)
        : sq.state === 'EGRESS'
        ? Math.atan2(sq.originY - sq.y, sq.originX - sq.x)
        : frame * 0.08;
    ctx.rotate(angle);

    // Draw small V-formation of 3 aircraft silhouettes
    const offsets = [
      [0, 0],
      [-10, -8],
      [-10, 8],
    ];
    for (const [ox, oy] of offsets) {
      ctx.fillStyle = sq.role === 'BOMBER' ? '#fde68a' : '#7dd3fc';
      ctx.beginPath();
      ctx.moveTo(ox + 7, oy);
      ctx.lineTo(ox - 5, oy - 5);
      ctx.lineTo(ox - 2, oy);
      ctx.lineTo(ox - 5, oy + 5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Plane count pill
    ctx.fillStyle = 'rgba(10, 20, 34, 0.82)';
    ctx.fillRect(sq.x - 16, sq.y + 12, 32, 13);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.strokeRect(sq.x - 16, sq.y + 12, 32, 13);
    ctx.fillStyle = '#f6ebd4';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${sq.role === 'BOMBER' ? 'B' : 'F'}${sq.planes}`, sq.x, sq.y + 22);
  }

  // Draw visual effects
  for (const fx of sim.effects) {
    const progress = fx.age / fx.maxAge;
    const alpha = Math.max(0, 1 - progress);
    const r = fx.radius * (0.4 + progress * 0.9);
    ctx.save();
    if (fx.type === 'EXPLOSION' || fx.type === 'FIRE') {
      const grad = ctx.createRadialGradient(fx.x, fx.y, 2, fx.x, fx.y, r);
      grad.addColorStop(0, `rgba(255, 240, 160, ${alpha})`);
      grad.addColorStop(0.5, `rgba(239, 68, 68, ${alpha * 0.85})`);
      grad.addColorStop(1, `rgba(60, 20, 10, 0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, r, 0, Math.PI * 2);
      ctx.fill();
    } else if (fx.type === 'SPLASH') {
      ctx.strokeStyle = `rgba(186, 230, 253, ${alpha})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = `rgba(249, 115, 22, ${alpha * 0.65})`;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, r * 0.45, 0, Math.PI * 2);
      ctx.fill();
    } else if (fx.type === 'FLAK') {
      ctx.fillStyle = `rgba(40, 40, 45, ${alpha * 0.85})`;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, r * 0.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255, 210, 110, ${alpha})`;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (fx.type === 'DOGFIGHT') {
      ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.8})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, r, 0, Math.PI * 1.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore();
}

function drawTargetEntity(
  ctx: CanvasRenderingContext2D,
  tgt: AirstrikeTargetEntity,
  defColor: string,
  focused: boolean
) {
  ctx.save();
  ctx.translate(tgt.x, tgt.y);

  // Focus reticle
  if (focused && !tgt.destroyed) {
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.stroke();
  }

  const alpha = tgt.destroyed ? 0.4 : 1.0;
  ctx.globalAlpha = alpha;

  if (tgt.category === 'SHIPS') {
    // Ship hull silhouette
    const len = tgt.shipClass === 'CV' || tgt.shipClass === 'BB' ? 54 : tgt.shipClass === 'CA' || tgt.shipClass === 'CL' ? 42 : 30;
    const wid = tgt.shipClass === 'CV' ? 14 : 10;
    ctx.fillStyle = tgt.destroyed ? '#475569' : '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(len / 2, 0);
    ctx.lineTo(len / 3, -wid / 2);
    ctx.lineTo(-len / 2, -wid / 2);
    ctx.lineTo(-len / 2, wid / 2);
    ctx.lineTo(len / 3, wid / 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = defColor;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else if (tgt.category === 'AIRFIELD') {
    // Runway strip
    ctx.fillStyle = '#475569';
    ctx.fillRect(-52, -10, 104, 20);
    ctx.strokeStyle = '#e2e8f0';
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-44, 0);
    ctx.lineTo(44, 0);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (tgt.category === 'DEPOT') {
    // Fuel tanks & warehouse roofs
    ctx.fillStyle = '#92400e';
    ctx.fillRect(-26, -14, 24, 16);
    ctx.fillStyle = '#b45309';
    ctx.beginPath();
    ctx.arc(14, -4, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  } else if (tgt.category === 'BATTERY') {
    // Octagonal AA gun emplacement
    ctx.fillStyle = '#57534e';
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d6d3d1';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.strokeStyle = '#fca5a5';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.lineTo(-4, 14);
    ctx.moveTo(4, 0);
    ctx.lineTo(4, 14);
    ctx.stroke();
  } else {
    // ARMY garrison strongpoint
    ctx.fillStyle = '#3f6212';
    ctx.fillRect(-24, -12, 48, 24);
    ctx.strokeStyle = '#bef264';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-24, -12, 48, 24);
    ctx.fillStyle = '#ecfccb';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('★ ARMY', 0, 4);
  }

  ctx.globalAlpha = 1;

  // Label & HP bar below entity
  const barW = 58;
  const barY = tgt.category === 'SHIPS' ? 14 : 20;
  const hpRatio = Math.max(0, Math.min(1, tgt.hp / Math.max(1, tgt.maxHp)));

  ctx.fillStyle = 'rgba(10, 18, 30, 0.8)';
  ctx.fillRect(-barW / 2, barY, barW, 5);
  ctx.fillStyle = tgt.destroyed
    ? '#64748b'
    : hpRatio > 0.5
    ? '#22c55e'
    : hpRatio > 0.25
    ? '#f59e0b'
    : '#ef4444';
  ctx.fillRect(-barW / 2, barY, barW * hpRatio, 5);

  ctx.fillStyle = tgt.destroyed ? '#94a3b8' : '#f8fafc';
  ctx.font = 'bold 10px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(tgt.label, 0, barY + 16);

  ctx.restore();
}
