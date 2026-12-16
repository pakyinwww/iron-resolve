import {
  WORLD_MAP_H,
  WORLD_MAP_W,
} from '../../data/landmasses';
import { createChart } from './coastTiles';
import { chartTerrain } from './chartTerrain';
import { getAircraftStockTotal, getBaseMaxAircraft } from '../../data/aircraft';
import { getBaseName } from '../../i18n/helpers';
import { getDistance, getWrappedDeltaX } from '../../engine/pathfinding';
import {
  AirBridge,
  Base,
  FACTION_META,
  Faction,
  Fleet,
  isHostile,
  StrikeVisualEffect,
  TacticalOrderType,
} from '../../types/game';

export interface StaticMapLabels {
  equator: string;
  pacific: string;
  indian: string;
  atlantic: string;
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
export function buildStaticMapCanvas(labels: StaticMapLabels) {
  const offscreen = document.createElement('canvas');
  offscreen.width = WORLD_MAP_W;
  offscreen.height = WORLD_MAP_H;
  const ctx = offscreen.getContext('2d')!;

  // 1. Deep Nautical Ocean Gradient
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, WORLD_MAP_H);
  oceanGrad.addColorStop(0, '#0d2238');
  oceanGrad.addColorStop(0.25, '#102e46');
  oceanGrad.addColorStop(0.55, '#12405a');
  oceanGrad.addColorStop(0.82, '#0f2e45');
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

  const terrain = chartTerrain();
  ctx.drawImage(terrain.sea, 0, 0, WORLD_MAP_W, WORLD_MAP_H);

  // 2. Rhumb Lines radiating from key navigational centers
  drawRhumbLines(ctx, 1980, 845, 1150); // South Pacific Compass Rose
  drawRhumbLines(ctx, 810, 795, 720); // Indian Ocean
  drawRhumbLines(ctx, 90, 420, 650); // Atlantic

  const grainPattern = createChartGrainPattern(ctx);
  // Subtle Global Chart Paper Texture & Aged Edge Vignette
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

  return createChart(offscreen, terrain.land, (target) => {
    const scale = Math.max(1, target.getTransform().a / 1.5);
    drawChartLabels(target, labels, scale);
    drawCompassRose(target, 1980, 845, 64);
    drawChartFrame(target);
  });
}

function drawChartLabels(ctx: CanvasRenderingContext2D, labels: StaticMapLabels, scale: number) {
  // 3. Latitude / Longitude Graticule
  ctx.save();
  for (let x = -3; x <= 32; x++) {
    const isMajor = x % 3 === 0;
    ctx.strokeStyle = isMajor ? 'rgba(218, 190, 130, 0.14)' : 'rgba(218, 190, 130, 0.06)';
    ctx.lineWidth = (isMajor ? 1.1 : 0.7) / scale;
    ctx.beginPath();
    const longitude = 240 + x * WORLD_MAP_W / 36;
    ctx.moveTo(longitude, 0);
    ctx.lineTo(longitude, WORLD_MAP_H);
    ctx.stroke();
  }
  for (let y = -8; y <= 6; y++) {
    const isMajor = y % 3 === 0;
    ctx.strokeStyle = isMajor ? 'rgba(218, 190, 130, 0.14)' : 'rgba(218, 190, 130, 0.06)';
    ctx.lineWidth = (isMajor ? 1.1 : 0.7) / scale;
    ctx.beginPath();
    const latitude = 625 + y * 220 / 3;
    ctx.moveTo(0, latitude);
    ctx.lineTo(WORLD_MAP_W, latitude);
    ctx.stroke();
  }

  // Tropics (Cancer & Capricorn)
  ctx.setLineDash([4, 8]);
  ctx.strokeStyle = 'rgba(218, 190, 130, 0.22)';
  ctx.lineWidth = 1 / scale;
  for (const ty of [453, 797]) {
    ctx.beginPath();
    ctx.moveTo(14, ty);
    ctx.lineTo(WORLD_MAP_W - 14, ty);
    ctx.stroke();
  }

  // International Date Line (180°)
  ctx.setLineDash([6, 8]);
  ctx.strokeStyle = 'rgba(218, 190, 130, 0.22)';
  ctx.lineWidth = 1.1 / scale;
  ctx.beginPath();
  ctx.moveTo(1640, 14);
  ctx.lineTo(1640, WORLD_MAP_H - 14);
  ctx.stroke();

  // Equator (0°)
  ctx.setLineDash([10, 6]);
  ctx.strokeStyle = 'rgba(232, 202, 136, 0.40)';
  ctx.lineWidth = 1.5 / scale;
  ctx.beginPath();
  ctx.moveTo(14, 625);
  ctx.lineTo(WORLD_MAP_W - 14, 625);
  ctx.stroke();

  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(232, 202, 136, 0.56)';
  ctx.font = 11 / scale + 'px "JetBrains Mono", monospace';
  ctx.fillText(labels.equator, 1740, 616);
  ctx.fillStyle = 'rgba(218, 190, 130, 0.36)';
  ctx.font = 10 / scale + 'px "JetBrains Mono", monospace';
  ctx.fillText('23.5°N', 1740, 447);
  ctx.fillText('23.5°S', 1740, 791);
  ctx.restore();

  // Ocean & Regional Sea Watermarks
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.letterSpacing = 4 / scale + 'px';
  // Major Ocean Titles
  ctx.fillStyle = 'rgba(221, 225, 203, 0.46)';
  ctx.font = 'bold ' + 30 / scale + 'px "Noto Serif TC", Georgia, serif';
  ctx.fillText(labels.pacific, 1850, 668);
  ctx.fillText(labels.indian, 815, 795);
  ctx.font = 'bold ' + 24 / scale + 'px "Noto Serif TC", Georgia, serif';
  ctx.fillText(labels.atlantic, 92, 740);
  ctx.fillText(labels.atlantic, 2665, 415);

  ctx.letterSpacing = 1 / scale + 'px';
  // Subtle Regional Sea Labels (classic italic cartography)
  ctx.fillStyle = 'rgba(197, 226, 221, 0.45)';
  ctx.font = 'italic ' + 13 / scale + 'px "Noto Serif TC", Georgia, serif';
  const seas: Array<[string, number, number, number?, number?]> = [
    ['PHILIPPINE SEA', 1315, 508, 110],
    ['CORAL SEA', 1458, 753, 90],
    ['SOUTH CHINA SEA', 1135, 532, 79, -0.55],
    ['SEA OF JAPAN', 1289, 325, 57, -0.64],
    ['BERING SEA', 1660, 196],
    ['NORTH SEA', 264, 210, 50],
    ['MEDITERRANEAN SEA', 377, 366, 102, 0.1],
    ['ARABIAN SEA', 740, 522],
    ['BAY OF BENGAL', 936, 530, 90],
    ['CARIBBEAN SEA', 2460, 515],
    ['TASMAN SEA', 1495, 919, 76],
  ];
  if (scale > 1.6) {
    seas.push(
      ['YELLOW SEA', 1190, 362, 58],
      ['EAST CHINA SEA', 1210, 415, 75, -0.3],
      ['KOREA STRAIT', 1248, 375, 32, -0.65],
      ['SULU SEA', 1171, 561, 42],
      ['JAVA SEA', 1110, 666, 50],
      ['SEA OF OKHOTSK', 1405, 236, 98],
      ['GULF OF ALASKA', 1920, 216, 98],
    );
  }
  for (const [name, sx, sy, width, angle = 0] of seas) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(angle);
    ctx.fillText(name, 0, 0, width);
    ctx.restore();
  }
  ctx.restore();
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
  const scale = Math.max(1, ctx.getTransform().a / 1.5);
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
        ctx.setLineDash([7 / scale, 5 / scale]);
        ctx.strokeStyle = 'rgba(246, 214, 134, 0.72)';
        ctx.lineWidth = 2.2 / scale;
      } else {
        ctx.setLineDash([4 / scale, 7 / scale]);
        ctx.strokeStyle = 'rgba(232, 212, 168, 0.22)';
        ctx.lineWidth = 1.25 / scale;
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

export function getBaseMarkerRadius(base: Base): number {
  return base.isHQ ? 14 : base.portLevel >= 4 ? 10.5 : 8.5;
}

export function getDockedFleetBadgePos(base: Base, scale: number): { x: number; y: number } {
  const radius = getBaseMarkerRadius(base);
  return {
    x: base.x + (radius + 10) * scale,
    y: base.y + 2 * scale,
  };
}

/**
 * Draws a crisp mini vector anchor icon centered at (cx, cy) inside a docked-fleet badge.
 */
function drawMiniAnchorIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.save();
  ctx.strokeStyle = '#fff8e7';
  ctx.fillStyle = '#fff8e7';
  ctx.lineWidth = 1.15;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Top ring
  ctx.beginPath();
  ctx.arc(cx, cy - 3.3, 1.1, 0, Math.PI * 2);
  ctx.stroke();

  // Vertical shank
  ctx.beginPath();
  ctx.moveTo(cx, cy - 2.2);
  ctx.lineTo(cx, cy + 3.4);
  // Crossbar (stock)
  ctx.moveTo(cx - 2.2, cy - 0.8);
  ctx.lineTo(cx + 2.2, cy - 0.8);
  ctx.stroke();

  // Lower curved arms (flukes)
  ctx.beginPath();
  ctx.arc(cx, cy + 0.8, 3.1, 0.18 * Math.PI, 0.82 * Math.PI);
  ctx.stroke();

  ctx.restore();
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
  timeSec: number,
  scale = 1
): void {
  for (const base of Object.values(bases)) {
    const isSelected = base.id === selectedBaseId;
    const isOpTarget = base.id === playerOpTarget;
    const color = FACTION_META[base.faction].color;
    const radius = getBaseMarkerRadius(base);

    ctx.save();

    ctx.translate(base.x, base.y);
    ctx.scale(scale, scale);
    ctx.translate(-base.x, -base.y);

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

    // Main enamel medallion (Circle for Port, Rounded Square for Inland City, Diamond for Strongpoint)
    const isInlandCity = base.baseType === 'INLAND_CITY';
    const isStrongpoint = base.baseType === 'STRONGPOINT';
    const traceBaseShape = () => {
      if (isInlandCity) {
        traceRoundedRect(ctx, base.x - radius, base.y - radius, radius * 2, radius * 2, 3);
      } else if (isStrongpoint) {
        ctx.beginPath();
        ctx.moveTo(base.x, base.y - radius * 1.15);
        ctx.lineTo(base.x + radius * 1.15, base.y);
        ctx.lineTo(base.x, base.y + radius * 1.15);
        ctx.lineTo(base.x - radius * 1.15, base.y);
        ctx.closePath();
      } else {
        ctx.beginPath();
        ctx.arc(base.x, base.y, radius, 0, Math.PI * 2);
      }
    };

    ctx.fillStyle = color;
    traceBaseShape();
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
    traceBaseShape();
    ctx.fill();

    // Brass rim
    ctx.strokeStyle = base.isHQ ? '#f8e6b4' : isInlandCity ? '#f0d492' : '#e8d8b5';
    ctx.lineWidth = base.isHQ ? 2.2 : 1.7;
    traceBaseShape();
    ctx.stroke();

    // Inner emblem (Star for HQ, Square for Inland City, Diamond dot for Strongpoint, Anchor dot for major port)
    if (base.isHQ) {
      ctx.fillStyle = '#fde07e';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', base.x, base.y + 0.5);
    } else if (isInlandCity) {
      ctx.fillStyle = 'rgba(255, 248, 228, 0.9)';
      ctx.fillRect(base.x - 3, base.y - 3, 6, 6);
    } else if (isStrongpoint) {
      ctx.fillStyle = 'rgba(255, 248, 228, 0.85)';
      ctx.beginPath();
      ctx.arc(base.x, base.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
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

      const st = base.stockpile;
      const cap = base.maxStockpile;
      if (
        st &&
        cap &&
        (st.steel >= cap.steel || st.oil >= cap.oil || st.aluminum >= cap.aluminum)
      ) {
        const pulse = 0.75 + 0.25 * Math.sin(timeSec * 4.5);
        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.fillStyle = '#d97706';
        ctx.strokeStyle = '#fff3d1';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(base.x - radius - 3, base.y - radius + 1, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 8px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('!', base.x - radius - 3, base.y - radius + 1.5);
        ctx.restore();
      }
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
 * Draws detailed warship fleet tokens for fleets at sea, and compact anchor badges
 * attached to bases for fleets docked in port.
 */
export function drawFleets(
  ctx: CanvasRenderingContext2D,
  fleets: Record<string, Fleet>,
  bases: Record<string, Base>,
  playerFaction: Faction,
  selectedFleetId: string | null,
  supplyTag: string,
  timeSec: number,
  scale = 1
): void {
  const dockedByBase: Record<
    string,
    { count: number; faction: Faction; hasSelected: boolean }
  > = {};

  for (const fleet of Object.values(fleets)) {
    if (fleet.shipIds.length === 0) continue;

    if (fleet.baseId && bases[fleet.baseId]) {
      const existing = dockedByBase[fleet.baseId];
      const isSelected = fleet.id === selectedFleetId;
      if (!existing) {
        dockedByBase[fleet.baseId] = {
          count: 1,
          faction: fleet.faction,
          hasSelected: isSelected,
        };
      } else {
        existing.count += 1;
        if (isSelected) existing.hasSelected = true;
      }
      continue;
    }

    const drawX = fleet.x;
    const drawY = fleet.y;

    // Determine heading angle when at sea and moving
    let heading = 0;
    let isMovingAtSea = false;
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

    const isSelected = fleet.id === selectedFleetId;
    const isPlayer = fleet.faction === playerFaction;
    const badgeColor = FACTION_META[fleet.faction].color;

    ctx.save();
    ctx.translate(drawX, drawY);
    ctx.scale(scale, scale);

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

  // Draw compact docked-fleet indicator badges attached to bases
  for (const [baseId, info] of Object.entries(dockedByBase)) {
    const base = bases[baseId];
    if (!base) continue;
    const pos = getDockedFleetBadgePos(base, scale);

    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.scale(scale, scale);

    const w = 22;
    const h = 13;

    if (info.hasSelected) {
      const pulse = 1 + Math.sin(timeSec * 4) * 0.08;
      ctx.save();
      ctx.strokeStyle = '#ffdf7e';
      ctx.lineWidth = 1.8;
      ctx.shadowColor = '#ffdf7e';
      ctx.shadowBlur = 8;
      traceRoundedRect(ctx, (-w / 2 - 2) * pulse, (-h / 2 - 2) * pulse, (w + 4) * pulse, (h + 4) * pulse, 5);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.shadowColor = 'rgba(4, 10, 18, 0.7)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 1;
    ctx.fillStyle = FACTION_META[info.faction].badgeBg;
    traceRoundedRect(ctx, -w / 2, -h / 2, w, h, 3.5);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = info.hasSelected ? '#ffdf7e' : '#f3d286';
    ctx.lineWidth = info.hasSelected ? 1.5 : 1.15;
    traceRoundedRect(ctx, -w / 2, -h / 2, w, h, 3.5);
    ctx.stroke();

    drawMiniAnchorIcon(ctx, -4.5, 0);

    ctx.fillStyle = '#fff8e7';
    ctx.font = 'bold 8.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(info.count), 5.2, 0.6);

    ctx.restore();
  }
}

/**
 * Draws the Teitoku no Ketsudan II style tactical targeting overlay:
 * dims everything outside the fleet's operational circle while keeping the
 * strike/bombardment zone bright, with pulsing reticles on in-range hostile targets.
 */
export function drawTacticalRangeOverlay(
  ctx: CanvasRenderingContext2D,
  origin: { x: number; y: number; faction: Faction; id?: string },
  type: TacticalOrderType,
  radiusPx: number,
  rangeLabel: string,
  bases: Record<string, Base>,
  fleets: Record<string, Fleet>,
  scenarioId: string,
  timeSec: number,
  scale = 1,
  warPairs?: string[]
): void {
  if (radiusPx <= 0) return;

  const isShell = type === 'SHELL';
  const isShoreBombard = type === 'SHORE_BOMBARD';
  const isFerry = type === 'BASE_FERRY';
  const isGunnery = isShell || isShoreBombard;
  const ringColor = isFerry
    ? '#10b981'
    : isShoreBombard
      ? '#f97316'
      : isShell
        ? '#f59e0b'
        : '#38bdf8';
  const accentColor = isFerry
    ? '#6ee7b7'
    : isShoreBombard
      ? '#ef4444'
      : isShell
        ? '#fbbf24'
        : '#7dd3fc';
  const fillTint = isFerry
    ? 'rgba(16, 185, 129, 0.08)'
    : isShoreBombard
      ? 'rgba(249, 115, 22, 0.08)'
      : isShell
        ? 'rgba(245, 158, 11, 0.07)'
        : 'rgba(56, 189, 248, 0.08)';

  // Compute circle centers (handling horizontal wraparound near map edges)
  const centers: Array<[number, number]> = [[origin.x, origin.y]];
  if (origin.x - radiusPx < 0) centers.push([origin.x + WORLD_MAP_W, origin.y]);
  if (origin.x + radiusPx > WORLD_MAP_W) centers.push([origin.x - WORLD_MAP_W, origin.y]);

  ctx.save();

  // 1. Dimmed outer veil with bright circular cutout (even-odd fill)
  ctx.beginPath();
  ctx.rect(-WORLD_MAP_W, -WORLD_MAP_H, WORLD_MAP_W * 3, WORLD_MAP_H * 3);
  for (const [cx, cy] of centers) {
    ctx.moveTo(cx + radiusPx, cy);
    ctx.arc(cx, cy, radiusPx, 0, Math.PI * 2);
  }
  ctx.fillStyle = 'rgba(3, 9, 18, 0.62)';
  ctx.fill('evenodd');

  // 2. Bright inner tint & tactical range rings
  for (const [cx, cy] of centers) {
    ctx.save();
    ctx.fillStyle = fillTint;
    ctx.beginPath();
    ctx.arc(cx, cy, radiusPx, 0, Math.PI * 2);
    ctx.fill();

    // Inner range ring (50% radius reference)
    ctx.strokeStyle = isFerry
      ? 'rgba(16, 185, 129, 0.24)'
      : isGunnery
        ? 'rgba(245, 158, 11, 0.24)'
        : 'rgba(56, 189, 248, 0.24)';
    ctx.lineWidth = 1 * scale;
    ctx.setLineDash([4 * scale, 6 * scale]);
    ctx.beginPath();
    ctx.arc(cx, cy, radiusPx * 0.5, 0, Math.PI * 2);
    ctx.stroke();

    // Rotating dashed inner perimeter
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(timeSec * (isGunnery ? 0.12 : 0.18));
    ctx.strokeStyle = isFerry
      ? 'rgba(110, 231, 183, 0.65)'
      : isShoreBombard
        ? 'rgba(239, 68, 68, 0.7)'
        : isShell
          ? 'rgba(245, 158, 11, 0.65)'
          : 'rgba(125, 211, 252, 0.62)';
    ctx.lineWidth = 1.4 * scale;
    ctx.setLineDash([8 * scale, 6 * scale]);
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(8, radiusPx - 3 * scale), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Main solid glowing perimeter
    ctx.setLineDash([]);
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 2.2 * scale;
    ctx.shadowColor = ringColor;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, radiusPx, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // 12 radial degree ticks along outer perimeter
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 1.4 * scale;
    for (let i = 0; i < 12; i++) {
      const ang = (i * Math.PI) / 6;
      const tickLen = i % 3 === 0 ? 8 * scale : 4.5 * scale;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * (radiusPx - tickLen), cy + Math.sin(ang) * (radiusPx - tickLen));
      ctx.lineTo(cx + Math.cos(ang) * radiusPx, cy + Math.sin(ang) * radiusPx);
      ctx.stroke();
    }

    ctx.restore();
  }

  // 3. Highlight in-range targets with pulsing reticles
  const pulse = 1 + Math.sin(timeSec * 6) * 0.14;
  const drawReticle = (tx: number, ty: number, r: number, reticleColor = '#ff4d4f') => {
    ctx.save();
    ctx.translate(tx, ty);
    ctx.strokeStyle = reticleColor;
    ctx.lineWidth = 2.2 * scale;
    ctx.shadowColor = reticleColor;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(0, 0, r * pulse, 0, Math.PI * 2);
    ctx.stroke();

    // 4 crosshair ticks
    const tickIn = r * 0.65;
    const tickOut = r * 1.32;
    ctx.beginPath();
    ctx.moveTo(-tickOut, 0);
    ctx.lineTo(-tickIn, 0);
    ctx.moveTo(tickIn, 0);
    ctx.lineTo(tickOut, 0);
    ctx.moveTo(0, -tickOut);
    ctx.lineTo(0, -tickIn);
    ctx.moveTo(0, tickIn);
    ctx.lineTo(0, tickOut);
    ctx.stroke();
    ctx.restore();
  };

  if (isFerry) {
    for (const base of Object.values(bases)) {
      if (base.id === origin.id) continue;
      if (base.faction !== origin.faction || base.airfieldLevel < 1) continue;
      const room = Math.max(0, getBaseMaxAircraft(base) - getAircraftStockTotal(base.aircraftStock));
      if (room <= 0) continue;
      if (getDistance(origin.x, origin.y, base.x, base.y) <= radiusPx) {
        drawReticle(base.x, base.y, 17 * scale, '#10b981');
      }
    }
  } else if (type === 'SHORE_BOMBARD' || type === 'AIRSTRIKE' || type === 'BASE_AIRSTRIKE') {
    for (const base of Object.values(bases)) {
      if (!isHostile(origin.faction, base.faction, scenarioId, warPairs)) continue;
      if (type === 'SHORE_BOMBARD' && base.portLevel <= 0) continue;
      if (getDistance(origin.x, origin.y, base.x, base.y) <= radiusPx) {
        drawReticle(base.x, base.y, 17 * scale);
      }
    }
  }

  if (type === 'SHELL' || type === 'AIRSTRIKE' || type === 'BASE_AIRSTRIKE') {
    for (const other of Object.values(fleets)) {
      if (other.shipIds.length === 0 || other.baseId) continue;
      if (!isHostile(origin.faction, other.faction, scenarioId, warPairs)) continue;
      if (getDistance(origin.x, origin.y, other.x, other.y) <= radiusPx) {
        drawReticle(other.x, other.y, 16 * scale);
      }
    }
  }

  // 4. Range label pill at top of circle
  if (rangeLabel) {
    ctx.save();
    ctx.font = `bold ${11 * scale}px "Noto Sans TC", sans-serif`;
    const textW = ctx.measureText(rangeLabel).width;
    const padX = 10 * scale;
    const pillW = textW + padX * 2;
    const pillH = 22 * scale;
    const pillX = origin.x - pillW / 2;
    const pillY = Math.max(20, origin.y - radiusPx - pillH - 8 * scale);

    ctx.fillStyle = 'rgba(10, 22, 36, 0.92)';
    traceRoundedRect(ctx, pillX, pillY, pillW, pillH, 5 * scale);
    ctx.fill();
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 1.3 * scale;
    traceRoundedRect(ctx, pillX, pillY, pillW, pillH, 5 * scale);
    ctx.stroke();

    ctx.fillStyle = isFerry
      ? '#a7f3d0'
      : isShoreBombard
        ? '#fecaca'
        : isShell
          ? '#fde68a'
          : '#bae6fd';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(rangeLabel, origin.x, pillY + pillH / 2 + 0.5 * scale);
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Draws a short-lived animated bombardment / airstrike trajectory and impact flash on the map.
 */
export function drawStrikeEffect(
  ctx: CanvasRenderingContext2D,
  effect: StrikeVisualEffect,
  nowMs: number,
  scale = 1
): void {
  const elapsed = nowMs - effect.timestamp;
  const duration = 2600;
  if (elapsed < 0 || elapsed > duration) return;

  const progress = elapsed / duration;
  const alpha = progress < 0.75 ? 1 : 1 - (progress - 0.75) / 0.25;
  const isGunnery = effect.type === 'SHELL' || effect.type === 'SHORE_BOMBARD';
  const isFerry = effect.type === 'BASE_FERRY';
  const isAirlift = effect.type === 'BASE_AIRLIFT';
  const isAirborne = effect.type === 'AIRBORNE_ASSAULT';
  const color = isFerry
    ? '#10b981'
    : isAirlift
      ? '#0ea5e9'
      : isAirborne
        ? '#f43f5e'
        : effect.type === 'SHORE_BOMBARD'
          ? '#ef4444'
          : isGunnery
            ? '#f97316'
            : '#38bdf8';

  const dx = getWrappedDeltaX(effect.fromX, effect.toX);
  const endX = effect.fromX + dx;
  const endY = effect.toY;
  const midX = (effect.fromX + endX) / 2;
  const midY = (effect.fromY + endY) / 2 - Math.min(70, Math.hypot(dx, endY - effect.fromY) * 0.25);

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

  // Trajectory arc
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2 * scale;
  ctx.setLineDash(isGunnery ? [6 * scale, 4 * scale] : [10 * scale, 5 * scale]);
  ctx.beginPath();
  ctx.moveTo(effect.fromX, effect.fromY);
  ctx.quadraticCurveTo(midX, midY, endX, endY);
  ctx.stroke();
  ctx.setLineDash([]);

  // Expanding impact / arrival shockwave rings
  const shockR = (8 + Math.min(1, progress * 2.2) * 28) * scale;
  ctx.strokeStyle = isFerry ? '#6ee7b7' : isGunnery ? '#fbbf24' : '#7dd3fc';
  ctx.lineWidth = 2.4 * scale;
  ctx.beginPath();
  ctx.arc(effect.toX, effect.toY, shockR, 0, Math.PI * 2);
  ctx.stroke();

  if (progress < 0.45) {
    const flashAlpha = 1 - progress / 0.45;
    ctx.fillStyle = isFerry
      ? `rgba(110, 231, 183, ${flashAlpha * 0.65})`
      : isGunnery
        ? `rgba(255, 196, 61, ${flashAlpha * 0.75})`
        : `rgba(125, 211, 252, ${flashAlpha * 0.75})`;
    ctx.beginPath();
    ctx.arc(effect.toX, effect.toY, 16 * scale * (1 - progress), 0, Math.PI * 2);
    ctx.fill();
  }

  // Floating damage label
  const floatY = effect.toY - (22 + progress * 22) * scale;
  ctx.font = `bold ${12 * scale}px "Noto Sans TC", sans-serif`;
  const textW = ctx.measureText(effect.label).width;
  const boxW = textW + 16 * scale;
  const boxH = 22 * scale;
  ctx.fillStyle = 'rgba(10, 20, 34, 0.92)';
  traceRoundedRect(ctx, effect.toX - boxW / 2, floatY - boxH / 2, boxW, boxH, 5 * scale);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4 * scale;
  traceRoundedRect(ctx, effect.toX - boxW / 2, floatY - boxH / 2, boxW, boxH, 5 * scale);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(effect.label, effect.toX, floatY + 0.5 * scale);

  ctx.restore();
}

/**
 * Draws active automated Air Bridge supply routes as animated sky-blue curved arcs.
 */
export function drawAirBridges(
  ctx: CanvasRenderingContext2D,
  airBridges: AirBridge[] | undefined,
  bases: Record<string, Base>,
  playerFaction: Faction,
  timeSec: number,
  scale = 1
): void {
  if (!airBridges || airBridges.length === 0) return;

  ctx.save();
  for (const ab of airBridges) {
    if (!ab.enabled || ab.faction !== playerFaction) continue;
    const from = bases[ab.fromBaseId];
    const to = bases[ab.toBaseId];
    if (!from || !to) continue;

    const dx = getWrappedDeltaX(from.x, to.x);
    const endX = from.x + dx;
    const endY = to.y;
    const midX = (from.x + endX) / 2;
    const midY = (from.y + endY) / 2 - Math.min(60, Math.hypot(dx, endY - from.y) * 0.22);

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
    ctx.lineWidth = 1.8 * scale;
    ctx.setLineDash([7 * scale, 5 * scale]);
    ctx.lineDashOffset = -timeSec * 18 * scale;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.quadraticCurveTo(midX, midY, endX, endY);
    ctx.stroke();

    // Animated transport dot traveling along the quadratic Bezier curve
    const t = (timeSec * 0.28) % 1;
    const inv = 1 - t;
    const px = inv * inv * from.x + 2 * inv * t * midX + t * t * endX;
    const py = inv * inv * from.y + 2 * inv * t * midY + t * t * endY;
    ctx.setLineDash([]);
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.arc(px, py, 2.8 * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
