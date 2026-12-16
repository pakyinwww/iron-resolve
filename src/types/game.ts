export type Faction = 'IJN' | 'KMS' | 'RM' | 'USN' | 'RN' | 'USSR' | 'ROC' | 'FRA';

export type Alliance = 'AXIS' | 'ALLIES';

export type DiplomacyMode = 'HISTORICAL' | 'AHISTORICAL';

export const ALL_FACTIONS: Faction[] = ['IJN', 'KMS', 'RM', 'USN', 'RN', 'USSR', 'ROC', 'FRA'];

export function getAlliance(faction: Faction): Alliance {
  return faction === 'IJN' || faction === 'KMS' || faction === 'RM' ? 'AXIS' : 'ALLIES';
}

export function makeWarPairKey(a: Faction, b: Faction): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

export function getInitialWarPairs(scenarioId: string): string[] {
  if (scenarioId === 'marco_polo_1937') {
    return [makeWarPairKey('IJN', 'ROC')];
  }
  const pairs: string[] = [];
  for (let i = 0; i < ALL_FACTIONS.length; i++) {
    for (let j = i + 1; j < ALL_FACTIONS.length; j++) {
      const a = ALL_FACTIONS[i];
      const b = ALL_FACTIONS[j];
      if (getAlliance(a) === getAlliance(b)) continue;
      if (
        scenarioId !== 'iron_ocean_1943' &&
        ((a === 'USSR' && b === 'IJN') || (a === 'IJN' && b === 'USSR'))
      ) {
        continue;
      }
      pairs.push(makeWarPairKey(a, b));
    }
  }
  return pairs;
}

export function isNeutral(
  a: Faction,
  b: Faction,
  scenarioId: string,
  warPairs?: string[]
): boolean {
  if (a === b || getAlliance(a) === getAlliance(b)) return false;
  const activeWarPairs = warPairs ?? getInitialWarPairs(scenarioId);
  return !activeWarPairs.includes(makeWarPairKey(a, b));
}

export function isHostile(
  a: Faction,
  b: Faction,
  scenarioId: string,
  warPairs?: string[]
): boolean {
  return getAlliance(a) !== getAlliance(b) && !isNeutral(a, b, scenarioId, warPairs);
}

export const FACTION_META: Record<
  Faction,
  {
    name: string;
    shortName: string;
    hqBaseId: string;
    alliance: Alliance;
    color: string;
    badgeBg: string;
    flagLabel: string;
  }
> = {
  IJN: {
    name: '大日本帝國政府',
    shortName: '日本政府',
    hqBaseId: 'kure',
    alliance: 'AXIS',
    color: '#c0392b',
    badgeBg: '#b82936',
    flagLabel: '旭日旗',
  },
  KMS: {
    name: '德意志國政府',
    shortName: '德國政府',
    hqBaseId: 'kiel',
    alliance: 'AXIS',
    color: '#5c6670',
    badgeBg: '#464f59',
    flagLabel: '鐵十字',
  },
  RM: {
    name: '義大利王國政府',
    shortName: '義大利政府',
    hqBaseId: 'taranto',
    alliance: 'AXIS',
    color: '#6b8e23',
    badgeBg: '#55701c',
    flagLabel: '三色旗',
  },
  USN: {
    name: '美利堅合眾國政府',
    shortName: '美國政府',
    hqBaseId: 'san_francisco',
    alliance: 'ALLIES',
    color: '#1f6aa5',
    badgeBg: '#1f6aa5',
    flagLabel: '星條旗',
  },
  USSR: {
    name: '蘇維埃聯邦政府',
    shortName: '蘇聯政府',
    hqBaseId: 'murmansk',
    alliance: 'ALLIES',
    color: '#d97706',
    badgeBg: '#a94c08',
    flagLabel: '紅星旗',
  },
  RN: {
    name: '大英帝國政府',
    shortName: '英國政府',
    hqBaseId: 'scapa_flow',
    alliance: 'ALLIES',
    color: '#2e8b57',
    badgeBg: '#257047',
    flagLabel: '聯合旗',
  },
  ROC: {
    name: '中華民國政府',
    shortName: '中國政府',
    hqBaseId: 'chongqing',
    alliance: 'ALLIES',
    color: '#0891b2',
    badgeBg: '#0e7490',
    flagLabel: '青天白日旗',
  },
  FRA: {
    name: '法蘭西與歐陸同盟',
    shortName: '歐陸盟軍',
    hqBaseId: 'noumea',
    alliance: 'ALLIES',
    color: '#4f46e5',
    badgeBg: '#3730a3',
    flagLabel: '藍白紅三色旗',
  },
};

export type ShipClass = 'BB' | 'CV' | 'CVL' | 'CA' | 'CL' | 'DD' | 'SS' | 'AO';

export type ShipStatus = 'ACTIVE' | 'REPAIRING' | 'BUILDING' | 'SUNK';

export type RegimentType = 'INFANTRY' | 'ARMOR' | 'ARTILLERY' | 'TRUCK' | 'PARATROOPER';

export type TankChassisClass = 'LIGHT' | 'MEDIUM' | 'HEAVY' | 'SUPER_HEAVY';

export interface TankBlueprint {
  id: string;
  name: string;
  faction: Faction;
  chassis: TankChassisClass;
  requiredFactoryLevel: number;
  buildCost: Resources;
  buildDays: number;
  maxHp: number;
  maxOrg: number;
  softAttack: number;
  hardAttack: number;
  armor: number;
  siege: number;
  speed: number;
  cargoCapacity: number;
  dailyFuel: number;
  dailyAmmo: number;
  isCustom?: boolean;
}

export type RegimentStatus = 'ACTIVE' | 'BUILDING' | 'DESTROYED';

export type DivisionMission = 'IDLE' | 'MARCH' | 'ATTACK' | 'SUPPLY';

export interface Regiment {
  id: string;
  type: RegimentType;
  blueprintId?: string;
  name: string;
  faction: Faction;
  hp: number;
  maxHp: number;
  org: number;
  maxOrg: number;
  softAttack: number;
  hardAttack: number;
  armor: number;
  siege: number;
  speed: number;
  cargoCapacity: number;
  dailyFuel: number;
  dailyAmmo: number;
  status: RegimentStatus;
  divisionId: string | null;
  baseId: string | null;
  daysRemaining: number;
}

export interface ArmyDivision {
  id: string;
  name: string;
  faction: Faction;
  regimentIds: string[]; // up to 5 regiments
  mission: DivisionMission;
  baseId: string | null; // current base if stationary, null if marching
  originBaseId: string | null;
  targetBaseId: string | null;
  activeLineId: string | null;
  legDaysTotal: number;
  legDaysRemaining: number;
  route: string[]; // queued destination base IDs
  fuel: number;
  maxFuel: number;
  ammo: number;
  maxAmmo: number;
  food?: number;
  maxFood?: number;
  embarkedFleetId?: string | null; // non-null if currently aboard an amphibious fleet
  cargo?: Partial<Record<CargoResourceKey, number>>;
  standingOrder?: StandingOrder | null;
  standingOrderLeg?: 'OUTBOUND' | 'RETURN' | null;
}

export type FleetMission =
  | 'IDLE'
  | 'MOVE'
  | 'PATROL'
  | 'SUPPLY'
  | 'BOMBARD'
  | 'INVADE';

export type BattlePhase = 'RECON' | 'AIR' | 'SURFACE' | 'LAND' | 'PURSUIT' | 'RESULT';

export type TacticalStance = 'ALL_OUT' | 'CARRIER_STANDOFF' | 'NIGHT_TORPEDO' | 'RETREAT';

export type LandTactic = 'SHORE_BARRAGE' | 'AIR_SUPPORT' | 'ENCIRCLE' | 'WITHDRAW';

export type GameSpeed = 0 | 1 | 2 | 4;

export interface Resources {
  funds: number;
  steel: number;
  oil: number;
  aluminum: number;
}

export interface LocalStockpile {
  steel: number;
  oil: number;
  aluminum: number;
}

export type CargoResourceKey = 'steel' | 'oil' | 'aluminum' | 'fuel' | 'ammo' | 'food';

export interface StandingOrder {
  enabled: boolean;
  mode: 'EXPORT_EXCESS' | 'SUPPLY_DEFICIT';
  originBaseId: string;
  destinationBaseId: string;
  triggerResource: CargoResourceKey | 'ANY';
  triggerThreshold: number;
  reserveAtOrigin: number;
  cargoFilter: CargoResourceKey[];
  returnCargoFilter?: CargoResourceKey[];
  pauseOnDanger: boolean;
}

export type BaseType = 'PORT' | 'INLAND_CITY' | 'STRONGPOINT';

export type LandTerrain = 'PLAINS' | 'DESERT' | 'PLATEAU' | 'MOUNTAIN' | 'TUNDRA' | 'JUNGLE';

export type RailLevel = 0 | 1 | 2;

export interface LandLineState {
  id: string;
  railLevel: RailLevel;
  upgradingDaysLeft?: number;
}

export type BaseFacilityKey =
  | 'portLevel'
  | 'airfieldLevel'
  | 'fortLevel'
  | 'industryLevel'
  | 'depotLevel'
  | 'factoryLevel';

export type AircraftStock = Record<string, number>;

export interface AirWing {
  fighters: number;
  diveBombers: number;
  torpedoBombers: number;
  maxCapacity: number;
  seaplanes?: number;
  maxSeaplanes?: number;
  /** Per-model aircraft hangar stock (sum <= maxCapacity). Cached counts above stay synced. */
  stock?: AircraftStock;
}

export interface ShipBlueprint {
  id: string;
  name: string;
  className: string; // e.g., "大和型", "Essex-class"
  shipClass: ShipClass;
  faction: Faction;
  maxHp: number;
  armor: number;
  firepower: number;
  torpedo: number;
  aa: number;
  speed: number; // knots
  maxFuel: number;
  maxAmmo: number;
  airCapacity: number;
  seaplaneCapacity?: number;
  cargoCapacity: number; // for AO / transports
  buildCost: Resources;
  buildDays: number;
  requiredTechId?: string;
  isAltHistory?: boolean;
  isCustom?: boolean;
}

export interface Ship {
  id: string;
  blueprintId: string;
  name: string;
  className: string;
  shipClass: ShipClass;
  faction: Faction;
  hp: number;
  maxHp: number;
  armor: number;
  firepower: number;
  torpedo: number;
  aa: number;
  speed: number;
  fuel: number;
  maxFuel: number;
  ammo: number;
  maxAmmo: number;
  airWing: AirWing;
  cargoCapacity: number;
  exp: number; // 0..100
  status: ShipStatus;
  fleetId: string | null;
  baseId: string | null; // if docked or repairing/building
  daysRemaining: number; // for building or repairing
}

export interface Admiral {
  id: string;
  name: string;
  rank: string;
  faction: Faction;
  command: number; // 1..100 overall fleet bonus
  surface: number; // 1..100 gunnery/torpedo bonus
  air: number; // 1..100 carrier air strike bonus
  politics: number; // 1..100 council negotiation power
  portraitCode: string; // initials / badge motif
  bio: string;
  assignedFleetId: string | null;
  exp: number;
}

export interface Base {
  id: string;
  name: string;
  englishName: string;
  region: string;
  x: number; // map coordinates 0..1600
  y: number; // map coordinates 0..900
  faction: Faction;
  isHQ?: boolean;
  baseType?: BaseType; // defaults to 'PORT'
  portLevel: number; // 0..5 (0 for inland cities / strongpoints)
  airfieldLevel: number; // 0..5
  fortLevel: number; // 1..5
  industryLevel?: number; // 1..5 resource production scaling
  depotLevel?: number; // 1..5 warehouse capacity scaling
  factoryLevel?: number; // 0..5 army regiment & ordnance manufacturing
  fuel: number;
  maxFuel: number;
  ammo: number;
  maxAmmo: number;
  food?: number;
  maxFood?: number;
  dailyFood?: number;
  stockpile?: LocalStockpile; // locally stored steel/oil/aluminum
  maxStockpile?: LocalStockpile;
  landFighters: number;
  landBombers: number;
  landTransports?: number;
  /** Per-model base hangar stock (synced with landFighters / landBombers / landTransports). */
  aircraftStock?: AircraftStock;
  lastAirstrikeDay?: number;
  dailyOutput: Resources; // strategic resource generation
  neighbors: string[]; // sea lane connected base IDs
  strategicValue: number; // VP value
}

export interface Fleet {
  id: string;
  name: string;
  faction: Faction;
  admiralId: string | null;
  shipIds: string[];
  mission: FleetMission;
  baseId: string | null; // current docked base, null if at sea
  originBaseId: string | null;
  targetBaseId: string | null;
  targetX?: number | null; // open-ocean destination X
  targetY?: number | null; // open-ocean destination Y
  x: number;
  y: number;
  progress: number; // 0..1 along current leg
  route: string[]; // queued base IDs
  cargoFuel: number;
  cargoAmmo: number;
  cargo?: Partial<Record<CargoResourceKey, number>>;
  /** Crated / transported aircraft carried by AO transport ships (cannot launch strikes). */
  cargoAircraft?: AircraftStock;
  embarkedDivisionIds?: string[]; // ArmyDivision IDs currently aboard LST ships in this fleet
  standingOrder?: StandingOrder | null;
  standingOrderLeg?: 'OUTBOUND' | 'RETURN' | null;
  autoSupplyLoop?: {
    fromBaseId: string;
    toBaseId: string;
  } | null;
  detected: boolean;
  lastBombardDay?: number;
  lastAirstrikeDay?: number;
}

export type AircraftRole =
  | 'FIGHTER'
  | 'DIVE_BOMBER'
  | 'TORPEDO_BOMBER'
  | 'LAND_FIGHTER'
  | 'LAND_BOMBER'
  | 'ARMY_FIGHTER'
  | 'ARMY_BOMBER'
  | 'SEAPLANE'
  | 'TRANSPORT';

export type AirstrikeMode = 'ALL' | 'DIVE_BOMBER' | 'TORPEDO_BOMBER';

export interface AircraftModel {
  id: string;
  name: string;
  englishName: string;
  faction: Faction;
  role: AircraftRole;
  combatRadiusKm: number;
  combatRadiusPx: number;
  attackPower: number;
  /** Per-aircraft supply lift capacity per sortie (TRANSPORT role). */
  cargoCapacity?: number;
  requiredTechId?: string;
  isCustom?: boolean;
  /** Optional explicit per-aircraft production cost (funds + local aluminum). */
  unitCost?: { funds: number; aluminum: number };
}

export interface AirBridge {
  id: string;
  faction: Faction;
  fromBaseId: string;
  toBaseId: string;
  enabled: boolean;
  /** Max transport aircraft sorties allocated per day (0 = use all in-range transports at origin). */
  allocatedTransports: number;
  /** Optional fighter escort count from origin base to reduce enemy interception risk. */
  escortFighters: number;
  /** Cargo resource keys to airlift each day. */
  cargoFilter: CargoResourceKey[];
  /** Automatically skip daily run if estimated interception risk is high. */
  pauseOnDanger?: boolean;
  lastRunDay?: number;
  lastDelivered?: number;
  lastLosses?: number;
}

export type TacticalOrderType =
  | 'SHELL'
  | 'SHORE_BOMBARD'
  | 'AIRSTRIKE'
  | 'BASE_AIRSTRIKE'
  | 'BASE_FERRY'
  | 'BASE_AIRLIFT'
  | 'AIRBORNE_ASSAULT';

export interface TacticalTargetingState {
  type: TacticalOrderType;
  fleetId?: string;
  baseId?: string;
  airstrikeMode: AirstrikeMode;
  /** Optional player-customized per-model sortie package; null/undefined = auto-compose. */
  customSortieStock?: AircraftStock | null;
  /** For BASE_FERRY: aircraft model ID and count (undefined/<=0 means all available). */
  ferryModelId?: string;
  ferryCount?: number;
}

export interface StrikeVisualEffect {
  id: number;
  type: TacticalOrderType;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  label: string;
  timestamp: number;
}

export type TechCategory =
  | 'RADAR'
  | 'COMMS'
  | 'CRYPTO'
  | 'AVIATION'
  | 'ORDNANCE'
  | 'ARMOR'
  | 'INDUSTRY';

export const ALL_TECH_CATEGORIES: TechCategory[] = [
  'RADAR',
  'COMMS',
  'CRYPTO',
  'AVIATION',
  'ORDNANCE',
  'ARMOR',
  'INDUSTRY',
];

export interface TechNode {
  id: string;
  name: string;
  category: TechCategory;
  description: string;
  costFunds: number;
  researchDays: number;
  prereqId?: string;
  isAltHistory?: boolean;
  bonuses: {
    recon?: number;
    nightCombat?: number;
    airAttack?: number;
    aa?: number;
    firepower?: number;
    torpedo?: number;
    command?: number;
    intel?: number;
    ambush?: number;
    groundAttack?: number;
    groundArmor?: number;
    productionCost?: number;
    buildSpeed?: number;
    economyOutput?: number;
    unlockShipBlueprintIds?: string[];
  };
}

export interface ActiveResearch {
  techId: string;
  progressDays: number;
}

export interface StrategicOperation {
  id: string;
  title: string;
  targetBaseId: string;
  type: 'CAPTURE' | 'DEFEND';
  deadlineDay: number;
  rewardFunds: number;
  status: 'ACTIVE' | 'COMPLETED' | 'FAILED';
}

export interface BattleShipSnapshot {
  shipId: string;
  name: string;
  shipClass: ShipClass;
  hp: number;
  maxHp: number;
  hpBefore: number;
  planesBefore: number;
  planesAfter: number;
  sunk: boolean;
  damageDealt: number;
}

export interface BattleLogEntry {
  phase: BattlePhase;
  text: string;
  highlight?: Faction | 'NEUTRAL' | 'CRITICAL';
}

export interface LandBattleState {
  mode: 'AMPHIBIOUS' | 'OVERLAND' | 'SHORE_BOMBARD';
  round: number;
  maxRounds: number;
  attackerTroops: number;
  attackerMaxTroops: number;
  defenderTroops: number;
  defenderMaxTroops: number;
  fortHp: number;
  maxFortHp: number;
  navalSupportPower: number;
  airSupportPower: number;
  lastTactic: LandTactic | null;
  outcome: 'ONGOING' | 'CAPTURED' | 'REPULSED' | 'WITHDRAWN' | 'BOMBARD_COMPLETE';
  landFightersLost?: number;
  landBombersLost?: number;
}

export type AirstrikeTargetCategory =
  | 'ARMY'
  | 'SHIPS'
  | 'DEPOT'
  | 'AIRFIELD'
  | 'BATTERY';

export interface AirstrikeTacticalConfig {
  sourceKind: 'CARRIER' | 'BASE';
  targetKind: 'BASE' | 'FLEET';
  sourceName: string;
  targetName: string;
  originX: number;
  originY: number;
  sortieStock: AircraftStock;
  fighters: number;
  diveBombers: number;
  torpedoBombers: number;
  attackPowerPerBomber: number;
  torpedoRatio: number;
  weatherMult: number;
  admiralMult: number;
  techAirAttack: number;
  defenderRadarLevel?: number;
  modelSummary: string;
  dockedFleetIds: string[];
}

export interface AirstrikeVisualInfo {
  sourceKind: 'CARRIER' | 'BASE';
  targetKind: 'BASE' | 'FLEET';
  sourceName: string;
  targetName: string;
  fighters: number;
  diveBombers: number;
  torpedoBombers: number;
  enemyFighters: number;
  planesLost: number;
  enemyPlanesLost: number;
  totalDamage: number;
  garrisonDamage: number;
  fuelBurned: number;
  ammoBurned: number;
  modelSummary: string;
  sunkNames: string[];
  /** Optional interactive airstrike tactical breakdown committed at end of raid */
  fortDegraded?: boolean;
  enemyFightersLost?: number;
  enemyBombersLost?: number;
  shipDamageMap?: Record<string, number>;
  sunkShipIds?: string[];
  allocationMode?: 'AUTO' | 'MANUAL';
}

export interface ShellVisualInfo {
  sourceName: string;
  targetName: string;
  totalDamage: number;
  counterDamage: number;
  sunkNames: string[];
}

export interface BattleState {
  id: string;
  battleType?: 'NAVAL' | 'OVERLAND' | 'SHORE_BOMBARD' | 'AIRSTRIKE' | 'SHELL';
  locationName: string;
  locationX: number;
  locationY: number;
  baseId: string | null; // if battle happens at a base
  attackerBaseId?: string | null; // origin base for overland assaults
  attackerDivisionId?: string | null; // attacking division for overland/airborne battles
  attackerFaction: Faction;
  defenderFaction: Faction;
  attackerFleetId: string | null;
  defenderFleetId: string | null; // null if attacking undefended base
  phase: BattlePhase;
  stance: TacticalStance;
  isNight: boolean;
  weather: 'CLEAR' | 'CLOUDY' | 'SQUALL';
  reconWinner: Faction | 'TIE';
  attackerReconScore: number;
  defenderReconScore: number;
  attackerShips: BattleShipSnapshot[];
  defenderShips: BattleShipSnapshot[];
  baseDamageDealt: number;
  garrisonDamageDealt: number;
  baseCaptured: boolean;
  landBattle?: LandBattleState | null;
  airstrikeVisual?: AirstrikeVisualInfo | null;
  airstrikeConfig?: AirstrikeTacticalConfig | null;
  shellVisual?: ShellVisualInfo | null;
  alreadyApplied?: boolean;
  logs: BattleLogEntry[];
  animationSeed: number;
}

export interface TelegramMessage {
  id: string;
  day: number;
  dateStr: string;
  title: string;
  body: string;
  category: 'BATTLE' | 'LOGISTICS' | 'COUNCIL' | 'INTEL' | 'CONSTRUCTION';
  read: boolean;
}

export type RumorCategory = 'RUMOR' | 'WORLD' | 'GOSSIP';

export interface RumorItem {
  id: string;
  day: number;
  dateStr: string;
  title: string;
  body: string;
  source: string;
  category: RumorCategory;
  faction?: Faction;
  baseId?: string;
}

export interface ScenarioDefinition {
  id: string;
  title: string;
  subtitle: string;
  startDate: { year: number; month: number; day: number };
  description: string;
  isAltHistory: boolean;
  difficultyLabel: string;
}

export interface FactionState {
  faction: Faction;
  resources: Resources;
  completedTechIds: string[];
  activeResearch: ActiveResearch | null;
  customShipBlueprints?: ShipBlueprint[];
  customAircraftModels?: AircraftModel[];
  activeCustomAircraftIds?: Partial<Record<AircraftRole, string>>;
  customTankBlueprints?: TankBlueprint[];
  currentOperation: StrategicOperation | null;
  victoryPoints: number;
}

export interface LandShipment {
  lineId: string;
  from: string;
  to: string;
  arrival: number;
  fuel: number;
  ammo: number;
}

export interface GameState {
  landShipments: LandShipment[];
  landLineStates: Record<string, LandLineState>;
  airBridges?: AirBridge[];
  screen: 'TITLE' | 'PLAYING';
  scenarioId: string;
  playerFaction: Faction;
  diplomacyMode?: DiplomacyMode;
  warPairs?: string[];
  triggeredDiplomacyEvents?: string[];
  dayCount: number; // 1, 2, 3...
  startDate: { year: number; month: number; day: number };
  speed: GameSpeed;
  weatherGlobal: 'CALM' | 'MONSOON' | 'TYPHOON';
  factions: Record<Faction, FactionState>;
  bases: Record<string, Base>;
  ships: Record<string, Ship>;
  fleets: Record<string, Fleet>;
  regiments: Record<string, Regiment>;
  divisions: Record<string, ArmyDivision>;
  admirals: Record<string, Admiral>;
  telegrams: TelegramMessage[];
  rumors?: RumorItem[];
  activeBattle: BattleState | null;
  selectedBaseId: string | null;
  selectedFleetId: string | null;
  selectedDivisionId: string | null;
  activePanel: 'NONE' | 'BASE' | 'ARMY' | 'FLEET' | 'TECH' | 'DIPLOMACY' | 'INTELLIGENCE' | 'TELEGRAM' | 'ADMIRAL';
  winner: Alliance | null;
}
