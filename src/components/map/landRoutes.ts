import {
  controlsLine,
  getEffectiveLineDays,
  getLineRailLevel,
  isContestedLine,
  LAND_LINES,
  linePoints,
  TERRAIN_META,
} from '../../engine/landTransport';
import { FACTION_META, type GameState } from '../../types/game';

type RouteState = Pick<
  GameState,
  'bases' | 'playerFaction' | 'landShipments' | 'landLineStates' | 'dayCount' | 'selectedBaseId' | 'scenarioId'
>;

export function drawLandRoutes(ctx: CanvasRenderingContext2D, state: RouteState, zoom: number) {
  const { bases, playerFaction, selectedBaseId, landLineStates } = state;
  const unit = 1 / Math.max(0.55, zoom);
  ctx.save();
  ctx.lineJoin = 'round';
  for (const line of LAND_LINES) {
    const job = state.landShipments.find((item) => item.lineId === line.id);
    const owned = controlsLine(line, bases, playerFaction);
    const contested = isContestedLine(line, bases, state.scenarioId);
    const selected = selectedBaseId === line.from || selectedBaseId === line.to;
    const points = linePoints(line, bases);
    if (points.length < 2) continue;

    const railLevel = getLineRailLevel(landLineStates, line.id);
    const isUpgrading = (landLineStates?.[line.id]?.upgradingDaysLeft ?? 0) > 0;
    const terrainColor = TERRAIN_META[line.terrain].color;

    ctx.globalAlpha = job || selected ? 1 : contested ? 0.92 : owned ? 0.88 : 0.48;
    const route = new Path2D();
    for (const p of points) route.lineTo(p.x, p.y);

    // Outer bed (wider for higher railway levels)
    const bedWidth = (railLevel === 2 ? 6.2 : railLevel === 1 ? 4.8 : 3.4) + (job || selected ? 1.4 : 0);
    ctx.strokeStyle = contested ? '#5c141c' : railLevel === 2 ? '#2c2218' : '#482e22';
    ctx.lineWidth = bedWidth * unit;
    ctx.stroke(route);

    // Inner track style reflects rail level & terrain
    if (railLevel === 0) {
      ctx.strokeStyle = job ? '#83ffd6' : contested ? '#ff6b57' : terrainColor;
      ctx.lineWidth = (job || selected ? 2.4 : 1.7) * unit;
      ctx.setLineDash([4 * unit, 3.5 * unit]);
      ctx.stroke(route);
      ctx.setLineDash([]);
    } else if (railLevel === 1) {
      // Single-track railway: solid rail + cross-tie dash
      ctx.strokeStyle = job ? '#83ffd6' : contested ? '#ff6b57' : '#e6cf99';
      ctx.lineWidth = (job || selected ? 2.2 : 1.6) * unit;
      ctx.stroke(route);
      ctx.strokeStyle = 'rgba(30, 22, 14, 0.7)';
      ctx.lineWidth = 3.2 * unit;
      ctx.setLineDash([1.6 * unit, 4.5 * unit]);
      ctx.stroke(route);
      ctx.setLineDash([]);
    } else {
      // Heavy double-track railway: bright brass/steel solid rail + dense ties
      ctx.strokeStyle = job ? '#83ffd6' : contested ? '#ff6b57' : '#f8d878';
      ctx.lineWidth = (job || selected ? 3.2 : 2.5) * unit;
      ctx.stroke(route);
      ctx.strokeStyle = 'rgba(20, 16, 12, 0.8)';
      ctx.lineWidth = 4.6 * unit;
      ctx.setLineDash([1.8 * unit, 3.4 * unit]);
      ctx.stroke(route);
      ctx.setLineDash([]);
    }

    // Highlight active railway construction with subtle pulsing cyan dash
    if (isUpgrading) {
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 2.0 * unit;
      ctx.setLineDash([6 * unit, 4 * unit]);
      ctx.stroke(route);
      ctx.setLineDash([]);
    }

    if (line.depot) {
      const { x, y } = points[0];
      ctx.fillStyle = '#533927';
      ctx.fillRect(x - 4 * unit, y - 4 * unit, 8 * unit, 8 * unit);
      ctx.fillStyle = '#ffdda2';
      ctx.fillRect(x - 2 * unit, y - 2 * unit, 4 * unit, 4 * unit);
    }

    if (!job) continue;
    if (job.from === line.to) points.reverse();
    const effectiveDays = getEffectiveLineDays(line, railLevel);
    const lengths = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y));
    let distance = lengths.reduce((a, b) => a + b, 0) * Math.max(0, Math.min(1, 1 - (job.arrival - state.dayCount) / effectiveDays));
    for (const [i, length] of lengths.entries()) {
      if (distance > length) {
        distance -= length;
        continue;
      }
      const a = points[i],
        b = points[i + 1];
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x));
      ctx.translate(distance, 0);
      ctx.scale(unit, unit);
      ctx.fillStyle = '#16382f';
      ctx.strokeStyle = '#95ffdb';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-7, -5);
      ctx.lineTo(3, -5);
      ctx.lineTo(9, 0);
      ctx.lineTo(3, 5);
      ctx.lineTo(-7, 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      break;
    }
  }
  ctx.restore();
}

type DivisionRenderState = Pick<GameState, 'bases' | 'divisions' | 'regiments' | 'playerFaction'>;

/**
 * Draws stationed Army Division badges on bases and animated marching/supplying/attacking
 * divisions moving along overland corridors.
 */
export function drawArmyDivisions(
  ctx: CanvasRenderingContext2D,
  state: DivisionRenderState,
  zoom: number
) {
  const { bases, divisions, regiments } = state;
  if (!divisions) return;
  const unit = 1 / Math.max(0.55, zoom);
  ctx.save();

  // 1. Group stationary divisions by base
  const byBase: Record<string, { count: number; hasTruckOnly: boolean; faction: keyof typeof FACTION_META }> = {};
  for (const div of Object.values(divisions)) {
    const activeRegs = div.regimentIds.map((id) => regiments?.[id]).filter((r) => r && r.status === 'ACTIVE');
    if (activeRegs.length === 0) continue;

    if (div.baseId && bases[div.baseId]) {
      const existing = byBase[div.baseId];
      const truckOnly = activeRegs.every((r) => r!.type === 'TRUCK');
      if (!existing) {
        byBase[div.baseId] = { count: 1, hasTruckOnly: truckOnly, faction: div.faction };
      } else {
        existing.count += 1;
        existing.hasTruckOnly = existing.hasTruckOnly && truckOnly;
      }
      continue;
    }

    // 2. Marching / Attacking / Supplying division along an active land corridor
    if (div.activeLineId && div.route.length > 0) {
      const line = LAND_LINES.find((l) => l.id === div.activeLineId);
      if (!line) continue;
      const points = linePoints(line, bases);
      if (points.length < 2) continue;
      if (div.originBaseId === line.to) points.reverse();

      const total = Math.max(1, div.legDaysTotal || 1);
      const progress = Math.max(0.08, Math.min(0.92, 1 - div.legDaysRemaining / total));
      const lengths = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y));
      let dist = lengths.reduce((a, b) => a + b, 0) * progress;

      for (const [i, len] of lengths.entries()) {
        if (dist > len && i < lengths.length - 1) {
          dist -= len;
          continue;
        }
        const a = points[i];
        const b = points[i + 1];
        const ratio = len > 0 ? dist / len : 0;
        const x = a.x + (b.x - a.x) * ratio;
        const y = a.y + (b.y - a.y) * ratio;

        ctx.save();
        ctx.translate(x, y);
        ctx.scale(unit, unit);

        const isSupply = div.mission === 'SUPPLY';
        const isAttack = div.mission === 'ATTACK';
        const bg = isSupply ? '#1d4d3a' : FACTION_META[div.faction].badgeBg;
        const rim = isAttack ? '#ff7b6b' : isSupply ? '#7ef7c9' : '#f5d98e';

        // NATO-style rectangular division counter
        ctx.fillStyle = bg;
        ctx.strokeStyle = rim;
        ctx.lineWidth = 1.6;
        ctx.fillRect(-10, -7, 20, 14);
        ctx.strokeRect(-10, -7, 20, 14);

        ctx.fillStyle = '#fff8e7';
        ctx.font = 'bold 9px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(isSupply ? '運' : isAttack ? '⚔' : '師', 0, 0.5);
        ctx.restore();
        break;
      }
    }
  }

  // Draw stationed division badges at top-right of each base
  for (const [baseId, info] of Object.entries(byBase)) {
    const base = bases[baseId];
    if (!base) continue;
    ctx.save();
    ctx.translate(base.x + 13 * unit, base.y - 11 * unit);
    ctx.scale(unit, unit);

    ctx.fillStyle = info.hasTruckOnly ? '#1d4d3a' : '#2a472e';
    ctx.strokeStyle = '#f3d286';
    ctx.lineWidth = 1.2;
    ctx.fillRect(-9, -6, 18, 12);
    ctx.strokeRect(-9, -6, 18, 12);

    ctx.fillStyle = '#fff8e7';
    ctx.font = 'bold 8px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${info.hasTruckOnly ? '運' : '師'}${info.count}`, 0, 0.5);
    ctx.restore();
  }

  ctx.restore();
}
