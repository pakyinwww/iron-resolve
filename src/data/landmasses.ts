/**
 * Pacific-Centered Global World Map (2800 x 1100)
 * Longitude mapping: 0° (Prime Meridian / London) ≈ x=240, 180° (Mid-Pacific) ≈ x=1640,
 * 360°/0° wraps back at x=2800 (Atlantic seam between Americas and Europe/Africa).
 * Latitude mapping: Equator (0°) ≈ y=625.
 */
export const WORLD_MAP_W = 2800;
export const WORLD_MAP_H = 1100;

export interface Landmass {
  name: string;
  pts: Array<[number, number]>;
  isIsland?: boolean;
}

export interface IslandCluster {
  name: string;
  x: number;
  y: number;
  r: number;
  atoll?: boolean;
}

export interface MountainChain {
  pts: Array<[number, number]>;
}

export const LANDMASSES: Landmass[] = [
  // ================= EUROPE & NORTH ATLANTIC =================
  {
    name: 'GREENLAND',
    pts: [
      [12, 30],
      [78, 22],
      [118, 42],
      [112, 78],
      [82, 118],
      [48, 132],
      [20, 108],
      [6, 68],
    ],
  },
  {
    name: 'ICELAND',
    isIsland: true,
    pts: [
      [130, 104],
      [158, 98],
      [172, 110],
      [162, 124],
      [134, 122],
    ],
  },
  {
    name: 'GREAT_BRITAIN',
    isIsland: true,
    pts: [
      [196, 154],
      [212, 152],
      [218, 170],
      [226, 192],
      [234, 212],
      [224, 228],
      [198, 234],
      [190, 224],
      [198, 208],
      [192, 188],
      [190, 168],
    ],
  },
  {
    name: 'IRELAND',
    isIsland: true,
    pts: [
      [168, 192],
      [184, 188],
      [186, 212],
      [172, 220],
      [162, 208],
    ],
  },
  {
    name: 'SCANDINAVIA',
    pts: [
      [268, 62],
      [318, 52],
      [368, 60],
      [392, 92],
      [386, 134],
      [368, 162],
      [348, 154],
      [346, 120],
      [328, 146],
      [322, 178],
      [298, 184],
      [286, 162],
      [260, 168],
      [252, 142],
      [262, 104],
    ],
  },
  {
    name: 'EUROPE',
    pts: [
      [164, 294],
      [192, 260], // Brittany / Brest
      [218, 256],
      [246, 238],
      [278, 222],
      [304, 206], // Jutland
      [316, 188],
      [328, 206], // Kiel
      [358, 206],
      [396, 188],
      [430, 168],
      [490, 156],
      [552, 146],
      [564, 290],
      [518, 304],
      [482, 302],
      [464, 326], // Anatolia
      [424, 336],
      [404, 314],
      [388, 344], // Greece
      [372, 336],
      [364, 308],
      [348, 326], // Italy heel (Taranto)
      [332, 338],
      [322, 318],
      [304, 298],
      [288, 304],
      [264, 302],
      [234, 318],
      [212, 342],
      [188, 348], // Gibraltar
      [166, 344],
      [158, 316],
    ],
  },
  {
    name: 'SICILY_SARDINIA',
    isIsland: true,
    pts: [
      [294, 322],
      [304, 320],
      [306, 336],
      [295, 338],
    ],
  },

  // ================= AFRICA & MADAGASCAR =================
  {
    name: 'AFRICA',
    pts: [
      [164, 366],
      [214, 360],
      [274, 356],
      [314, 362],
      [346, 382],
      [398, 382],
      [452, 388], // Alexandria / Suez
      [476, 404],
      [492, 444],
      [516, 488],
      [554, 524], // Horn of Africa
      [574, 542],
      [552, 588],
      [528, 636],
      [516, 696],
      [494, 756],
      [466, 818],
      [432, 868],
      [396, 896], // Cape of Good Hope
      [368, 892], // Cape Town
      [342, 854],
      [324, 792],
      [310, 722],
      [294, 654],
      [274, 608], // Gulf of Guinea
      [226, 604],
      [178, 594],
      [142, 562],
      [120, 516], // Dakar
      [128, 466],
      [142, 412],
    ],
  },
  {
    name: 'MADAGASCAR',
    isIsland: true,
    pts: [
      [548, 720],
      [568, 730],
      [566, 774],
      [550, 816],
      [530, 808],
      [534, 762],
    ],
  },

  // ================= ARABIA, ASIA & EURASIA =================
  {
    name: 'ARABIA',
    pts: [
      [482, 388],
      [534, 372],
      [578, 376],
      [608, 412],
      [646, 442],
      [634, 476],
      [598, 508],
      [560, 514], // Aden
      [524, 488],
      [502, 442],
    ],
  },
  {
    name: 'ASIA_MAIN',
    pts: [
      [552, 118],
      [650, 96],
      [780, 88],
      [920, 84],
      [1060, 88],
      [1190, 94],
      [1310, 102],
      [1418, 116],
      [1468, 140], // Chukotka
      [1444, 168],
      [1404, 174],
      [1428, 224], // Kamchatka
      [1406, 246],
      [1378, 210],
      [1346, 198],
      [1318, 232],
      [1298, 266],
      [1276, 306],
      [1246, 326], // Korea Peninsula
      [1254, 366],
      [1236, 374],
      [1224, 344],
      [1202, 352], // Bohai / Shandong
      [1218, 374],
      [1204, 396],
      [1216, 428], // Yangtze Delta
      [1192, 464],
      [1164, 496], // South China
      [1128, 514],
      [1116, 542], // Indochina
      [1120, 576],
      [1092, 594],
      [1068, 574],
      [1050, 594],
      [1044, 636], // Malay Peninsula / Singapore
      [1028, 638],
      [1014, 598],
      [996, 558],
      [976, 524], // Burma
      [942, 502], // Bay of Bengal
      [902, 506],
      [874, 552],
      [842, 596], // Southern India
      [818, 592],
      [794, 546],
      [772, 496],
      [738, 476],
      [696, 456],
      [656, 444],
      [618, 412],
      [584, 376],
      [564, 324],
      [554, 246],
    ],
  },
  {
    name: 'SRI_LANKA',
    isIsland: true,
    pts: [
      [838, 598],
      [852, 602],
      [854, 618],
      [840, 622],
      [834, 610],
    ],
  },
  {
    name: 'SAKHALIN',
    isIsland: true,
    pts: [
      [1336, 198],
      [1348, 206],
      [1352, 248],
      [1340, 254],
      [1334, 224],
    ],
  },

  // ================= JAPAN, TAIWAN, PHILIPPINES, EAST INDIES =================
  {
    name: 'HOKKAIDO',
    isIsland: true,
    pts: [
      [1386, 252],
      [1416, 244],
      [1432, 260],
      [1414, 274],
      [1388, 272],
    ],
  },
  {
    name: 'HONSHU',
    isIsland: true,
    pts: [
      [1386, 278],
      [1406, 282],
      [1408, 306],
      [1396, 324], // Tokyo / Yokosuka
      [1366, 332],
      [1332, 336], // Kure
      [1304, 344],
      [1298, 332],
      [1326, 318],
      [1360, 308],
      [1378, 294],
    ],
  },
  {
    name: 'KYUSHU_SHIKOKU',
    isIsland: true,
    pts: [
      [1284, 346],
      [1318, 344],
      [1324, 358],
      [1302, 368],
      [1284, 376],
      [1276, 360],
    ],
  },
  {
    name: 'TAIWAN',
    isIsland: true,
    pts: [
      [1202, 468],
      [1214, 474],
      [1214, 496],
      [1206, 512], // Takao
      [1196, 502],
      [1196, 482],
    ],
  },
  {
    name: 'LUZON',
    isIsland: true,
    pts: [
      [1224, 538],
      [1246, 542],
      [1254, 568],
      [1262, 594],
      [1244, 598],
      [1230, 580], // Manila
      [1222, 558],
    ],
  },
  {
    name: 'MINDANAO',
    isIsland: true,
    pts: [
      [1244, 608],
      [1268, 610],
      [1274, 636],
      [1254, 650],
      [1234, 638],
      [1236, 620],
    ],
  },
  {
    name: 'BORNEO',
    isIsland: true,
    pts: [
      [1146, 662],
      [1184, 652],
      [1212, 668],
      [1216, 698],
      [1196, 728], // Balikpapan
      [1160, 738],
      [1132, 722],
      [1128, 692],
    ],
  },
  {
    name: 'SULAWESI',
    isIsland: true,
    pts: [
      [1234, 678],
      [1260, 676],
      [1258, 702],
      [1264, 732],
      [1246, 738],
      [1234, 714],
    ],
  },
  {
    name: 'SUMATRA',
    isIsland: true,
    pts: [
      [974, 636],
      [1000, 650],
      [1036, 686],
      [1070, 728],
      [1056, 744],
      [1014, 710],
      [982, 672],
      [964, 648],
    ],
  },
  {
    name: 'JAVA',
    isIsland: true,
    pts: [
      [1078, 748],
      [1140, 756],
      [1202, 766],
      [1198, 782],
      [1134, 774],
      [1074, 764],
    ],
  },

  // ================= OCEANIA & AUSTRALIA =================
  {
    name: 'NEW_GUINEA',
    isIsland: true,
    pts: [
      [1336, 696],
      [1378, 700],
      [1424, 712],
      [1464, 734],
      [1498, 760],
      [1482, 776],
      [1444, 762], // Port Moresby
      [1404, 744],
      [1362, 732],
      [1328, 714],
    ],
  },
  {
    name: 'NEW_BRITAIN',
    isIsland: true,
    pts: [
      [1502, 718],
      [1532, 710], // Rabaul
      [1538, 724],
      [1510, 732],
    ],
  },
  {
    name: 'AUSTRALIA',
    pts: [
      [1224, 832],
      [1268, 804],
      [1326, 796],
      [1366, 814], // Gulf of Carpentaria
      [1396, 812],
      [1414, 786], // Cape York
      [1448, 812],
      [1490, 846],
      [1524, 892],
      [1522, 938], // Sydney
      [1492, 976],
      [1448, 984],
      [1406, 956], // Great Australian Bight
      [1342, 950],
      [1286, 962],
      [1234, 952],
      [1208, 912],
      [1206, 868],
    ],
  },
  {
    name: 'TASMANIA',
    isIsland: true,
    pts: [
      [1454, 998],
      [1482, 998],
      [1476, 1020],
      [1456, 1018],
    ],
  },
  {
    name: 'NEW_ZEALAND_NORTH',
    isIsland: true,
    pts: [
      [1642, 922],
      [1664, 936],
      [1668, 962],
      [1648, 968],
      [1636, 946],
    ],
  },
  {
    name: 'NEW_ZEALAND_SOUTH',
    isIsland: true,
    pts: [
      [1632, 972],
      [1652, 978],
      [1634, 1020],
      [1610, 1016],
      [1618, 990],
    ],
  },

  // ================= NORTH & SOUTH AMERICA =================
  {
    name: 'NORTH_AMERICA',
    pts: [
      [1892, 118], // Alaska
      [1954, 92],
      [2040, 86],
      [2160, 82],
      [2290, 86],
      [2420, 82],
      [2525, 96],
      [2584, 134],
      [2638, 178], // Labrador / Newfoundland
      [2620, 214],
      [2596, 258],
      [2566, 306], // New York
      [2536, 356],
      [2508, 398],
      [2492, 434], // Florida
      [2474, 430],
      [2470, 398], // Gulf of Mexico
      [2416, 404],
      [2388, 432],
      [2406, 464], // Yucatan
      [2424, 468],
      [2414, 502],
      [2398, 536],
      [2376, 574], // Panama
      [2354, 566],
      [2332, 534],
      [2292, 496],
      [2252, 456],
      [2226, 412], // Baja California
      [2206, 378],
      [2184, 334], // San Francisco
      [2170, 286],
      [2156, 236],
      [2114, 198],
      [2054, 168],
      [1986, 162],
      [1928, 174],
      [1888, 148],
    ],
  },
  {
    name: 'CUBA',
    isIsland: true,
    pts: [
      [2452, 458],
      [2508, 466],
      [2516, 480],
      [2472, 476],
      [2446, 468],
    ],
  },
  {
    name: 'SOUTH_AMERICA',
    pts: [
      [2386, 582],
      [2446, 578],
      [2508, 594],
      [2568, 624],
      [2634, 662],
      [2682, 704], // NE Brazil
      [2676, 756],
      [2646, 788], // Rio de Janeiro
      [2612, 834],
      [2576, 882],
      [2546, 938],
      [2518, 996], // Patagonia
      [2492, 1032],
      [2466, 1018],
      [2456, 956],
      [2444, 884],
      [2430, 810],
      [2406, 742],
      [2382, 682],
      [2376, 624],
    ],
  },
];

/**
 * Strategic & decorative Pacific / Atlantic island chains & coral atolls
 * (Rendered visually on the chart; kept out of polygon collision so ocean clicks remain smooth).
 */
export const MINOR_ISLANDS: IslandCluster[] = [
  // Ryukyu / Okinawa
  { name: 'Okinawa', x: 1285, y: 418, r: 9 },
  { name: 'Amami', x: 1298, y: 396, r: 5 },
  // Iwo Jima / Bonin
  { name: 'Iwo Jima', x: 1412, y: 418, r: 7 },
  { name: 'Chichijima', x: 1418, y: 394, r: 5 },
  // Mariana Islands
  { name: 'Saipan', x: 1445, y: 515, r: 8 },
  { name: 'Guam', x: 1442, y: 536, r: 7 },
  // Caroline Islands / Truk Lagoon
  { name: 'Truk', x: 1515, y: 605, r: 10, atoll: true },
  { name: 'Palau', x: 1346, y: 606, r: 7 },
  // Solomon Islands / Guadalcanal
  { name: 'Guadalcanal', x: 1622, y: 758, r: 11 },
  { name: 'Bougainville', x: 1574, y: 734, r: 9 },
  { name: 'Santa Isabel', x: 1602, y: 744, r: 7 },
  // New Caledonia / Noumea
  { name: 'Noumea', x: 1692, y: 845, r: 11 },
  { name: 'Fiji', x: 1766, y: 806, r: 9 },
  // Central Pacific Atolls
  { name: 'Wake', x: 1640, y: 485, r: 7, atoll: true },
  { name: 'Midway', x: 1775, y: 385, r: 8, atoll: true },
  { name: 'Marshall', x: 1666, y: 582, r: 7, atoll: true },
  { name: 'Tarawa', x: 1682, y: 642, r: 6, atoll: true },
  // Hawaiian Islands
  { name: 'Oahu', x: 1945, y: 458, r: 10 },
  { name: 'Hawaii', x: 1972, y: 472, r: 12 },
  { name: 'Maui', x: 1958, y: 465, r: 7 },
  { name: 'Kauai', x: 1924, y: 450, r: 6 },
  // Aleutian Arc
  { name: 'Attu', x: 1630, y: 184, r: 6 },
  { name: 'Kiska', x: 1672, y: 192, r: 5 },
  { name: 'Dutch Harbor', x: 1764, y: 186, r: 7 },
  // Atlantic & Indian minor islands
  { name: 'Azores', x: 86, y: 332, r: 6 },
  { name: 'Cape Verde', x: 76, y: 506, r: 6 },
  { name: 'Crete', x: 406, y: 360, r: 7 },
  { name: 'Hainan', x: 1126, y: 528, r: 7 },
  { name: 'Timor', x: 1252, y: 774, r: 9 },
];

/**
 * Subtle topographic mountain ridge hints drawn on continents
 */
export const MOUNTAIN_CHAINS: MountainChain[] = [
  // Himalayas / Tibetan Plateau
  {
    pts: [
      [760, 412],
      [825, 438],
      [900, 446],
      [970, 436],
      [1035, 412],
    ],
  },
  // Urals
  {
    pts: [
      [588, 154],
      [594, 212],
      [590, 272],
    ],
  },
  // Alps
  {
    pts: [
      [278, 276],
      [318, 270],
      [356, 278],
    ],
  },
  // Rocky Mountains
  {
    pts: [
      [2120, 186],
      [2180, 232],
      [2232, 294],
      [2272, 360],
      [2304, 422],
    ],
  },
  // Andes
  {
    pts: [
      [2404, 628],
      [2418, 704],
      [2444, 782],
      [2462, 868],
      [2474, 956],
    ],
  },
  // Great Dividing Range (Australia)
  {
    pts: [
      [1446, 836],
      [1484, 882],
      [1498, 932],
    ],
  },
  // East African Rift / Highlands
  {
    pts: [
      [482, 540],
      [476, 620],
      [462, 704],
    ],
  },
];

function pointInPolygon(x: number, y: number, pts: Array<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0];
    const yi = pts[i][1];
    const xj = pts[j][0];
    const yj = pts[j][1];
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 0.0001) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function isPointOnLand(x: number, y: number): boolean {
  for (const land of LANDMASSES) {
    if (pointInPolygon(x, y, land.pts)) return true;
  }
  return false;
}
