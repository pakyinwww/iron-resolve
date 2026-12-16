import React, { useEffect, useRef, useState } from 'react';
import { Crosshair, Flame, Moon, Plane, Shield, Swords, Target, Wind } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { canEnterLandPhase } from '../../engine/battle';
import { getShipNameByString, getWeatherLabel } from '../../i18n/helpers';
import { useGameStore } from '../../store/gameStore';
import { BattleState, FACTION_META, LandTactic, TacticalStance } from '../../types/game';
import { AmphibiousTacticalStage } from './AmphibiousTacticalStage';
import { AirstrikeTacticalStage } from './AirstrikeTacticalStage';

export const BattleModal: React.FC = () => {
  const { t } = useTranslation();
  const state = useGameStore();
  const battle = state.activeBattle;
  const stepBattle = state.stepBattle;
  const finishBattle = state.finishBattle;

  const [selectedStance, setSelectedStance] = useState<TacticalStance>('ALL_OUT');
  const [selectedLandTactic, setSelectedLandTactic] = useState<LandTactic>('SHORE_BARRAGE');

  if (!battle) return null;

  const isOverland = battle.battleType === 'OVERLAND';
  const isShoreBombard = battle.battleType === 'SHORE_BOMBARD';
  const isAirstrike = battle.battleType === 'AIRSTRIKE';
  const isShell = battle.battleType === 'SHELL';
  const av = battle.airstrikeVisual ?? null;
  const sv = battle.shellVisual ?? null;
  const willEnterLand = battle.phase === 'SURFACE' && !isShell && canEnterLandPhase(state, battle);
  const showLandStep = isOverland || isShoreBombard || Boolean(battle.landBattle) || willEnterLand;
  const lb = battle.landBattle;
  const isInteractiveAmphib =
    battle.phase === 'LAND' && (lb?.mode === 'AMPHIBIOUS' || lb?.mode === 'SHORE_BOMBARD');
  const isInteractiveAirstrike =
    isAirstrike && battle.phase === 'AIR' && !battle.alreadyApplied;

  const headerTitle = isAirstrike
    ? t('battle.headerTitleAirstrike', { location: battle.locationName })
    : isShell
    ? t('battle.headerTitleShell', { location: battle.locationName })
    : isOverland
    ? t('battle.headerTitleOverland', { location: battle.locationName })
    : isShoreBombard
    ? t('battle.headerTitleShoreBombard', { location: battle.locationName })
    : t('battle.headerTitle', { location: battle.locationName });

  const stanceOptions: Array<{
    id: TacticalStance;
    label: string;
    desc: string;
    icon: React.FC<{ className?: string }>;
  }> = [
    {
      id: 'ALL_OUT',
      label: t('battle.stances.ALL_OUT.label'),
      desc: t('battle.stances.ALL_OUT.desc'),
      icon: Flame,
    },
    {
      id: 'CARRIER_STANDOFF',
      label: t('battle.stances.CARRIER_STANDOFF.label'),
      desc: t('battle.stances.CARRIER_STANDOFF.desc'),
      icon: Plane,
    },
    {
      id: 'NIGHT_TORPEDO',
      label: t('battle.stances.NIGHT_TORPEDO.label'),
      desc: t('battle.stances.NIGHT_TORPEDO.desc'),
      icon: Moon,
    },
    {
      id: 'RETREAT',
      label: t('battle.stances.RETREAT.label'),
      desc: t('battle.stances.RETREAT.desc'),
      icon: Wind,
    },
  ];

  const landTacticOptions: Array<{
    id: LandTactic;
    label: string;
    desc: string;
    icon: React.FC<{ className?: string }>;
  }> = [
    {
      id: 'SHORE_BARRAGE',
      label: t('battle.landTactics.SHORE_BARRAGE.label'),
      desc: t('battle.landTactics.SHORE_BARRAGE.desc'),
      icon: Flame,
    },
    {
      id: 'AIR_SUPPORT',
      label: t('battle.landTactics.AIR_SUPPORT.label'),
      desc: t('battle.landTactics.AIR_SUPPORT.desc'),
      icon: Plane,
    },
    {
      id: 'ENCIRCLE',
      label: t('battle.landTactics.ENCIRCLE.label'),
      desc: t('battle.landTactics.ENCIRCLE.desc'),
      icon: Target,
    },
    {
      id: 'WITHDRAW',
      label: t('battle.landTactics.WITHDRAW.label'),
      desc: t('battle.landTactics.WITHDRAW.desc'),
      icon: Wind,
    },
  ];

  const phaseSteps = isAirstrike
    ? ([
        { id: 'AIR', label: t('battle.phases.AIRSTRIKE_RAID') },
        { id: 'RESULT', label: t('battle.phases.RESULT') },
      ] as const)
    : isShell
    ? ([
        { id: 'SURFACE', label: t('battle.phases.SHELL_ACTION') },
        { id: 'RESULT', label: t('battle.phases.RESULT') },
      ] as const)
    : isShoreBombard
    ? ([
        { id: 'LAND', label: t('battle.phases.SHORE_BOMBARD') },
        { id: 'RESULT', label: t('battle.phases.RESULT') },
      ] as const)
    : isOverland
    ? ([
        { id: 'LAND', label: t('battle.phases.LAND') },
        { id: 'RESULT', label: t('battle.phases.RESULT') },
      ] as const)
    : showLandStep
    ? ([
        { id: 'RECON', label: t('battle.phases.RECON') },
        { id: 'AIR', label: t('battle.phases.AIR') },
        { id: 'SURFACE', label: t('battle.phases.SURFACE') },
        { id: 'LAND', label: t('battle.phases.LAND') },
        { id: 'RESULT', label: t('battle.phases.RESULT') },
      ] as const)
    : ([
        { id: 'RECON', label: t('battle.phases.RECON') },
        { id: 'AIR', label: t('battle.phases.AIR') },
        { id: 'SURFACE', label: t('battle.phases.SURFACE') },
        { id: 'RESULT', label: t('battle.phases.RESULT') },
      ] as const);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs">
      <div className="dossier-panel flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg">
        {/* Top Header */}
        <div className="dossier-header flex items-center justify-between px-5 py-3">
          <div className="flex items-center gap-2.5">
            <Crosshair className="h-5 w-5 text-[#f07b85]" />
            <div>
              <h2 className="text-base font-bold tracking-wider">
                {headerTitle}
              </h2>
              <p className="text-[11px] text-[#b8c7d9]">
                {t('battle.headerMeta', {
                  weather: getWeatherLabel(battle.weather),
                  recon:
                    battle.reconWinner === 'TIE' ? t('battle.reconTie') : battle.reconWinner,
                })}
              </p>
            </div>
          </div>

          {/* Phase Stepper */}
          <div className="flex items-center gap-1.5 font-mono text-[11px]">
            {phaseSteps.map((p) => (
              <span
                key={p.id}
                className={`rounded px-2 py-0.5 font-bold ${
                  battle.phase === p.id
                    ? 'bg-[#c5a059] text-[#102136]'
                    : 'bg-white/10 text-[#9eb5cc]'
                }`}
              >
                {p.label}
              </span>
            ))}
          </div>
        </div>

        {/* Animated Battle Canvas Stage OR Interactive Tactical Stage */}
        {isInteractiveAmphib ? (
          <AmphibiousTacticalStage battle={battle} />
        ) : isInteractiveAirstrike ? (
          <AirstrikeTacticalStage battle={battle} />
        ) : (
          <div className="relative h-56 w-full shrink-0 border-b-2 border-[#8c6d3f] bg-[#0b1c2e]">
            <BattleStageCanvas battle={battle} />
            {av && (
              <div className="pointer-events-none absolute inset-x-0 top-2 flex flex-wrap items-center justify-between gap-2 px-4 font-mono text-[11px] text-[#f6ebd4]">
                <div className="rounded bg-[#102136]/85 px-2.5 py-1 shadow">
                  <span className="font-bold text-[#f0c772]">
                    {t('battle.airstrikeHud.sortie', {
                      faction: battle.attackerFaction,
                      f: av.fighters,
                      db: av.diveBombers,
                      tb: av.torpedoBombers,
                    })}
                  </span>
                </div>
                <div className="rounded bg-[#7f1c29]/85 px-2.5 py-1 font-bold shadow">
                  {t('battle.airstrikeHud.raidTitle')}
                </div>
                <div className="rounded bg-[#102136]/85 px-2.5 py-1 shadow">
                  <span className="font-bold text-[#9bd1ff]">
                    {t('battle.airstrikeHud.damage', {
                      dmg: av.totalDamage,
                      lost: av.planesLost,
                    })}
                  </span>
                </div>
              </div>
            )}
            {sv && (
              <div className="pointer-events-none absolute inset-x-0 top-2 flex flex-wrap items-center justify-between gap-2 px-4 font-mono text-[11px] text-[#f6ebd4]">
                <div className="rounded bg-[#102136]/85 px-2.5 py-1 shadow">
                  <span className="font-bold text-[#f0c772]">{sv.sourceName}</span>
                </div>
                <div className="rounded bg-[#7f1c29]/85 px-2.5 py-1 font-bold shadow">
                  {t('battle.shellHud.title')}
                </div>
                <div className="rounded bg-[#102136]/85 px-2.5 py-1 shadow">
                  <span className="font-bold text-[#9bd1ff]">
                    {t('battle.shellHud.damage', {
                      dmg: sv.totalDamage,
                      counter: sv.counterDamage,
                    })}
                  </span>
                </div>
              </div>
            )}
            {lb && (battle.phase === 'LAND' || isOverland || battle.phase === 'RESULT') && (
              <div className="pointer-events-none absolute inset-x-0 top-2 flex items-center justify-between px-4 font-mono text-[11px] text-[#f6ebd4]">
                <div className="rounded bg-[#102136]/80 px-2.5 py-1 shadow">
                  <span className="font-bold text-[#f0c772]">
                    {t('battle.landHud.attacker', {
                      faction: battle.attackerFaction,
                      cur: lb.attackerTroops,
                      max: lb.attackerMaxTroops,
                    })}
                  </span>
                </div>
                <div className="rounded bg-[#7f1c29]/85 px-2.5 py-1 font-bold shadow">
                  {t('battle.landHud.round', {
                    round: lb.round,
                    max: lb.maxRounds,
                    mode: t(`battle.landMode.${lb.mode}`),
                  })}
                </div>
                <div className="rounded bg-[#102136]/80 px-2.5 py-1 shadow">
                  <span className="font-bold text-[#9bd1ff]">
                    {t('battle.landHud.defender', {
                      faction: battle.defenderFaction,
                      cur: lb.defenderTroops,
                      fort: lb.fortHp,
                    })}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Middle: Ship Lists / Ground Forces & Combat Log */}
        <div className="grid flex-1 grid-cols-1 gap-3 overflow-y-auto p-4 text-xs lg:grid-cols-12">
          {/* Attacker Fleet / Ground Assault Force */}
          <div className="rounded border border-[#8c6d3f]/40 bg-[#fffaf0] p-3 lg:col-span-4">
            <div className="mb-2 flex items-center justify-between font-bold text-[#102136]">
              <span>{t('battle.attacker', { faction: battle.attackerFaction })}</span>
              {!isOverland && battle.attackerShips.length > 0 && (
                <span className="font-mono text-[10px]">
                  {t('battle.aliveCount', {
                    alive: battle.attackerShips.filter((s) => !s.sunk).length,
                    total: battle.attackerShips.length,
                  })}
                </span>
              )}
            </div>
            {av && (
              <div className="mb-2.5 rounded border border-[#8c2d38]/40 bg-[#fdf4f3] p-2">
                <div className="flex items-center justify-between font-bold text-[#7f1c29]">
                  <span className="flex items-center gap-1">
                    <Plane className="h-3.5 w-3.5" />
                    {av.sourceName}
                  </span>
                  <span className="font-mono text-[10px]">
                    ✈ {av.fighters + av.diveBombers + av.torpedoBombers}
                  </span>
                </div>
                {av.modelSummary && (
                  <div className="mt-1 text-[10px] text-[#5e4d36]">
                    {t('battle.airstrikeHud.models', { models: av.modelSummary })}
                  </div>
                )}
                <div className="mt-1 font-mono text-[10px] text-[#7f1c29]">
                  {t('battle.airstrikeHud.damage', { dmg: av.totalDamage, lost: av.planesLost })}
                </div>
              </div>
            )}
            {lb && (
              <div className="mb-2.5 rounded border border-[#8c2d38]/40 bg-[#fdf4f3] p-2">
                <div className="flex items-center justify-between font-bold text-[#7f1c29]">
                  <span className="flex items-center gap-1">
                    <Swords className="h-3.5 w-3.5" />
                    {t('battle.landCard.assaultForce')}
                  </span>
                  <span className="font-mono text-[10px]">
                    {lb.attackerTroops}/{lb.attackerMaxTroops}
                  </span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded bg-[#e2cfc8]">
                  <div
                    className="h-full bg-[#b82936] transition-all"
                    style={{
                      width: `${Math.round((lb.attackerTroops / Math.max(1, lb.attackerMaxTroops)) * 100)}%`,
                    }}
                  />
                </div>
                <div className="mt-1.5 flex justify-between font-mono text-[10px] text-[#5e4d36]">
                  <span>
                    {lb.mode === 'AMPHIBIOUS'
                      ? t('battle.landCard.navalSupport', { val: lb.navalSupportPower })
                      : t('battle.landCard.artilleryReady')}
                  </span>
                  <span>{t('battle.landCard.airSupport', { val: lb.airSupportPower })}</span>
                </div>
              </div>
            )}
            <div className="space-y-1.5">
              {battle.attackerShips.map((s) => (
                <div
                  key={s.shipId}
                  className={`rounded border px-2 py-1 ${
                    s.sunk
                      ? 'border-[#b82936]/50 bg-[#fce8ea] line-through opacity-75'
                      : 'border-[#8c6d3f]/30 bg-white'
                  }`}
                >
                  <div className="flex justify-between font-bold">
                    <span>
                      [{s.shipClass}] {getShipNameByString(s.name)}
                    </span>
                    <span className="font-mono text-[10px]">
                      {s.sunk ? t('battle.sunk') : `${s.hp}/${s.maxHp}`}
                    </span>
                  </div>
                  <div className="mt-0.5 h-1.5 overflow-hidden rounded bg-[#ddd0b6]">
                    <div
                      className="h-full bg-[#3a6b4c]"
                      style={{ width: `${Math.round((s.hp / s.maxHp) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Center Combat Log */}
          <div className="flex flex-col rounded border border-[#8c6d3f]/50 bg-[#faf3e3] p-3 lg:col-span-4">
            <div className="mb-2 flex items-center gap-1.5 font-bold text-[#102136]">
              <Shield className="h-4 w-4 text-[#8c6d3f]" />
              {t('battle.combatLogTitle')}
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto pr-1 text-[11px] leading-relaxed">
              {battle.logs.map((entry, idx) => (
                <div
                  key={idx}
                  className={`rounded border-l-3 px-2 py-1 ${
                    entry.highlight === 'CRITICAL'
                      ? 'border-[#b82936] bg-[#fce8ea] font-bold text-[#7f1c29]'
                      : entry.highlight === 'IJN'
                      ? 'border-[#b82936] bg-white text-[#2e231c]'
                      : entry.highlight === 'USN'
                      ? 'border-[#1f6aa5] bg-white text-[#1c2833]'
                      : 'border-[#8c6d3f] bg-[#f4ead5] text-[#3d3428]'
                  }`}
                >
                  {entry.text}
                </div>
              ))}
            </div>
          </div>

          {/* Defender Fleet / Base */}
          <div className="rounded border border-[#8c6d3f]/40 bg-[#fffaf0] p-3 lg:col-span-4">
            <div className="mb-2 flex items-center justify-between font-bold text-[#102136]">
              <span>{t('battle.defender', { faction: battle.defenderFaction })}</span>
              {!isOverland && battle.defenderShips.length > 0 && (
                <span className="font-mono text-[10px]">
                  {t('battle.aliveCount', {
                    alive: battle.defenderShips.filter((s) => !s.sunk).length,
                    total: battle.defenderShips.length,
                  })}
                </span>
              )}
            </div>
            {av && (
              <div className="mb-2.5 space-y-1 rounded border border-[#1f6aa5]/40 bg-[#f2f7fc] p-2 text-[10px]">
                <div className="font-bold text-[#102136]">{av.targetName}</div>
                <div className="font-mono text-[#1f6aa5]">
                  {t('battle.airstrikeHud.enemyCap', {
                    faction: battle.defenderFaction,
                    cap: av.enemyFighters,
                    downed: av.enemyPlanesLost,
                  })}
                </div>
                {av.targetKind === 'BASE' && (
                  <div className="font-mono text-[#7f1c29]">
                    {t('battle.airstrikeHud.baseImpact', {
                      fuel: av.fuelBurned,
                      ammo: av.ammoBurned,
                      garrison: av.garrisonDamage,
                    })}
                  </div>
                )}
              </div>
            )}
            {lb && (
              <div className="mb-2.5 space-y-1.5 rounded border border-[#1f6aa5]/40 bg-[#f2f7fc] p-2">
                <div>
                  <div className="flex justify-between font-bold text-[#102136]">
                    <span>{t('battle.landCard.garrison')}</span>
                    <span className="font-mono text-[10px]">
                      {lb.defenderTroops}/{lb.defenderMaxTroops}
                    </span>
                  </div>
                  <div className="mt-0.5 h-2 overflow-hidden rounded bg-[#cfdce8]">
                    <div
                      className="h-full bg-[#1f6aa5] transition-all"
                      style={{
                        width: `${Math.round((lb.defenderTroops / Math.max(1, lb.defenderMaxTroops)) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between font-bold text-[#5e4d36]">
                    <span>{t('battle.landCard.fortification')}</span>
                    <span className="font-mono text-[10px]">
                      {lb.fortHp}/{lb.maxFortHp}
                    </span>
                  </div>
                  <div className="mt-0.5 h-1.5 overflow-hidden rounded bg-[#dcd3c0]">
                    <div
                      className="h-full bg-[#8c6d3f] transition-all"
                      style={{
                        width: `${Math.round((lb.fortHp / Math.max(1, lb.maxFortHp)) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            )}
            {battle.defenderShips.length === 0 && !lb && !av ? (
              <div className="rounded bg-[#efe4cc] p-3 text-center text-[11px] text-[#5e4d36]">
                {t('battle.noDefendingFleet')}
                {battle.garrisonDamageDealt > 0 && (
                  <div className="mt-1 font-bold text-[#8c1925]">
                    {t('battle.garrisonLoss', { dmg: battle.garrisonDamageDealt })}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-1.5">
                {battle.defenderShips.map((s) => (
                  <div
                    key={s.shipId}
                    className={`rounded border px-2 py-1 ${
                      s.sunk
                        ? 'border-[#b82936]/50 bg-[#fce8ea] line-through opacity-75'
                        : 'border-[#8c6d3f]/30 bg-white'
                    }`}
                  >
                    <div className="flex justify-between font-bold">
                      <span>
                        [{s.shipClass}] {getShipNameByString(s.name)}
                      </span>
                      <span className="font-mono text-[10px]">
                        {s.sunk ? t('battle.sunk') : `${s.hp}/${s.maxHp}`}
                      </span>
                    </div>
                    <div className="mt-0.5 h-1.5 overflow-hidden rounded bg-[#ddd0b6]">
                      <div
                        className="h-full bg-[#1f6aa5]"
                        style={{ width: `${Math.round((s.hp / s.maxHp) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Bottom Command Controls */}
        <div className="border-t border-[#8c6d3f]/50 bg-[#e8dcc0] px-5 py-3">
          {battle.phase === 'AIR' && !isAirstrike && (
            <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {stanceOptions.map((opt) => {
                const Icon = opt.icon;
                const active = selectedStance === opt.id;
                return (
                  <button
                    key={opt.id}
                    onClick={() => setSelectedStance(opt.id)}
                    className={`rounded border-2 p-2 text-left transition-all ${
                      active
                        ? 'border-[#102136] bg-[#102136] text-[#f6ebd4]'
                        : 'border-[#8c6d3f]/50 bg-[#fffaf0] text-[#1c1a17] hover:border-[#102136]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <Icon className="h-3.5 w-3.5 text-[#c5a059]" />
                      {opt.label}
                    </div>
                    <div
                      className={`mt-0.5 text-[10px] ${
                        active ? 'text-[#b8c7d9]' : 'text-[#5e4d36]'
                      }`}
                    >
                      {opt.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {battle.phase === 'LAND' && !isInteractiveAmphib && (
            <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {landTacticOptions.map((opt) => {
                const Icon = opt.icon;
                const active = selectedLandTactic === opt.id;
                return (
                  <button
                    key={opt.id}
                    onClick={() => setSelectedLandTactic(opt.id)}
                    className={`rounded border-2 p-2 text-left transition-all ${
                      active
                        ? 'border-[#7f1c29] bg-[#7f1c29] text-[#f6ebd4]'
                        : 'border-[#8c6d3f]/50 bg-[#fffaf0] text-[#1c1a17] hover:border-[#7f1c29]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <Icon className="h-3.5 w-3.5 text-[#f0c772]" />
                      {opt.label}
                    </div>
                    <div
                      className={`mt-0.5 text-[10px] ${
                        active ? 'text-[#f3d4d8]' : 'text-[#5e4d36]'
                      }`}
                    >
                      {opt.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex items-center justify-end gap-3">
            {battle.phase === 'RECON' && (
              <button
                onClick={() => stepBattle()}
                className="brass-btn rounded px-6 py-2 text-sm shadow"
              >
                {t('battle.btnToAir')}
              </button>
            )}
            {battle.phase === 'AIR' && !isAirstrike && (
              <button
                onClick={() => stepBattle(selectedStance)}
                className="crimson-btn rounded px-6 py-2 text-sm shadow"
              >
                {t('battle.btnToSurface', {
                  stance: stanceOptions.find((o) => o.id === selectedStance)?.label ?? '',
                })}
              </button>
            )}
            {battle.phase === 'AIR' && isAirstrike && !isInteractiveAirstrike && (
              <button
                onClick={() => stepBattle()}
                className="brass-btn rounded px-6 py-2 text-sm shadow"
              >
                {t('battle.btnToResult')}
              </button>
            )}
            {battle.phase === 'SURFACE' && (
              <button
                onClick={() => stepBattle()}
                className={
                  willEnterLand
                    ? 'crimson-btn rounded px-6 py-2 text-sm shadow'
                    : 'brass-btn rounded px-6 py-2 text-sm shadow'
                }
              >
                {willEnterLand ? t('battle.btnToLand') : t('battle.btnToResult')}
              </button>
            )}
            {battle.phase === 'LAND' && lb && !isInteractiveAmphib && (
              <button
                onClick={() => stepBattle(undefined, selectedLandTactic)}
                className="crimson-btn rounded px-6 py-2 text-sm shadow"
              >
                {t('battle.btnLandAssault', {
                  round: lb.round,
                  tactic: landTacticOptions.find((o) => o.id === selectedLandTactic)?.label ?? '',
                })}
              </button>
            )}
            {battle.phase === 'RESULT' && (
              <button
                onClick={() => finishBattle()}
                className="navy-btn rounded px-7 py-2 text-sm shadow"
              >
                {t('battle.btnFinish')}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ==================== ANIMATED BATTLE STAGE CANVAS ==================== */
const BattleStageCanvas: React.FC<{ battle: BattleState }> = ({ battle }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let frame = 0;
    let rafId = 0;

    const render = () => {
      frame += 1;
      const w = canvas.clientWidth || 900;
      const h = canvas.clientHeight || 224;
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Dedicated Air Strike Stage (Carrier or Land-Based Air Corps Raid)
      if (battle.battleType === 'AIRSTRIKE' && battle.airstrikeVisual) {
        const av = battle.airstrikeVisual;
        const atkColor = FACTION_META[battle.attackerFaction].color;
        const defColor = FACTION_META[battle.defenderFaction].color;

        // Sky backdrop
        const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.56);
        if (battle.weather === 'SQUALL') {
          skyGrad.addColorStop(0, '#1e2c3a');
          skyGrad.addColorStop(1, '#4c6070');
        } else if (battle.weather === 'CLOUDY') {
          skyGrad.addColorStop(0, '#274463');
          skyGrad.addColorStop(1, '#7c9cb5');
        } else {
          skyGrad.addColorStop(0, '#173759');
          skyGrad.addColorStop(0.6, '#487ca8');
          skyGrad.addColorStop(1, '#9abbd4');
        }
        ctx.fillStyle = skyGrad;
        ctx.fillRect(0, 0, w, h * 0.56);

        // Ocean backdrop
        const seaGrad = ctx.createLinearGradient(0, h * 0.56, 0, h);
        seaGrad.addColorStop(0, '#12385c');
        seaGrad.addColorStop(1, '#081b30');
        ctx.fillStyle = seaGrad;
        ctx.fillRect(0, h * 0.56, w, h * 0.44);

        // Moving ocean swells
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.lineWidth = 1;
        for (let i = 0; i < 5; i++) {
          const wy = h * 0.62 + i * 18;
          const offset = (frame * (0.45 + i * 0.1)) % 64;
          ctx.beginPath();
          ctx.moveTo(0, wy);
          for (let x = 0; x <= w; x += 64) {
            ctx.lineTo(x + offset - 64, wy + Math.sin((x + frame) * 0.05) * 2);
          }
          ctx.stroke();
        }

        // Left: Launch source (Carrier silhouette or Airbase runway)
        if (av.sourceKind === 'BASE') {
          ctx.fillStyle = '#4e5d3b';
          ctx.beginPath();
          ctx.moveTo(0, h * 0.56);
          ctx.lineTo(w * 0.22, h * 0.56);
          ctx.quadraticCurveTo(w * 0.25, h * 0.78, w * 0.16, h);
          ctx.lineTo(0, h);
          ctx.closePath();
          ctx.fill();
          // Runway strip
          ctx.fillStyle = '#33383d';
          ctx.fillRect(16, h * 0.69, w * 0.16, 11);
          ctx.strokeStyle = '#e8dcc0';
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.moveTo(22, h * 0.745);
          ctx.lineTo(16 + w * 0.15, h * 0.745);
          ctx.stroke();
          ctx.setLineDash([]);
          // Control tower
          ctx.fillStyle = atkColor;
          ctx.fillRect(28, h * 0.59, 14, 10);
          ctx.fillStyle = '#e8dcc0';
          ctx.fillRect(30, h * 0.55, 10, 4);
        } else {
          // Friendly aircraft carrier launching wave
          const cx = w * 0.12;
          const cy = h * 0.72;
          ctx.fillStyle = atkColor;
          ctx.beginPath();
          ctx.moveTo(cx - 34, cy + 6);
          ctx.lineTo(cx - 28, cy - 3);
          ctx.lineTo(cx + 30, cy - 3);
          ctx.lineTo(cx + 38, cy + 6);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#d6cdb8';
          ctx.fillRect(cx - 26, cy - 8, 52, 5);
          ctx.fillRect(cx + 8, cy - 16, 8, 8);
        }

        // Right: Target (Hostile Base or Hostile Fleet)
        if (av.targetKind === 'BASE') {
          // Island / coastal base with airfield, fuel tanks & AA batteries
          ctx.fillStyle = '#5d6342';
          ctx.beginPath();
          ctx.moveTo(w * 0.62, h * 0.56);
          ctx.lineTo(w, h * 0.56);
          ctx.lineTo(w, h);
          ctx.lineTo(w * 0.56, h);
          ctx.quadraticCurveTo(w * 0.64, h * 0.76, w * 0.62, h * 0.56);
          ctx.closePath();
          ctx.fill();

          // Enemy runway
          ctx.fillStyle = '#2d3238';
          ctx.fillRect(w * 0.68, h * 0.66, w * 0.24, 12);
          // Fuel tanks & hangars
          for (let i = 0; i < 3; i++) {
            const tx = w * 0.7 + i * 38;
            const ty = h * 0.78 + (i % 2) * 10;
            ctx.fillStyle = '#8b8378';
            ctx.fillRect(tx, ty, 20, 12);
            ctx.fillStyle = defColor;
            ctx.fillRect(tx + 2, ty - 4, 16, 4);
            // Fire & rising smoke from bombed depots
            const puffY = ty - 8 - ((frame * 0.8 + i * 21) % 34);
            ctx.fillStyle = 'rgba(30, 30, 30, 0.55)';
            ctx.beginPath();
            ctx.arc(tx + 10, puffY, 7 + ((frame + i * 9) % 7), 0, Math.PI * 2);
            ctx.fill();
            if ((frame + i * 11) % 18 < 10) {
              ctx.fillStyle = 'rgba(255, 130, 40, 0.8)';
              ctx.beginPath();
              ctx.arc(tx + 10, ty + 2, 6 + ((frame + i * 3) % 5), 0, Math.PI * 2);
              ctx.fill();
            }
          }
        } else {
          // Hostile fleet silhouettes under air attack
          const defCount = Math.max(1, Math.min(5, battle.defenderShips.length));
          for (let i = 0; i < defCount; i++) {
            const s = battle.defenderShips[i];
            const sx = w * 0.64 + i * 48;
            const sy = h * 0.67 + (i % 2) * 24;
            ctx.save();
            ctx.translate(sx, sy);
            if (s?.sunk) {
              ctx.rotate(-0.35);
              ctx.globalAlpha = 0.45;
            }
            ctx.fillStyle = s?.sunk ? '#3a3a3a' : defColor;
            ctx.beginPath();
            ctx.moveTo(-22, 5);
            ctx.lineTo(-18, -3);
            ctx.lineTo(16, -3);
            ctx.lineTo(24, 5);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = s?.sunk ? '#262626' : '#d6cdb8';
            ctx.fillRect(-8, -11, 16, 8);
            ctx.fillRect(-2, -17, 4, 6);
            if (!s || s.hp < s.maxHp * 0.85 || s.sunk) {
              const puffY = -14 - ((frame + i * 17) % 28);
              ctx.fillStyle = s?.sunk ? 'rgba(220,70,35,0.75)' : 'rgba(40,40,40,0.5)';
              ctx.beginPath();
              ctx.arc(0, puffY, 6 + ((frame + i * 5) % 6), 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          }
        }

        // AA tracers rising from target area
        ctx.strokeStyle = 'rgba(255, 224, 110, 0.55)';
        ctx.lineWidth = 1.4;
        for (let i = 0; i < 4; i++) {
          const phaseT = ((frame * 0.04 + i * 0.25) % 1);
          const ox = w * 0.68 + i * 44;
          const oy = h * 0.7;
          const tx = ox - 70 - i * 15;
          const ty = h * 0.18 + (i % 2) * 26;
          const curX = ox + (tx - ox) * phaseT;
          const curY = oy + (ty - oy) * phaseT;
          ctx.beginPath();
          ctx.moveTo(curX, curY);
          ctx.lineTo(curX + (ox - tx) * 0.14, curY + (oy - ty) * 0.14);
          ctx.stroke();
        }

        // AA Flak puffs in the sky
        for (let i = 0; i < 6; i++) {
          const fx = w * 0.48 + ((i * 89 + Math.floor(frame / 16) * 53) % (w * 0.38));
          const fy = 26 + ((i * 23) % 68);
          const puffR = 4 + ((frame + i * 7) % 9);
          ctx.fillStyle = puffR < 7 ? 'rgba(255, 190, 75, 0.7)' : 'rgba(45, 45, 45, 0.55)';
          ctx.beginPath();
          ctx.arc(fx, fy, puffR, 0, Math.PI * 2);
          ctx.fill();
        }

        // Escort Fighters & Enemy CAP dogfighting high
        const fighterCount = Math.min(4, Math.max(1, Math.ceil(av.fighters / 10)));
        for (let i = 0; i < fighterCount; i++) {
          const prog = ((frame * 2.8 + i * 130) % (w * 0.78)) / (w * 0.78);
          const fx = w * 0.12 + prog * (w * 0.74);
          const fy = 28 + (i % 3) * 14 + Math.sin(frame * 0.12 + i) * 6;
          ctx.fillStyle = '#f6ebd4';
          ctx.beginPath();
          ctx.moveTo(fx + 7, fy);
          ctx.lineTo(fx - 6, fy - 3);
          ctx.lineTo(fx - 6, fy + 3);
          ctx.closePath();
          ctx.fill();
        }
        if (av.enemyFighters > 0) {
          const capCount = Math.min(3, Math.max(1, Math.ceil(av.enemyFighters / 12)));
          for (let i = 0; i < capCount; i++) {
            const prog = ((frame * 2.4 + i * 140) % (w * 0.55)) / (w * 0.55);
            const ex = w * 0.88 - prog * (w * 0.52);
            const ey = 34 + i * 15 + Math.cos(frame * 0.11 + i) * 7;
            ctx.fillStyle = defColor;
            ctx.beginPath();
            ctx.moveTo(ex - 7, ey);
            ctx.lineTo(ex + 6, ey - 3);
            ctx.lineTo(ex + 6, ey + 3);
            ctx.closePath();
            ctx.fill();
          }
        }

        // Dive Bombers swooping down & dropping bombs
        if (av.diveBombers > 0) {
          const dbCount = Math.min(4, Math.max(1, Math.ceil(av.diveBombers / 10)));
          for (let i = 0; i < dbCount; i++) {
            const p = ((frame * 0.014 + i * 0.26) % 1);
            const bx = w * 0.2 + p * (w * 0.62);
            const diveArc = p < 0.55 ? 48 + i * 10 : 48 + i * 10 + Math.sin(((p - 0.55) / 0.45) * Math.PI) * 74;
            ctx.fillStyle = '#ffd27a';
            ctx.beginPath();
            ctx.moveTo(bx + 8, diveArc + (p > 0.55 && p < 0.78 ? 4 : 0));
            ctx.lineTo(bx - 6, diveArc - 4);
            ctx.lineTo(bx - 6, diveArc + 3);
            ctx.closePath();
            ctx.fill();

            // Bomb explosion near bottom of dive
            if (p > 0.72 && p < 0.88) {
              const exR = (p - 0.72) * 110;
              ctx.fillStyle = 'rgba(255, 140, 45, 0.78)';
              ctx.beginPath();
              ctx.arc(w * 0.72 + (i % 2) * 34, h * 0.7 + (i % 3) * 8, exR, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }

        // Torpedo Bombers skimming low over waves + white torpedo wakes
        if (av.torpedoBombers > 0) {
          const tbCount = Math.min(3, Math.max(1, Math.ceil(av.torpedoBombers / 12)));
          for (let i = 0; i < tbCount; i++) {
            const p = ((frame * 0.012 + i * 0.33) % 1);
            const tx = w * 0.16 + p * (w * 0.58);
            const ty = h * 0.52 + i * 9;
            ctx.fillStyle = '#e8f1ff';
            ctx.beginPath();
            ctx.moveTo(tx + 9, ty);
            ctx.lineTo(tx - 7, ty - 3);
            ctx.lineTo(tx - 7, ty + 3);
            ctx.closePath();
            ctx.fill();

            // Torpedo wake running toward target ships
            if (p > 0.45) {
              const wakeProg = (p - 0.45) / 0.55;
              const wxStart = w * 0.44 + i * 14;
              const wxEnd = wxStart + wakeProg * (w * 0.28);
              const wy = h * 0.72 + i * 12;
              ctx.strokeStyle = 'rgba(170, 235, 255, 0.7)';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(wxStart, wy);
              ctx.lineTo(wxEnd, wy);
              ctx.stroke();
              if (wakeProg > 0.85) {
                ctx.fillStyle = 'rgba(255, 210, 120, 0.85)';
                ctx.beginPath();
                ctx.arc(wxEnd, wy - 4, (wakeProg - 0.85) * 95, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }
        }

        rafId = requestAnimationFrame(render);
        return;
      }

      // Ground Combat Stage (Amphibious Beachhead or Overland Front)
      if (
        battle.landBattle &&
        (battle.phase === 'LAND' || battle.battleType === 'OVERLAND' || battle.phase === 'RESULT')
      ) {
        const lb = battle.landBattle;
        const isAmphib = lb.mode === 'AMPHIBIOUS';
        const atkColor = FACTION_META[battle.attackerFaction].color;
        const defColor = FACTION_META[battle.defenderFaction].color;
        const fortRatio = lb.fortHp / Math.max(1, lb.maxFortHp);

        // Sky
        const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.52);
        if (battle.weather === 'SQUALL') {
          skyGrad.addColorStop(0, '#2a333c');
          skyGrad.addColorStop(1, '#556068');
        } else {
          skyGrad.addColorStop(0, '#3a4a5e');
          skyGrad.addColorStop(0.65, '#8c6b52');
          skyGrad.addColorStop(1, '#c99466');
        }
        ctx.fillStyle = skyGrad;
        ctx.fillRect(0, 0, w, h * 0.52);

        // Distant ridge silhouette
        ctx.fillStyle = '#3c382c';
        ctx.beginPath();
        ctx.moveTo(0, h * 0.52);
        for (let x = 0; x <= w; x += 45) {
          const ridge = Math.sin(x * 0.012 + 1.2) * 14 + (x > w * 0.55 ? -16 : 4);
          ctx.lineTo(x, h * 0.5 + ridge);
        }
        ctx.lineTo(w, h * 0.55);
        ctx.lineTo(0, h * 0.55);
        ctx.closePath();
        ctx.fill();

        if (isAmphib) {
          // Left: Ocean, Right: Beach & Highland
          const seaGrad = ctx.createLinearGradient(0, h * 0.52, 0, h);
          seaGrad.addColorStop(0, '#163c5e');
          seaGrad.addColorStop(1, '#0c233a');
          ctx.fillStyle = seaGrad;
          ctx.fillRect(0, h * 0.52, w * 0.56, h * 0.48);

          // Beach shoreline
          ctx.fillStyle = '#c8ae7d';
          ctx.beginPath();
          ctx.moveTo(w * 0.46, h * 0.52);
          ctx.quadraticCurveTo(w * 0.54, h * 0.72, w * 0.42, h);
          ctx.lineTo(w, h);
          ctx.lineTo(w, h * 0.52);
          ctx.closePath();
          ctx.fill();

          // Highland grass behind beach
          ctx.fillStyle = '#53623d';
          ctx.beginPath();
          ctx.moveTo(w * 0.62, h * 0.52);
          ctx.quadraticCurveTo(w * 0.68, h * 0.74, w * 0.58, h);
          ctx.lineTo(w, h);
          ctx.lineTo(w, h * 0.52);
          ctx.closePath();
          ctx.fill();

          // Offshore support ship silhouette
          ctx.fillStyle = atkColor;
          ctx.fillRect(36, h * 0.6, 48, 8);
          ctx.fillStyle = '#d6cdb8';
          ctx.fillRect(50, h * 0.54, 18, 6);

          // Animated landing craft heading to beach
          const craftCount = Math.max(1, Math.min(4, Math.ceil(lb.attackerTroops / 180)));
          for (let i = 0; i < craftCount; i++) {
            const prog = ((frame * 0.65 + i * 38) % 140) / 140;
            const cx = w * 0.14 + prog * (w * 0.34);
            const cy = h * 0.64 + i * 16;
            // Wake
            ctx.strokeStyle = 'rgba(255,255,255,0.35)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(cx - 18, cy + 3);
            ctx.lineTo(cx - 4, cy + 3);
            ctx.stroke();
            // Craft hull
            ctx.fillStyle = atkColor;
            ctx.fillRect(cx - 8, cy - 2, 16, 6);
            ctx.fillStyle = '#f0e2c6';
            ctx.fillRect(cx - 4, cy - 5, 8, 3);
          }
        } else {
          // Overland continental battlefield terrain
          const groundGrad = ctx.createLinearGradient(0, h * 0.52, 0, h);
          groundGrad.addColorStop(0, '#5a6342');
          groundGrad.addColorStop(1, '#3b402c');
          ctx.fillStyle = groundGrad;
          ctx.fillRect(0, h * 0.52, w, h * 0.48);

          // Trenches / frontline craters
          ctx.strokeStyle = '#2a241b';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(w * 0.56, h * 0.55);
          ctx.quadraticCurveTo(w * 0.52, h * 0.76, w * 0.58, h * 0.96);
          ctx.stroke();

          // Advancing attacker armored/infantry columns on left
          const unitCount = Math.max(1, Math.min(5, Math.ceil(lb.attackerTroops / 140)));
          for (let i = 0; i < unitCount; i++) {
            const advance = Math.sin(frame * 0.03 + i) * 10;
            const ux = w * 0.16 + (i % 3) * 58 + advance;
            const uy = h * 0.64 + Math.floor(i / 3) * 32 + (i % 2) * 12;
            ctx.fillStyle = atkColor;
            ctx.fillRect(ux - 11, uy - 4, 22, 9);
            ctx.fillStyle = '#d6cdb8';
            ctx.fillRect(ux - 4, uy - 9, 10, 5);
            ctx.fillRect(ux + 5, uy - 7, 10, 2);
          }
        }

        // Defender Fortifications / Bunkers on the right
        const bunkerCount = Math.max(1, Math.min(3, Math.ceil(lb.maxFortHp / 170)));
        for (let i = 0; i < bunkerCount; i++) {
          const bx = w * 0.72 + (i % 2) * 54;
          const by = h * 0.62 + i * 24;
          ctx.fillStyle = fortRatio > 0.25 ? '#6e6a61' : '#3d3932';
          ctx.beginPath();
          ctx.moveTo(bx - 18, by + 8);
          ctx.lineTo(bx - 12, by - 6);
          ctx.lineTo(bx + 12, by - 6);
          ctx.lineTo(bx + 18, by + 8);
          ctx.closePath();
          ctx.fill();
          // Firing slit
          ctx.fillStyle = lb.defenderTroops > 0 && frame % 16 < 5 ? '#ffae42' : '#1a1a1a';
          ctx.fillRect(bx - 8, by - 2, 10, 3);
          // Defender flag / marker
          ctx.fillStyle = defColor;
          ctx.fillRect(bx + 10, by - 16, 10, 6);
          ctx.fillStyle = '#ddd';
          ctx.fillRect(bx + 9, by - 16, 1.5, 12);

          // Smoke if fort damaged
          if (fortRatio < 0.7) {
            const puffY = by - 10 - ((frame + i * 17) % 24);
            ctx.fillStyle = 'rgba(40,40,40,0.45)';
            ctx.beginPath();
            ctx.arc(bx, puffY, 6 + ((frame + i * 5) % 6), 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Active combat effects during LAND phase
        if (battle.phase === 'LAND') {
          // Artillery / Naval gunfire arcs
          const t = (frame % 42) / 42;
          const sx = w * 0.12 + (w * 0.64) * t;
          const sy = h * 0.64 - Math.sin(t * Math.PI) * 90;
          ctx.fillStyle = '#ffcf56';
          ctx.beginPath();
          ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
          ctx.fill();

          // Impact explosion near bunkers
          if (t > 0.86) {
            ctx.fillStyle = 'rgba(255, 130, 50, 0.78)';
            ctx.beginPath();
            ctx.arc(w * 0.75, h * 0.68, (t - 0.86) * 140, 0, Math.PI * 2);
            ctx.fill();
          }

          // Close air support aircraft
          if (lb.airSupportPower > 0 || lb.lastTactic === 'AIR_SUPPORT') {
            for (let i = 0; i < 3; i++) {
              const px = ((frame * 3.4 + i * 180) % (w - 60)) + 30;
              const py = 36 + i * 14 + Math.sin(frame * 0.08 + i) * 4;
              ctx.fillStyle = '#f5e6c8';
              ctx.beginPath();
              ctx.moveTo(px + 7, py);
              ctx.lineTo(px - 6, py - 3);
              ctx.lineTo(px - 6, py + 3);
              ctx.closePath();
              ctx.fill();
            }
          }
        }

        rafId = requestAnimationFrame(render);
        return;
      }

      // Sky & Ocean backdrop (day vs night battle)
      const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.48);
      if (battle.isNight) {
        skyGrad.addColorStop(0, '#040a14');
        skyGrad.addColorStop(1, '#0f2036');
      } else if (battle.weather === 'SQUALL') {
        skyGrad.addColorStop(0, '#2c3e50');
        skyGrad.addColorStop(1, '#4a6070');
      } else {
        skyGrad.addColorStop(0, '#1d3c5c');
        skyGrad.addColorStop(1, '#5d86a6');
      }
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h * 0.48);

      const seaGrad = ctx.createLinearGradient(0, h * 0.48, 0, h);
      seaGrad.addColorStop(0, battle.isNight ? '#071321' : '#133352');
      seaGrad.addColorStop(1, battle.isNight ? '#040911' : '#0a1c30');
      ctx.fillStyle = seaGrad;
      ctx.fillRect(0, h * 0.48, w, h * 0.52);

      // Subtle animated ocean waves
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 6; i++) {
        const wy = h * 0.54 + i * 18;
        const offset = ((frame * (0.4 + i * 0.1)) % 60);
        ctx.beginPath();
        ctx.moveTo(0, wy);
        for (let x = 0; x <= w; x += 60) {
          ctx.lineTo(x + offset - 60, wy + Math.sin((x + frame) * 0.05) * 2);
        }
        ctx.stroke();
      }

      // Draw Ship Silhouettes (Left = Attacker, Right = Defender)
      const drawFleetSilhouettes = (
        ships: BattleState['attackerShips'],
        isLeft: boolean,
        color: string
      ) => {
        const count = Math.min(6, ships.length);
        for (let i = 0; i < count; i++) {
          const s = ships[i];
          const x = isLeft ? 75 + i * 52 : w - 75 - i * 52;
          const y = h * 0.62 + (i % 2) * 26;

          ctx.save();
          ctx.translate(x, y);
          if (s.sunk) {
            ctx.rotate(isLeft ? 0.35 : -0.35);
            ctx.globalAlpha = 0.4;
          }

          // Hull silhouette
          ctx.fillStyle = s.sunk ? '#3a3a3a' : color;
          ctx.beginPath();
          ctx.moveTo(-20, 4);
          ctx.lineTo(-16, -3);
          ctx.lineTo(14, -3);
          ctx.lineTo(22, 4);
          ctx.closePath();
          ctx.fill();

          // Superstructure
          ctx.fillStyle = s.sunk ? '#2a2a2a' : '#d6cdb8';
          if (s.shipClass === 'CV' || s.shipClass === 'CVL') {
            ctx.fillRect(-14, -7, 28, 4);
            ctx.fillRect(4, -12, 5, 5);
          } else {
            ctx.fillRect(-7, -11, 14, 8);
            ctx.fillRect(-2, -16, 4, 5);
          }

          // Smoke / Fire if damaged
          if (s.hp < s.maxHp * 0.75) {
            const puffY = -14 - ((frame + i * 19) % 24);
            ctx.fillStyle = s.sunk ? 'rgba(220,60,40,0.75)' : 'rgba(210,210,210,0.45)';
            ctx.beginPath();
            ctx.arc(0, puffY, 5 + ((frame + i * 7) % 5), 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.restore();
        }
      };

      drawFleetSilhouettes(
        battle.attackerShips,
        true,
        FACTION_META[battle.attackerFaction].color
      );
      drawFleetSilhouettes(
        battle.defenderShips,
        false,
        FACTION_META[battle.defenderFaction].color
      );

      // Phase-specific dynamic effects
      if (battle.phase === 'AIR') {
        // Flying air squadrons & flak bursts
        for (let i = 0; i < 5; i++) {
          const px = ((frame * 3 + i * 140) % (w - 80)) + 40;
          const py = 28 + (i % 3) * 18 + Math.sin(frame * 0.08 + i) * 5;
          ctx.fillStyle = '#f5e6c8';
          ctx.beginPath();
          ctx.moveTo(px + 6, py);
          ctx.lineTo(px - 5, py - 3);
          ctx.lineTo(px - 5, py + 3);
          ctx.closePath();
          ctx.fill();
        }
        // Flak puffs
        for (let i = 0; i < 4; i++) {
          const fx = w * 0.25 + ((i * 173 + Math.floor(frame / 18) * 97) % (w * 0.5));
          const fy = 30 + ((i * 31) % 45);
          ctx.fillStyle = 'rgba(255, 196, 86, 0.55)';
          ctx.beginPath();
          ctx.arc(fx, fy, 4 + (frame % 8), 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (battle.phase === 'SURFACE' || battle.battleType === 'SHELL') {
        // Multi-salvo artillery shell arcs, muzzle flashes & impact splashes
        for (let s = 0; s < 3; s++) {
          const t = ((frame + s * 17) % 48) / 48;
          const sx = 130 + s * 28 + (w - 280) * t;
          const sy = h * 0.62 + (s % 2) * 14 - Math.sin(t * Math.PI) * (75 + s * 14);
          ctx.fillStyle = '#ffcf56';
          ctx.beginPath();
          ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
          ctx.fill();

          // Muzzle flash on left firing ships
          if (t < 0.14) {
            ctx.fillStyle = 'rgba(255, 225, 130, 0.85)';
            ctx.beginPath();
            ctx.arc(130 + s * 28, h * 0.6 + (s % 2) * 14, 9 * (1 - t / 0.14), 0, Math.PI * 2);
            ctx.fill();
          }

          // Impact explosion / water splash on right target ships
          if (t > 0.88) {
            const burst = (t - 0.88) * 115;
            ctx.fillStyle = s === 1 ? 'rgba(210, 238, 255, 0.78)' : 'rgba(255, 125, 45, 0.82)';
            ctx.beginPath();
            ctx.arc(w - 150 + s * 22, h * 0.63 + (s % 2) * 12, burst, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Return fire shell arc from defender
        const tDef = ((frame + 24) % 50) / 50;
        const sx2 = w - 140 - (w - 280) * tDef;
        const sy2 = h * 0.65 - Math.sin(tDef * Math.PI) * 75;
        ctx.fillStyle = '#ff7b54';
        ctx.beginPath();
        ctx.arc(sx2, sy2, 3.5, 0, Math.PI * 2);
        ctx.fill();

        // Torpedo wake line in water
        if (battle.isNight) {
          const tNight = (frame % 50) / 50;
          ctx.strokeStyle = 'rgba(130, 230, 255, 0.55)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(160, h * 0.78);
          ctx.lineTo(160 + tNight * (w - 320), h * 0.78);
          ctx.stroke();
        }
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [battle]);

  return <canvas ref={canvasRef} className="block h-full w-full" />;
};
