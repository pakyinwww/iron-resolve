import {
  LANDMASSES,
  MINOR_ISLANDS,
  MOUNTAIN_CHAINS,
  WORLD_MAP_H,
  WORLD_MAP_W,
} from '../../data/landmasses';
import { getBaseName } from '../../i18n/helpers';
import { Base, FACTION_META, Faction, Fleet } from '../../types/game';

export interface StaticMapLabels {
  equator: string;
  pacific: string;
  indian: string;
  atlantic: string;
}

/**
 * Traces a smooth closed curve through polygon vertices using quadratic midpoints,
 * turning angular polygons into organic cartographic coastlines.
 */
function traceSmoothClosedPath(
  ctx: CanvasRenderingContext2D,
  pts: Array<[number, number]>
): void {
  const n = pts.length;
  if (n < 3) return;
  const firstMidX = (pts[n - 1][0] + pts[0][0]) / 2;
  const firstMidY = (pts[n - 1][1] + pts[0][1]) / 2;
  ctx.beginPath();
  ctx.moveTo(firstMidX, firstMidY);
  for (let i = 0; i < n; i++) {
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    const midX = (curr[0] + next[0]) / 2;
    const midY = (curr[1] + next[1]) / 2;
    ctx.quadraticCurveTo(curr[0], curr[1], midX, midY);
  }
  ctx.closePath();
}

/**
 * Generates a subtle deterministic parchment/chart grain pattern tile.
 */
function createChartGrainPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  const tile = document.createElement('canvas');
  tile.width = 128;
  tile.height = 128;
  const tctx = tile.getContext('2d');
  if (!tctx) return null;

  let seed = 19411207;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < 900; i++) {
    const x = rand() * 128;
    const y = rand() * 128;
    const light = rand() > 0.5;
    tctx.fillStyle = light ? 'rgba(245, 232, 198, 0.025)' : 'rgba(6, 14, 24, 0.035)';
    tctx.fillRect(x, y, 1.5, 1.5);
  }

  // Faint horizontal paper fiber lines
  tctx.strokeStyle = 'rgba(225, 205, 160, 0.018)';
  tctx.lineWidth = 0.8;
  for (let y = 0; y < 128; y += 8) {
    tctx.beginPath();
    tctx.moveTo(0, y);
    tctx.lineTo(128, y);
    tctx.stroke();
  }

  return ctx.createPattern(tile, 'repeat');
}

/**
 * Draws an ornate 16-point vintage mariner's compass rose.
 */
function drawCompassRose(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number
): void {
  ctx.save();
  ctx.translate(cx, cy);

  // Subtle background glow
  const glow = ctx.createRadialGradient(0, 0, radius * 0.1, 0, 0, radius * 1.4);
  glow.addColorStop(0, 'rgba(214, 184, 118, 0.14)');
  glow.addColorStop(1, 'rgba(214, 184, 118, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 1.4, 0, Math.PI * 2);
  ctx.fill();

  // Outer graduated rings
  ctx.strokeStyle = 'rgba(214, 184, 118, 0.42)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(214, 184, 118, 0.26)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.88, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.72, 0, Math.PI * 2);
  ctx.stroke();

  // Degree ticks around outer ring
  for (let deg = 0; deg < 360; deg += 5) {
    const rad = (deg * Math.PI) / 180;
    const inner = deg % 30 === 0 ? radius * 0.84 : deg % 15 === 0 ? radius * 0.88 : radius * 0.93;
    ctx.strokeStyle =
      deg % 30 === 0 ? 'rgba(235, 208, 145, 0.5)' : 'rgba(214, 184, 118, 0.25)';
    ctx.lineWidth = deg % 30 === 0 ? 1.2 : 0.7;
    ctx.beginPath();
    ctx.moveTo(Math.cos(rad) * inner, Math.sin(rad) * inner);
    ctx.lineTo(Math.cos(rad) * radius, Math.sin(rad) * radius);
    ctx.stroke();
  }

  // Helper to draw beveled 4-point star
  const drawStar = (
    count: number,
    outerR: number,
    innerR: number,
    offsetAng: number,
    lightColor: string,
    darkColor: string
  ) => {
    for (let i = 0; i < count; i++) {
      const ang = offsetAng + (i * Math.PI * 2) / count;
      const tipX = Math.cos(ang) * outerR;
      const tipY = Math.sin(ang) * outerR;
      const leftAng = ang - Math.PI / count;
      const rightAng = ang + Math.PI / count;
      const leftX = Math.cos(leftAng) * innerR;
      const leftY = Math.sin(leftAng) * innerR;
      const rightX = Math.cos(rightAng) * innerR;
      const rightY = Math.sin(rightAng) * innerR;

      // Light facet
      ctx.fillStyle = lightColor;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(leftX, leftY);
      ctx.closePath();
      ctx.fill();

      // Dark facet
      ctx.fillStyle = darkColor;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(rightX, rightY);
      ctx.closePath();
      ctx.fill();
    }
  };

  // Minor 8-point rays
  drawStar(
    8,
    radius * 0.66,
    radius * 0.14,
    Math.PI / 8,
    'rgba(214, 184, 118, 0.26)',
    'rgba(105, 86, 48, 0.26)'
  );
  // Intercardinal 4-point star (NE, SE, SW, NW)
  drawStar(
    4,
    radius * 0.82,
    radius * 0.18,
    Math.PI / 4,
    'rgba(225, 198, 134, 0.48)',
    'rgba(122, 96, 52, 0.45)'
  );
  // Primary cardinal 4-point star (N, E, S, W)
  drawStar(
    4,
    radius * 1.12,
    radius * 0.2,
    -Math.PI / 2,
    'rgba(244, 219, 158, 0.78)',
    'rgba(138, 108, 54, 0.72)'
  );

  // Center jewel
  ctx.fillStyle = '#15314b';
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.11, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(244, 219, 158, 0.85)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Cardinal Letters
  ctx.fillStyle = 'rgba(244, 222, 168, 0.78)';
  ctx.font = 'bold 15px "Noto Serif TC", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('N', 0, -radius * 1.28);
  ctx.font = 'bold 11px "Noto Serif TC", Georgia, serif';
  ctx.fillStyle = 'rgba(225, 198, 134, 0.58)';
  ctx.fillText('S', 0, radius * 1.26);
  ctx.fillText('E', radius * 1.26, 0);
  ctx.fillText('W', -radius * 1.26, 0);

  ctx.restore();
}

/**
 * Draws subtle radiating rhumb lines from a focal point across the chart.
 */
function drawRhumbLines(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  length: number
): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(218, 192, 136, 0.065)';
  ctx.lineWidth = 0.9;
  for (let i = 0; i < 16; i++) {
    const ang = (i * Math.PI) / 8;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * 28, cy + Math.sin(ang) * 28);
    ctx.lineTo(cx + Math.cos(ang) * length, cy + Math.sin(ang) * length);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draws the antique Admiralty chart border with alternating dark/gold degree bars.
 */
function drawChartFrame(ctx: CanvasRenderingContext2D): void {
  const border = 14;
  ctx.save();

  // Outer dark backing
  ctx.fillStyle = '#091523';
  ctx.fillRect(0, 0, WORLD_MAP_W, border);
  ctx.fillRect(0, WORLD_MAP_H - border, WORLD_MAP_W, border);
  ctx.fillRect(0, 0, border, WORLD_MAP_H);
  ctx.fillRect(WORLD_MAP_W - border, 0, border, WORLD_MAP_H);

  // Alternating brass/navy graduation segments along top & bottom
  const segW = 100;
  for (let x = border; x < WORLD_MAP_W - border; x += segW) {
    const idx = Math.floor(x / segW);
    const w = Math.min(segW, WORLD_MAP_W - border - x);
    ctx.fillStyle = idx % 2 === 0 ? 'rgba(197, 160, 89, 0.55)' : 'rgba(20, 44, 68, 0.85)';
    ctx.fillRect(x, 3, w, border - 6);
    ctx.fillRect(x, WORLD_MAP_H - border + 3, w, border - 6);
  }

  // Alternating segments along left & right
  const segH = 100;
  for (let y = border; y < WORLD_MAP_H - border; y += segH) {
    const idx = Math.floor(y / segH);
    const h = Math.min(segH, WORLD_MAP_H - border - y);
    ctx.fillStyle = idx % 2 === 0 ? 'rgba(197, 160, 89, 0.55)' : 'rgba(20, 44, 68, 0.85)';
    ctx.fillRect(3, y, border - 6, h);
    ctx.fillRect(WORLD_MAP_W - border + 3, y, border - 6, h);
  }

  // Inner brass hairline
  ctx.strokeStyle = 'rgba(218, 190, 128, 0.65)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(border, border, WORLD_MAP_W - border * 2, WORLD_MAP_H - border * 2);

  // Degree labels along top & left
  ctx.fillStyle = 'rgba(232, 208, 152, 0.62)';
  ctx.font = 'bold 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  const lonTicks: Array<[number, string]> = [
    [240, '0°'],
    [706, '60°E'],
    [1173, '120°E'],
    [1640, '180°'],
    [2106, '120°W'],
    [2573, '60°W'],
  ];
  for (const [lx, lbl] of lonTicks) {
    ctx.fillText(lbl, lx, border + 5);
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const latTicks: Array<[number, string]> = [
    [185, '60°N'],
    [405, '30°N'],
    [625, '0°'],
    [845, '30°S'],
    [1025, '55°S'],
  ];
  for (const [ly, lbl] of latTicks) {
    ctx.fillText(lbl, border + 6, ly);
  }

  ctx.restore();
}

/**
 * Pre-renders the entire static vintage nautical world chart onto an offscreen canvas.
 * Cached by language so panning/zooming stays silky smooth at 60fps.
 */
export function buildStaticMapCanvas(labels: StaticMapLabels): HTMLCanvasElement {
  const offscreen = document.createElement('canvas');
  offscreen.width = WORLD_MAP_W;
  offscreen.height = WORLD_MAP_H;
  const ctx = offscreen.getContext('2d');
  if (!ctx) return offscreen;

  // 1. Deep Nautical Ocean Gradient
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, WORLD_MAP_H);
  oceanGrad.addColorStop(0, '#0d2238');
  oceanGrad.addColorStop(0.25, '#143350');
  oceanGrad.addColorStop(0.55, '#193f62');
  oceanGrad.addColorStop(0.82, '#13304c');
  oceanGrad.addColorStop(1, '#0b1d30');
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, WORLD_MAP_W, WORLD_MAP_H);

  // Subtle bathymetric ocean basins & abyssal depth variations
  const basins: Array<[number, number, number, string]> = [
    [1650, 560, 620, 'rgba(34, 96, 134, 0.20)'], // Central Pacific luminosity
    [860, 740, 420, 'rgba(28, 84, 118, 0.16)'], // Indian Ocean
    [2700, 480, 380, 'rgba(26, 76, 112, 0.15)'], // West Atlantic
    [120, 480, 360, 'rgba(26, 76, 112, 0.15)'], // East Atlantic
    [1460, 520, 180, 'rgba(6, 18, 34, 0.24)'], // Mariana Trench deep
    [1860, 260, 260, 'rgba(8, 20, 36, 0.20)'], // North Pacific deep
    [2150, 820, 340, 'rgba(8, 20, 36, 0.18)'], // South Pacific deep
  ];
  for (const [bx, by, br, col] of basins) {
    const bg = ctx.createRadialGradient(bx, by, br * 0.1, bx, by, br);
    bg.addColorStop(0, col);
    bg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Rhumb Lines radiating from key navigational centers
  drawRhumbLines(ctx, 1980, 845, 1150); // South Pacific Compass Rose
  drawRhumbLines(ctx, 810, 795, 720); // Indian Ocean
  drawRhumbLines(ctx, 90, 420, 650); // Atlantic

  // 3. Latitude / Longitude Graticule
  ctx.save();
  for (let x = 0; x <= WORLD_MAP_W; x += 100) {
    const isMajor = x % 200 === 0;
    ctx.strokeStyle = isMajor ? 'rgba(218, 190, 130, 0.14)' : 'rgba(218, 190, 130, 0.06)';
    ctx.lineWidth = isMajor ? 1.1 : 0.7;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, WORLD_MAP_H);
    ctx.stroke();
  }
  for (let y = 0; y <= WORLD_MAP_H; y += 100) {
    const isMajor = y % 200 === 0;
    ctx.strokeStyle = isMajor ? 'rgba(218, 190, 130, 0.14)' : 'rgba(218, 190, 130, 0.06)';
    ctx.lineWidth = isMajor ? 1.1 : 0.7;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(WORLD_MAP_W, y);
    ctx.stroke();
  }

  // Tropics (Cancer & Capricorn)
  ctx.setLineDash([4, 8]);
  ctx.strokeStyle = 'rgba(218, 190, 130, 0.22)';
  ctx.lineWidth = 1;
  for (const ty of [445, 805]) {
    ctx.beginPath();
    ctx.moveTo(14, ty);
    ctx.lineTo(WORLD_MAP_W - 14, ty);
    ctx.stroke();
  }

  // International Date Line (180°)
  ctx.setLineDash([6, 8]);
  ctx.strokeStyle = 'rgba(218, 190, 130, 0.22)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(1640, 14);
  ctx.lineTo(1640, WORLD_MAP_H - 14);
  ctx.stroke();

  // Equator (0°)
  ctx.setLineDash([10, 6]);
  ctx.strokeStyle = 'rgba(232, 202, 136, 0.40)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(14, 625);
  ctx.lineTo(WORLD_MAP_W - 14, 625);
  ctx.stroke();

  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(232, 202, 136, 0.56)';
  ctx.font = '11px "JetBrains Mono", monospace';
  ctx.fillText(labels.equator, 1740, 616);
  ctx.fillStyle = 'rgba(218, 190, 130, 0.36)';
  ctx.font = '10px "JetBrains Mono", monospace';
  ctx.fillText('23.5°N', 1740, 439);
  ctx.fillText('23.5°S', 1740, 799);
  ctx.restore();

  // 4. Coastal Bathymetry (Multi-layer shallow water shelves around landmasses)
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const shelfLayers: Array<{ width: number; color: string }> = [
    { width: 40, color: 'rgba(40, 108, 138, 0.16)' },
    { width: 22, color: 'rgba(62, 144, 170, 0.20)' },
    { width: 10, color: 'rgba(112, 184, 196, 0.26)' },
    { width: 3.5, color: 'rgba(205, 232, 228, 0.24)' },
  ];
  for (const layer of shelfLayers) {
    ctx.strokeStyle = layer.color;
    ctx.lineWidth = layer.width;
    for (const land of LANDMASSES) {
      traceSmoothClosedPath(ctx, land.pts);
      ctx.stroke();
    }
  }
  ctx.restore();

  // 5. Landmasses — Vintage Parchment-Olive Topographic Relief
  const grainPattern = createChartGrainPattern(ctx);

  for (const land of LANDMASSES) {
    // 5a. Drop shadow onto ocean
    ctx.save();
    traceSmoothClosedPath(ctx, land.pts);
    ctx.shadowColor = 'rgba(5, 12, 22, 0.55)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetX = 2;
    ctx.shadowOffsetY = 4;

    const landGrad = ctx.createLinearGradient(0, 40, 0, WORLD_MAP_H - 40);
    landGrad.addColorStop(0, '#cfc7a9'); // Northern tundra parchment
    landGrad.addColorStop(0.28, '#d4c69e'); // Warm temperate parchment
    landGrad.addColorStop(0.58, '#c9b88a'); // Equatorial khaki-olive
    landGrad.addColorStop(0.85, '#c7b993'); // Southern ochre
    landGrad.addColorStop(1, '#bcb08e');
    ctx.fillStyle = landGrad;
    ctx.fill();
    ctx.restore();

    // 5b. Clipped interior shading & subtle topographic warmth
    ctx.save();
    traceSmoothClosedPath(ctx, land.pts);
    ctx.clip();

    if (grainPattern) {
      ctx.fillStyle = grainPattern;
      ctx.fillRect(0, 0, WORLD_MAP_W, WORLD_MAP_H);
    }

    // Subtle inset coastal shading (makes land look embossed/raised)
    traceSmoothClosedPath(ctx, land.pts);
    ctx.strokeStyle = 'rgba(112, 92, 56, 0.28)';
    ctx.lineWidth = 8;
    ctx.stroke();

    traceSmoothClosedPath(ctx, land.pts);
    ctx.strokeStyle = 'rgba(248, 240, 214, 0.36)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();

    // 5c. Crisp dark sepia ink coastline
    ctx.save();
    traceSmoothClosedPath(ctx, land.pts);
    ctx.strokeStyle = '#5a4729';
    ctx.lineWidth = 1.8;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
  }

  // 6. Subtle Topographic Mountain Ridges
  ctx.save();
  ctx.strokeStyle = 'rgba(104, 82, 48, 0.34)';
  ctx.fillStyle = 'rgba(128, 104, 66, 0.16)';
  ctx.lineWidth = 1.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const chain of MOUNTAIN_CHAINS) {
    for (let i = 0; i < chain.pts.length - 1; i++) {
      const [x1, y1] = chain.pts[i];
      const [x2, y2] = chain.pts[i + 1];
      const dist = Math.hypot(x2 - x1, y2 - y1);
      const peaks = Math.max(2, Math.floor(dist / 22));
      for (let p = 0; p < peaks; p++) {
        const t = (p + 0.5) / peaks;
        const px = x1 + (x2 - x1) * t;
        const py = y1 + (y2 - y1) * t;
        const h = 5 + ((i + p) % 3) * 1.5;
        ctx.beginPath();
        ctx.moveTo(px - 6, py + 3);
        ctx.lineTo(px, py - h);
        ctx.lineTo(px + 6, py + 3);
        ctx.fill();
        ctx.stroke();
      }
    }
  }
  ctx.restore();

  // 7. Minor Islands & Coral Atolls (gives Pacific island bases real visual islands)
  for (const isl of MINOR_ISLANDS) {
    ctx.save();
    // Shallow turquoise reef / lagoon halo
    const halo = ctx.createRadialGradient(isl.x, isl.y, isl.r * 0.4, isl.x, isl.y, isl.r * 2.4);
    halo.addColorStop(0, 'rgba(84, 174, 186, 0.42)');
    halo.addColorStop(0.55, 'rgba(54, 134, 158, 0.18)');
    halo.addColorStop(1, 'rgba(54, 134, 158, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(isl.x, isl.y, isl.r * 2.4, 0, Math.PI * 2);
    ctx.fill();

    if (isl.atoll) {
      // Coral atoll ring with turquoise inner lagoon
      ctx.fillStyle = 'rgba(72, 166, 178, 0.55)';
      ctx.beginPath();
      ctx.arc(isl.x, isl.y, isl.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d1c39c';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.strokeStyle = '#5a4729';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    } else {
      // Organic island shape
      ctx.fillStyle = '#cfc198';
      ctx.strokeStyle = '#5a4729';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(isl.x, isl.y, isl.r, isl.r * 0.72, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // 8. Ocean & Regional Sea Watermarks
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Major Ocean Titles
  ctx.fillStyle = 'rgba(228, 202, 144, 0.28)';
  ctx.font = 'bold 30px "Noto Serif TC", Georgia, serif';
  ctx.fillText(labels.pacific, 1850, 668);
  ctx.fillText(labels.indian, 815, 795);
  ctx.font = 'bold 24px "Noto Serif TC", Georgia, serif';
  ctx.fillText(labels.atlantic, 92, 740);
  ctx.fillText(labels.atlantic, 2705, 470);

  // Subtle Regional Sea Labels (classic italic cartography)
  ctx.fillStyle = 'rgba(216, 194, 148, 0.24)';
  ctx.font = 'italic 13px "Noto Serif TC", Georgia, serif';
  const seas: Array<[string, number, number]> = [
    ['PHILIPPINE SEA', 1355, 510],
    ['CORAL SEA', 1585, 845],
    ['SOUTH CHINA SEA', 1142, 576],
    ['SEA OF JAPAN', 1295, 290],
    ['BERING SEA', 1650, 145],
    ['NORTH SEA', 258, 178],
    ['MEDITERRANEAN SEA', 345, 362],
    ['ARABIAN SEA', 698, 545],
    ['BAY OF BENGAL', 918, 562],
    ['CARIBBEAN SEA', 2480, 520],
    ['TASMAN SEA', 1575, 968],
  ];
  for (const [name, sx, sy] of seas) {
    ctx.fillText(name, sx, sy);
  }
  ctx.restore();

  // 9. Ornate Compass Rose in South Pacific
  drawCompassRose(ctx, 1980, 845, 64);

  // 10. Subtle Global Chart Paper Texture & Aged Edge Vignette
  if (grainPattern) {
    ctx.fillStyle = grainPattern;
    ctx.fillRect(0, 0, WORLD_MAP_W, WORLD_MAP_H);
  }

  const vignette = ctx.createRadialGradient(
    WORLD_MAP_W * 0.5,
    WORLD_MAP_H * 0.5,
    WORLD_MAP_H * 0.42,
    WORLD_MAP_W * 0.5,
    WORLD_MAP_H * 0.5,
    WORLD_MAP_W * 0.62
  );
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(1, 'rgba(6, 14, 24, 0.34)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, WORLD_MAP_W, WORLD_MAP_H);

  // 11. Vintage Admiralty Chart Border Frame
  drawChartFrame(ctx);

  return offscreen;
}

/**
 * Helper to draw a gentle curved or wrap-around sea segment between two points.
 */
export function drawCurvedWrappedSegment(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  curvature = 0.08
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (Math.abs(dx) <= WORLD_MAP_W / 2) {
    const midX = (x1 + x2) / 2;
    const midY = (y1 + y2) / 2;
    // Slight perpendicular bend for nautical arc feel
    const nx = -dy * curvature;
    const ny = dx * curvature;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(midX + nx, midY + ny, x2, y2);
    ctx.stroke();
  } else {
    const midY = (y1 + y2) / 2;
    if (x1 > x2) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(WORLD_MAP_W, midY);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(0, midY);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(WORLD_MAP_W, midY);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
  }
}

/**
 * Draws the global sea-lane network, highlighting lanes connected to the selected base.
 */
export function drawSeaLanes(
  ctx: CanvasRenderingContext2D,
  bases: Record<string, Base>,
  selectedBaseId: string | null
): void {
  const drawnEdges = new Set<string>();
  ctx.save();
  for (const base of Object.values(bases)) {
    for (const nId of base.neighbors) {
      const edgeKey = [base.id, nId].sort().join('--');
      if (drawnEdges.has(edgeKey)) continue;
      drawnEdges.add(edgeKey);
      const nb = bases[nId];
      if (!nb) continue;

      const isHighlighted =
        selectedBaseId != null && (base.id === selectedBaseId || nId === selectedBaseId);

      if (isHighlighted) {
        ctx.setLineDash([7, 5]);
        ctx.strokeStyle = 'rgba(246, 214, 134, 0.72)';
        ctx.lineWidth = 2.2;
      } else {
        ctx.setLineDash([4, 7]);
        ctx.strokeStyle = 'rgba(232, 212, 168, 0.22)';
        ctx.lineWidth = 1.25;
      }
      drawCurvedWrappedSegment(ctx, base.x, base.y, nb.x, nb.y, 0.06);
    }
  }
  ctx.restore();
}

/**
 * Draws active fleet routes, animated marching dashes, open-ocean waypoints, and radar patrol sweeps.
 */
export function drawFleetRoutes(
  ctx: CanvasRenderingContext2D,
  fleets: Record<string, Fleet>,
  bases: Record<string, Base>,
  playerFaction: Faction,
  selectedFleetId: string | null,
  timeSec: number
): void {
  for (const fleet of Object.values(fleets)) {
    if (fleet.shipIds.length === 0) continue;
    if (fleet.faction !== playerFaction && !fleet.detected) continue;

    const isSelected = fleet.id === selectedFleetId;

    if (fleet.route.length > 0) {
      ctx.save();
      const routeColor =
        fleet.mission === 'SUPPLY' ? '#f5c542' : FACTION_META[fleet.faction].color;
      ctx.strokeStyle = routeColor;
      ctx.lineWidth = isSelected ? 3.2 : 2;
      ctx.setLineDash([10, 6]);
      ctx.lineDashOffset = -timeSec * 22;
      if (isSelected) {
        ctx.shadowColor = routeColor;
        ctx.shadowBlur = 8;
      }

      let prevX = fleet.x;
      let prevY = fleet.y;
      for (const wpId of fleet.route) {
        const wp = bases[wpId];
        if (wp) {
          drawCurvedWrappedSegment(ctx, prevX, prevY, wp.x, wp.y, 0.04);
          prevX = wp.x;
          prevY = wp.y;
        }
      }
      ctx.restore();
    } else if (fleet.targetX != null && fleet.targetY != null) {
      ctx.save();
      ctx.strokeStyle = '#5ef2d6';
      ctx.lineWidth = isSelected ? 3 : 1.8;
      ctx.setLineDash([8, 5]);
      ctx.lineDashOffset = -timeSec * 24;
      drawCurvedWrappedSegment(ctx, fleet.x, fleet.y, fleet.targetX, fleet.targetY, 0.03);

      // Pulsing open-ocean target crosshair
      const pulse = 1 + Math.sin(timeSec * 4) * 0.16;
      ctx.setLineDash([]);
      ctx.strokeStyle = '#5ef2d6';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(fleet.targetX, fleet.targetY, 8 * pulse, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(fleet.targetX - 13, fleet.targetY);
      ctx.lineTo(fleet.targetX + 13, fleet.targetY);
      ctx.moveTo(fleet.targetX, fleet.targetY - 13);
      ctx.lineTo(fleet.targetX, fleet.targetY + 13);
      ctx.stroke();
      ctx.restore();
    }

    // Animated Radar Patrol Ring when patrolling in open ocean
    if (!fleet.baseId && fleet.mission === 'PATROL' && fleet.targetX == null) {
      const patrolR = 68;
      const color = FACTION_META[fleet.faction].color;
      ctx.save();
      ctx.translate(fleet.x, fleet.y);

      // Soft translucent radar field
      const fieldGrad = ctx.createRadialGradient(0, 0, 8, 0, 0, patrolR);
      fieldGrad.addColorStop(0, 'rgba(94, 242, 214, 0.12)');
      fieldGrad.addColorStop(1, 'rgba(94, 242, 214, 0.02)');
      ctx.fillStyle = fieldGrad;
      ctx.beginPath();
      ctx.arc(0, 0, patrolR, 0, Math.PI * 2);
      ctx.fill();

      // Rotating radar sweep wedge
      const sweepAngle = (timeSec * 1.1) % (Math.PI * 2);
      ctx.fillStyle = 'rgba(94, 242, 214, 0.16)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, patrolR, sweepAngle - 0.45, sweepAngle);
      ctx.closePath();
      ctx.fill();

      // Dashed perimeter
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, patrolR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }
}

/**
 * Draws rounded rectangle path helper (compatible with all Canvas2D engines).
 */
function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

/**
 * Draws all 32 strategic naval bases with differentiated HQ/port medallions and crisp label plates.
 */
export function drawBases(
  ctx: CanvasRenderingContext2D,
  bases: Record<string, Base>,
  playerFaction: Faction,
  selectedBaseId: string | null,
  playerOpTarget: string | undefined,
  timeSec: number
): void {
  for (const base of Object.values(bases)) {
    const isSelected = base.id === selectedBaseId;
    const isOpTarget = base.id === playerOpTarget;
    const color = FACTION_META[base.faction].color;
    const radius = base.isHQ ? 14 : base.portLevel >= 4 ? 10.5 : 8.5;

    ctx.save();

    // Pulsing Operation Target reticle
    if (isOpTarget) {
      const pulse = 1 + Math.sin(timeSec * 3.5) * 0.1;
      ctx.save();
      ctx.strokeStyle = '#f5c542';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([5, 4]);
      ctx.lineDashOffset = -timeSec * 12;
      ctx.beginPath();
      ctx.arc(base.x, base.y, (radius + 10) * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Selection glow ring
    if (isSelected) {
      ctx.save();
      ctx.strokeStyle = '#fff5d6';
      ctx.lineWidth = 2.8;
      ctx.shadowColor = '#f5d278';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(base.x, base.y, radius + 5.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Drop shadow under base medallion
    ctx.save();
    ctx.shadowColor = 'rgba(4, 10, 18, 0.72)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 2;

    if (base.isHQ) {
      // Ornate octagonal brass ring for Naval HQ
      ctx.fillStyle = '#d4b26a';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4 + Math.PI / 8;
        const rx = base.x + Math.cos(ang) * (radius + 3);
        const ry = base.y + Math.sin(ang) * (radius + 3);
        if (i === 0) ctx.moveTo(rx, ry);
        else ctx.lineTo(rx, ry);
      }
      ctx.closePath();
      ctx.fill();
    }

    // Main enamel medallion
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(base.x, base.y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Glossy inner bevel highlight
    const sheen = ctx.createLinearGradient(
      base.x - radius,
      base.y - radius,
      base.x + radius,
      base.y + radius
    );
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0.34)');
    sheen.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
    sheen.addColorStop(1, 'rgba(0, 0, 0, 0.25)');
    ctx.fillStyle = sheen;
    ctx.beginPath();
    ctx.arc(base.x, base.y, radius, 0, Math.PI * 2);
    ctx.fill();

    // Brass rim
    ctx.strokeStyle = base.isHQ ? '#f8e6b4' : '#e8d8b5';
    ctx.lineWidth = base.isHQ ? 2.2 : 1.7;
    ctx.beginPath();
    ctx.arc(base.x, base.y, radius, 0, Math.PI * 2);
    ctx.stroke();

    // Inner emblem (Star for HQ, Anchor dot for major port)
    if (base.isHQ) {
      ctx.fillStyle = '#fde07e';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', base.x, base.y + 0.5);
    } else if (base.portLevel >= 4) {
      ctx.fillStyle = 'rgba(255, 248, 228, 0.85)';
      ctx.beginPath();
      ctx.arc(base.x, base.y, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Sleek fuel bar above friendly bases
    if (base.faction === playerFaction) {
      const fuelPct = Math.min(1, base.fuel / Math.max(1, base.maxFuel));
      const barW = 30;
      const barH = 3.5;
      const bx = base.x - barW / 2;
      const by = base.y - radius - 9;
      ctx.fillStyle = 'rgba(7, 16, 26, 0.78)';
      traceRoundedRect(ctx, bx - 1, by - 1, barW + 2, barH + 2, 2);
      ctx.fill();
      ctx.fillStyle = fuelPct < 0.25 ? '#e74c3c' : '#e5b858';
      traceRoundedRect(ctx, bx, by, Math.max(2, barW * fuelPct), barH, 1.5);
      ctx.fill();
    }

    // Refined Rounded Label Plate with Faction Accent Bar
    const baseLabel = getBaseName(base);
    ctx.font = base.isHQ
      ? 'bold 12px "Noto Sans TC", sans-serif'
      : '600 11px "Noto Sans TC", sans-serif';
    const textW = ctx.measureText(baseLabel).width;
    const plateW = textW + 18;
    const plateH = 19;
    const plateX = base.x - plateW / 2;
    const plateY = base.y + radius + 5;

    ctx.fillStyle = isSelected ? 'rgba(22, 46, 72, 0.94)' : 'rgba(10, 22, 36, 0.84)';
    traceRoundedRect(ctx, plateX, plateY, plateW, plateH, 4);
    ctx.fill();

    // Faction color accent stripe on left edge
    ctx.fillStyle = color;
    traceRoundedRect(ctx, plateX + 1.5, plateY + 2, 3.5, plateH - 4, 1.5);
    ctx.fill();

    ctx.strokeStyle = isSelected
      ? 'rgba(246, 214, 134, 0.95)'
      : base.isHQ
        ? 'rgba(218, 184, 108, 0.75)'
        : 'rgba(197, 160, 89, 0.45)';
    ctx.lineWidth = isSelected ? 1.4 : 0.9;
    traceRoundedRect(ctx, plateX, plateY, plateW, plateH, 4);
    ctx.stroke();

    ctx.fillStyle = base.isHQ ? '#fff1cf' : '#f3e7ce';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(baseLabel, base.x + 2, plateY + plateH / 2 + 0.5);

    ctx.restore();
  }
}

/**
 * Draws detailed warship fleet tokens with sea wakes, heading orientation, and count badges.
 */
export function drawFleets(
  ctx: CanvasRenderingContext2D,
  fleets: Record<string, Fleet>,
  bases: Record<string, Base>,
  playerFaction: Faction,
  selectedFleetId: string | null,
  supplyTag: string,
  timeSec: number
): void {
  const dockedOffsets: Record<string, number> = {};

  for (const fleet of Object.values(fleets)) {
    if (fleet.shipIds.length === 0) continue;

    let drawX = fleet.x;
    let drawY = fleet.y;
    const isDocked = Boolean(fleet.baseId);
    if (fleet.baseId) {
      const count = dockedOffsets[fleet.baseId] ?? 0;
      dockedOffsets[fleet.baseId] = count + 1;
      drawX += 20 + count * 18;
      drawY -= 16;
    }

    // Determine heading angle when at sea and moving
    let heading = 0;
    let isMovingAtSea = false;
    if (!isDocked) {
      let tx: number | null = null;
      let ty: number | null = null;
      if (fleet.route.length > 0 && bases[fleet.route[0]]) {
        tx = bases[fleet.route[0]].x;
        ty = bases[fleet.route[0]].y;
      } else if (fleet.targetX != null && fleet.targetY != null) {
        tx = fleet.targetX;
        ty = fleet.targetY;
      }
      if (tx != null && ty != null) {
        let dx = tx - fleet.x;
        if (dx > WORLD_MAP_W / 2) dx -= WORLD_MAP_W;
        if (dx < -WORLD_MAP_W / 2) dx += WORLD_MAP_W;
        const dy = ty - fleet.y;
        if (Math.hypot(dx, dy) > 2) {
          heading = Math.atan2(dy, dx);
          isMovingAtSea = true;
        }
      }
    }

    const isSelected = fleet.id === selectedFleetId;
    const isPlayer = fleet.faction === playerFaction;
    const badgeColor = FACTION_META[fleet.faction].color;

    ctx.save();
    ctx.translate(drawX, drawY);

    // Animated V-shaped sea wake when sailing
    if (isMovingAtSea) {
      ctx.save();
      ctx.rotate(heading);
      const wakePulse = 0.75 + Math.sin(timeSec * 5) * 0.25;
      ctx.strokeStyle = `rgba(186, 232, 245, ${0.42 * wakePulse})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-10, -2);
      ctx.lineTo(-24, -7);
      ctx.moveTo(-10, 2);
      ctx.lineTo(-24, 7);
      ctx.stroke();

      ctx.strokeStyle = `rgba(186, 232, 245, ${0.22 * wakePulse})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(-28, 0);
      ctx.stroke();
      ctx.restore();
    }

    // Selection halo
    if (isSelected) {
      const pulse = 1 + Math.sin(timeSec * 4) * 0.08;
      ctx.save();
      ctx.strokeStyle = '#ffdf7e';
      ctx.lineWidth = 2.4;
      ctx.shadowColor = '#ffdf7e';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(0, 0, 16 * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Stylized Naval Warship Hull Token
    ctx.save();
    ctx.shadowColor = 'rgba(4, 10, 18, 0.72)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 2;

    // Hull silhouette
    ctx.fillStyle = badgeColor;
    ctx.strokeStyle = isPlayer ? '#fdf3d6' : '#a8bdd0';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(-13, 2);
    ctx.lineTo(-9, -4);
    ctx.lineTo(-4, -4);
    ctx.lineTo(-2, -8); // Bridge superstructure
    ctx.lineTo(4, -8);
    ctx.lineTo(5, -4);
    ctx.lineTo(10, -4);
    ctx.lineTo(14, 1); // Bow
    ctx.lineTo(10, 7);
    ctx.lineTo(-10, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Ship count inside hull
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 9.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(fleet.shipIds.length), 0, 2);

    // Mission tag (Supply convoy)
    if (fleet.mission === 'SUPPLY') {
      ctx.fillStyle = '#f5c542';
      ctx.font = 'bold 9px "Noto Sans TC", sans-serif';
      ctx.fillText(supplyTag, 0, -14);
    }

    ctx.restore();
  }
}
