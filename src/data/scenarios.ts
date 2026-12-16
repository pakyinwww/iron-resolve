import i18n from '../i18n';
import { getBaseName, getFactionName, getScenarioTitle } from '../i18n/helpers';
import {
  Admiral,
  ALL_FACTIONS,
  ArmyDivision,
  Base,
  DiplomacyMode,
  Faction,
  FACTION_META,
  FactionState,
  Fleet,
  GameState,
  getInitialWarPairs,
  Regiment,
  RegimentType,
  ScenarioDefinition,
  Ship,
} from '../types/game';
import { ADMIRAL_TEMPLATES } from './admirals';
import {
  getAircraftStockTotal,
  getBaseMaxAircraft,
  hydrateBaseAircraftStock,
  hydrateShipAirWingStock,
  syncBaseAircraftCounts,
} from './aircraft';
import { BASE_TEMPLATES } from './bases';
import { createRegiment } from './regiments';
import { createShipFromBlueprint } from './ships';
import { getDivisionStats } from '../engine/army';
import { hydrateBaseEconomy, syncFactionResourceTotals } from '../engine/economy';
import { createInitialLandLineStates } from '../engine/landTransport';
import { createInitialRumors } from '../engine/rumors';

export const SCENARIOS: ScenarioDefinition[] = [
  {
    id: 'marco_polo_1937',
    title: '1937.06 盧溝橋事變前夕',
    subtitle: '全面抗戰爆發前・歐亞戰雲密布',
    startDate: { year: 1937, month: 6, day: 1 },
    description:
      '1937年夏，日本關東軍盤踞滿洲（奉天、哈爾濱、大連），虎視眈眈華北與上海；國民政府仍握有北平、上海與長江門戶。歐洲與太平洋尚處戰前局勢，各國尚未列裝後期超級戰艦，全球大戰一觸即發。',
    isAltHistory: false,
    difficultyLabel: '戰前開局',
  },
  {
    id: 'tora_1941',
    title: '1941.12 全球大戰爆發',
    subtitle: '四大洋全面開戰',
    startDate: { year: 1941, month: 12, day: 1 },
    description:
      '日軍機動部隊席捲太平洋與東南亞，德國俾斯麥艦隊與 U-Boat 狼群封鎖大西洋，英美同盟須在太平洋、印度洋、地中海與大西洋四線苦戰並展開反攻。',
    isAltHistory: false,
    difficultyLabel: '經典開局',
  },
  {
    id: 'midway_1942',
    title: '1942.06 命運轉折點',
    subtitle: '中途島與大西洋決戰',
    startDate: { year: 1942, month: 6, day: 1 },
    description:
      '軸心國在東西兩翼達到極盛：聯合艦隊直逼中途島與印度洋，德軍威脅蘇伊士與大西洋航線；英美主力航母特遣艦隊整軍待發，決定全球制海權歸屬。',
    isAltHistory: false,
    difficultyLabel: '進階戰役',
  },
  {
    id: 'iron_ocean_1943',
    title: '1943.09 鐵血四大洋',
    subtitle: '架空：超大和・H-44・蒙大拿・獅級決戰',
    startDate: { year: 1943, month: 9, day: 1 },
    description:
      '架空超級海戰世界線！五大海軍強權皆投入終極兵器：超大和 51cm、德國 H-44 巨砲與 XXI 級電潛、美國蒙大拿級、英國獅級、蘇聯級與噴射艦載機全面對決！',
    isAltHistory: true,
    difficultyLabel: '架空史詩',
  },
];

export function formatGameDate(
  startDate: { year: number; month: number; day: number },
  dayCount: number,
  lang?: string
): string {
  const d = new Date(Date.UTC(startDate.year, startDate.month - 1, startDate.day));
  d.setUTCDate(d.getUTCDate() + (dayCount - 1));
  const activeLang = lang ?? i18n.language;
  if (activeLang === 'en') {
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      timeZone: 'UTC',
    }).format(d);
  }
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}年${m}月${day}日`;
}

export function createInitialGameState(
  scenarioId: string,
  playerFaction: Faction,
  diplomacyMode: DiplomacyMode = 'HISTORICAL'
): GameState {
  const scenario = SCENARIOS.find((s) => s.id === scenarioId) ?? SCENARIOS[0];

  const isPreWar = scenarioId === 'marco_polo_1937';
  const isMidway = scenarioId === 'midway_1942';
  const isAlt = scenarioId === 'iron_ocean_1943';

  const bases: Record<string, Base> = {};
  for (const tpl of BASE_TEMPLATES) {
    bases[tpl.id] = hydrateBaseEconomy(
      {
        ...tpl,
        dailyOutput: { ...tpl.dailyOutput },
        neighbors: [...tpl.neighbors],
      },
      isAlt
    );
  }

  if (isPreWar) {
    bases['shanghai'].faction = 'ROC';
    bases['beiping'].faction = 'ROC';
    bases['guadalcanal'].faction = 'USN';
    bases['rabaul'].faction = 'RN';
    bases['brest'].faction = 'FRA';
    bases['dakar'].faction = 'FRA';
    bases['bergen'].faction = 'FRA';
    bases['narvik'].faction = 'FRA';
    bases['warsaw'].faction = 'FRA';
    bases['beirut'].faction = 'FRA';
  }
  if (scenarioId === 'midway_1942' || scenarioId === 'iron_ocean_1943') {
    bases['manila'].faction = 'IJN';
    bases['singapore'].faction = 'IJN';
    bases['balikpapan'].faction = 'IJN';
    bases['wake'].faction = 'IJN';
  }
  if (scenarioId === 'tora_1941') {
    bases['guadalcanal'].faction = 'USN';
    bases['rabaul'].faction = 'RN';
  }

  const admirals: Record<string, Admiral> = {};
  for (const adm of ADMIRAL_TEMPLATES) {
    admirals[adm.id] = { ...adm, assignedFleetId: null };
  }

  const ships: Record<string, Ship> = {};
  const fleets: Record<string, Fleet> = {};

  const addFleet = (
    id: string,
    name: string,
    faction: Faction,
    baseId: string,
    admiralId: string | null,
    shipSpecs: Array<[string, string]>
  ) => {
    const base = bases[baseId];
    const shipIds: string[] = [];
    for (const [bpId, shipName] of shipSpecs) {
      const ship = createShipFromBlueprint(bpId, shipName, {
        fleetId: id,
        baseId,
        exp: scenarioId === 'iron_ocean_1943' ? 55 : isPreWar ? 20 : 30,
      });
      ships[ship.id] = ship;
      shipIds.push(ship.id);
    }
    fleets[id] = {
      id,
      name,
      faction,
      admiralId,
      shipIds,
      mission: 'IDLE',
      baseId,
      originBaseId: baseId,
      targetBaseId: null,
      targetX: null,
      targetY: null,
      x: base.x,
      y: base.y,
      progress: 0,
      route: [],
      cargoFuel: 0,
      cargoAmmo: 0,
      autoSupplyLoop: null,
      detected: faction === playerFaction,
    };
    if (admiralId && admirals[admiralId]) {
      admirals[admiralId].assignedFleetId = id;
    }
  };


  // ================= IJN FLEETS =================
  addFleet(
    'ijn_f1',
    '第一機動艦隊',
    'IJN',
    isMidway ? 'saipan' : 'kure',
    'nagumo',
    isAlt
      ? [
          ['ijn_shokaku', '翔鶴'],
          ['ijn_shokaku', '瑞鶴'],
          ['ijn_shokaku', '大鳳'],
          ['ijn_takao', '高雄'],
          ['ijn_kagero', '雪風'],
        ]
      : isPreWar
      ? [
          ['ijn_shokaku', '赤城'],
          ['ijn_shokaku', '加賀'],
          ['ijn_ryujo', '龍驤'],
          ['ijn_takao', '高雄'],
          ['ijn_kagero', '陽炎'],
        ]
      : [
          ['ijn_shokaku', '赤城'],
          ['ijn_shokaku', '加賀'],
          ['ijn_shokaku', '翔鶴'],
          ['ijn_takao', '利根'],
          ['ijn_kagero', '陽炎'],
        ]
  );
  addFleet(
    'ijn_f2',
    '聯合艦隊主力',
    'IJN',
    isMidway ? 'truk' : 'yokosuka',
    'yamamoto',
    isAlt
      ? [
          ['ijn_super_yamato', '超大和'],
          ['ijn_yamato', '武藏'],
          ['ijn_ryujo', '瑞鳳'],
          ['ijn_takao', '愛宕'],
          ['ijn_kagero', '時雨'],
        ]
      : isPreWar
      ? [
          ['ijn_nagato', '長門'],
          ['ijn_nagato', '陸奧'],
          ['ijn_takao', '愛宕'],
          ['ijn_agano', '阿賀野'],
          ['ijn_kagero', '不知火'],
        ]
      : [
          ['ijn_yamato', '大和'],
          ['ijn_nagato', '長門'],
          ['ijn_ryujo', '龍驤'],
          ['ijn_takao', '愛宕'],
          ['ijn_kagero', '不知火'],
        ]
  );
  addFleet(
    'ijn_f3',
    '南遣攻略艦隊',
    'IJN',
    isMidway || isAlt ? 'singapore' : 'takao',
    'kurita',
    isPreWar
      ? [
          ['ijn_takao', '摩耶'],
          ['ijn_takao', '利根'],
          ['ijn_kagero', '夕立'],
          ['ijn_ao', '知床'],
        ]
      : [
          ['ijn_nagato', '陸奧'],
          ['ijn_takao', '摩耶'],
          ['ijn_agano', '阿賀野'],
          ['ijn_kagero', '夕立'],
          ['ijn_ao', '知床'],
        ]
  );
  addFleet(
    'ijn_f4',
    '第六潛水戰隊',
    'IJN',
    'truk',
    'tanaka',
    isAlt
      ? [
          ['ijn_i400', '伊400'],
          ['ijn_i400', '伊401'],
          ['ijn_i19', '伊19'],
        ]
      : [
          ['ijn_i19', '伊19'],
          ['ijn_i19', '伊26'],
          ['ijn_i19', '伊168'],
        ]
  );

  // ================= KMS (GERMANY) FLEETS =================
  addFleet(
    'kms_f1',
    '北海公海艦隊',
    'KMS',
    'kiel',
    'lutjens',
    isAlt
      ? [
          ['kms_h44', '大德意志 (H-44)'],
          ['kms_bismarck', '俾斯麥號'],
          ['kms_graf_zeppelin', '齊柏林伯爵'],
          ['kms_hipper', '歐根親王'],
          ['kms_z36', 'Z-36'],
        ]
      : isPreWar
      ? [
          ['kms_hipper', '希佩爾上將'],
          ['kms_hipper', '布呂歇爾'],
          ['kms_hipper', '歐根親王'],
          ['kms_z36', 'Z-23'],
        ]
      : [
          ['kms_bismarck', '俾斯麥號'],
          ['kms_bismarck', '鐵必制號'],
          ['kms_graf_zeppelin', '齊柏林伯爵'],
          ['kms_hipper', '歐根親王'],
          ['kms_z36', 'Z-23'],
        ]
  );
  addFleet(
    'kms_f2',
    '大西洋狼群潛艦隊',
    'KMS',
    isPreWar ? 'kiel' : 'brest',
    'donitz',
    isAlt
      ? [
          ['kms_type_xxi', 'U-2501'],
          ['kms_type_xxi', 'U-2511'],
          ['kms_uboat', 'U-99'],
          ['kms_ao', '阿爾特馬克'],
        ]
      : [
          ['kms_uboat', 'U-47'],
          ['kms_uboat', 'U-99'],
          ['kms_uboat', 'U-100'],
          ['kms_ao', '阿爾特馬克'],
        ]
  );
  addFleet(
    'kms_f3',
    '挪威突擊艦隊',
    'KMS',
    isPreWar ? 'kiel' : 'bergen',
    'marschall',
    isPreWar
      ? [
          ['kms_bismarck', '沙恩霍斯特'],
          ['kms_z36', 'Z-25'],
          ['kms_z36', 'Z-36'],
        ]
      : [
          ['kms_bismarck', '沙恩霍斯特'],
          ['kms_hipper', '希佩爾上將'],
          ['kms_hipper', '布呂歇爾'],
          ['kms_z36', 'Z-25'],
        ]
  );

  // ================= RM (ITALY) FLEETS =================
  addFleet(
    'rm_f1',
    '義大利第一主力艦隊',
    'RM',
    'taranto',
    'iachino',
    isAlt
      ? [
          ['rm_up41', '帝國號 (UP.41)'],
          ['rm_littorio', '利托里奧號'],
          ['rm_aquila', '天鷹號'],
          ['rm_zara', '札拉號'],
          ['rm_soldati', '士兵號'],
        ]
      : isPreWar
      ? [
          ['rm_cavour', '加富爾伯爵'],
          ['rm_zara', '札拉號'],
          ['rm_condottieri', '奧斯塔公爵'],
          ['rm_soldati', '士兵號'],
        ]
      : [
          ['rm_littorio', '利托里奧號'],
          ['rm_littorio', '維內托號'],
          ['rm_zara', '札拉號'],
          ['rm_condottieri', '奧斯塔公爵'],
          ['rm_soldati', '士兵號'],
        ]
  );
  addFleet(
    'rm_f2',
    '地中海破襲艦隊',
    'RM',
    'tripoli',
    'sansonetti',
    isAlt
      ? [
          ['rm_cavour', '加富爾伯爵'],
          ['rm_zara', '菲烏梅號'],
          ['rm_soldati', '阿維埃雷號'],
          ['rm_cagni', '卡尼號'],
        ]
      : isPreWar
      ? [
          ['rm_zara', '菲烏梅號'],
          ['rm_soldati', '阿維埃雷號'],
          ['rm_marconi', '馬可尼號'],
        ]
      : [
          ['rm_cavour', '加富爾伯爵'],
          ['rm_zara', '菲烏梅號'],
          ['rm_soldati', '阿維埃雷號'],
          ['rm_marconi', '馬可尼號'],
        ]
  );

  // ================= USN FLEETS =================
  addFleet(
    'usn_f1',
    '第16太平洋特遣艦隊',
    'USN',
    'pearl_harbor',
    'spruance',
    isAlt
      ? [
          ['usn_essex', '企業號'],
          ['usn_essex', '艾塞克斯'],
          ['usn_essex', '列星頓'],
          ['usn_baltimore', '巴爾的摩'],
          ['usn_fletcher', '佛萊契爾'],
        ]
      : isPreWar
      ? [
          ['usn_independence', '列星頓'],
          ['usn_independence', '約克鎮號'],
          ['usn_baltimore', '北安普頓'],
          ['usn_cleveland', '亞特蘭大'],
          ['usn_fletcher', '佛萊契爾'],
        ]
      : [
          ['usn_essex', '企業號'],
          ['usn_essex', '大黃蜂號'],
          ['usn_baltimore', '北安普頓'],
          ['usn_cleveland', '亞特蘭大'],
          ['usn_fletcher', '佛萊契爾'],
        ]
  );
  addFleet(
    'usn_f2',
    '太平洋主力戰列艦隊',
    'USN',
    'san_francisco',
    'lee',
    isAlt
      ? [
          ['usn_montana', '蒙大拿號'],
          ['usn_iowa', '密蘇里號'],
          ['usn_independence', '獨立號'],
          ['usn_baltimore', '昆西號'],
          ['usn_ao', '西馬龍'],
        ]
      : isPreWar
      ? [
          ['usn_south_dakota', '華盛頓'],
          ['usn_baltimore', '昆西號'],
          ['usn_cleveland', '海倫娜'],
          ['usn_ao', '西馬龍'],
        ]
      : [
          ['usn_south_dakota', '南達科他'],
          ['usn_south_dakota', '華盛頓'],
          ['usn_independence', '約克鎮號'],
          ['usn_cleveland', '海倫娜'],
          ['usn_ao', '西馬龍'],
        ]
  );
  addFleet(
    'usn_f3',
    '大西洋特遣艦隊',
    'USN',
    'new_york',
    'halsey',
    isPreWar
      ? [
          ['usn_independence', '遊騎兵號'],
          ['usn_baltimore', '威奇托'],
          ['usn_fletcher', '拉菲'],
          ['usn_gato', '貓鯊號'],
        ]
      : [
          ['usn_iowa', '愛荷華號'],
          ['usn_independence', '遊騎兵號'],
          ['usn_baltimore', '威奇托'],
          ['usn_fletcher', '拉菲'],
          ['usn_gato', '貓鯊號'],
        ]
  );

  // ================= RN (ROYAL NAVY) FLEETS =================
  addFleet(
    'rn_f1',
    '皇家本土艦隊',
    'RN',
    'scapa_flow',
    'tovey',
    isAlt
      ? [
          ['rn_lion', '獅號 (Lion)'],
          ['rn_kgv', '喬治五世'],
          ['rn_illustrious', '光輝號'],
          ['rn_county', '諾福克'],
          ['rn_tribal', '哥薩克'],
        ]
      : isPreWar
      ? [
          ['rn_kgv', '胡德號'],
          ['rn_illustrious', '皇家方舟'],
          ['rn_county', '諾福克'],
          ['rn_tribal', '哥薩克'],
        ]
      : [
          ['rn_kgv', '喬治五世'],
          ['rn_kgv', '胡德號'],
          ['rn_illustrious', '皇家方舟'],
          ['rn_county', '諾福克'],
          ['rn_tribal', '哥薩克'],
        ]
  );
  addFleet(
    'rn_f2',
    '地中海艦隊 (Force H)',
    'RN',
    'alexandria',
    'cunningham',
    isPreWar
      ? [
          ['rn_kgv', '厭戰號'],
          ['rn_county', '薩福克'],
          ['rn_tribal', '傑維斯'],
          ['rn_tclass', '海神號'],
        ]
      : [
          ['rn_kgv', '厭戰號'],
          ['rn_illustrious', '勝利號'],
          ['rn_county', '薩福克'],
          ['rn_tribal', '傑維斯'],
          ['rn_tclass', '海神號'],
        ]
  );
  addFleet(
    'rn_f3',
    '遠東印度洋艦隊',
    'RN',
    isMidway || isAlt ? 'colombo' : 'singapore',
    'somerville',
    isPreWar
      ? [
          ['rn_county', '多塞特郡'],
          ['rn_tribal', '部族號'],
          ['rn_ao', '波浪號'],
        ]
      : [
          ['rn_kgv', '威爾斯親王'],
          ['rn_illustrious', '不屈號'],
          ['rn_county', '多塞特郡'],
          ['rn_tribal', '部族號'],
          ['rn_ao', '波浪號'],
        ]
  );

  addFleet('ussr_f1', '北方艦隊', 'USSR', 'murmansk', 'golovko', [
    ...(isAlt ? [['ussr_sovetsky', '蘇聯號'] as [string, string]] : []),
    ['ussr_gnevny', '雷鳴號'],
    ['ussr_gnevny', '粉碎號'],
    ['ussr_shchuka', 'Shch-402'],
    ['ussr_tanker', '莫斯科號'],
  ]);
  addFleet('ussr_f2', '波羅的海艦隊', 'USSR', 'leningrad', 'tributs', [
    ['ussr_kirov', '基洛夫號'],
    ['ussr_gnevny', '警戒號'],
    ['ussr_shchuka', 'Shch-303'],
  ]);
  addFleet('ussr_f3', '蘇聯太平洋艦隊', 'USSR', 'vladivostok', 'yumashev', [
    ['ussr_gnevny', '堅決號'],
    ['ussr_shchuka', 'Shch-101'],
    ['ussr_shchuka', 'Shch-102'],
  ]);

  // ================= ROC (CHINA) FLEETS =================
  addFleet(
    'roc_f1',
    '東南第一艦隊',
    'ROC',
    isPreWar ? 'shanghai' : 'fuzhou',
    'chen_shaokuan',
    isAlt
      ? [
          ['roc_kunlun', '崑崙號'],
          ['roc_zhongshan_cvl', '中山號'],
          ['roc_chongqing', '重慶號'],
          ['roc_fujian', '福建號'],
          ['roc_qianlong_ss', '潛龍一號'],
        ]
      : isPreWar
      ? [
          ['roc_ninghai', '寧海號'],
          ['roc_ninghai', '平海號'],
          ['roc_fujian', '福建號'],
          ['roc_yongfeng', '永豐號'],
        ]
      : [
          ['roc_chongqing', '重慶號'],
          ['roc_ninghai', '寧海號'],
          ['roc_ninghai', '平海號'],
          ['roc_fujian', '福建號'],
          ['roc_yongfeng', '永豐號'],
        ]
  );

  // ================= FRA (FRANCE & EUROPEAN ALLIES) FLEETS =================
  addFleet(
    'fra_f1',
    '法蘭西大西洋艦隊',
    'FRA',
    isPreWar ? 'brest' : 'noumea',
    isPreWar || isAlt ? 'darlan' : 'muselier',
    isAlt
      ? [
          ['fra_alsace', '阿爾薩斯號'],
          ['fra_richelieu', '黎塞留號'],
          ['fra_bearn', '貝亞恩號'],
          ['fra_algerie', '阿爾及利亞號'],
          ['fra_surcouf_heavy', '新絮庫夫號'],
        ]
      : isPreWar
      ? [
          ['fra_dunkerque', '敦克爾克號'],
          ['fra_bearn', '貝亞恩號'],
          ['fra_algerie', '阿爾及利亞號'],
          ['fra_glorie', '光榮號'],
          ['fra_fantasque', '空想號'],
        ]
      : [
          ['fra_richelieu', '黎塞留號'],
          ['fra_bearn', '貝亞恩號'],
          ['fra_algerie', '阿爾及利亞號'],
          ['fra_fantasque', '空想號'],
          ['fra_surcouf', '絮庫夫號'],
        ]
  );
  addFleet(
    'fra_f2',
    '歐陸盟軍遠征艦隊',
    'FRA',
    isMidway || isAlt ? 'noumea' : 'balikpapan',
    'helfrich',
    [
      ['fra_glorie', '德魯伊特號'],
      ['fra_glorie', '爪哇號'],
      ['fra_fantasque', '閃電號'],
      ['fra_surcouf', '絮庫夫二號'],
    ]
  );

  const baseTech = isAlt
    ? ['radar_1', 'radar_2', 'air_1', 'air_2', 'ord_1', 'ord_2', 'ord_3']
    : isMidway
    ? ['radar_1', 'air_1']
    : [];

  const opTargets: Record<Faction, string> = {
    IJN: isPreWar
      ? 'shanghai'
      : scenarioId === 'tora_1941'
      ? 'singapore'
      : scenarioId === 'midway_1942'
      ? 'midway'
      : 'pearl_harbor',
    KMS: isPreWar ? 'warsaw' : scenarioId === 'tora_1941' ? 'gibraltar' : 'scapa_flow',
    RM: isPreWar || scenarioId === 'tora_1941' ? 'alexandria' : 'gibraltar',
    USN: isPreWar || scenarioId === 'tora_1941' ? 'truk' : 'saipan',
    USSR: isPreWar ? 'kiel' : 'narvik',
    RN: isPreWar ? 'kiel' : scenarioId === 'tora_1941' ? 'taranto' : 'brest',
    ROC: isPreWar ? 'dalian' : scenarioId === 'tora_1941' ? 'shanghai' : 'takao',
    FRA: isPreWar ? 'kiel' : scenarioId === 'tora_1941' ? 'dakar' : 'brest',
  };

  const factions = {} as Record<Faction, FactionState>;
  for (const fac of ALL_FACTIONS) {
    const targetId = opTargets[fac];
    factions[fac] = {
      faction: fac,
      resources: isAlt
        ? { funds: 13000, steel: 10500, oil: 11500, aluminum: 4800 }
        : isPreWar
        ? { funds: 6800, steel: 5800, oil: 6400, aluminum: 2400 }
        : { funds: 8200, steel: 7000, oil: 7800, aluminum: 3000 },
      completedTechIds:
        !isPreWar && (fac === 'USN' || fac === 'RN')
          ? Array.from(new Set([...baseTech, 'radar_1']))
          : [...baseTech],
      activeResearch: null,
      currentOperation: {
        id: `op_${fac}_1`,
        title: i18n.t('hud.opCapture', { base: getBaseName(bases[targetId]) }),
        targetBaseId: targetId,
        type: 'CAPTURE',
        deadlineDay: 90,
        rewardFunds: 5500,
        status: 'ACTIVE',
      },
      victoryPoints: Object.values(bases)
        .filter((b) => b.faction === fac)
        .reduce((acc, b) => acc + b.strategicValue, 0),
    };
  }

  const syncedFactions = syncFactionResourceTotals(factions, bases);

  // Seed initial Army Divisions & Regiments across inland cities & key fronts
  const regiments: Record<string, Regiment> = {};
  const divisions: Record<string, ArmyDivision> = {};
  const addDivision = (
    id: string,
    name: string,
    faction: Faction,
    baseId: string,
    regTypes: RegimentType[]
  ) => {
    const regIds: string[] = [];
    for (const type of regTypes) {
      const reg = createRegiment(type, faction, { baseId, divisionId: id });
      regiments[reg.id] = reg;
      regIds.push(reg.id);
    }
    const div: ArmyDivision = {
      id,
      name,
      faction,
      regimentIds: regIds,
      mission: 'IDLE',
      baseId,
      originBaseId: baseId,
      targetBaseId: null,
      activeLineId: null,
      legDaysTotal: 0,
      legDaysRemaining: 0,
      route: [],
      fuel: 400,
      maxFuel: 400,
      ammo: 400,
      maxAmmo: 400,
    };
    const stats = getDivisionStats(div, regiments);
    div.maxFuel = stats.maxFuel;
    div.fuel = stats.maxFuel;
    div.maxAmmo = stats.maxAmmo;
    div.ammo = stats.maxAmmo;
    divisions[id] = div;
  };

  addDivision('kms_div1', '第1裝甲師團', 'KMS', 'berlin', ['ARMOR', 'ARMOR', 'INFANTRY', 'ARTILLERY', 'TRUCK']);
  addDivision('kms_div2', '東線後勤運輸隊', 'KMS', isPreWar ? 'munich' : 'warsaw', ['TRUCK', 'TRUCK', 'INFANTRY']);
  addDivision('rm_div_rome', '義大利本土主力師', 'RM', 'rome', ['ARMOR', 'INFANTRY', 'INFANTRY', 'TRUCK']);
  addDivision('rm_gar_tripoli', '利比亞裝甲守備師', 'RM', 'tripoli', ['INFANTRY', 'ARMOR', 'ARTILLERY']);
  addDivision('ussr_div1', '近衛第1機械化師團', 'USSR', 'moscow', ['ARMOR', 'INFANTRY', 'INFANTRY', 'ARTILLERY', 'TRUCK']);
  addDivision('ussr_div2', '高加索油料運輸隊', 'USSR', 'baku', ['TRUCK', 'TRUCK', 'INFANTRY']);
  addDivision('ussr_gar_smolensk', '斯摩棱斯克守備師', 'USSR', 'smolensk', ['INFANTRY', 'INFANTRY']);
  addDivision('ussr_gar_murmansk', '北極圈守備師', 'USSR', 'murmansk', ['INFANTRY', 'ARTILLERY']);
  addDivision('ijn_div1', '關東軍第1師團', 'IJN', 'mukden', ['INFANTRY', 'INFANTRY', 'ARTILLERY', 'TRUCK']);
  addDivision('ijn_div2', '本州鐵道輜重隊', 'IJN', 'yokosuka', ['TRUCK', 'TRUCK']);
  addDivision('ijn_gar_kure', '本土近衛師團', 'IJN', 'kure', ['INFANTRY', 'INFANTRY']);
  addDivision('ijn_gar_harbin', '北滿守備師團', 'IJN', 'harbin', ['INFANTRY']);
  addDivision('usn_div1', '第1裝甲師', 'USN', 'chicago', ['ARMOR', 'ARMOR', 'INFANTRY', 'TRUCK']);
  addDivision('usn_div2', '大陸幹線運輸團', 'USN', 'denver', ['TRUCK', 'TRUCK']);
  addDivision('usn_gar_pearl', '夏威夷守備師', 'USN', 'pearl_harbor', ['INFANTRY', 'ARTILLERY']);
  addDivision('rn_div1', '第8軍團主力師', 'RN', 'cairo', ['ARMOR', 'INFANTRY', 'ARTILLERY', 'TRUCK']);
  addDivision('rn_gar_alamein', '阿拉曼守備旅', 'RN', 'el_alamein', ['INFANTRY', 'INFANTRY']);
  addDivision('rn_gar_baghdad', '伊拉克守備旅', 'RN', 'baghdad', ['INFANTRY', 'TRUCK']);
  addDivision('rn_gar_singapore', '馬來亞守備師', 'RN', 'singapore', ['INFANTRY']);
  addDivision('roc_div_chongqing', '國軍第1主力軍', 'ROC', 'chongqing', ['INFANTRY', 'INFANTRY', 'ARTILLERY', 'TRUCK']);
  addDivision('roc_div_changsha', '第九戰區長沙守備軍', 'ROC', 'changsha', ['INFANTRY', 'INFANTRY', 'ARTILLERY']);
  addDivision('roc_div_kunming', '滇緬運輸遠征軍', 'ROC', 'kunming', ['INFANTRY', 'TRUCK', 'TRUCK']);
  addDivision('roc_div_xian', '關中防衛師', 'ROC', 'xian', ['INFANTRY', 'INFANTRY']);
  addDivision('roc_gar_fuzhou', '東南沿海守備師', 'ROC', 'fuzhou', ['INFANTRY', 'ARTILLERY']);
  addDivision('fra_gar_noumea', '自由法國太平洋師', 'FRA', 'noumea', ['INFANTRY', 'ARTILLERY']);
  if (isPreWar) {
    addDivision('roc_div_beiping', '國民革命軍第29軍', 'ROC', 'beiping', ['INFANTRY', 'INFANTRY', 'ARTILLERY']);
    addDivision('roc_div_shanghai', '淞滬警備軍', 'ROC', 'shanghai', ['INFANTRY', 'INFANTRY', 'ARTILLERY']);
    addDivision('fra_div_brest', '法蘭西第1機械化師', 'FRA', 'brest', ['ARMOR', 'INFANTRY', 'INFANTRY', 'TRUCK']);
    addDivision('fra_gar_warsaw', '波蘭守備師', 'FRA', 'warsaw', ['INFANTRY', 'INFANTRY', 'ARTILLERY']);
  } else {
    addDivision('ijn_gar_beiping', '華北方面軍', 'IJN', 'beiping', ['INFANTRY', 'INFANTRY', 'ARTILLERY']);
  }

  // Attach 1 starter Transport Ship (AO) to each faction's primary task force (can carry cargo OR 1 division)
  const starterTransportMap: Array<[string, string, string]> = [
    ['ijn_f1', 'ijn_ao', '第一號運輸艦'],
    ['kms_f1', 'kms_ao', '阿爾特馬克運輸艦'],
    ['rm_f1', 'rm_ao', '布倫內羅運輸艦'],
    ['usn_f1', 'usn_ao', '西馬龍運輸艦'],
    ['rn_f1', 'rn_ao', 'HMS Wave Transport'],
    ['ussr_f1', 'ussr_tanker', '莫斯科運輸艦'],
    ['roc_f1', 'roc_ao', '太康運輸艦'],
    ['fra_f1', 'fra_ao', '塞納河運輸艦'],
  ];
  for (const [fleetId, bpId, shipName] of starterTransportMap) {
    const fl = fleets[fleetId];
    if (!fl) continue;
    const tr = createShipFromBlueprint(bpId, shipName, {
      fleetId: fl.id,
      baseId: fl.baseId,
      exp: 35,
    });
    ships[tr.id] = tr;
    fl.shipIds.push(tr.id);
    fl.embarkedDivisionIds = [];
  }

  // Hydrate per-model aircraft hangar stocks for all bases and carriers
  for (const [bid, base] of Object.entries(bases)) {
    const techIds = syncedFactions[base.faction]?.completedTechIds ?? [];
    bases[bid] = hydrateBaseAircraftStock(base, techIds);
  }
  // Seed historical starter transport aircraft at major airfields
  const starterTransports: Array<[string, string, number]> = [
    ['san_francisco', 'usn_c47', 24],
    ['pearl_harbor', 'usn_c47', 16],
    ['scapa_flow', 'rn_dakota', 16],
    ['cairo', 'rn_dakota', 16],
    ['chongqing', 'roc_c47', 14],
    ['kunming', 'roc_c47', 16],
    ['moscow', 'ussr_li2', 18],
    ['berlin', 'kms_ju52', 20],
    ['kiel', 'kms_ju52', 12],
    ['kure', 'ijn_l2d', 12],
    ['yokosuka', 'ijn_l2d', 10],
    ['rome', 'rm_sm82', 12],
    ['noumea', 'fra_potez650', 12],
    ...(isPreWar ? [['brest', 'fra_potez650', 12] as [string, string, number]] : []),
  ];
  for (const [bid, modelId, count] of starterTransports) {
    const b = bases[bid];
    if (!b || b.airfieldLevel < 1) continue;
    const room = Math.max(0, getBaseMaxAircraft(b) - getAircraftStockTotal(b.aircraftStock));
    const add = Math.min(count, room);
    if (add <= 0) continue;
    const stock = { ...(b.aircraftStock ?? {}), [modelId]: (b.aircraftStock?.[modelId] ?? 0) + add };
    bases[bid] = syncBaseAircraftCounts({ ...b, aircraftStock: stock });
  }
  for (const [sid, ship] of Object.entries(ships)) {
    if (ship.airWing.maxCapacity > 0) {
      const techIds = syncedFactions[ship.faction]?.completedTechIds ?? [];
      ships[sid] = hydrateShipAirWingStock(ship, techIds);
    }
  }

  const dateStr = formatGameDate(scenario.startDate, 1);
  const firstPlayerFleet = Object.values(fleets).find((f) => f.faction === playerFaction);

  return {
    screen: 'PLAYING',
    scenarioId: scenario.id,
    playerFaction,
    diplomacyMode,
    warPairs: getInitialWarPairs(scenario.id),
    triggeredDiplomacyEvents: [],
    dayCount: 1,
    startDate: { ...scenario.startDate },
    speed: 0,
    weatherGlobal: 'CALM',
    factions: syncedFactions,
    bases,
    landShipments: [],
    landLineStates: createInitialLandLineStates(),
    airBridges: [],
    ships,
    fleets,
    regiments,
    divisions,
    admirals,
    telegrams: [
      {
        id: 'tg_init_1',
        day: 1,
        dateStr,
        title: i18n.t('telegrams.initTitle', {
          scenario: getScenarioTitle(scenario),
          faction: getFactionName(playerFaction),
        }),
        body: i18n.t('telegrams.initBody', {
          base: getBaseName(bases[opTargets[playerFaction]]),
        }),
        category: 'COUNCIL',
        read: false,
      },
    ],
    rumors: createInitialRumors(
      {
        scenarioId: scenario.id,
        playerFaction,
        warPairs: getInitialWarPairs(scenario.id),
        bases,
        fleets,
        ships,
        divisions,
      },
      dateStr
    ),
    activeBattle: null,
    selectedBaseId:
      playerFaction === 'FRA' && isPreWar ? 'brest' : FACTION_META[playerFaction].hqBaseId,
    selectedFleetId: firstPlayerFleet?.id ?? null,
    selectedDivisionId: null,
    activePanel: 'NONE',
    winner: null,
  };
}
