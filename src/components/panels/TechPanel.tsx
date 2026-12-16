import React, { useMemo, useState } from 'react';
import {
  Anchor,
  CheckCircle2,
  Cpu,
  Crosshair,
  Factory,
  FlaskConical,
  KeyRound,
  Plane,
  Radar,
  Radio,
  Shield,
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { TECH_TREE } from '../../data/tech';
import {
  previewAircraftDesign,
  previewShipDesign,
  previewTankDesign,
  SHIP_CLASS_BASE_SPECS,
  TANK_CHASSIS_BASE_SPECS,
} from '../../engine/designer';
import {
  getShipClassLabel,
  getTechDescription,
  getTechName,
} from '../../i18n/helpers';
import { useGameStore } from '../../store/gameStore';
import {
  AircraftRole,
  ALL_TECH_CATEGORIES,
  ShipClass,
  TankChassisClass,
  TechCategory,
} from '../../types/game';

type TechMode = 'RESEARCH' | 'DESIGNER';
type DesignerTab = 'SHIP' | 'AIRCRAFT' | 'TANK';

const CATEGORY_ICONS: Record<TechCategory, React.FC<{ className?: string }>> = {
  RADAR: Radar,
  COMMS: Radio,
  CRYPTO: KeyRound,
  AVIATION: Plane,
  ORDNANCE: Crosshair,
  ARMOR: Shield,
  INDUSTRY: Factory,
};

const ALL_SHIP_CLASSES: ShipClass[] = ['BB', 'CV', 'CVL', 'CA', 'CL', 'DD', 'SS', 'AO'];
const ALL_AIRCRAFT_ROLES: AircraftRole[] = [
  'FIGHTER',
  'DIVE_BOMBER',
  'TORPEDO_BOMBER',
  'LAND_FIGHTER',
  'LAND_BOMBER',
  'ARMY_FIGHTER',
  'ARMY_BOMBER',
  'SEAPLANE',
];
const ALL_TANK_CHASSIS: TankChassisClass[] = ['LIGHT', 'MEDIUM', 'HEAVY', 'SUPER_HEAVY'];

interface SliderRowProps {
  label: string;
  value: number;
  max?: number;
  onChange: (val: number) => void;
  disabled?: boolean;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  max = 10,
  onChange,
  disabled = false,
}) => (
  <div className="flex items-center gap-2 text-[11px]">
    <span className="w-24 shrink-0 font-bold text-[#102136]">{label}</span>
    <input
      type="range"
      min={0}
      max={max}
      step={1}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(Number(e.target.value))}
      className="h-1.5 flex-1 cursor-pointer accent-[#102136] disabled:opacity-40"
    />
    <span className="w-6 text-right font-mono font-bold text-[#8c6d3f]">{value}</span>
  </div>
);

export const TechPanel: React.FC = () => {
  const { t } = useTranslation();
  const playerFaction = useGameStore((s) => s.playerFaction);
  const factions = useGameStore((s) => s.factions);
  const startResearch = useGameStore((s) => s.startResearch);

  const [mode, setMode] = useState<TechMode>('RESEARCH');
  const [selectedCategory, setSelectedCategory] = useState<TechCategory | 'ALL'>('ALL');
  const [designerTab, setDesignerTab] = useState<DesignerTab>('SHIP');

  const fState = factions[playerFaction];

  const activeNode = fState.activeResearch
    ? TECH_TREE.find((n) => n.id === fState.activeResearch?.techId)
    : null;

  const visibleCategories: TechCategory[] =
    selectedCategory === 'ALL' ? ALL_TECH_CATEGORIES : [selectedCategory];

  return (
    <div className="space-y-3">
      {/* Top Mode Switcher: Tech Research vs Weapon Designer */}
      <div className="grid grid-cols-2 gap-1.5 rounded border border-[#8c6d3f]/50 bg-[#efe4cc] p-1">
        <button
          type="button"
          onClick={() => setMode('RESEARCH')}
          className={`flex items-center justify-center gap-1.5 rounded px-2 py-1.5 text-xs font-bold transition-colors ${
            mode === 'RESEARCH'
              ? 'bg-[#102136] text-[#f5d57a] shadow-sm'
              : 'text-[#453a2c] hover:bg-[#faf3e3]'
          }`}
        >
          <FlaskConical className="h-3.5 w-3.5" />
          <span>{t('panels.tech.tabs.RESEARCH')}</span>
        </button>
        <button
          type="button"
          onClick={() => setMode('DESIGNER')}
          className={`flex items-center justify-center gap-1.5 rounded px-2 py-1.5 text-xs font-bold transition-colors ${
            mode === 'DESIGNER'
              ? 'bg-[#102136] text-[#f5d57a] shadow-sm'
              : 'text-[#453a2c] hover:bg-[#faf3e3]'
          }`}
        >
          <Wrench className="h-3.5 w-3.5" />
          <span>{t('panels.tech.tabs.DESIGNER')}</span>
        </button>
      </div>

      {/* ==================== MODE 1: TECH RESEARCH ==================== */}
      {mode === 'RESEARCH' && (
        <div className="space-y-3">
          {fState.activeResearch && activeNode && (
            <div className="rounded border-2 border-[#102136] bg-[#fffaf0] p-3">
              <div className="flex items-center gap-1.5 font-bold text-[#102136]">
                <FlaskConical className="h-4 w-4 text-[#8c6d3f]" />
                {t('panels.tech.researching', { name: getTechName(activeNode) })}
              </div>
              {(() => {
                const pct = Math.round(
                  (fState.activeResearch!.progressDays / activeNode.researchDays) * 100
                );
                return (
                  <div className="mt-2">
                    <div className="flex justify-between font-mono text-[10px]">
                      <span>{t('panels.tech.progress', { pct })}</span>
                      <span>
                        {t('panels.tech.progressDays', {
                          current: fState.activeResearch!.progressDays,
                          total: activeNode.researchDays,
                        })}
                      </span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded bg-[#d9ccb2]">
                      <div className="h-full bg-[#1f6aa5]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* Category Filter Pills */}
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => setSelectedCategory('ALL')}
              className={`rounded border px-2 py-1 text-[10px] font-bold transition-colors ${
                selectedCategory === 'ALL'
                  ? 'border-[#102136] bg-[#102136] text-[#f5d57a]'
                  : 'border-[#8c6d3f]/40 bg-[#fffaf0] text-[#453a2c] hover:bg-[#efe4cc]'
              }`}
            >
              {t('panels.tech.allCategories', {
                done: fState.completedTechIds.length,
                total: TECH_TREE.length,
              })}
            </button>
            {ALL_TECH_CATEGORIES.map((cat) => {
              const Icon = CATEGORY_ICONS[cat];
              const catNodes = TECH_TREE.filter((n) => n.category === cat);
              const doneCount = catNodes.filter((n) =>
                fState.completedTechIds.includes(n.id)
              ).length;
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`flex items-center gap-1 rounded border px-2 py-1 text-[10px] font-bold transition-colors ${
                    active
                      ? 'border-[#102136] bg-[#102136] text-[#f5d57a]'
                      : 'border-[#8c6d3f]/40 bg-[#fffaf0] text-[#453a2c] hover:bg-[#efe4cc]'
                  }`}
                >
                  <Icon className="h-3 w-3" />
                  <span>{t(`panels.tech.categoriesShort.${cat}`)}</span>
                  <span className="font-mono text-[9px] opacity-80">
                    {doneCount}/{catNodes.length}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Tech Tree List */}
          <div className="space-y-4">
            {visibleCategories.map((cat) => {
              const Icon = CATEGORY_ICONS[cat];
              return (
                <div key={cat} className="space-y-2">
                  <div className="flex items-center gap-1.5 border-b border-[#8c6d3f]/40 pb-1 font-bold text-[#102136]">
                    <Icon className="h-3.5 w-3.5 text-[#8c6d3f]" />
                    <span>{t(`panels.tech.categories.${cat}`)}</span>
                  </div>
                  {TECH_TREE.filter((node) => node.category === cat).map((node) => {
                    const done = fState.completedTechIds.includes(node.id);
                    const inProg = fState.activeResearch?.techId === node.id;
                    const prereqMet =
                      !node.prereqId || fState.completedTechIds.includes(node.prereqId);
                    const canStart =
                      !done &&
                      !inProg &&
                      !fState.activeResearch &&
                      prereqMet &&
                      fState.resources.funds >= node.costFunds;

                    return (
                      <div
                        key={node.id}
                        className={`rounded border p-2.5 ${
                          done
                            ? 'border-[#3a6b4c] bg-[#edf6ef]'
                            : node.isAltHistory
                              ? 'border-[#8c1925]/60 bg-[#fff5f2]'
                              : 'border-[#8c6d3f]/40 bg-[#fffaf0]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-[#102136]">{getTechName(node)}</span>
                            {node.isAltHistory && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-[#8c1925] px-1 py-0.5 text-[9px] font-bold text-white">
                                <Sparkles className="h-2.5 w-2.5" />
                                {t('panels.shipyard.altHistoryBadge')}
                              </span>
                            )}
                          </div>
                          {done ? (
                            <span className="flex shrink-0 items-center gap-1 text-[11px] font-bold text-[#2d6a4f]">
                              <CheckCircle2 className="h-3.5 w-3.5" /> {t('panels.tech.completed')}
                            </span>
                          ) : inProg ? (
                            <span className="shrink-0 font-mono text-[11px] font-bold text-[#1f6aa5]">
                              {t('panels.tech.inProgress')}
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={!canStart}
                              onClick={() => startResearch(node.id)}
                              className="brass-btn shrink-0 rounded px-2 py-0.5 text-[11px] disabled:opacity-45"
                            >
                              {t('panels.tech.startBtn', {
                                funds: node.costFunds,
                                days: node.researchDays,
                              })}
                            </button>
                          )}
                        </div>
                        <p className="mt-1 text-[11px] text-[#4a3e2e]">{getTechDescription(node)}</p>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== MODE 2: WEAPON DESIGNER (提2風格) ==================== */}
      {mode === 'DESIGNER' && (
        <div className="space-y-3">
          <div className="rounded border border-[#8c6d3f]/40 bg-[#faf3e3] p-2.5 text-[11px] text-[#453a2c]">
            <div className="flex items-center gap-1.5 font-bold text-[#102136]">
              <Cpu className="h-3.5 w-3.5 text-[#8c6d3f]" />
              <span>{t('panels.designer.bannerTitle')}</span>
            </div>
            <p className="mt-1 leading-relaxed">{t('panels.designer.bannerDesc')}</p>
          </div>

          {/* 3 Weapon Type Tabs */}
          <div className="grid grid-cols-3 gap-1">
            {(
              [
                { id: 'SHIP', label: t('panels.designer.tabs.SHIP'), icon: Anchor },
                { id: 'AIRCRAFT', label: t('panels.designer.tabs.AIRCRAFT'), icon: Plane },
                { id: 'TANK', label: t('panels.designer.tabs.TANK'), icon: Shield },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = designerTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setDesignerTab(item.id)}
                  className={`flex items-center justify-center gap-1 rounded border px-2 py-1.5 text-[11px] font-bold transition-colors ${
                    active
                      ? 'border-[#102136] bg-[#102136] text-[#f5d57a]'
                      : 'border-[#8c6d3f]/40 bg-[#fffaf0] text-[#453a2c] hover:bg-[#efe4cc]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {designerTab === 'SHIP' && <ShipDesignerSection />}
          {designerTab === 'AIRCRAFT' && <AircraftDesignerSection />}
          {designerTab === 'TANK' && <TankDesignerSection />}
        </div>
      )}
    </div>
  );
};

/* ==================== SHIP DESIGNER ==================== */
const ShipDesignerSection: React.FC = () => {
  const { t } = useTranslation();
  const playerFaction = useGameStore((s) => s.playerFaction);
  const fState = useGameStore((s) => s.factions[s.playerFaction]);
  const designShip = useGameStore((s) => s.designShip);
  const deleteCustomShipBlueprint = useGameStore((s) => s.deleteCustomShipBlueprint);

  const [shipClass, setShipClass] = useState<ShipClass>('BB');
  const [name, setName] = useState('');
  const [firepowerPts, setFirepowerPts] = useState(5);
  const [armorPts, setArmorPts] = useState(5);
  const [torpedoPts, setTorpedoPts] = useState(3);
  const [aaPts, setAaPts] = useState(4);
  const [speedPts, setSpeedPts] = useState(3);
  const [specialPts, setSpecialPts] = useState(2);

  const classSpec = SHIP_CLASS_BASE_SPECS[shipClass];

  const preview = useMemo(
    () =>
      previewShipDesign(
        playerFaction,
        {
          name: name || `${getShipClassLabel(shipClass)} 改`,
          className: name || `${getShipClassLabel(shipClass)} 改`,
          shipClass,
          firepowerPts,
          armorPts,
          torpedoPts,
          aaPts,
          speedPts,
          specialPts,
        },
        fState.completedTechIds,
        'preview_ship'
      ),
    [
      playerFaction,
      name,
      shipClass,
      firepowerPts,
      armorPts,
      torpedoPts,
      aaPts,
      speedPts,
      specialPts,
      fState.completedTechIds,
    ]
  );

  const overBudget = preview.usedPoints > preview.maxPoints;
  const canFinalize =
    preview.valid && fState.resources.funds >= preview.designFee;

  const customList = fState.customShipBlueprints ?? [];

  const specialLabel =
    classSpec.specialKind === 'AIR'
      ? t('panels.designer.ship.airCapacity')
      : classSpec.specialKind === 'SEAPLANE'
        ? t('panels.designer.ship.seaplaneCapacity')
        : t('panels.designer.ship.cargoCapacity');

  return (
    <div className="space-y-3">
      <div className="space-y-2.5 rounded border border-[#8c6d3f]/50 bg-[#fffaf0] p-3">
        {/* Ship class selector */}
        <div>
          <label className="mb-1 block text-[10px] font-bold text-[#5e4d36]">
            {t('panels.designer.ship.classLabel')}
          </label>
          <div className="grid grid-cols-4 gap-1">
            {ALL_SHIP_CLASSES.map((cls) => (
              <button
                key={cls}
                type="button"
                onClick={() => setShipClass(cls)}
                className={`rounded border px-1.5 py-1 font-mono text-[10px] font-bold ${
                  shipClass === cls
                    ? 'border-[#102136] bg-[#102136] text-[#f5d57a]'
                    : 'border-[#8c6d3f]/35 bg-[#faf3e3] text-[#102136] hover:bg-[#efe4cc]'
                }`}
              >
                {cls} · {getShipClassLabel(cls)}
              </button>
            ))}
          </div>
        </div>

        {/* Name */}
        <div>
          <label className="mb-1 block text-[10px] font-bold text-[#5e4d36]">
            {t('panels.designer.modelNameLabel')}
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('panels.designer.ship.namePlaceholder')}
            className="w-full rounded border border-[#8c6d3f]/60 bg-white px-2 py-1 text-xs"
          />
        </div>

        {/* Budget bar */}
        <div
          className={`flex items-center justify-between rounded px-2 py-1 font-mono text-[11px] font-bold ${
            overBudget
              ? 'bg-[#8c1925]/15 text-[#8c1925]'
              : 'bg-[#efe4cc] text-[#102136]'
          }`}
        >
          <span>{t('panels.designer.budgetLabel')}</span>
          <span>
            {preview.usedPoints} / {preview.maxPoints} pt
          </span>
        </div>

        {/* Sliders */}
        <div className="space-y-1.5">
          <SliderRow
            label={t('panels.designer.ship.firepower')}
            value={firepowerPts}
            onChange={setFirepowerPts}
          />
          <SliderRow
            label={t('panels.designer.ship.armor')}
            value={armorPts}
            onChange={setArmorPts}
          />
          {classSpec.hasTorpedo && (
            <SliderRow
              label={t('panels.designer.ship.torpedo')}
              value={torpedoPts}
              onChange={setTorpedoPts}
            />
          )}
          <SliderRow
            label={t('panels.designer.ship.aa')}
            value={aaPts}
            onChange={setAaPts}
          />
          <SliderRow
            label={t('panels.designer.ship.speed')}
            value={speedPts}
            onChange={setSpeedPts}
          />
          {classSpec.specialKind !== 'NONE' && (
            <SliderRow
              label={specialLabel}
              value={specialPts}
              onChange={setSpecialPts}
            />
          )}
        </div>

        {/* Live Spec Preview */}
        <div className="rounded border border-[#8c6d3f]/35 bg-[#faf3e3] p-2 font-mono text-[10px] text-[#3a2d1c]">
          <div className="grid grid-cols-3 gap-1">
            <div>HP: <strong>{preview.blueprint.maxHp}</strong></div>
            <div>{t('panels.designer.stats.armor')}: <strong>{preview.blueprint.armor}</strong></div>
            <div>{t('panels.designer.stats.speed')}: <strong>{preview.blueprint.speed}kt</strong></div>
            <div>{t('panels.designer.stats.firepower')}: <strong>{preview.blueprint.firepower}</strong></div>
            <div>{t('panels.designer.stats.torpedo')}: <strong>{preview.blueprint.torpedo}</strong></div>
            <div>AA: <strong>{preview.blueprint.aa}</strong></div>
            {preview.blueprint.airCapacity > 0 && (
              <div>{t('panels.designer.ship.airCapacity')}: <strong>{preview.blueprint.airCapacity}</strong></div>
            )}
            {(preview.blueprint.seaplaneCapacity ?? 0) > 0 && (
              <div>{t('panels.designer.ship.seaplaneCapacity')}: <strong>{preview.blueprint.seaplaneCapacity}</strong></div>
            )}
            {preview.blueprint.cargoCapacity > 0 && (
              <div>{t('panels.designer.ship.cargoCapacity')}: <strong>{preview.blueprint.cargoCapacity}</strong></div>
            )}
          </div>
          <div className="mt-1.5 border-t border-[#8c6d3f]/25 pt-1 text-[9px] text-[#5e4d36]">
            {t('panels.shipyard.buildCostLine', {
              funds: preview.blueprint.buildCost.funds,
              steel: preview.blueprint.buildCost.steel,
              oil: preview.blueprint.buildCost.oil,
              aluminum: preview.blueprint.buildCost.aluminum,
              days: preview.blueprint.buildDays,
            })}
          </div>
        </div>

        {/* Finalize button */}
        <button
          type="button"
          disabled={!canFinalize}
          onClick={() => {
            const created = designShip({
              name: name.trim() || `${getShipClassLabel(shipClass)} 改`,
              className: name.trim() || `${getShipClassLabel(shipClass)} 改`,
              shipClass,
              firepowerPts,
              armorPts,
              torpedoPts,
              aaPts,
              speedPts,
              specialPts,
            });
            if (created) setName('');
          }}
          className="brass-btn w-full rounded py-1.5 text-xs font-bold disabled:opacity-45"
        >
          {t('panels.designer.finalizeBtn', { fee: preview.designFee })}
        </button>
      </div>

      {/* Existing Custom Ship Blueprints */}
      {customList.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[11px] font-bold text-[#102136]">
            {t('panels.designer.ship.savedTitle', { count: customList.length })}
          </div>
          {customList.map((bp) => (
            <div
              key={bp.id}
              className="flex items-center justify-between gap-2 rounded border border-[#8c6d3f]/40 bg-[#fffaf0] px-2.5 py-2 text-[10px]"
            >
              <div>
                <div className="flex items-center gap-1.5 font-bold text-[#102136]">
                  <span className="rounded bg-[#102136] px-1 py-0.5 font-mono text-[9px] text-[#f5d57a]">
                    {bp.shipClass}
                  </span>
                  <span>{bp.name}</span>
                </div>
                <div className="mt-0.5 font-mono text-[9px] text-[#5e4d36]">
                  HP {bp.maxHp} · {t('panels.designer.stats.firepower')} {bp.firepower} ·{' '}
                  {t('panels.designer.stats.torpedo')} {bp.torpedo} · AA {bp.aa} · {bp.speed}kt
                  {bp.airCapacity > 0 ? ` · 機庫 ${bp.airCapacity}` : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => deleteCustomShipBlueprint(bp.id)}
                className="rounded p-1 text-[#8c1925] hover:bg-[#8c1925]/10"
                title={t('panels.designer.deleteBtn')}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/* ==================== AIRCRAFT DESIGNER ==================== */
const AircraftDesignerSection: React.FC = () => {
  const { t } = useTranslation();
  const playerFaction = useGameStore((s) => s.playerFaction);
  const fState = useGameStore((s) => s.factions[s.playerFaction]);
  const designAircraft = useGameStore((s) => s.designAircraft);
  const setActiveCustomAircraft = useGameStore((s) => s.setActiveCustomAircraft);
  const deleteCustomAircraftModel = useGameStore((s) => s.deleteCustomAircraftModel);

  const [role, setRole] = useState<AircraftRole>('FIGHTER');
  const [name, setName] = useState('');
  const [firepowerPts, setFirepowerPts] = useState(4);
  const [rangePts, setRangePts] = useState(4);
  const [airframePts, setAirframePts] = useState(4);

  const preview = useMemo(
    () =>
      previewAircraftDesign(
        playerFaction,
        {
          name: name || t(`panels.designer.aircraft.defaultName.${role}`),
          role,
          firepowerPts,
          rangePts,
          airframePts,
        },
        fState.completedTechIds,
        'preview_air'
      ),
    [playerFaction, name, role, firepowerPts, rangePts, airframePts, fState.completedTechIds, t]
  );

  const overBudget = preview.usedPoints > preview.maxPoints;
  const canFinalize =
    preview.valid && fState.resources.funds >= preview.designFee;

  const customList = fState.customAircraftModels ?? [];
  const activeMap = fState.activeCustomAircraftIds ?? {};

  return (
    <div className="space-y-3">
      <div className="space-y-2.5 rounded border border-[#8c6d3f]/50 bg-[#fffaf0] p-3">
        <div>
          <label className="mb-1 block text-[10px] font-bold text-[#5e4d36]">
            {t('panels.designer.aircraft.roleLabel')}
          </label>
          <div className="grid grid-cols-2 gap-1">
            {ALL_AIRCRAFT_ROLES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRole(r)}
                className={`rounded border px-2 py-1 text-[10px] font-bold ${
                  role === r
                    ? 'border-[#102136] bg-[#102136] text-[#f5d57a]'
                    : 'border-[#8c6d3f]/35 bg-[#faf3e3] text-[#102136] hover:bg-[#efe4cc]'
                }`}
              >
                {t(`panels.designer.aircraft.roles.${r}`)}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[10px] font-bold text-[#5e4d36]">
            {t('panels.designer.modelNameLabel')}
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('panels.designer.aircraft.namePlaceholder')}
            className="w-full rounded border border-[#8c6d3f]/60 bg-white px-2 py-1 text-xs"
          />
        </div>

        <div
          className={`flex items-center justify-between rounded px-2 py-1 font-mono text-[11px] font-bold ${
            overBudget
              ? 'bg-[#8c1925]/15 text-[#8c1925]'
              : 'bg-[#efe4cc] text-[#102136]'
          }`}
        >
          <span>{t('panels.designer.budgetLabel')}</span>
          <span>
            {preview.usedPoints} / {preview.maxPoints} pt
          </span>
        </div>

        <div className="space-y-1.5">
          <SliderRow
            label={t('panels.designer.aircraft.firepower')}
            value={firepowerPts}
            onChange={setFirepowerPts}
          />
          <SliderRow
            label={t('panels.designer.aircraft.range')}
            value={rangePts}
            onChange={setRangePts}
          />
          <SliderRow
            label={t('panels.designer.aircraft.airframe')}
            value={airframePts}
            onChange={setAirframePts}
          />
        </div>

        <div className="rounded border border-[#8c6d3f]/35 bg-[#faf3e3] p-2 font-mono text-[10px] text-[#3a2d1c]">
          <div className="grid grid-cols-2 gap-1">
            <div>
              {t('panels.designer.aircraft.attackPower')}:{' '}
              <strong>{Math.round(preview.model.attackPower * 100)}%</strong>
            </div>
            <div>
              {t('panels.designer.aircraft.combatRadius')}:{' '}
              <strong>{preview.model.combatRadiusKm} km</strong>
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled={!canFinalize}
          onClick={() => {
            const created = designAircraft({
              name: name.trim() || t(`panels.designer.aircraft.defaultName.${role}`),
              role,
              firepowerPts,
              rangePts,
              airframePts,
            });
            if (created) setName('');
          }}
          className="brass-btn w-full rounded py-1.5 text-xs font-bold disabled:opacity-45"
        >
          {t('panels.designer.finalizeBtn', { fee: preview.designFee })}
        </button>
      </div>

      {/* Existing Custom Aircraft Models */}
      {customList.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[11px] font-bold text-[#102136]">
            {t('panels.designer.aircraft.savedTitle', { count: customList.length })}
          </div>
          {customList.map((m) => {
            const isAdopted = activeMap[m.role] === m.id;
            return (
              <div
                key={m.id}
                className={`flex items-center justify-between gap-2 rounded border px-2.5 py-2 text-[10px] ${
                  isAdopted
                    ? 'border-[#2d6a4f] bg-[#edf6ef]'
                    : 'border-[#8c6d3f]/40 bg-[#fffaf0]'
                }`}
              >
                <div>
                  <div className="flex items-center gap-1.5 font-bold text-[#102136]">
                    <span className="rounded bg-[#102136] px-1 py-0.5 text-[9px] text-[#f5d57a]">
                      {t(`panels.designer.aircraft.roles.${m.role}`)}
                    </span>
                    <span>{m.name}</span>
                  </div>
                  <div className="mt-0.5 font-mono text-[9px] text-[#5e4d36]">
                    {t('panels.designer.aircraft.attackPower')} {Math.round(m.attackPower * 100)}% ·{' '}
                    {t('panels.designer.aircraft.combatRadius')} {m.combatRadiusKm} km
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setActiveCustomAircraft(m.role, isAdopted ? null : m.id)
                    }
                    className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                      isAdopted
                        ? 'bg-[#2d6a4f] text-white'
                        : 'border border-[#102136] bg-white text-[#102136] hover:bg-[#efe4cc]'
                    }`}
                  >
                    {isAdopted
                      ? t('panels.designer.aircraft.adoptedBadge')
                      : t('panels.designer.aircraft.adoptBtn')}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteCustomAircraftModel(m.id)}
                    className="rounded p-1 text-[#8c1925] hover:bg-[#8c1925]/10"
                    title={t('panels.designer.deleteBtn')}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

/* ==================== TANK DESIGNER ==================== */
const TankDesignerSection: React.FC = () => {
  const { t } = useTranslation();
  const playerFaction = useGameStore((s) => s.playerFaction);
  const fState = useGameStore((s) => s.factions[s.playerFaction]);
  const designTank = useGameStore((s) => s.designTank);
  const deleteCustomTankBlueprint = useGameStore((s) => s.deleteCustomTankBlueprint);

  const [chassis, setChassis] = useState<TankChassisClass>('MEDIUM');
  const [name, setName] = useState('');
  const [hardAttackPts, setHardAttackPts] = useState(4);
  const [softAttackPts, setSoftAttackPts] = useState(3);
  const [armorPts, setArmorPts] = useState(4);
  const [speedPts, setSpeedPts] = useState(3);
  const [siegePts, setSiegePts] = useState(2);

  const preview = useMemo(
    () =>
      previewTankDesign(
        playerFaction,
        {
          name: name || t(`panels.designer.tank.defaultName.${chassis}`),
          chassis,
          hardAttackPts,
          softAttackPts,
          armorPts,
          speedPts,
          siegePts,
        },
        fState.completedTechIds,
        'preview_tank'
      ),
    [
      playerFaction,
      name,
      chassis,
      hardAttackPts,
      softAttackPts,
      armorPts,
      speedPts,
      siegePts,
      fState.completedTechIds,
      t,
    ]
  );

  const overBudget = preview.usedPoints > preview.maxPoints;
  const canFinalize =
    preview.valid && fState.resources.funds >= preview.designFee;

  const customList = fState.customTankBlueprints ?? [];

  return (
    <div className="space-y-3">
      <div className="space-y-2.5 rounded border border-[#8c6d3f]/50 bg-[#fffaf0] p-3">
        <div>
          <label className="mb-1 block text-[10px] font-bold text-[#5e4d36]">
            {t('panels.designer.tank.chassisLabel')}
          </label>
          <div className="grid grid-cols-2 gap-1">
            {ALL_TANK_CHASSIS.map((ch) => {
              const reqTech = TANK_CHASSIS_BASE_SPECS[ch].requiredTechId;
              const locked = Boolean(reqTech && !fState.completedTechIds.includes(reqTech));
              return (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setChassis(ch)}
                  className={`rounded border px-2 py-1 text-[10px] font-bold ${
                    chassis === ch
                      ? 'border-[#102136] bg-[#102136] text-[#f5d57a]'
                      : locked
                        ? 'border-[#8c1925]/40 bg-[#fff5f2] text-[#8c1925]'
                        : 'border-[#8c6d3f]/35 bg-[#faf3e3] text-[#102136] hover:bg-[#efe4cc]'
                  }`}
                >
                  {t(`panels.designer.tank.chassis.${ch}`)}
                  {locked ? ' 🔒' : ''}
                </button>
              );
            })}
          </div>
          {preview.requiresTechId && (
            <div className="mt-1 rounded bg-[#8c1925]/10 px-2 py-1 text-[10px] font-bold text-[#8c1925]">
              {t('panels.designer.tank.requiresTech')}
            </div>
          )}
        </div>

        <div>
          <label className="mb-1 block text-[10px] font-bold text-[#5e4d36]">
            {t('panels.designer.modelNameLabel')}
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('panels.designer.tank.namePlaceholder')}
            className="w-full rounded border border-[#8c6d3f]/60 bg-white px-2 py-1 text-xs"
          />
        </div>

        <div
          className={`flex items-center justify-between rounded px-2 py-1 font-mono text-[11px] font-bold ${
            overBudget
              ? 'bg-[#8c1925]/15 text-[#8c1925]'
              : 'bg-[#efe4cc] text-[#102136]'
          }`}
        >
          <span>{t('panels.designer.budgetLabel')}</span>
          <span>
            {preview.usedPoints} / {preview.maxPoints} pt
          </span>
        </div>

        <div className="space-y-1.5">
          <SliderRow
            label={t('panels.designer.tank.hardAttack')}
            value={hardAttackPts}
            onChange={setHardAttackPts}
          />
          <SliderRow
            label={t('panels.designer.tank.softAttack')}
            value={softAttackPts}
            onChange={setSoftAttackPts}
          />
          <SliderRow
            label={t('panels.designer.tank.armor')}
            value={armorPts}
            onChange={setArmorPts}
          />
          <SliderRow
            label={t('panels.designer.tank.speed')}
            value={speedPts}
            onChange={setSpeedPts}
          />
          <SliderRow
            label={t('panels.designer.tank.siege')}
            value={siegePts}
            onChange={setSiegePts}
          />
        </div>

        <div className="rounded border border-[#8c6d3f]/35 bg-[#faf3e3] p-2 font-mono text-[10px] text-[#3a2d1c]">
          <div className="grid grid-cols-3 gap-1">
            <div>HP: <strong>{preview.blueprint.maxHp}</strong></div>
            <div>{t('panels.designer.tank.hardAttack')}: <strong>{preview.blueprint.hardAttack}</strong></div>
            <div>{t('panels.designer.tank.softAttack')}: <strong>{preview.blueprint.softAttack}</strong></div>
            <div>{t('panels.designer.stats.armor')}: <strong>{preview.blueprint.armor}</strong></div>
            <div>{t('panels.designer.tank.siege')}: <strong>{preview.blueprint.siege}</strong></div>
            <div>{t('panels.designer.stats.speed')}: <strong>{preview.blueprint.speed}</strong></div>
          </div>
          <div className="mt-1.5 border-t border-[#8c6d3f]/25 pt-1 text-[9px] text-[#5e4d36]">
            {t('army.reqFactory', { level: preview.blueprint.requiredFactoryLevel })} ·{' '}
            {t('army.regCostLine', {
              funds: preview.blueprint.buildCost.funds,
              steel: preview.blueprint.buildCost.steel,
              oil: preview.blueprint.buildCost.oil,
              days: preview.blueprint.buildDays,
            })}
          </div>
        </div>

        <button
          type="button"
          disabled={!canFinalize}
          onClick={() => {
            const created = designTank({
              name: name.trim() || t(`panels.designer.tank.defaultName.${chassis}`),
              chassis,
              hardAttackPts,
              softAttackPts,
              armorPts,
              speedPts,
              siegePts,
            });
            if (created) setName('');
          }}
          className="brass-btn w-full rounded py-1.5 text-xs font-bold disabled:opacity-45"
        >
          {t('panels.designer.finalizeBtn', { fee: preview.designFee })}
        </button>
      </div>

      {/* Existing Custom Tank Blueprints */}
      {customList.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[11px] font-bold text-[#102136]">
            {t('panels.designer.tank.savedTitle', { count: customList.length })}
          </div>
          {customList.map((bp) => (
            <div
              key={bp.id}
              className="flex items-center justify-between gap-2 rounded border border-[#8c6d3f]/40 bg-[#fffaf0] px-2.5 py-2 text-[10px]"
            >
              <div>
                <div className="flex items-center gap-1.5 font-bold text-[#102136]">
                  <span className="rounded bg-[#102136] px-1 py-0.5 text-[9px] text-[#f5d57a]">
                    {t(`panels.designer.tank.chassis.${bp.chassis}`)}
                  </span>
                  <span>{bp.name}</span>
                </div>
                <div className="mt-0.5 font-mono text-[9px] text-[#5e4d36]">
                  HP {bp.maxHp} · 穿甲 {bp.hardAttack} · 軟攻 {bp.softAttack} · 裝甲 {bp.armor} · 速度 {bp.speed}
                </div>
              </div>
              <button
                type="button"
                onClick={() => deleteCustomTankBlueprint(bp.id)}
                className="rounded p-1 text-[#8c1925] hover:bg-[#8c1925]/10"
                title={t('panels.designer.deleteBtn')}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
