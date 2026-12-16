import React, { useEffect, useRef, useState } from 'react';
import {
  Anchor,
  Crosshair,
  FastForward,
  Flag,
  Pause,
  Plane,
  Play,
  Shield,
  Ship as ShipIcon,
  Swords,
  Wind,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  AMPHIB_H,
  AMPHIB_W,
  AmphibiousTacticalState,
  autoResolveAmphibiousTactical,
  BEACH_ZONE_Y,
  CarrierAirMission,
  COASTLINE_Y,
  createAmphibiousTacticalState,
  LandTargetKind,
  stepAmphibiousTactical,
  TransportOrder,
  WAVE_DURATION_SEC,
} from '../../engine/amphibiousBattle';
import { getShipNameByString } from '../../i18n/helpers';
import { useGameStore } from '../../store/gameStore';
import { BattleState, FACTION_META } from '../../types/game';

interface Props {
  battle: BattleState;
}

export const AmphibiousTacticalStage: React.FC<Props> = ({ battle }) => {
  const { t } = useTranslation();
  const state = useGameStore();
  const commitAmphibiousBattle = state.commitAmphibiousBattle;

  const [sim, setSim] = useState<AmphibiousTacticalState>(() =>
    createAmphibiousTacticalState(state, battle)
  );
  const simRef = useRef<AmphibiousTacticalState>(sim);
  simRef.current = sim;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Reset if a different battle starts
  useEffect(() => {
    const initial = createAmphibiousTacticalState(useGameStore.getState(), battle);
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
        current = stepAmphibiousTactical(current, dt);
        simRef.current = current;
        uiSyncAccum += dt;
        // Sync React HUD ~12 times/sec or immediately on pause/outcome change
        if (uiSyncAccum >= 0.08 || current.paused || current.outcome !== 'ONGOING') {
          uiSyncAccum = 0;
          setSim(current);
        }
      }

      drawStage(canvasRef.current, current, battle, animFrame);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [battle]);

  // Click directly on canvas to lock onto a land installation
  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * AMPHIB_W;
    const y = ((e.clientY - rect.top) / rect.height) * AMPHIB_H;

    const clickedInst = simRef.current.installations.find(
      (inst) => !inst.destroyed && Math.hypot(inst.x - x, inst.y - y) <= 44
    );
    if (clickedInst) {
      setSim((prev) => ({
        ...prev,
        focusedInstallationId: clickedInst.id,
        navalTarget: clickedInst.kind,
      }));
    }
  };

  const setNavalTarget = (target: LandTargetKind) => {
    setSim((prev) => ({
      ...prev,
      navalTarget: target,
      focusedInstallationId: null,
    }));
  };

  const setAirMission = (mission: CarrierAirMission) => {
    setSim((prev) => ({ ...prev, carrierAirMission: mission }));
  };

  const setTransportOrder = (order: TransportOrder) => {
    setSim((prev) => ({ ...prev, transportOrder: order }));
  };

  const handleAutoResolve = () => {
    const resolved = autoResolveAmphibiousTactical(simRef.current);
    simRef.current = resolved;
    setSim(resolved);
  };

  const handleWithdraw = () => {
    const withdrawn: AmphibiousTacticalState = {
      ...simRef.current,
      outcome: 'WITHDRAWN',
      paused: true,
    };
    simRef.current = withdrawn;
    setSim(withdrawn);
  };

  const embarkedRemaining = Math.round(
    sim.ships.reduce((s, sh) => s + (sh.sunk ? 0 : sh.troopsAboard), 0)
  );
  const waveProgressPct = Math.min(
    100,
    Math.round(((sim.elapsed % WAVE_DURATION_SEC) / WAVE_DURATION_SEC) * 100)
  );
  const hasCarriers = sim.ships.some(
    (s) => !s.sunk && (s.shipClass === 'CV' || s.shipClass === 'CVL')
  );
  const hasFleetPlanes = sim.fleetFighters + sim.fleetBombers > 0;
  const aliveTransports = sim.ships.filter((s) => !s.sunk && s.shipClass === 'AO').length;

  return (
    <div className="flex flex-col">
      {/* Top-Land / Bottom-Sea Interactive Canvas */}
      <div className="relative w-full border-b-2 border-[#8c6d3f] bg-[#0b1c2e]">
        <canvas
          ref={canvasRef}
          onClick={handleCanvasClick}
          className="block h-[330px] w-full cursor-crosshair select-none"
        />

        {/* Top HUD Strip: Land vs Fleet Status */}
        <div className="pointer-events-none absolute inset-x-0 top-2 flex flex-wrap items-center justify-between gap-2 px-3 font-mono text-[11px] text-[#f6ebd4]">
          <div className="flex items-center gap-2 rounded bg-[#102136]/85 px-2.5 py-1 shadow">
            {sim.bombardOnly ? (
              <span className="font-bold text-[#f0c772]">
                {battle.attackerFaction} {t('battle.amphib.fleetGunships', { count: sim.ships.filter((s) => !s.sunk).length })}
              </span>
            ) : (
              <span className="font-bold text-[#f0c772]">
                {battle.attackerFaction} {t('battle.amphib.troops')}: {Math.round(sim.landedTroops)} /{' '}
                {embarkedRemaining} {t('battle.amphib.aboard')}
              </span>
            )}
            <span className="text-[#9bd1ff]">
              ✈ {sim.fleetFighters}F / {sim.fleetBombers}B
            </span>
          </div>

          <div className="flex items-center gap-2 rounded bg-[#7f1c29]/90 px-2.5 py-1 font-bold shadow">
            <span>
              {t('battle.amphib.waveLabel', { wave: sim.wave, max: sim.maxWaves })}
            </span>
            <span className="text-[10px] text-[#f6ebd4]/90">
              {sim.outcome !== 'ONGOING'
                ? t(`battle.amphib.outcome.${sim.outcome}`)
                : sim.paused
                ? t('battle.amphib.pausedTag')
                : t('battle.amphib.liveTag', { speed: sim.speed })}
            </span>
          </div>

          <div className="flex items-center gap-2 rounded bg-[#102136]/85 px-2.5 py-1 shadow">
            <span className="font-bold text-[#9bd1ff]">
              {battle.defenderFaction} {t('battle.amphib.garrison')}: {Math.round(sim.defenderTroops)}
            </span>
            <span className="text-[#f0c772]">
              ✈ {sim.landFighters}F / {sim.landBombers}B
            </span>
          </div>
        </div>

        {/* Click Hint */}
        {sim.outcome === 'ONGOING' && (
          <div className="pointer-events-none absolute bottom-2 left-3 rounded bg-[#102136]/75 px-2 py-0.5 text-[10px] text-[#d5c5a1]">
            {t('battle.amphib.clickHint')}
          </div>
        )}

        {/* Outcome Overlay Banner */}
        {sim.outcome !== 'ONGOING' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0b1c2e]/70 backdrop-blur-[1px]">
            <div className="rounded-lg border-2 border-[#c5a059] bg-[#102136]/95 px-6 py-4 text-center shadow-xl">
              <div className="text-lg font-bold tracking-wider text-[#f0c772]">
                {t(`battle.amphib.outcome.${sim.outcome}`)}
              </div>
              <div className="mt-1 font-mono text-xs text-[#d5c5a1]">
                {sim.bombardOnly
                  ? t('battle.amphib.bombardSummary', {
                      baseDmg: Math.round(sim.baseDamageDealt),
                      defRem: Math.round(sim.defenderTroops),
                      fleetAirLost: sim.fleetPlanesLost,
                      landAirLost: sim.landFightersLost + sim.landBombersLost,
                    })
                  : t('battle.amphib.outcomeSummary', {
                      landed: Math.round(sim.landedTroops),
                      defRem: Math.round(sim.defenderTroops),
                      fleetAirLost: sim.fleetPlanesLost,
                      landAirLost: sim.landFightersLost + sim.landBombersLost,
                    })}
              </div>
              <button
                onClick={() => commitAmphibiousBattle(sim)}
                className="crimson-btn mt-3 rounded px-5 py-1.5 text-xs font-bold shadow"
              >
                {t('battle.amphib.btnCommitResult')}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Hybrid WEGO Command Console (B: Playback + A: Tactical Orders) */}
      <div className="border-b border-[#8c6d3f]/50 bg-[#f6eedb] px-4 py-2.5 text-xs">
        {/* Row 1: Playback, Wave Auto-Pause, Quick Auto-Resolve */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#8c6d3f]/30">
          <div className="flex items-center gap-1.5">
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
              {sim.paused ? t('battle.amphib.btnPlay') : t('battle.amphib.btnPause')}
            </button>

            <button
              disabled={sim.outcome !== 'ONGOING'}
              onClick={() =>
                setSim((p) => ({ ...p, speed: p.speed === 1 ? 2 : 1 }))
              }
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
            <div className="ml-2 hidden items-center gap-1.5 sm:flex">
              <div className="h-2 w-24 overflow-hidden rounded bg-[#dfd2b5]">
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

          <div className="flex items-center gap-1.5">
            <button
              disabled={sim.outcome !== 'ONGOING'}
              onClick={handleAutoResolve}
              className="brass-btn rounded px-3 py-1 text-[11px] font-bold disabled:opacity-50"
            >
              {t('battle.amphib.btnAutoResolve')}
            </button>
            <button
              disabled={sim.outcome !== 'ONGOING'}
              onClick={handleWithdraw}
              className="flex items-center gap-1 rounded border border-[#8c6d3f]/60 bg-white px-2.5 py-1 text-[11px] font-bold text-[#5e4d36] hover:bg-[#f0e6d2] disabled:opacity-50"
            >
              <Wind className="h-3 w-3" />
              {sim.bombardOnly ? t('battle.amphib.btnEndBombard') : t('battle.amphib.btnWithdraw')}
            </button>
          </div>
        </div>

        {/* Row 2: Tactical Order Groups (Naval Gunfire | Carrier Air | Transports when amphibious) */}
        <div className={`mt-2 grid grid-cols-1 gap-2 ${sim.bombardOnly ? 'md:grid-cols-2' : 'md:grid-cols-3'}`}>
          {/* 1. Naval Gunfire Target */}
          <div className="rounded border border-[#8c6d3f]/40 bg-[#fffaf0] p-2">
            <div className="mb-1.5 flex items-center gap-1 text-[11px] font-bold text-[#102136]">
              <Crosshair className="h-3.5 w-3.5 text-[#7f1c29]" />
              {t('battle.amphib.orders.navalTitle')}
            </div>
            <div className="grid grid-cols-2 gap-1">
              {(
                [
                  ['AUTO', t('battle.amphib.targets.AUTO')],
                  ['BATTERY', t('battle.amphib.targets.BATTERY')],
                  ['AIRFIELD', t('battle.amphib.targets.AIRFIELD')],
                  ['GARRISON', t('battle.amphib.targets.GARRISON')],
                ] as Array<[LandTargetKind, string]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setNavalTarget(id)}
                  className={`rounded border px-2 py-1 text-[11px] font-bold transition ${
                    sim.navalTarget === id
                      ? 'border-[#7f1c29] bg-[#7f1c29] text-white'
                      : 'border-[#8c6d3f]/40 bg-white text-[#102136] hover:bg-[#f5ebd6]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* 2. Carrier Air Wing Orders */}
          <div className="rounded border border-[#8c6d3f]/40 bg-[#fffaf0] p-2">
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold text-[#102136]">
              <span className="flex items-center gap-1">
                <Plane className="h-3.5 w-3.5 text-[#1f5c8a]" />
                {t('battle.amphib.orders.airTitle')}
              </span>
              <span className="font-mono text-[10px] text-[#5e4d36]">
                {hasCarriers && hasFleetPlanes
                  ? `${sim.fleetFighters}F / ${sim.fleetBombers}B`
                  : t('battle.amphib.noCarrierAir')}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1">
              {(
                [
                  ['CAP', t('battle.amphib.airMissions.CAP'), Shield],
                  ['STRIKE_AIRFIELD', t('battle.amphib.airMissions.STRIKE_AIRFIELD'), Plane],
                  ['STRIKE_BATTERY', t('battle.amphib.airMissions.STRIKE_BATTERY'), Crosshair],
                  ['CAS_BEACH', t('battle.amphib.airMissions.CAS_BEACH'), Swords],
                ] as Array<[CarrierAirMission, string, React.FC<{ className?: string }>]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  disabled={!hasCarriers || !hasFleetPlanes}
                  onClick={() => setAirMission(id)}
                  className={`rounded border px-2 py-1 text-[11px] font-bold transition disabled:opacity-45 ${
                    sim.carrierAirMission === id
                      ? 'border-[#1f5c8a] bg-[#1f5c8a] text-white'
                      : 'border-[#8c6d3f]/40 bg-white text-[#102136] hover:bg-[#f5ebd6]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* 3. Transport Beach-Rush Orders (hidden during pure shore bombardment) */}
          {!sim.bombardOnly && (
          <div className="rounded border border-[#8c6d3f]/40 bg-[#fffaf0] p-2">
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold text-[#102136]">
              <span className="flex items-center gap-1">
                <ShipIcon className="h-3.5 w-3.5 text-[#2f6f44]" />
                {t('battle.amphib.orders.transportTitle')}
              </span>
              <span className="font-mono text-[10px] text-[#5e4d36]">
                AO ×{aliveTransports}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  ['HOLD', t('battle.amphib.transportOrders.HOLD'), Anchor],
                  ['RUSH_BEACH', t('battle.amphib.transportOrders.RUSH_BEACH'), Flag],
                  ['WITHDRAW', t('battle.amphib.transportOrders.WITHDRAW'), Wind],
                ] as Array<[TransportOrder, string, React.FC<{ className?: string }>]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  disabled={aliveTransports === 0}
                  onClick={() => setTransportOrder(id)}
                  className={`rounded border px-1.5 py-1 text-[11px] font-bold transition disabled:opacity-45 ${
                    sim.transportOrder === id
                      ? id === 'RUSH_BEACH'
                        ? 'border-[#2f6f44] bg-[#2f6f44] text-white'
                        : 'border-[#102136] bg-[#102136] text-white'
                      : 'border-[#8c6d3f]/40 bg-white text-[#102136] hover:bg-[#f5ebd6]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="mt-1 text-[10px] text-[#5e4d36]">
              {sim.transportOrder === 'RUSH_BEACH'
                ? t('battle.amphib.transportHintRush')
                : t('battle.amphib.transportHintHold')}
            </div>
          </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* ==================== TOP-LAND / BOTTOM-SEA CANVAS RENDERER ==================== */
function drawStage(
  canvas: HTMLCanvasElement | null,
  sim: AmphibiousTacticalState,
  battle: BattleState,
  frame: number
) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cssW = canvas.clientWidth || 900;
  const cssH = canvas.clientHeight || 330;
  if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
  }

  ctx.save();
  ctx.scale((cssW * dpr) / AMPHIB_W, (cssH * dpr) / AMPHIB_H);

  const atkColor = FACTION_META[battle.attackerFaction].color;
  const defColor = FACTION_META[battle.defenderFaction].color;

  // 1) TOP HALF: LAND & COASTAL HIGHLAND (y: 0..COASTLINE_Y)
  const landGrad = ctx.createLinearGradient(0, 0, 0, COASTLINE_Y);
  landGrad.addColorStop(0, '#3a4a2e');
  landGrad.addColorStop(0.7, '#51613b');
  landGrad.addColorStop(1, '#6f7348');
  ctx.fillStyle = landGrad;
  ctx.fillRect(0, 0, AMPHIB_W, COASTLINE_Y);

  // Subtle contour ridges on land
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 2;
  for (let r = 0; r < 3; r++) {
    ctx.beginPath();
    const ry = 55 + r * 52;
    ctx.moveTo(0, ry);
    for (let x = 0; x <= AMPHIB_W; x += 50) {
      ctx.lineTo(x, ry + Math.sin(x * 0.012 + r * 2) * 10);
    }
    ctx.stroke();
  }

  // Sandy Beach Strip (y: COASTLINE_Y - 12 .. COASTLINE_Y + 26)
  ctx.fillStyle = '#c8ae7d';
  ctx.beginPath();
  ctx.moveTo(0, COASTLINE_Y - 8);
  for (let x = 0; x <= AMPHIB_W; x += 40) {
    ctx.lineTo(x, COASTLINE_Y - 8 + Math.sin(x * 0.015) * 6);
  }
  ctx.lineTo(AMPHIB_W, COASTLINE_Y + 24);
  for (let x = AMPHIB_W; x >= 0; x -= 40) {
    ctx.lineTo(x, COASTLINE_Y + 22 + Math.cos(x * 0.018) * 5);
  }
  ctx.closePath();
  ctx.fill();

  // 2) BOTTOM HALF: OCEAN (y: COASTLINE_Y + 18 .. AMPHIB_H)
  const seaGrad = ctx.createLinearGradient(0, COASTLINE_Y + 18, 0, AMPHIB_H);
  seaGrad.addColorStop(0, '#1e5378');
  seaGrad.addColorStop(0.22, '#143c5c');
  seaGrad.addColorStop(1, '#091b2e');
  ctx.fillStyle = seaGrad;
  ctx.fillRect(0, COASTLINE_Y + 18, AMPHIB_W, AMPHIB_H - (COASTLINE_Y + 18));

  // Animated Surf Foam along shoreline
  ctx.strokeStyle = 'rgba(235, 248, 255, 0.55)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  const surfShift = Math.sin(frame * 0.06) * 3;
  ctx.moveTo(0, COASTLINE_Y + 21 + surfShift);
  for (let x = 0; x <= AMPHIB_W; x += 35) {
    ctx.lineTo(x, COASTLINE_Y + 21 + surfShift + Math.sin(x * 0.025 + frame * 0.04) * 3);
  }
  ctx.stroke();

  // Subtle ocean wave lines
  ctx.strokeStyle = 'rgba(255,255,255,0.09)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 6; i++) {
    const wy = 278 + i * 36;
    const off = (frame * (0.35 + i * 0.08)) % 70;
    ctx.beginPath();
    ctx.moveTo(0, wy);
    for (let x = 0; x <= AMPHIB_W; x += 70) {
      ctx.lineTo(x + off - 70, wy + Math.sin((x + frame) * 0.04) * 2.5);
    }
    ctx.stroke();
  }

  // Beachhead Landing Zone dashed tactical line
  ctx.save();
  ctx.setLineDash([8, 8]);
  ctx.strokeStyle = 'rgba(240, 199, 114, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(30, BEACH_ZONE_Y + 18);
  ctx.lineTo(AMPHIB_W - 30, BEACH_ZONE_Y + 18);
  ctx.stroke();
  ctx.restore();

  // 3) DRAW LAND INSTALLATIONS (Airfield, Coastal Batteries, Garrisons)
  for (const inst of sim.installations) {
    ctx.save();
    ctx.translate(inst.x, inst.y);

    const isTargeted =
      sim.focusedInstallationId === inst.id ||
      (!sim.focusedInstallationId && sim.navalTarget === inst.kind);

    if (inst.kind === 'AIRFIELD') {
      // Runway strip
      ctx.fillStyle = inst.destroyed ? '#2f2d28' : '#4a4d4c';
      ctx.fillRect(-72, -13, 144, 26);
      ctx.strokeStyle = inst.destroyed ? '#555' : '#e6dcc2';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.moveTo(-62, 0);
      ctx.lineTo(62, 0);
      ctx.stroke();
      ctx.setLineDash([]);
      // Hangars
      ctx.fillStyle = inst.destroyed ? '#332e2a' : '#736c5b';
      ctx.fillRect(-58, -24, 26, 10);
      ctx.fillRect(32, -24, 26, 10);
    } else if (inst.kind === 'BATTERY') {
      // Concrete coastal fortress gun emplacement
      ctx.fillStyle = inst.destroyed ? '#35312c' : '#787368';
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2d2a25';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Gun barrels pointing South toward the sea!
      if (!inst.destroyed) {
        ctx.fillStyle = '#2b2b2b';
        ctx.fillRect(-5, 4, 3.5, 19);
        ctx.fillRect(1.5, 4, 3.5, 19);
      }
      // Defender pennant
      ctx.fillStyle = defColor;
      ctx.fillRect(14, -18, 12, 7);
      ctx.fillStyle = '#ddd';
      ctx.fillRect(13, -18, 1.5, 15);
    } else {
      // Garrison bunker & trench
      ctx.fillStyle = inst.destroyed ? '#363029' : '#6b5e4b';
      ctx.fillRect(-26, -10, 52, 18);
      ctx.fillStyle = '#25211c';
      ctx.fillRect(-16, -3, 32, 4);
      ctx.fillStyle = defColor;
      ctx.fillRect(-26, -18, 11, 7);
    }

    // Smoke if damaged or destroyed
    if (inst.hp < inst.maxHp * 0.7 || inst.destroyed) {
      const puffY = -14 - ((frame + inst.x) % 28);
      ctx.fillStyle = inst.destroyed
        ? 'rgba(30, 30, 30, 0.7)'
        : 'rgba(120, 115, 110, 0.45)';
      ctx.beginPath();
      ctx.arc(0, puffY, 7 + ((frame % 8) * 0.7), 0, Math.PI * 2);
      ctx.fill();
    }

    // HP Bar & Label
    if (!inst.destroyed) {
      const ratio = inst.hp / Math.max(1, inst.maxHp);
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillRect(-26, 22, 52, 5);
      ctx.fillStyle = ratio > 0.45 ? '#e2a93b' : '#d94848';
      ctx.fillRect(-26, 22, Math.round(52 * ratio), 5);
    }

    // Target Reticle if focused
    if (isTargeted && !inst.destroyed) {
      const pulse = 24 + Math.sin(frame * 0.12) * 3;
      ctx.strokeStyle = '#ffcf56';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, pulse, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  // 4) DRAW LANDED BEACHHEAD TROOPS ON THE SAND
  if (sim.landedTroops > 0) {
    const squadIcons = Math.max(1, Math.min(8, Math.ceil(sim.landedTroops / 45)));
    for (let i = 0; i < squadIcons; i++) {
      const tx = 270 + (i * 460) / Math.max(1, squadIcons - 1 || 1);
      const ty = COASTLINE_Y + 5 + (i % 2) * 8;
      ctx.fillStyle = atkColor;
      ctx.beginPath();
      ctx.arc(tx, ty, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff5d6';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }

  // 5) DRAW SHIPS ON THE SEA (Bottom Half)
  for (const ship of sim.ships) {
    ctx.save();
    ctx.translate(ship.x, ship.y);

    if (ship.sunk) {
      ctx.globalAlpha = 0.35;
      ctx.rotate(0.25);
    }

    // Bow wake when transport is rushing beach
    if (!ship.sunk && ship.shipClass === 'AO' && sim.transportOrder === 'RUSH_BEACH') {
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-7, 14);
      ctx.lineTo(-14, 34);
      ctx.moveTo(7, 14);
      ctx.lineTo(14, 34);
      ctx.stroke();

      // Animated landing craft shuttling from beached AO to sand
      if (ship.isBeached && ship.troopsAboard > 0) {
        const prog = ((frame * 1.4 + ship.baseX) % 40) / 40;
        const lcy = -14 - prog * 28;
        ctx.fillStyle = '#f2e4c4';
        ctx.fillRect(-4, lcy, 8, 5);
      }
    }

    // Ship silhouette oriented nose-up (North toward land) or broadside
    if (ship.shipClass === 'CV' || ship.shipClass === 'CVL') {
      // Carrier flight deck (broadside)
      ctx.fillStyle = ship.sunk ? '#3a3a3a' : '#4a5562';
      ctx.fillRect(-34, -9, 68, 18);
      ctx.strokeStyle = '#d6cdb8';
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(-26, 0);
      ctx.lineTo(26, 0);
      ctx.stroke();
      ctx.setLineDash([]);
      // Island superstructure
      ctx.fillStyle = atkColor;
      ctx.fillRect(8, -12, 10, 6);
    } else if (ship.shipClass === 'AO') {
      // Transport ship (pointing North toward beach)
      ctx.fillStyle = ship.sunk ? '#3a3a3a' : '#5e6b58';
      ctx.beginPath();
      ctx.moveTo(0, -17);
      ctx.lineTo(9, -8);
      ctx.lineTo(9, 14);
      ctx.lineTo(-9, 14);
      ctx.lineTo(-9, -8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e8dcc0';
      ctx.fillRect(-5, -2, 10, 7);
      // Troop count badge on transport
      if (!ship.sunk && ship.troopsAboard > 0) {
        ctx.fillStyle = '#f0c772';
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${Math.round(ship.troopsAboard)}`, 0, -21);
      }
    } else {
      // Battleship / Cruiser / Destroyer (broadside bombardment stance)
      const len = ship.shipClass === 'BB' ? 34 : ship.shipClass === 'CA' ? 27 : 21;
      ctx.fillStyle = ship.sunk ? '#3a3a3a' : atkColor;
      ctx.beginPath();
      ctx.moveTo(-len, 4);
      ctx.lineTo(-len + 6, -5);
      ctx.lineTo(len - 6, -5);
      ctx.lineTo(len, 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#d6cdb8';
      ctx.fillRect(-len * 0.35, -10, len * 0.7, 6);
    }

    // Ship HP bar & short class tag
    if (!ship.sunk) {
      const ratio = ship.hp / Math.max(1, ship.maxHp);
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillRect(-20, 14, 40, 4);
      ctx.fillStyle = ratio > 0.5 ? '#48b872' : ratio > 0.25 ? '#e6a23c' : '#e04848';
      ctx.fillRect(-20, 14, Math.round(40 * ratio), 4);

      ctx.fillStyle = 'rgba(246,235,212,0.85)';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        `${ship.shipClass} ${getShipNameByString(ship.name).slice(0, 6)}`,
        0,
        27
      );
    }

    ctx.restore();
  }

  // 6) DRAW ARTILLERY SHELL ARCS (Sea <-> Land)
  for (const shell of sim.shells) {
    const t = shell.progress;
    const x = shell.fromX + (shell.toX - shell.fromX) * t;
    const arcHeight = shell.caliber === 'HEAVY' ? 58 : 36;
    const y = shell.fromY + (shell.toY - shell.fromY) * t - Math.sin(t * Math.PI) * arcHeight;

    // Trail
    const prevT = Math.max(0, t - 0.08);
    const px = shell.fromX + (shell.toX - shell.fromX) * prevT;
    const py =
      shell.fromY +
      (shell.toY - shell.fromY) * prevT -
      Math.sin(prevT * Math.PI) * arcHeight;

    ctx.strokeStyle =
      shell.side === 'SEA_TO_LAND'
        ? 'rgba(255, 214, 92, 0.75)'
        : 'rgba(255, 118, 84, 0.8)';
    ctx.lineWidth = shell.caliber === 'HEAVY' ? 2.8 : 1.8;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(x, y);
    ctx.stroke();

    ctx.fillStyle = shell.side === 'SEA_TO_LAND' ? '#fff2a6' : '#ff9f7f';
    ctx.beginPath();
    ctx.arc(x, y, shell.caliber === 'HEAVY' ? 3.6 : 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // 7) DRAW AIR SQUADRONS (Both Fleet Carrier & Land-Based!)
  for (const sq of sim.squadrons) {
    ctx.save();
    ctx.translate(sq.x, sq.y);
    const destX = sq.state === 'EGRESS' ? sq.originX : sq.targetX;
    const destY = sq.state === 'EGRESS' ? sq.originY : sq.targetY;
    const angle = Math.atan2(destY - sq.y, destX - sq.x);

    // Shadow slightly offset below aircraft
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.arc(5, 12, sq.role === 'BOMBER' ? 7 : 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(angle);
    const planeColor =
      sq.side === 'FLEET'
        ? sq.role === 'FIGHTER'
          ? '#ffe082'
          : '#ffab40'
        : sq.role === 'FIGHTER'
        ? '#90caf9'
        : '#ef5350';

    // Draw 3-plane V formation
    const offsets = [
      [0, 0],
      [-9, -7],
      [-9, 7],
    ];
    ctx.fillStyle = planeColor;
    for (const [ox, oy] of offsets) {
      ctx.beginPath();
      ctx.moveTo(ox + 7, oy);
      ctx.lineTo(ox - 5, oy - 4);
      ctx.lineTo(ox - 3, oy);
      ctx.lineTo(ox - 5, oy + 4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Plane count badge
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${sq.role === 'FIGHTER' ? 'F' : 'B'}${sq.planes}`, sq.x, sq.y - 11);
  }

  // 8) DRAW EFFECTS (Explosions, Water Splashes, AA Flak, Dogfight Sparks, Muzzle Flash)
  for (const ef of sim.effects) {
    const progress = ef.age / Math.max(0.01, ef.maxAge);
    const alpha = Math.max(0, 1 - progress);
    const r = ef.radius * (0.4 + progress * 0.9);

    if (ef.type === 'EXPLOSION') {
      ctx.fillStyle = `rgba(255, 130, 40, ${alpha * 0.85})`;
      ctx.beginPath();
      ctx.arc(ef.x, ef.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255, 240, 160, ${alpha})`;
      ctx.beginPath();
      ctx.arc(ef.x, ef.y, r * 0.45, 0, Math.PI * 2);
      ctx.fill();
    } else if (ef.type === 'SPLASH') {
      ctx.strokeStyle = `rgba(220, 245, 255, ${alpha * 0.9})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ef.x, ef.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha * 0.7})`;
      ctx.fillRect(ef.x - 2, ef.y - r * 1.4, 4, r * 1.4);
    } else if (ef.type === 'FLAK') {
      ctx.fillStyle = `rgba(45, 45, 45, ${alpha * 0.85})`;
      ctx.beginPath();
      ctx.arc(ef.x, ef.y, r * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255, 200, 90, ${alpha * 0.7})`;
      ctx.beginPath();
      ctx.arc(ef.x, ef.y, r * 0.3, 0, Math.PI * 2);
      ctx.fill();
    } else if (ef.type === 'DOGFIGHT') {
      ctx.strokeStyle = `rgba(255, 235, 130, ${alpha})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(ef.x - r, ef.y - r * 0.5);
      ctx.lineTo(ef.x + r, ef.y + r * 0.5);
      ctx.moveTo(ef.x + r, ef.y - r * 0.5);
      ctx.lineTo(ef.x - r, ef.y + r * 0.5);
      ctx.stroke();
    } else if (ef.type === 'MUZZLE') {
      ctx.fillStyle = `rgba(255, 225, 120, ${alpha})`;
      ctx.beginPath();
      ctx.arc(ef.x, ef.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}
