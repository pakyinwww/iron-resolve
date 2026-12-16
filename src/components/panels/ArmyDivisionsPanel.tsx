import React, { useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Navigation,
  Plane,
  Plus,
  Shield,
  Truck,
  Users,
  Wrench,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { getBaseTransportInfo } from '../../data/aircraft';
import { ALL_REGIMENT_TYPES, REGIMENT_SPECS } from '../../data/regiments';
import { estimateAirliftRisk } from '../../engine/airTransport';
import { getDivisionStats, MAX_REGIMENTS_PER_DIVISION } from '../../engine/army';
import { findLandRoute, LAND_LINES } from '../../engine/landTransport';
import { getDistance } from '../../engine/pathfinding';
import { getBaseName } from '../../i18n/helpers';
import { useGameStore } from '../../store/gameStore';
import { isHostile, RegimentType } from '../../types/game';
import { StandingOrderEditor } from './StandingOrderEditor';

export const ArmyDivisionsPanel: React.FC = () => {
  const { t } = useTranslation();
  const state = useGameStore();
  const {
    bases,
    factions,
    playerFaction,
    scenarioId,
    regiments,
    divisions,
    landLineStates,
    selectedDivisionId,
    selectDivision,
    setActivePanel,
    buildRegiment,
    createDivision,
    assignRegimentToDivision,
    dispatchDivision,
    setDivisionStandingOrder,
    launchAirborneOperation,
  } = state;

  const pf = factions[playerFaction];
  const friendlyBases = Object.values(bases)
    .filter((b) => b.faction === playerFaction)
    .sort((a, b) => (b.factoryLevel ?? 0) - (a.factoryLevel ?? 0) || b.strategicValue - a.strategicValue);

  const [buildBaseId, setBuildBaseId] = useState(friendlyBases[0]?.id ?? '');
  const [newDivName, setNewDivName] = useState('');
  const [dispatchTargets, setDispatchTargets] = useState<Record<string, string>>({});
  const [airborneTargets, setAirborneTargets] = useState<Record<string, string>>({});
  const [airborneEscort, setAirborneEscort] = useState(0);
  const [airborneMsg, setAirborneMsg] = useState<string | null>(null);
  const [expandedOrderDivId, setExpandedOrderDivId] = useState<string | null>(null);

  const activeBuildBase =
    friendlyBases.find((b) => b.id === buildBaseId) ?? friendlyBases[0] ?? null;

  const myDivisions = Object.values(divisions ?? {}).filter((d) => d.faction === playerFaction);
  const activeRegCount = Object.values(regiments ?? {}).filter(
    (r) => r.faction === playerFaction && r.status === 'ACTIVE'
  ).length;

  const selectedDiv = selectedDivisionId ? divisions?.[selectedDivisionId] ?? null : null;

  /* ==================== DIVISION DETAIL VIEW ==================== */
  if (selectedDiv) {
    const div = selectedDiv;
    const isFriendly = div.faction === playerFaction;
    const stats = getDivisionStats(div, regiments ?? {});
    const divRegs = div.regimentIds.map((id) => regiments?.[id]).filter(Boolean);
    const reserveHere =
      isFriendly && div.baseId
        ? Object.values(regiments ?? {}).filter(
            (r) =>
              r.faction === playerFaction &&
              r.status === 'ACTIVE' &&
              !r.divisionId &&
              r.baseId === div.baseId
          )
        : [];

    const reachableTargets =
      isFriendly && div.baseId
        ? Object.values(bases).filter((b) => {
            if (b.id === div.baseId) return false;
            if (isHostile(b.faction, playerFaction, scenarioId, state.warPairs)) {
              return LAND_LINES.some(
                (l) =>
                  !l.depot &&
                  ((l.from === div.baseId && l.to === b.id) || (l.to === div.baseId && l.from === b.id))
              );
            }
            if (b.faction === playerFaction) {
              return findLandRoute(bases, div.baseId!, b.id, playerFaction, landLineStates).length >= 2;
            }
            return false;
          })
        : [];

    const selectedTarget =
      dispatchTargets[div.id] && reachableTargets.some((b) => b.id === dispatchTargets[div.id])
        ? dispatchTargets[div.id]
        : reachableTargets[0]?.id ?? '';

    const originBase = div.baseId ? bases[div.baseId] : null;
    const originTransportInfo =
      originBase && stats.isAirborneCapable
        ? getBaseTransportInfo(originBase, pf.customAircraftModels)
        : null;
    const airborneReachableBases =
      isFriendly &&
      originBase &&
      originBase.airfieldLevel >= 1 &&
      stats.isAirborneCapable &&
      originTransportInfo &&
      originTransportInfo.totalTransports > 0
        ? Object.values(bases)
            .filter((b) => {
              if (b.id === originBase.id) return false;
              const eligibleFaction =
                b.faction === playerFaction || isHostile(b.faction, playerFaction, scenarioId, state.warPairs);
              if (!eligibleFaction) return false;
              const dist = getDistance(originBase.x, originBase.y, b.x, b.y);
              const inRange = getBaseTransportInfo(originBase, pf.customAircraftModels, dist);
              return inRange.totalTransports >= stats.requiredTransportsForAirdrop;
            })
            .sort(
              (a, b) =>
                getDistance(originBase.x, originBase.y, a.x, a.y) -
                getDistance(originBase.x, originBase.y, b.x, b.y)
            )
        : [];
    const selectedAirborneTargetId =
      airborneTargets[div.id] &&
      airborneReachableBases.some((b) => b.id === airborneTargets[div.id])
        ? airborneTargets[div.id]
        : (airborneReachableBases[0]?.id ?? '');
    const selectedAirborneTarget = selectedAirborneTargetId
      ? bases[selectedAirborneTargetId]
      : null;
    const airborneIsHostile = Boolean(
      selectedAirborneTarget &&
        isHostile(selectedAirborneTarget.faction, playerFaction, scenarioId, state.warPairs)
    );
    const airborneRisk =
      originBase && selectedAirborneTarget
        ? estimateAirliftRisk(state, originBase, selectedAirborneTarget, airborneEscort, airborneIsHostile)
        : null;

    const isOrderExpanded = expandedOrderDivId === div.id || Boolean(div.standingOrder?.enabled);

    return (
      <div className="space-y-4">
        <button
          onClick={() => setActivePanel('ARMY')}
          className="flex items-center gap-1 rounded border border-[#8c6d3f]/50 bg-[#faf3e3] px-2.5 py-1 text-[11px] font-bold text-[#102136] transition-colors hover:bg-[#efe4cc]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {t('army.backToList')}
        </button>

        <div className="rounded border border-[#3a6b4c]/50 bg-[#fffaf0] p-3 text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <h3
              className="flex items-center gap-1.5 text-base font-bold text-[#102136]"
              style={{ fontFamily: 'var(--font-serif)' }}
            >
              <Shield className="h-4 w-4 text-[#3a6b4c]" />
              {div.name}
              {stats.isAirborneCapable && (
                <span className="rounded bg-[#0284c7]/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#0369a1]">
                  {t('airlift.airborneBadge')}
                </span>
              )}
            </h3>
            <span className="rounded bg-[#3a6b4c]/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[#2b5239]">
              {div.baseId && bases[div.baseId]
                ? getBaseName(bases[div.baseId])
                : div.targetBaseId && bases[div.targetBaseId]
                ? t('army.marchingTo', {
                    base: getBaseName(bases[div.targetBaseId]),
                    days: Math.max(1, div.legDaysRemaining),
                  })
                : div.mission}
            </span>
          </div>

          <div className="mt-2.5 grid grid-cols-4 gap-1 rounded bg-[#f4f8f3] p-2 font-mono text-[10px] text-[#453a2c]">
            <div>
              HP {stats.hp}/{stats.maxHp}
            </div>
            <div>
              ORG {stats.org}/{stats.maxOrg}
            </div>
            <div className={(div.food ?? stats.maxFood) <= 0 ? 'font-bold text-[#b82936]' : ''}>
              {t('army.foodStat', {
                val: div.food ?? stats.maxFood,
                max: div.maxFood ?? stats.maxFood,
              })}
              {(div.food ?? stats.maxFood) <= 0 ? ` ${t('army.starvingBadge')}` : ''}
            </div>
            <div>{t('army.cargoCap', { cap: stats.cargoCapacity })}</div>
          </div>

          {/* Regiment badges */}
          <div className="mt-2.5 flex flex-wrap gap-1">
            {divRegs.map((r) => (
              <span
                key={r.id}
                className="rounded bg-[#efe4cc] px-1.5 py-0.5 font-mono text-[10px] text-[#3a2d1c]"
              >
                {t(`army.regTypes.${r.type}`)} ({r.hp}/{r.maxHp})
              </span>
            ))}
            <span className="font-mono text-[10px] text-[#7a6850]">
              [{div.regimentIds.length}/{MAX_REGIMENTS_PER_DIVISION}]
            </span>
          </div>

          {/* Assign reserve regiments */}
          {isFriendly &&
            div.baseId &&
            div.regimentIds.length < MAX_REGIMENTS_PER_DIVISION &&
            reserveHere.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1 border-t border-[#8c6d3f]/20 pt-2">
                {reserveHere.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => assignRegimentToDivision(r.id, div.id)}
                    className="brass-btn rounded px-1.5 py-0.5 text-[10px]"
                  >
                    + {t(`army.regTypes.${r.type}`)}
                  </button>
                ))}
              </div>
            )}

          {/* March / Attack dispatch */}
          {isFriendly && div.baseId && reachableTargets.length > 0 && (
            <div className="mt-2.5 flex items-center gap-1.5 border-t border-[#8c6d3f]/20 pt-2.5">
              <select
                value={selectedTarget}
                onChange={(e) =>
                  setDispatchTargets((prev) => ({ ...prev, [div.id]: e.target.value }))
                }
                className="flex-1 rounded border border-[#8c6d3f]/60 bg-white px-1.5 py-1 text-[11px]"
              >
                {reachableTargets.map((b) => (
                  <option key={b.id} value={b.id}>
                    {isHostile(b.faction, playerFaction, scenarioId, state.warPairs) ? '[⚔] ' : '[→] '}
                    {getBaseName(b)}
                  </option>
                ))}
              </select>
              <button
                disabled={!selectedTarget}
                onClick={() => dispatchDivision(div.id, selectedTarget)}
                className="navy-btn flex items-center gap-1 rounded px-2 py-1 text-[10px] font-bold"
              >
                <Navigation className="h-3 w-3" />
                {t('army.dispatchBtn')}
              </button>
            </div>
          )}

          {/* Airborne Deployment / Assault for pure-Paratrooper divisions */}
          {isFriendly && div.baseId && stats.isAirborneCapable && originBase && (
            <div className="mt-2.5 space-y-1.5 rounded border border-[#0284c7]/40 bg-[#f0f9ff] p-2 text-[10px]">
              <div className="flex items-center justify-between font-bold text-[#0c4a6e]">
                <span className="flex items-center gap-1">
                  <Plane className="h-3.5 w-3.5 text-[#0284c7]" />
                  {t('airlift.airbornePanelTitle')}
                </span>
                <span className="font-mono text-[9px]">
                  {t('airlift.airborneReqTransports', {
                    have: originTransportInfo?.totalTransports ?? 0,
                    need: stats.requiredTransportsForAirdrop,
                  })}
                </span>
              </div>

              {originBase.airfieldLevel < 1 ? (
                <div className="text-[9px] text-[#8c1925]">{t('airlift.airborneNeedAirfield')}</div>
              ) : airborneReachableBases.length === 0 ? (
                <div className="text-[9px] text-[#475569]">
                  {t('airlift.airborneNeedTransports', {
                    need: stats.requiredTransportsForAirdrop,
                  })}
                </div>
              ) : (
                <>
                  <select
                    value={selectedAirborneTargetId}
                    onChange={(e) => {
                      setAirborneTargets((prev) => ({ ...prev, [div.id]: e.target.value }));
                      setAirborneMsg(null);
                    }}
                    className="w-full rounded border border-[#0284c7]/50 bg-white px-1.5 py-1 text-[10px]"
                  >
                    {airborneReachableBases.map((b) => (
                      <option key={b.id} value={b.id}>
                        {isHostile(b.faction, playerFaction, scenarioId, state.warPairs)
                          ? `[⚔ ${t('airlift.airborneAssaultTag')}] `
                          : `[✈ ${t('airlift.airborneDeployTag')}] `}
                        {getBaseName(b)}
                      </option>
                    ))}
                  </select>

                  {originBase.landFighters > 0 && (
                    <div className="flex items-center justify-between text-[9px] text-[#334155]">
                      <span>{t('airlift.escortLabel', { max: originBase.landFighters })}</span>
                      <input
                        type="number"
                        min={0}
                        max={originBase.landFighters}
                        value={Math.min(airborneEscort, originBase.landFighters)}
                        onChange={(e) =>
                          setAirborneEscort(
                            Math.max(0, Math.min(originBase.landFighters, Number(e.target.value) || 0))
                          )
                        }
                        className="w-14 rounded border border-[#0284c7]/40 bg-white px-1.5 py-0.5 text-right font-mono text-[10px]"
                      />
                    </div>
                  )}

                  {airborneRisk && (
                    <div className="flex items-center justify-between font-mono text-[9px] text-[#334155]">
                      <span>
                        {airborneIsHostile
                          ? t('airlift.airborneAssaultHint')
                          : t('airlift.airborneDeployHint')}
                      </span>
                      <span
                        className={
                          airborneRisk.riskPct >= 20 ? 'font-bold text-[#b91c1c]' : 'text-[#0369a1]'
                        }
                      >
                        {t('airlift.riskLabel', { pct: airborneRisk.riskPct })}
                      </span>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={!selectedAirborneTarget}
                    onClick={() => {
                      if (!selectedAirborneTarget) return;
                      const res = launchAirborneOperation(
                        div.id,
                        selectedAirborneTarget.id,
                        Math.min(airborneEscort, originBase.landFighters)
                      );
                      if (res.ok) {
                        setAirborneMsg(
                          res.mode === 'DEPLOY'
                            ? t('airlift.deploySuccess', {
                                target: getBaseName(selectedAirborneTarget),
                              })
                            : res.captured
                              ? t('airlift.assaultSuccess', {
                                  target: getBaseName(selectedAirborneTarget),
                                })
                              : t('airlift.assaultFailed', {
                                  target: getBaseName(selectedAirborneTarget),
                                })
                        );
                      }
                    }}
                    className={`w-full rounded px-2 py-1 text-[10px] font-bold text-white ${
                      airborneIsHostile
                        ? 'bg-[#b82936] hover:bg-[#9e1f2b]'
                        : 'bg-[#0369a1] hover:bg-[#075985]'
                    }`}
                  >
                    {airborneIsHostile
                      ? t('airlift.launchAssaultBtn')
                      : t('airlift.launchDeployBtn')}
                  </button>
                </>
              )}

              {airborneMsg && (
                <div className="rounded bg-[#e0f2fe] px-2 py-1 text-[9px] font-semibold text-[#0c4a6e]">
                  {airborneMsg}
                </div>
              )}
            </div>
          )}

          {/* Standing Order toggle for Truck-equipped divisions */}
          {isFriendly && stats.cargoCapacity >= 500 && (
            <div className="mt-2.5 border-t border-[#8c6d3f]/20 pt-2.5">
              <button
                type="button"
                onClick={() =>
                  setExpandedOrderDivId((prev) => (prev === div.id ? null : div.id))
                }
                className="flex w-full items-center justify-between rounded bg-[#e8f2fa] px-2 py-1 text-[10px] font-bold text-[#1f6aa5]"
              >
                <span className="flex items-center gap-1">
                  <Truck className="h-3 w-3" />
                  {t('standingOrder.title')}
                </span>
                <span>
                  {div.standingOrder?.enabled
                    ? t('standingOrder.enabled')
                    : t('standingOrder.disabled')}
                </span>
              </button>
              {isOrderExpanded && (
                <div className="mt-1.5">
                  <StandingOrderEditor
                    faction={playerFaction}
                    currentBaseId={div.baseId}
                    eligibleBases={friendlyBases}
                    order={div.standingOrder}
                    onSave={(order) => setDivisionStandingOrder(div.id, order)}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  /* ==================== ARMY LIST VIEW ==================== */
  const buildingRegs = Object.values(regiments ?? {}).filter(
    (r) => r.faction === playerFaction && r.status === 'BUILDING'
  );
  const reserveRegsAtBuildBase = activeBuildBase
    ? Object.values(regiments ?? {}).filter(
        (r) =>
          r.faction === playerFaction &&
          r.status === 'ACTIVE' &&
          !r.divisionId &&
          r.baseId === activeBuildBase.id
      )
    : [];

  return (
    <div className="space-y-4">
      {/* Ground Forces Overview */}
      <div className="rounded border border-[#8c2d38]/50 bg-[#fdf3f2] p-3">
        <div className="flex items-center justify-between font-bold text-[#7f1c29]">
          <span className="flex items-center gap-1.5 text-sm">
            <Users className="h-4 w-4" />
            {t('panels.army.overviewTitle')}
          </span>
          <span className="font-mono text-xs">
            {t('army.listSummary', { divs: myDivisions.length, regs: activeRegCount })}
          </span>
        </div>
        <p className="mt-1.5 text-[11px] text-[#5c3633]">{t('army.listHint')}</p>
      </div>

      {/* Active Army Divisions List */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 font-bold text-[#102136]">
          <Shield className="h-4 w-4 text-[#3a6b4c]" />
          <span>{t('army.divisionsTitle', { count: myDivisions.length })}</span>
        </div>

        {myDivisions.length === 0 ? (
          <div className="rounded border border-[#8c6d3f]/30 bg-[#fffaf0] p-2.5 text-[11px] text-[#6b5a42]">
            {t('army.noDivisions')}
          </div>
        ) : (
          <div className="space-y-2">
            {myDivisions.map((div) => {
              const stats = getDivisionStats(div, regiments ?? {});
              const locLabel =
                div.baseId && bases[div.baseId]
                  ? getBaseName(bases[div.baseId])
                  : div.targetBaseId && bases[div.targetBaseId]
                  ? t('army.marchingTo', {
                      base: getBaseName(bases[div.targetBaseId]),
                      days: Math.max(1, div.legDaysRemaining),
                    })
                  : div.mission;
              const isStarving = (div.food ?? stats.maxFood) <= 0;

              return (
                <button
                  key={div.id}
                  onClick={() => selectDivision(div.id)}
                  className="group w-full rounded border border-[#3a6b4c]/45 bg-[#fffaf0] p-3 text-left transition-all hover:border-[#102136] hover:bg-[#faf3e3] hover:shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 truncate text-sm font-bold text-[#102136]">
                      <Shield className="h-4 w-4 shrink-0 text-[#3a6b4c]" />
                      <span className="truncate" style={{ fontFamily: 'var(--font-serif)' }}>
                        {div.name}
                      </span>
                    </span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="rounded bg-[#3a6b4c]/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#2b5239]">
                        {locLabel}
                      </span>
                      <ChevronRight className="h-4 w-4 text-[#8c6d3f] transition-transform group-hover:translate-x-0.5 group-hover:text-[#102136]" />
                    </div>
                  </div>

                  <div className="mt-1.5 grid grid-cols-4 gap-1 font-mono text-[10px] text-[#453a2c]">
                    <div>
                      HP {stats.hp}/{stats.maxHp}
                    </div>
                    <div>
                      ORG {stats.org}/{stats.maxOrg}
                    </div>
                    <div className={isStarving ? 'font-bold text-[#b82936]' : ''}>
                      {t('army.foodStat', {
                        val: div.food ?? stats.maxFood,
                        max: div.maxFood ?? stats.maxFood,
                      })}
                      {isStarving ? ` ${t('army.starvingBadge')}` : ''}
                    </div>
                    <div>{t('army.cargoCap', { cap: stats.cargoCapacity })}</div>
                  </div>

                  <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-[#6b5a42]">
                    <span>
                      [{div.regimentIds.length}/{MAX_REGIMENTS_PER_DIVISION}]
                    </span>
                    {div.standingOrder?.enabled && (
                      <span className="flex items-center gap-1 rounded bg-[#e8f2fa] px-1.5 py-0.5 font-sans text-[10px] font-bold text-[#1f6aa5]">
                        <Truck className="h-3 w-3" />
                        {t('standingOrder.enabled')}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Building Regiments Queue */}
      {buildingRegs.length > 0 && (
        <div className="rounded border border-[#8c6d3f]/40 bg-[#fffaf0] p-2.5 text-[11px]">
          <div className="mb-1.5 flex items-center gap-1 font-bold text-[#102136]">
            <Wrench className="h-3.5 w-3.5 text-[#8c6d3f]" />
            <span>{t('army.trainingQueue', { count: buildingRegs.length })}</span>
          </div>
          <div className="space-y-1 font-mono text-[10px]">
            {buildingRegs.map((r) => (
              <div key={r.id} className="flex justify-between rounded bg-[#efe4cc] px-2 py-1">
                <span>
                  {t(`army.regTypes.${r.type}`)} (
                  {r.baseId && bases[r.baseId] ? getBaseName(bases[r.baseId]) : ''})
                </span>
                <span className="text-[#8c1925]">
                  {t('panels.shipyard.daysLeft', { days: r.daysRemaining })}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recruit Regiments (Plan B: factoryLevel + local warehouse) */}
      <div className="rounded border border-[#8c6d3f]/50 bg-[#faf3e3] p-3 text-[11px]">
        <div className="mb-2 font-bold text-[#102136]">{t('army.recruitRegimentTitle')}</div>
        <select
          value={activeBuildBase?.id ?? ''}
          onChange={(e) => setBuildBaseId(e.target.value)}
          className="mb-2 w-full rounded border border-[#8c6d3f] bg-white px-2 py-1.5 text-xs"
        >
          {friendlyBases.map((b) => {
            const s = b.stockpile ?? { steel: 0, oil: 0, aluminum: 0 };
            return (
              <option key={b.id} value={b.id}>
                {t('army.factoryBaseOption', {
                  name: getBaseName(b),
                  factory: b.factoryLevel ?? 0,
                  steel: s.steel,
                  oil: s.oil,
                })}
              </option>
            );
          })}
        </select>

        <div className="space-y-1.5">
          {ALL_REGIMENT_TYPES.map((type: RegimentType) => {
            const spec = REGIMENT_SPECS[type];
            const stock = activeBuildBase?.stockpile ?? { steel: 0, oil: 0, aluminum: 0 };
            const hasFactory = (activeBuildBase?.factoryLevel ?? 0) >= spec.requiredFactoryLevel;
            const canAfford =
              activeBuildBase !== null &&
              hasFactory &&
              pf.resources.funds >= spec.buildCost.funds &&
              stock.steel >= spec.buildCost.steel &&
              stock.oil >= spec.buildCost.oil &&
              stock.aluminum >= spec.buildCost.aluminum;

            return (
              <div
                key={type}
                className="flex items-center justify-between gap-2 rounded border border-[#8c6d3f]/30 bg-[#fffaf0] px-2 py-1.5"
              >
                <div>
                  <div className="flex items-center gap-1.5 font-bold text-[#102136]">
                    <span>{t(`army.regTypes.${type}`)}</span>
                    <span
                      className={`rounded px-1 py-0.5 font-mono text-[9px] ${
                        hasFactory ? 'bg-[#e6dec8] text-[#102136]' : 'bg-[#8c1925]/15 text-[#8c1925]'
                      }`}
                    >
                      {t('army.reqFactory', { level: spec.requiredFactoryLevel })}
                    </span>
                  </div>
                  <div className="font-mono text-[9px] text-[#5e4d36]">
                    {t('army.regCostLine', {
                      funds: spec.buildCost.funds,
                      steel: spec.buildCost.steel,
                      oil: spec.buildCost.oil,
                      days: spec.buildDays,
                    })}
                  </div>
                </div>
                <button
                  disabled={!canAfford}
                  onClick={() => activeBuildBase && buildRegiment(type, activeBuildBase.id)}
                  className="brass-btn rounded px-2 py-1 text-[10px] font-bold disabled:opacity-45"
                >
                  {t('army.recruitBtn')}
                </button>
              </div>
            );
          })}
        </div>

        {/* Form New Division from reserve regiments */}
        {activeBuildBase && (
          <div className="mt-2.5 flex items-center gap-1.5 border-t border-[#8c6d3f]/30 pt-2">
            <input
              type="text"
              value={newDivName}
              onChange={(e) => setNewDivName(e.target.value)}
              placeholder={t('army.newDivPlaceholder')}
              className="flex-1 rounded border border-[#8c6d3f]/60 bg-white px-2 py-1 text-[11px]"
            />
            <button
              onClick={() => {
                createDivision(
                  newDivName,
                  activeBuildBase.id,
                  reserveRegsAtBuildBase.map((r) => r.id)
                );
                setNewDivName('');
              }}
              className="navy-btn flex items-center gap-1 rounded px-2 py-1 text-[10px] font-bold"
            >
              <Plus className="h-3 w-3" />
              {t('army.formDivBtn', { count: reserveRegsAtBuildBase.length })}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
