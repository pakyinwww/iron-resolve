import React, { useMemo, useState } from 'react';
import {
  Anchor,
  CheckCircle2,
  Crosshair,
  Eye,
  Factory,
  FlaskConical,
  Handshake,
  KeyRound,
  Lock,
  Plane,
  Radar,
  Radio,
  Shield,
  Sparkles,
  Swords,
  Wrench,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  AIRCRAFT_MODELS,
  getActiveAircraftModel,
} from '../../data/aircraft';
import { ALL_REGIMENT_TYPES, REGIMENT_SPECS } from '../../data/regiments';
import { SHIP_BLUEPRINTS } from '../../data/ships';
import { TECH_TREE } from '../../data/tech';
import { getFactionTechBonuses } from '../../engine/battle';
import {
  getBlueprintName,
  getFactionName,
  getFactionShortName,
  getShipClassLabel,
  getTechDescription,
  getTechName,
} from '../../i18n/helpers';
import { useGameStore } from '../../store/gameStore';
import {
  AircraftModel,
  AircraftRole,
  ALL_FACTIONS,
  ALL_TECH_CATEGORIES,
  FACTION_META,
  Faction,
  getAlliance,
  isNeutral,
  ShipClass,
  TechCategory,
} from '../../types/game';

type IntelMode = 'TECH' | 'WEAPONS';
type WeaponFilter = 'ALL' | 'SHIPS' | 'AIRCRAFT' | 'GROUND';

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
  'TRANSPORT',
];

export const IntelligencePanel: React.FC = () => {
  const { t, i18n } = useTranslation();
  const isEn = i18n.language === 'en';

  const playerFaction = useGameStore((s) => s.playerFaction);
  const scenarioId = useGameStore((s) => s.scenarioId);
  const warPairs = useGameStore((s) => s.warPairs);
  const factions = useGameStore((s) => s.factions);
  const ships = useGameStore((s) => s.ships);
  const bases = useGameStore((s) => s.bases);
  const divisions = useGameStore((s) => s.divisions);
  const regiments = useGameStore((s) => s.regiments);

  const playerAlliance = getAlliance(playerFaction);

  const sortedFactions = useMemo(() => {
    const rank = (f: Faction) => {
      if (f === playerFaction) return 0;
      if (getAlliance(f) !== playerAlliance && !isNeutral(playerFaction, f, scenarioId, warPairs)) return 1;
      if (isNeutral(playerFaction, f, scenarioId, warPairs)) return 2;
      return 3;
    };
    return [...ALL_FACTIONS].sort((a, b) => rank(a) - rank(b));
  }, [playerFaction, playerAlliance, scenarioId, warPairs]);

  const defaultFaction = useMemo(() => {
    const firstHostile = sortedFactions.find(
      (f) => f !== playerFaction && getAlliance(f) !== playerAlliance && !isNeutral(playerFaction, f, scenarioId, warPairs)
    );
    return firstHostile ?? sortedFactions[0] ?? playerFaction;
  }, [sortedFactions, playerFaction, playerAlliance, scenarioId, warPairs]);

  const [selectedFaction, setSelectedFaction] = useState<Faction>(defaultFaction);
  const [mode, setMode] = useState<IntelMode>('TECH');
  const [selectedTechCat, setSelectedTechCat] = useState<TechCategory | 'ALL'>('ALL');
  const [weaponFilter, setWeaponFilter] = useState<WeaponFilter>('ALL');

  const fState = factions[selectedFaction];
  const meta = FACTION_META[selectedFaction];
  const targetAlliance = getAlliance(selectedFaction);
  const isSelf = selectedFaction === playerFaction;
  const isAllied = !isSelf && targetAlliance === playerAlliance;
  const isNeutralFac = !isSelf && isNeutral(playerFaction, selectedFaction, scenarioId, warPairs);

  const completedTechIds = fState?.completedTechIds ?? [];
  const techBonuses = useMemo(
    () => getFactionTechBonuses(completedTechIds),
    [completedTechIds]
  );

  // Fleet & Ship stats for selected faction
  const factionShips = useMemo(
    () => Object.values(ships).filter((s) => s.faction === selectedFaction && s.status !== 'SUNK'),
    [ships, selectedFaction]
  );

  const activeShips = useMemo(
    () => factionShips.filter((s) => s.status !== 'BUILDING'),
    [factionShips]
  );

  const buildingShips = useMemo(
    () => factionShips.filter((s) => s.status === 'BUILDING'),
    [factionShips]
  );

  const shipCountByClass = useMemo(() => {
    const counts: Record<ShipClass, { active: number; building: number }> = {
      BB: { active: 0, building: 0 },
      CV: { active: 0, building: 0 },
      CVL: { active: 0, building: 0 },
      CA: { active: 0, building: 0 },
      CL: { active: 0, building: 0 },
      DD: { active: 0, building: 0 },
      SS: { active: 0, building: 0 },
      AO: { active: 0, building: 0 },
    };
    for (const s of factionShips) {
      if (s.status === 'BUILDING') counts[s.shipClass].building += 1;
      else counts[s.shipClass].active += 1;
    }
    return counts;
  }, [factionShips]);

  const activeShipCountByBlueprint = useMemo(() => {
    const map: Record<string, number> = {};
    for (const s of activeShips) {
      map[s.blueprintId] = (map[s.blueprintId] ?? 0) + 1;
    }
    return map;
  }, [activeShips]);

  // Aircraft counts across active ships & owned bases
  const { totalAircraft, aircraftCountByModelId } = useMemo(() => {
    let total = 0;
    const byModel: Record<string, number> = {};

    for (const s of activeShips) {
      if (s.airWing.stock && Object.keys(s.airWing.stock).length > 0) {
        for (const [modelId, cnt] of Object.entries(s.airWing.stock)) {
          if (cnt > 0) {
            byModel[modelId] = (byModel[modelId] ?? 0) + cnt;
            total += cnt;
          }
        }
      } else {
        total +=
          (s.airWing.fighters ?? 0) +
          (s.airWing.diveBombers ?? 0) +
          (s.airWing.torpedoBombers ?? 0);
      }
      total += s.airWing.seaplanes ?? 0;
    }

    for (const b of Object.values(bases)) {
      if (b.faction !== selectedFaction) continue;
      if (b.aircraftStock && Object.keys(b.aircraftStock).length > 0) {
        for (const [modelId, cnt] of Object.entries(b.aircraftStock)) {
          if (cnt > 0) {
            byModel[modelId] = (byModel[modelId] ?? 0) + cnt;
            total += cnt;
          }
        }
      } else {
        total += (b.landFighters ?? 0) + (b.landBombers ?? 0);
      }
    }

    return { totalAircraft: total, aircraftCountByModelId: byModel };
  }, [activeShips, bases, selectedFaction]);

  // Divisions & Regiments for selected faction
  const factionDivisions = useMemo(
    () => Object.values(divisions).filter((d) => d.faction === selectedFaction),
    [divisions, selectedFaction]
  );

  const factionRegiments = useMemo(
    () =>
      Object.values(regiments).filter(
        (r) => r.faction === selectedFaction && r.status !== 'DESTROYED'
      ),
    [regiments, selectedFaction]
  );

  const regimentCountsByType = useMemo(() => {
    const counts = {
      INFANTRY: { active: 0, building: 0 },
      PARATROOPER: { active: 0, building: 0 },
      ARMOR: { active: 0, building: 0 },
      ARTILLERY: { active: 0, building: 0 },
      TRUCK: { active: 0, building: 0 },
    };
    for (const r of factionRegiments) {
      if (r.status === 'BUILDING') counts[r.type].building += 1;
      else counts[r.type].active += 1;
    }
    return counts;
  }, [factionRegiments]);

  const activeResearchNode = fState?.activeResearch
    ? TECH_TREE.find((n) => n.id === fState.activeResearch?.techId)
    : null;

  // Ship blueprints for selected faction (custom first, then standard)
  const factionShipBlueprints = useMemo(() => {
    const custom = fState?.customShipBlueprints ?? [];
    const standard = SHIP_BLUEPRINTS.filter((bp) => bp.faction === selectedFaction);
    return [...custom, ...standard];
  }, [fState?.customShipBlueprints, selectedFaction]);

  // Aircraft models for selected faction
  const factionAircraftModels = useMemo(() => {
    const custom = (fState?.customAircraftModels ?? []).filter(
      (m) => m.faction === selectedFaction
    );
    const standard = AIRCRAFT_MODELS.filter((m) => m.faction === selectedFaction);
    return [...custom, ...standard];
  }, [fState?.customAircraftModels, selectedFaction]);

  const activeAircraftIdByRole = useMemo(() => {
    const map: Record<AircraftRole, string> = {
      FIGHTER: '',
      DIVE_BOMBER: '',
      TORPEDO_BOMBER: '',
      LAND_FIGHTER: '',
      LAND_BOMBER: '',
      ARMY_FIGHTER: '',
      ARMY_BOMBER: '',
      SEAPLANE: '',
      TRANSPORT: '',
    };
    for (const role of ALL_AIRCRAFT_ROLES) {
      const m = getActiveAircraftModel(
        selectedFaction,
        role,
        completedTechIds,
        fState?.customAircraftModels,
        fState?.activeCustomAircraftIds
      );
      if (m) map[role] = m.id;
    }
    return map;
  }, [
    selectedFaction,
    completedTechIds,
    fState?.customAircraftModels,
    fState?.activeCustomAircraftIds,
  ]);

  const customTankBlueprints = fState?.customTankBlueprints ?? [];

  const statusBadge = isSelf
    ? {
        label: t('panels.intelligence.statusSelf'),
        cls: 'bg-[#102136] text-[#f5d57a]',
        Icon: Eye,
      }
    : isAllied
      ? {
          label: t('panels.diplomacy.statusAlly'),
          cls: 'bg-[#2e6f40] text-white',
          Icon: Shield,
        }
      : isNeutralFac
        ? {
            label: t('panels.diplomacy.statusNeutral'),
            cls: 'bg-[#b58900] text-white',
            Icon: Handshake,
          }
        : {
            label: t('panels.diplomacy.statusWar'),
            cls: 'bg-[#b82936] text-white',
            Icon: Swords,
          };

  const StatusIcon = statusBadge.Icon;

  const visibleTechCategories: TechCategory[] =
    selectedTechCat === 'ALL' ? ALL_TECH_CATEGORIES : [selectedTechCat];

  const bonusEntries = useMemo(() => {
    const entries: Array<{ key: string; label: string; value: number }> = [
      { key: 'recon', label: t('panels.intelligence.bonuses.recon'), value: techBonuses.recon },
      {
        key: 'nightCombat',
        label: t('panels.intelligence.bonuses.nightCombat'),
        value: techBonuses.nightCombat,
      },
      {
        key: 'firepower',
        label: t('panels.intelligence.bonuses.firepower'),
        value: techBonuses.firepower,
      },
      {
        key: 'torpedo',
        label: t('panels.intelligence.bonuses.torpedo'),
        value: techBonuses.torpedo,
      },
      {
        key: 'airAttack',
        label: t('panels.intelligence.bonuses.airAttack'),
        value: techBonuses.airAttack,
      },
      { key: 'aa', label: t('panels.intelligence.bonuses.aa'), value: techBonuses.aa },
      {
        key: 'groundAttack',
        label: t('panels.intelligence.bonuses.groundAttack'),
        value: techBonuses.groundAttack,
      },
      {
        key: 'groundArmor',
        label: t('panels.intelligence.bonuses.groundArmor'),
        value: techBonuses.groundArmor,
      },
      {
        key: 'command',
        label: t('panels.intelligence.bonuses.command'),
        value: techBonuses.command,
      },
      { key: 'intel', label: t('panels.intelligence.bonuses.intel'), value: techBonuses.intel },
      {
        key: 'ambush',
        label: t('panels.intelligence.bonuses.ambush'),
        value: techBonuses.ambush,
      },
      {
        key: 'economyOutput',
        label: t('panels.intelligence.bonuses.economyOutput'),
        value: techBonuses.economyOutput,
      },
      {
        key: 'buildSpeed',
        label: t('panels.intelligence.bonuses.buildSpeed'),
        value: techBonuses.buildSpeed,
      },
      {
        key: 'productionCost',
        label: t('panels.intelligence.bonuses.productionCost'),
        value: techBonuses.productionCost,
      },
    ];
    return entries.filter((e) => e.value > 0);
  }, [techBonuses, t]);

  const renderAircraftCard = (m: AircraftModel) => {
    const unlocked = !m.requiredTechId || completedTechIds.includes(m.requiredTechId);
    const isActive = activeAircraftIdByRole[m.role] === m.id;
    const count = aircraftCountByModelId[m.id] ?? 0;
    const reqNode = m.requiredTechId
      ? TECH_TREE.find((n) => n.id === m.requiredTechId)
      : null;

    return (
      <div
        key={m.id}
        className={`rounded border p-2 ${
          isActive
            ? 'border-[#2d6a4f] bg-[#edf6ef]'
            : unlocked
              ? 'border-[#8c6d3f]/40 bg-[#fffaf0]'
              : 'border-[#8c6d3f]/25 bg-[#f5efe0] opacity-70'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1 font-bold text-[#102136]">
              <span className="rounded bg-[#102136] px-1 py-0.5 text-[9px] text-[#f5d57a]">
                {t(`panels.designer.aircraft.roles.${m.role}`)}
              </span>
              <span className="truncate">{isEn ? m.englishName : m.name}</span>
              {m.isCustom && (
                <span className="rounded bg-[#8c6d3f] px-1 py-0.5 text-[9px] text-white">
                  {t('panels.intelligence.customBadge')}
                </span>
              )}
              {isActive && (
                <span className="rounded bg-[#2d6a4f] px-1 py-0.5 text-[9px] text-white">
                  {t('panels.intelligence.activeModelBadge')}
                </span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5 font-mono text-[10px] text-[#5e4d36]">
              <span>
                {t('panels.designer.aircraft.attackPower')}:{' '}
                <strong>{Math.round(m.attackPower * 100)}%</strong>
              </span>
              <span>
                {t('panels.designer.aircraft.combatRadius')}:{' '}
                <strong>{m.combatRadiusKm} km</strong>
              </span>
            </div>
          </div>

          <div className="shrink-0 text-right">
            {unlocked ? (
              count > 0 ? (
                <span className="rounded bg-[#efe4cc] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#102136]">
                  {t('panels.intelligence.inServiceAircraft', { count })}
                </span>
              ) : (
                <span className="text-[10px] font-semibold text-[#2d6a4f]">
                  {t('panels.intelligence.unlockedBadge')}
                </span>
              )
            ) : (
              <span className="inline-flex items-center gap-0.5 text-[10px] text-[#7a6850]">
                <Lock className="h-3 w-3" />
                {t('panels.intelligence.lockedBadge')}
              </span>
            )}
          </div>
        </div>
        {!unlocked && reqNode && (
          <div className="mt-1 text-[9px] text-[#7a6850]">
            {t('panels.intelligence.requiresTech', { name: getTechName(reqNode) })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {/* Nation Selector */}
      <div className="rounded border border-[#8c6d3f]/50 bg-[#fffaf0] p-2.5">
        <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-[#102136]">
          <Eye className="h-3.5 w-3.5 text-[#8c6d3f]" />
          <span>{t('panels.intelligence.selectNation')}</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {sortedFactions.map((fac) => {
            const facMeta = FACTION_META[fac];
            const selected = fac === selectedFaction;
            const facSelf = fac === playerFaction;
            const facAllied = !facSelf && getAlliance(fac) === playerAlliance;
            const facNeutral = !facSelf && isNeutral(playerFaction, fac, scenarioId, warPairs);
            const tag = facSelf
              ? t('panels.intelligence.tagSelf')
              : facAllied
                ? t('panels.diplomacy.statusAlly')
                : facNeutral
                  ? t('panels.diplomacy.statusNeutral')
                  : t('panels.diplomacy.statusWar');

            return (
              <button
                key={fac}
                type="button"
                onClick={() => setSelectedFaction(fac)}
                className={`flex items-center justify-between gap-1 rounded border px-2 py-1.5 text-left text-[11px] font-bold transition-colors ${
                  selected
                    ? 'border-[#102136] bg-[#102136] text-[#f5d57a] shadow-sm'
                    : 'border-[#8c6d3f]/35 bg-[#faf3e3] text-[#102136] hover:bg-[#efe4cc]'
                }`}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/40"
                    style={{ backgroundColor: facMeta.color }}
                  />
                  <span className="truncate">{getFactionShortName(fac)}</span>
                </span>
                <span
                  className={`shrink-0 rounded px-1 py-0.5 text-[9px] font-semibold ${
                    selected
                      ? 'bg-white/15 text-[#f5d57a]'
                      : facSelf
                        ? 'bg-[#102136]/10 text-[#102136]'
                        : facAllied
                          ? 'bg-[#2e6f40]/15 text-[#2e6f40]'
                          : facNeutral
                            ? 'bg-[#b58900]/15 text-[#8a6500]'
                            : 'bg-[#b82936]/15 text-[#b82936]'
                  }`}
                >
                  {tag}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Nation Dossier Summary */}
      <div className="rounded border border-[#8c6d3f]/50 bg-[#fffaf0] p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className="h-3 w-3 shrink-0 rounded-full"
              style={{ backgroundColor: meta.color }}
            />
            <span className="truncate text-sm font-bold text-[#102136]">
              {getFactionName(selectedFaction)}
            </span>
          </div>
          <span
            className={`flex shrink-0 items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold ${statusBadge.cls}`}
          >
            <StatusIcon className="h-3 w-3" />
            {statusBadge.label}
          </span>
        </div>

        <div className="mt-2.5 grid grid-cols-4 gap-1.5 text-center">
          <div className="rounded border border-[#8c6d3f]/30 bg-[#faf3e3] px-1.5 py-1.5">
            <div className="text-[9px] text-[#6b5a42]">{t('panels.intelligence.statTech')}</div>
            <div className="font-mono text-xs font-bold text-[#102136]">
              {completedTechIds.length}/{TECH_TREE.length}
            </div>
          </div>
          <div className="rounded border border-[#8c6d3f]/30 bg-[#faf3e3] px-1.5 py-1.5">
            <div className="text-[9px] text-[#6b5a42]">{t('panels.intelligence.statShips')}</div>
            <div className="font-mono text-xs font-bold text-[#102136]">
              {activeShips.length}
              {buildingShips.length > 0 && (
                <span className="text-[9px] text-[#1f6aa5]">+{buildingShips.length}</span>
              )}
            </div>
          </div>
          <div className="rounded border border-[#8c6d3f]/30 bg-[#faf3e3] px-1.5 py-1.5">
            <div className="text-[9px] text-[#6b5a42]">
              {t('panels.intelligence.statAircraft')}
            </div>
            <div className="font-mono text-xs font-bold text-[#102136]">{totalAircraft}</div>
          </div>
          <div className="rounded border border-[#8c6d3f]/30 bg-[#faf3e3] px-1.5 py-1.5">
            <div className="text-[9px] text-[#6b5a42]">
              {t('panels.intelligence.statDivisions')}
            </div>
            <div className="font-mono text-xs font-bold text-[#102136]">
              {factionDivisions.length}
            </div>
          </div>
        </div>
      </div>

      {/* Mode Switcher: Tech Intel vs Weapons Intel */}
      <div className="grid grid-cols-2 gap-1.5 rounded border border-[#8c6d3f]/50 bg-[#efe4cc] p-1">
        <button
          type="button"
          onClick={() => setMode('TECH')}
          className={`flex items-center justify-center gap-1.5 rounded px-2 py-1.5 text-xs font-bold transition-colors ${
            mode === 'TECH'
              ? 'bg-[#102136] text-[#f5d57a] shadow-sm'
              : 'text-[#453a2c] hover:bg-[#faf3e3]'
          }`}
        >
          <FlaskConical className="h-3.5 w-3.5" />
          <span>{t('panels.intelligence.tabs.TECH')}</span>
        </button>
        <button
          type="button"
          onClick={() => setMode('WEAPONS')}
          className={`flex items-center justify-center gap-1.5 rounded px-2 py-1.5 text-xs font-bold transition-colors ${
            mode === 'WEAPONS'
              ? 'bg-[#102136] text-[#f5d57a] shadow-sm'
              : 'text-[#453a2c] hover:bg-[#faf3e3]'
          }`}
        >
          <Wrench className="h-3.5 w-3.5" />
          <span>{t('panels.intelligence.tabs.WEAPONS')}</span>
        </button>
      </div>

      {/* ==================== TAB 1: TECH INTELLIGENCE ==================== */}
      {mode === 'TECH' && (
        <div className="space-y-3">
          {/* Active Research */}
          <div className="rounded border border-[#8c6d3f]/50 bg-[#fffaf0] p-2.5">
            <div className="text-[10px] font-bold tracking-wider text-[#6b5a42] uppercase">
              {t('panels.intelligence.activeResearchTitle')}
            </div>
            {fState?.activeResearch && activeResearchNode ? (
              <div className="mt-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-bold text-[#102136]">
                    <FlaskConical className="h-3.5 w-3.5 text-[#1f6aa5]" />
                    {getTechName(activeResearchNode)}
                  </span>
                  <span className="font-mono text-[10px] font-bold text-[#1f6aa5]">
                    {t('panels.tech.progressDays', {
                      current: fState.activeResearch.progressDays,
                      total: activeResearchNode.researchDays,
                    })}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded bg-[#d9ccb2]">
                  <div
                    className="h-full bg-[#1f6aa5]"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(
                          (fState.activeResearch.progressDays /
                            Math.max(1, activeResearchNode.researchDays)) *
                            100
                        )
                      )}%`,
                    }}
                  />
                </div>
              </div>
            ) : (
              <div className="mt-1 text-[11px] text-[#6b5a42]">
                {t('panels.intelligence.noActiveResearch')}
              </div>
            )}
          </div>

          {/* Aggregated Tech Bonuses */}
          <div className="rounded border border-[#8c6d3f]/40 bg-[#faf3e3] p-2.5">
            <div className="mb-1.5 text-[10px] font-bold tracking-wider text-[#5e4d36] uppercase">
              {t('panels.intelligence.bonusSummaryTitle')}
            </div>
            {bonusEntries.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {bonusEntries.map((b) => (
                  <span
                    key={b.key}
                    className="rounded border border-[#8c6d3f]/35 bg-[#fffaf0] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#102136]"
                  >
                    {b.label} <span className="text-[#2d6a4f]">+{b.value}%</span>
                  </span>
                ))}
              </div>
            ) : (
              <div className="text-[11px] text-[#6b5a42]">
                {t('panels.intelligence.noBonusesYet')}
              </div>
            )}
          </div>

          {/* Tech Category Filter */}
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => setSelectedTechCat('ALL')}
              className={`rounded border px-2 py-1 text-[10px] font-bold transition-colors ${
                selectedTechCat === 'ALL'
                  ? 'border-[#102136] bg-[#102136] text-[#f5d57a]'
                  : 'border-[#8c6d3f]/40 bg-[#fffaf0] text-[#453a2c] hover:bg-[#efe4cc]'
              }`}
            >
              {t('panels.tech.allCategories', {
                done: completedTechIds.length,
                total: TECH_TREE.length,
              })}
            </button>
            {ALL_TECH_CATEGORIES.map((cat) => {
              const Icon = CATEGORY_ICONS[cat];
              const catNodes = TECH_TREE.filter((n) => n.category === cat);
              const doneCount = catNodes.filter((n) => completedTechIds.includes(n.id)).length;
              const active = selectedTechCat === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedTechCat(cat)}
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

          {/* Tech List */}
          <div className="space-y-3">
            {visibleTechCategories.map((cat) => {
              const Icon = CATEGORY_ICONS[cat];
              const nodes = TECH_TREE.filter((n) => n.category === cat);
              return (
                <div key={cat} className="space-y-1.5">
                  <div className="flex items-center gap-1.5 border-b border-[#8c6d3f]/40 pb-1 font-bold text-[#102136]">
                    <Icon className="h-3.5 w-3.5 text-[#8c6d3f]" />
                    <span>{t(`panels.tech.categories.${cat}`)}</span>
                  </div>
                  {nodes.map((node) => {
                    const done = completedTechIds.includes(node.id);
                    const inProg = fState?.activeResearch?.techId === node.id;
                    return (
                      <div
                        key={node.id}
                        className={`rounded border p-2 ${
                          done
                            ? 'border-[#3a6b4c] bg-[#edf6ef]'
                            : inProg
                              ? 'border-[#1f6aa5] bg-[#eef5fb]'
                              : 'border-[#8c6d3f]/30 bg-[#f7f1e3] opacity-75'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="font-bold text-[#102136]">{getTechName(node)}</span>
                            {node.isAltHistory && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-[#8c1925] px-1 py-0.5 text-[9px] font-bold text-white">
                                <Sparkles className="h-2.5 w-2.5" />
                                {t('panels.shipyard.altHistoryBadge')}
                              </span>
                            )}
                          </div>
                          {done ? (
                            <span className="flex shrink-0 items-center gap-1 text-[10px] font-bold text-[#2d6a4f]">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {t('panels.tech.completed')}
                            </span>
                          ) : inProg ? (
                            <span className="shrink-0 font-mono text-[10px] font-bold text-[#1f6aa5]">
                              {t('panels.tech.inProgress')}
                            </span>
                          ) : (
                            <span className="shrink-0 text-[10px] text-[#7a6850]">
                              {t('panels.intelligence.notResearched')}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[10px] leading-relaxed text-[#4a3e2e]">
                          {getTechDescription(node)}
                        </p>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== TAB 2: WEAPONS INTELLIGENCE ==================== */}
      {mode === 'WEAPONS' && (
        <div className="space-y-3">
          {/* Sub-filter Pills */}
          <div className="grid grid-cols-4 gap-1">
            {(
              [
                { id: 'ALL', label: t('panels.intelligence.weaponFilters.ALL') },
                { id: 'SHIPS', label: t('panels.intelligence.weaponFilters.SHIPS') },
                { id: 'AIRCRAFT', label: t('panels.intelligence.weaponFilters.AIRCRAFT') },
                { id: 'GROUND', label: t('panels.intelligence.weaponFilters.GROUND') },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setWeaponFilter(item.id)}
                className={`rounded border px-1.5 py-1 text-[10px] font-bold transition-colors ${
                  weaponFilter === item.id
                    ? 'border-[#102136] bg-[#102136] text-[#f5d57a]'
                    : 'border-[#8c6d3f]/40 bg-[#fffaf0] text-[#453a2c] hover:bg-[#efe4cc]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* ---- NAVAL SHIPS ---- */}
          {(weaponFilter === 'ALL' || weaponFilter === 'SHIPS') && (
            <div className="space-y-2">
              <div className="flex items-center justify-between border-b border-[#8c6d3f]/40 pb-1 font-bold text-[#102136]">
                <span className="flex items-center gap-1.5">
                  <Anchor className="h-3.5 w-3.5 text-[#8c6d3f]" />
                  {t('panels.intelligence.navalSectionTitle')}
                </span>
                <span className="font-mono text-[10px] text-[#5e4d36]">
                  {t('panels.intelligence.activeShipsTotal', { count: activeShips.length })}
                </span>
              </div>

              {/* Fleet Composition by Class */}
              <div className="grid grid-cols-4 gap-1">
                {ALL_SHIP_CLASSES.map((cls) => {
                  const cnt = shipCountByClass[cls];
                  return (
                    <div
                      key={cls}
                      title={getShipClassLabel(cls)}
                      className={`rounded border px-1.5 py-1 text-center font-mono text-[10px] ${
                        cnt.active > 0 || cnt.building > 0
                          ? 'border-[#8c6d3f]/40 bg-[#fffaf0] text-[#102136]'
                          : 'border-[#8c6d3f]/20 bg-[#f5efe0] text-[#8a7a64]'
                      }`}
                    >
                      <div className="text-[9px] font-bold">{cls}</div>
                      <div className="font-bold">
                        {cnt.active}
                        {cnt.building > 0 && (
                          <span className="text-[9px] text-[#1f6aa5]">+{cnt.building}</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Ship Blueprints */}
              <div className="space-y-1.5">
                {factionShipBlueprints.map((bp) => {
                  const unlocked =
                    !bp.requiredTechId || completedTechIds.includes(bp.requiredTechId);
                  const count = activeShipCountByBlueprint[bp.id] ?? 0;
                  const reqNode = bp.requiredTechId
                    ? TECH_TREE.find((n) => n.id === bp.requiredTechId)
                    : null;

                  return (
                    <div
                      key={bp.id}
                      className={`rounded border p-2 ${
                        bp.isCustom
                          ? 'border-[#1f6aa5]/60 bg-[#eef5fb]'
                          : unlocked
                            ? 'border-[#8c6d3f]/40 bg-[#fffaf0]'
                            : 'border-[#8c6d3f]/25 bg-[#f5efe0] opacity-70'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1 font-bold text-[#102136]">
                          <span className="rounded bg-[#102136] px-1 py-0.5 font-mono text-[9px] text-[#f5d57a]">
                            {bp.shipClass}
                          </span>
                          <span>{bp.isCustom ? bp.name : getBlueprintName(bp)}</span>
                          {bp.isCustom && (
                            <span className="rounded bg-[#8c6d3f] px-1 py-0.5 text-[9px] text-white">
                              {t('panels.intelligence.customBadge')}
                            </span>
                          )}
                          {bp.isAltHistory && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-[#8c1925] px-1 py-0.5 text-[9px] font-bold text-white">
                              <Sparkles className="h-2.5 w-2.5" />
                              {t('panels.shipyard.altHistoryBadge')}
                            </span>
                          )}
                        </div>
                        <div className="shrink-0">
                          {unlocked ? (
                            count > 0 ? (
                              <span className="rounded bg-[#efe4cc] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#102136]">
                                {t('panels.intelligence.inServiceShips', { count })}
                              </span>
                            ) : (
                              <span className="text-[10px] font-semibold text-[#2d6a4f]">
                                {t('panels.intelligence.unlockedBadge')}
                              </span>
                            )
                          ) : (
                            <span className="inline-flex items-center gap-0.5 text-[10px] text-[#7a6850]">
                              <Lock className="h-3 w-3" />
                              {t('panels.intelligence.lockedBadge')}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5 font-mono text-[10px] text-[#5e4d36]">
                        <span>HP {bp.maxHp}</span>
                        <span>
                          {t('panels.designer.stats.firepower')} {bp.firepower}
                        </span>
                        <span>
                          {t('panels.designer.stats.armor')} {bp.armor}
                        </span>
                        {bp.torpedo > 0 && (
                          <span>
                            {t('panels.designer.stats.torpedo')} {bp.torpedo}
                          </span>
                        )}
                        <span>AA {bp.aa}</span>
                        <span>{bp.speed}kt</span>
                        {bp.airCapacity > 0 && (
                          <span>
                            {t('panels.designer.ship.airCapacity')} {bp.airCapacity}
                          </span>
                        )}
                        {(bp.seaplaneCapacity ?? 0) > 0 && (
                          <span>
                            {t('panels.designer.ship.seaplaneCapacity')} {bp.seaplaneCapacity}
                          </span>
                        )}
                        {bp.cargoCapacity > 0 && (
                          <span>
                            {t('panels.designer.ship.cargoCapacity')} {bp.cargoCapacity}
                          </span>
                        )}
                      </div>

                      {!unlocked && reqNode && (
                        <div className="mt-1 text-[9px] text-[#7a6850]">
                          {t('panels.intelligence.requiresTech', { name: getTechName(reqNode) })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ---- AIRCRAFT ---- */}
          {(weaponFilter === 'ALL' || weaponFilter === 'AIRCRAFT') && (
            <div className="space-y-2">
              <div className="flex items-center justify-between border-b border-[#8c6d3f]/40 pb-1 font-bold text-[#102136]">
                <span className="flex items-center gap-1.5">
                  <Plane className="h-3.5 w-3.5 text-[#8c6d3f]" />
                  {t('panels.intelligence.aircraftSectionTitle')}
                </span>
                <span className="font-mono text-[10px] text-[#5e4d36]">
                  {t('panels.intelligence.totalAircraftLabel', { count: totalAircraft })}
                </span>
              </div>

              <div className="space-y-1.5">
                {factionAircraftModels.map((m) => renderAircraftCard(m))}
              </div>
            </div>
          )}

          {/* ---- GROUND WEAPONS & ARMOR ---- */}
          {(weaponFilter === 'ALL' || weaponFilter === 'GROUND') && (
            <div className="space-y-2">
              <div className="flex items-center justify-between border-b border-[#8c6d3f]/40 pb-1 font-bold text-[#102136]">
                <span className="flex items-center gap-1.5">
                  <Swords className="h-3.5 w-3.5 text-[#8c6d3f]" />
                  {t('panels.intelligence.groundSectionTitle')}
                </span>
                <span className="font-mono text-[10px] text-[#5e4d36]">
                  {t('army.listSummary', {
                    divs: factionDivisions.length,
                    regs: factionRegiments.length,
                  })}
                </span>
              </div>

              {/* Active Regiment Breakdown */}
              <div className="grid grid-cols-2 gap-1.5">
                {ALL_REGIMENT_TYPES.map((rt) => {
                  const spec = REGIMENT_SPECS[rt];
                  const cnt = regimentCountsByType[rt];
                  const atkMult = 1 + techBonuses.groundAttack / 100;
                  const armMult = 1 + techBonuses.groundArmor / 100;

                  return (
                    <div
                      key={rt}
                      className="rounded border border-[#8c6d3f]/40 bg-[#fffaf0] p-2"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-[#102136]">
                          {t(`army.regTypes.${rt}`)}
                        </span>
                        <span className="rounded bg-[#efe4cc] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#102136]">
                          {cnt.active}
                          {cnt.building > 0 && (
                            <span className="text-[#1f6aa5]">+{cnt.building}</span>
                          )}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 font-mono text-[9px] text-[#5e4d36]">
                        <span>HP {spec.maxHp}</span>
                        <span>
                          {t('panels.intelligence.softAtk')}{' '}
                          {Math.round(spec.softAttack * atkMult)}
                        </span>
                        <span>
                          {t('panels.intelligence.hardAtk')}{' '}
                          {Math.round(spec.hardAttack * atkMult)}
                        </span>
                        <span>
                          {t('panels.designer.stats.armor')}{' '}
                          {Math.round(spec.armor * armMult)}
                        </span>
                        {spec.siege > 0 && (
                          <span>
                            {t('panels.intelligence.siegeStat')} {spec.siege}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Custom Tank Blueprints */}
              {customTankBlueprints.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-[#102136]">
                    {t('panels.intelligence.customTanksTitle', {
                      count: customTankBlueprints.length,
                    })}
                  </div>
                  {customTankBlueprints.map((tb) => (
                    <div
                      key={tb.id}
                      className="rounded border border-[#1f6aa5]/60 bg-[#eef5fb] p-2"
                    >
                      <div className="flex items-center gap-1.5 font-bold text-[#102136]">
                        <span className="rounded bg-[#102136] px-1 py-0.5 text-[9px] text-[#f5d57a]">
                          {t(`panels.designer.tank.chassis.${tb.chassis}`)}
                        </span>
                        <span>{tb.name}</span>
                        <span className="rounded bg-[#8c6d3f] px-1 py-0.5 text-[9px] text-white">
                          {t('panels.intelligence.customBadge')}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5 font-mono text-[10px] text-[#5e4d36]">
                        <span>HP {tb.maxHp}</span>
                        <span>
                          {t('panels.intelligence.hardAtk')} {tb.hardAttack}
                        </span>
                        <span>
                          {t('panels.intelligence.softAtk')} {tb.softAttack}
                        </span>
                        <span>
                          {t('panels.designer.stats.armor')} {tb.armor}
                        </span>
                        <span>
                          {t('panels.intelligence.siegeStat')} {tb.siege}
                        </span>
                        <span>
                          {t('panels.designer.stats.speed')} {tb.speed}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
