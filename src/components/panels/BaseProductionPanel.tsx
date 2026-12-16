import React, { useState } from 'react';
import {
  Anchor,
  Factory,
  Flame,
  Plane,
  Shield,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ALL_REGIMENT_TYPES, REGIMENT_SPECS } from '../../data/regiments';
import { SHIP_BLUEPRINTS } from '../../data/ships';
import {
  BASE_AIRCRAFT_PRODUCTION,
  BASE_SUPPLY_PRODUCTION,
  getRequiredIndustryLevelForShip,
  getRequiredPortLevel,
} from '../../engine/economy';
import { getFactionTechBonuses } from '../../engine/battle';
import {
  getBlueprintName,
  getShipClassLabel,
  getShipName,
} from '../../i18n/helpers';
import { useGameStore } from '../../store/gameStore';
import { Base, RegimentType } from '../../types/game';

type ProductionTab = 'SHIPYARD' | 'AIRCRAFT' | 'SUPPLIES' | 'ARMY';

interface BaseProductionPanelProps {
  base: Base;
}

export const BaseProductionPanel: React.FC<BaseProductionPanelProps> = ({ base }) => {
  const { t } = useTranslation();
  const playerFaction = useGameStore((s) => s.playerFaction);
  const factions = useGameStore((s) => s.factions);
  const ships = useGameStore((s) => s.ships);
  const regiments = useGameStore((s) => s.regiments);
  const buildShip = useGameStore((s) => s.buildShip);
  const recruitBaseAircraft = useGameStore((s) => s.recruitBaseAircraft);
  const produceBaseSupplies = useGameStore((s) => s.produceBaseSupplies);
  const buildRegiment = useGameStore((s) => s.buildRegiment);
  const buildCustomTankRegiment = useGameStore((s) => s.buildCustomTankRegiment);

  const [tab, setTab] = useState<ProductionTab>(base.portLevel >= 2 ? 'SHIPYARD' : 'SUPPLIES');
  const [customShipName, setCustomShipName] = useState('');

  const fState = factions[playerFaction];
  const stock = base.stockpile ?? { steel: 0, oil: 0, aluminum: 0 };
  const industryLv = base.industryLevel ?? 1;
  const factoryLv = base.factoryLevel ?? 0;
  const techBonuses = getFactionTechBonuses(fState.completedTechIds);
  const costMult = Math.max(0.5, 1 - techBonuses.productionCost / 100);
  const daysMult = Math.max(0.5, 1 - techBonuses.buildSpeed / 100);

  const dockShipsHere = Object.values(ships).filter(
    (s) =>
      s.faction === playerFaction &&
      s.baseId === base.id &&
      (s.status === 'BUILDING' || s.status === 'REPAIRING')
  );

  const buildingRegsHere = Object.values(regiments ?? {}).filter(
    (r) => r.faction === playerFaction && r.baseId === base.id && r.status === 'BUILDING'
  );

  const blueprints = [
    ...(fState.customShipBlueprints ?? []),
    ...SHIP_BLUEPRINTS.filter(
      (bp) =>
        bp.faction === playerFaction &&
        (!bp.requiredTechId || fState.completedTechIds.includes(bp.requiredTechId))
    ),
  ];
  const customTankBlueprints = fState.customTankBlueprints ?? [];

  const tabs: Array<{ id: ProductionTab; label: string; icon: React.FC<{ className?: string }> }> = [
    { id: 'SHIPYARD', label: t('panels.base.prodTabs.SHIPYARD'), icon: Anchor },
    { id: 'AIRCRAFT', label: t('panels.base.prodTabs.AIRCRAFT'), icon: Plane },
    { id: 'SUPPLIES', label: t('panels.base.prodTabs.SUPPLIES'), icon: Flame },
    { id: 'ARMY', label: t('panels.base.prodTabs.ARMY'), icon: Shield },
  ];

  return (
    <div className="rounded border border-[#8c6d3f]/50 bg-[#faf3e3] p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 font-bold text-[#102136]">
          <Factory className="h-4 w-4 text-[#8c6d3f]" />
          {t('panels.base.productionTitle')}
        </span>
        <span className="rounded bg-[#efe4cc] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#5e4d36]">
          {t('panels.base.industryBadge', { level: industryLv })}
        </span>
      </div>

      {/* Category Tabs */}
      <div className="mb-3 grid grid-cols-4 gap-1">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 rounded border px-1 py-1.5 text-[10px] font-bold transition-colors ${
                active
                  ? 'border-[#102136] bg-[#102136] text-[#f5d57a]'
                  : 'border-[#8c6d3f]/40 bg-[#fffaf0] text-[#453a2c] hover:bg-[#efe4cc]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* ==================== TAB: SHIPYARD ==================== */}
      {tab === 'SHIPYARD' && (
        <div className="space-y-3">
          {dockShipsHere.length > 0 && (
            <div className="rounded border border-[#8c6d3f]/40 bg-[#fffaf0] p-2.5">
              <div className="mb-1.5 flex items-center gap-1 font-bold text-[#102136]">
                <Wrench className="h-3.5 w-3.5 text-[#8c6d3f]" />
                <span>{t('panels.shipyard.dockTitle', { count: dockShipsHere.length })}</span>
              </div>
              <div className="space-y-1">
                {dockShipsHere.map((sh) => (
                  <div
                    key={sh.id}
                    className="flex items-center justify-between rounded bg-[#efe4cc] px-2 py-1 font-mono text-[10px]"
                  >
                    <span className="font-bold">
                      [{sh.shipClass}] {getShipName(sh)}
                    </span>
                    <span className="text-[#8c1925]">
                      {sh.status === 'BUILDING'
                        ? t('panels.shipyard.building')
                        : t('panels.shipyard.repairing')}
                      ・{t('panels.shipyard.daysLeft', { days: sh.daysRemaining })}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {base.portLevel < 2 ? (
            <div className="rounded border border-[#8c1925]/35 bg-[#fff5f2] p-2.5 text-[11px] text-[#8c1925]">
              {base.portLevel === 0
                ? t('panels.base.shipyardInlandLocked')
                : t('panels.base.shipyardPortLocked')}
            </div>
          ) : (
            <>
              <div>
                <label className="block text-[10px] font-bold text-[#102136]">
                  {t('panels.shipyard.customNameLabel')}
                </label>
                <input
                  type="text"
                  value={customShipName}
                  onChange={(e) => setCustomShipName(e.target.value)}
                  placeholder={
                    playerFaction === 'IJN'
                      ? t('panels.shipyard.placeholderIJN')
                      : t('panels.shipyard.placeholderOther')
                  }
                  className="mt-1 w-full rounded border border-[#8c6d3f]/70 bg-white px-2 py-1 text-[11px]"
                />
              </div>

              <div className="space-y-2">
                {blueprints.map((bp) => {
                  const reqPort = getRequiredPortLevel(bp.shipClass);
                  const reqInd = getRequiredIndustryLevelForShip(bp.shipClass);
                  const hasPort = base.portLevel >= reqPort;
                  const hasInd = industryLv >= reqInd;
                  const effFunds = Math.round(bp.buildCost.funds * costMult);
                  const effSteel = Math.round(bp.buildCost.steel * costMult);
                  const effOil = Math.round(bp.buildCost.oil * costMult);
                  const effAlum = Math.round(bp.buildCost.aluminum * costMult);
                  const effDays = Math.max(3, Math.round(bp.buildDays * daysMult));
                  const canAfford =
                    hasPort &&
                    hasInd &&
                    fState.resources.funds >= effFunds &&
                    stock.steel >= effSteel &&
                    stock.oil >= effOil &&
                    stock.aluminum >= effAlum;

                  return (
                    <div
                      key={bp.id}
                      className={`rounded border p-2.5 ${
                        bp.isCustom
                          ? 'border-[#1f6aa5] bg-[#f0f7ff]'
                          : bp.isAltHistory
                            ? 'border-[#8c1925] bg-[#fff5f2]'
                            : 'border-[#8c6d3f]/35 bg-[#fffaf0]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded bg-[#102136] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#f3d286]">
                            {getShipClassLabel(bp.shipClass)}
                          </span>
                          <span className="font-bold text-[#102136]">{getBlueprintName(bp)}</span>
                          {bp.isCustom && (
                            <span className="rounded bg-[#1f6aa5] px-1 py-0.5 text-[9px] font-bold text-white">
                              {t('panels.designer.customBadge')}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1">
                          <span
                            className={`rounded px-1 py-0.5 font-mono text-[9px] font-bold ${
                              hasPort
                                ? 'bg-[#e6dec8] text-[#102136]'
                                : 'bg-[#8c1925]/15 text-[#8c1925]'
                            }`}
                          >
                            {t('panels.shipyard.reqPortLevel', { level: reqPort })}
                          </span>
                          <span
                            className={`rounded px-1 py-0.5 font-mono text-[9px] font-bold ${
                              hasInd
                                ? 'bg-[#e6dec8] text-[#102136]'
                                : 'bg-[#8c1925]/15 text-[#8c1925]'
                            }`}
                          >
                            {t('panels.base.reqIndustry', { level: reqInd })}
                          </span>
                          {bp.isAltHistory && (
                            <span className="flex items-center gap-0.5 rounded bg-[#8c1925] px-1 py-0.5 text-[9px] font-bold text-white">
                              <Sparkles className="h-2.5 w-2.5" />
                              {t('panels.shipyard.altHistoryBadge')}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-1 grid grid-cols-4 gap-1 font-mono text-[9px] text-[#453a2c]">
                        <div>{t('panels.shipyard.statHp', { val: bp.maxHp })}</div>
                        <div>{t('panels.shipyard.statFirepower', { val: bp.firepower })}</div>
                        <div>{t('panels.shipyard.statTorpedo', { val: bp.torpedo })}</div>
                        <div>
                          {bp.airCapacity > 0
                            ? t('panels.shipyard.statAir', { val: bp.airCapacity })
                            : (bp.seaplaneCapacity ?? 0) > 0
                              ? t('panels.shipyard.statSeaplane', { val: bp.seaplaneCapacity ?? 0 })
                              : t('panels.shipyard.statAir', { val: 0 })}
                        </div>
                      </div>

                      <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-[#8c6d3f]/20 pt-1.5">
                        <span className="font-mono text-[9px] text-[#5e4d36]">
                          {t('panels.shipyard.buildCostLine', {
                            funds: effFunds,
                            steel: effSteel,
                            oil: effOil,
                            aluminum: effAlum,
                            days: effDays,
                          })}
                        </span>
                        <button
                          disabled={!canAfford}
                          onClick={() => {
                            buildShip(bp.id, customShipName, base.id);
                            setCustomShipName('');
                          }}
                          className="brass-btn shrink-0 rounded px-2 py-1 text-[10px] font-bold disabled:opacity-45"
                        >
                          {t('panels.shipyard.buildBtn')}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* ==================== TAB: AIRCRAFT ==================== */}
      {tab === 'AIRCRAFT' && (
        <div className="space-y-2">
          <div className="rounded bg-[#efe4cc] px-2.5 py-1.5 font-mono text-[10px] text-[#3a2d1c]">
            {t('panels.base.landAir')} <strong>{base.landFighters}</strong> ·{' '}
            {t('panels.base.bombers')} <strong>{base.landBombers}</strong>
          </div>

          {(['fighters', 'bombers'] as const).map((type) => {
            const spec = BASE_AIRCRAFT_PRODUCTION[type];
            const hasAirfield = base.airfieldLevel >= spec.requiredAirfieldLevel;
            const hasInd = industryLv >= spec.requiredIndustryLevel;
            const canAfford =
              hasAirfield &&
              hasInd &&
              fState.resources.funds >= spec.funds &&
              stock.aluminum >= spec.aluminum;

            return (
              <div
                key={type}
                className="flex items-center justify-between gap-2 rounded border border-[#8c6d3f]/35 bg-[#fffaf0] p-2.5"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5 font-bold text-[#102136]">
                    <span>
                      {type === 'fighters'
                        ? t('panels.base.prodFightersTitle', { count: spec.count })
                        : t('panels.base.prodBombersTitle', { count: spec.count })}
                    </span>
                    <span
                      className={`rounded px-1 py-0.5 font-mono text-[9px] ${
                        hasAirfield
                          ? 'bg-[#e6dec8] text-[#102136]'
                          : 'bg-[#8c1925]/15 text-[#8c1925]'
                      }`}
                    >
                      {t('panels.base.reqAirfield', { level: spec.requiredAirfieldLevel })}
                    </span>
                    <span
                      className={`rounded px-1 py-0.5 font-mono text-[9px] ${
                        hasInd
                          ? 'bg-[#e6dec8] text-[#102136]'
                          : 'bg-[#8c1925]/15 text-[#8c1925]'
                      }`}
                    >
                      {t('panels.base.reqIndustry', { level: spec.requiredIndustryLevel })}
                    </span>
                  </div>
                  <div className="font-mono text-[9px] text-[#5e4d36]">
                    {t('panels.base.prodAircraftCost', {
                      funds: spec.funds,
                      aluminum: spec.aluminum,
                    })}
                  </div>
                </div>

                <button
                  disabled={!canAfford}
                  onClick={() => recruitBaseAircraft(base.id, type, spec.count)}
                  className="brass-btn shrink-0 rounded px-2.5 py-1 text-[10px] font-bold disabled:opacity-45"
                >
                  {t('panels.base.produceBtn')}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* ==================== TAB: AMMO & FUEL ==================== */}
      {tab === 'SUPPLIES' && (
        <div className="space-y-2">
          {(['ammo', 'fuel'] as const).map((type) => {
            const spec = BASE_SUPPLY_PRODUCTION[type];
            const isFull = type === 'ammo' ? base.ammo >= base.maxAmmo : base.fuel >= base.maxFuel;
            const hasInd = industryLv >= spec.requiredIndustryLevel;
            const canAfford =
              !isFull &&
              hasInd &&
              fState.resources.funds >= spec.funds &&
              stock.steel >= spec.steel &&
              stock.oil >= spec.oil;

            return (
              <div
                key={type}
                className="flex items-center justify-between gap-2 rounded border border-[#8c6d3f]/35 bg-[#fffaf0] p-2.5"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5 font-bold text-[#102136]">
                    <span>
                      {type === 'ammo'
                        ? t('panels.base.prodAmmoTitle', { amount: spec.amount })
                        : t('panels.base.prodFuelTitle', { amount: spec.amount })}
                    </span>
                    <span
                      className={`rounded px-1 py-0.5 font-mono text-[9px] ${
                        hasInd
                          ? 'bg-[#e6dec8] text-[#102136]'
                          : 'bg-[#8c1925]/15 text-[#8c1925]'
                      }`}
                    >
                      {t('panels.base.reqIndustry', { level: spec.requiredIndustryLevel })}
                    </span>
                  </div>
                  <div className="font-mono text-[9px] text-[#5e4d36]">
                    {type === 'ammo'
                      ? t('panels.base.prodAmmoCost', { funds: spec.funds, steel: spec.steel })
                      : t('panels.base.prodFuelCost', { funds: spec.funds, oil: spec.oil })}
                  </div>
                </div>

                <button
                  disabled={!canAfford}
                  onClick={() => produceBaseSupplies(base.id, type)}
                  className="brass-btn shrink-0 rounded px-2.5 py-1 text-[10px] font-bold disabled:opacity-45"
                >
                  {isFull ? t('panels.base.stockFull') : t('panels.base.produceBtn')}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* ==================== TAB: ARMY REGIMENTS ==================== */}
      {tab === 'ARMY' && (
        <div className="space-y-2">
          {buildingRegsHere.length > 0 && (
            <div className="rounded border border-[#8c6d3f]/35 bg-[#fffaf0] p-2 text-[10px]">
              <div className="mb-1 font-bold text-[#102136]">
                {t('army.trainingQueue', { count: buildingRegsHere.length })}
              </div>
              <div className="space-y-1 font-mono">
                {buildingRegsHere.map((r) => (
                  <div key={r.id} className="flex justify-between rounded bg-[#efe4cc] px-2 py-0.5">
                    <span>{r.blueprintId ? r.name : t(`army.regTypes.${r.type}`)}</span>
                    <span className="text-[#8c1925]">
                      {t('panels.shipyard.daysLeft', { days: r.daysRemaining })}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Custom Designed Tanks */}
          {customTankBlueprints.map((bp) => {
            const hasFactory = factoryLv >= bp.requiredFactoryLevel;
            const effFunds = Math.round(bp.buildCost.funds * costMult);
            const effSteel = Math.round(bp.buildCost.steel * costMult);
            const effOil = Math.round(bp.buildCost.oil * costMult);
            const effAlum = Math.round(bp.buildCost.aluminum * costMult);
            const effDays = Math.max(3, Math.round(bp.buildDays * daysMult));
            const canAfford =
              hasFactory &&
              fState.resources.funds >= effFunds &&
              stock.steel >= effSteel &&
              stock.oil >= effOil &&
              stock.aluminum >= effAlum;

            return (
              <div
                key={bp.id}
                className="flex items-center justify-between gap-2 rounded border border-[#1f6aa5] bg-[#f0f7ff] px-2.5 py-1.5"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 font-bold text-[#102136]">
                    <span className="rounded bg-[#1f6aa5] px-1 py-0.5 text-[9px] font-bold text-white">
                      {t('panels.designer.customBadge')}
                    </span>
                    <span>{bp.name}</span>
                    <span
                      className={`rounded px-1 py-0.5 font-mono text-[9px] ${
                        hasFactory
                          ? 'bg-[#e6dec8] text-[#102136]'
                          : 'bg-[#8c1925]/15 text-[#8c1925]'
                      }`}
                    >
                      {t('army.reqFactory', { level: bp.requiredFactoryLevel })}
                    </span>
                  </div>
                  <div className="font-mono text-[9px] text-[#3a2d1c]">
                    HP {bp.maxHp} · 穿甲 {bp.hardAttack} · 軟攻 {bp.softAttack} · 裝甲 {bp.armor}
                  </div>
                  <div className="font-mono text-[9px] text-[#5e4d36]">
                    {t('army.regCostLine', {
                      funds: effFunds,
                      steel: effSteel,
                      oil: effOil,
                      days: effDays,
                    })}
                  </div>
                </div>
                <button
                  disabled={!canAfford}
                  onClick={() => buildCustomTankRegiment(bp.id, base.id)}
                  className="brass-btn shrink-0 rounded px-2 py-1 text-[10px] font-bold disabled:opacity-45"
                >
                  {t('army.recruitBtn')}
                </button>
              </div>
            );
          })}

          {ALL_REGIMENT_TYPES.map((type: RegimentType) => {
            const spec = REGIMENT_SPECS[type];
            const hasFactory = factoryLv >= spec.requiredFactoryLevel;
            const effFunds = Math.round(spec.buildCost.funds * costMult);
            const effSteel = Math.round(spec.buildCost.steel * costMult);
            const effOil = Math.round(spec.buildCost.oil * costMult);
            const effAlum = Math.round(spec.buildCost.aluminum * costMult);
            const effDays = Math.max(3, Math.round(spec.buildDays * daysMult));
            const canAfford =
              hasFactory &&
              fState.resources.funds >= effFunds &&
              stock.steel >= effSteel &&
              stock.oil >= effOil &&
              stock.aluminum >= effAlum;

            return (
              <div
                key={type}
                className="flex items-center justify-between gap-2 rounded border border-[#8c6d3f]/35 bg-[#fffaf0] px-2.5 py-1.5"
              >
                <div>
                  <div className="flex items-center gap-1.5 font-bold text-[#102136]">
                    <span>{t(`army.regTypes.${type}`)}</span>
                    <span
                      className={`rounded px-1 py-0.5 font-mono text-[9px] ${
                        hasFactory
                          ? 'bg-[#e6dec8] text-[#102136]'
                          : 'bg-[#8c1925]/15 text-[#8c1925]'
                      }`}
                    >
                      {t('army.reqFactory', { level: spec.requiredFactoryLevel })}
                    </span>
                  </div>
                  <div className="font-mono text-[9px] text-[#5e4d36]">
                    {t('army.regCostLine', {
                      funds: effFunds,
                      steel: effSteel,
                      oil: effOil,
                      days: effDays,
                    })}
                  </div>
                </div>
                <button
                  disabled={!canAfford}
                  onClick={() => buildRegiment(type, base.id)}
                  className="brass-btn shrink-0 rounded px-2 py-1 text-[10px] font-bold disabled:opacity-45"
                >
                  {t('army.recruitBtn')}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
