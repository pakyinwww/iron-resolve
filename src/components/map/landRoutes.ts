import { controlsLine, isContestedLine, LAND_LINES, linePoints } from '../../engine/landTransport';
import type { GameState } from '../../types/game';

type RouteState = Pick<GameState, 'bases' | 'playerFaction' | 'landShipments' | 'dayCount' | 'selectedBaseId' | 'scenarioId'>;

export function drawLandRoutes(ctx: CanvasRenderingContext2D, state: RouteState, zoom: number) {
  const { bases, playerFaction, selectedBaseId } = state;
  const unit = 1 / Math.max(0.55, zoom);
  ctx.save();
  ctx.lineJoin = 'round';
  for (const line of LAND_LINES) {
    const job = state.landShipments.find(item => item.lineId === line.id);
    const owned = controlsLine(line, bases, playerFaction);
    const contested = isContestedLine(line, bases, state.scenarioId);
    const selected = selectedBaseId === line.from || selectedBaseId === line.to;
    const points = linePoints(line, bases);
    ctx.globalAlpha = job || selected ? 1 : contested ? 0.92 : owned ? 0.86 : 0.42;
    const route = new Path2D();
    for (const p of points) route.lineTo(p.x, p.y);
    ctx.strokeStyle = contested ? '#5c141c' : '#482e22';
    ctx.lineWidth = (job || selected ? 5 : contested ? 4 : 3.2) * unit;
    ctx.stroke(route);
    ctx.strokeStyle = job ? '#83ffd6' : contested ? '#ff6b57' : '#ffe3a2';
    ctx.lineWidth = (job || selected ? 2.6 : 1.6) * unit;
    ctx.setLineDash([4 * unit, 3 * unit]);
    ctx.stroke(route);
    ctx.setLineDash([]);
    if (line.depot) {
      const { x, y } = points[0];
      ctx.fillStyle = '#533927';
      ctx.fillRect(x - 4 * unit, y - 4 * unit, 8 * unit, 8 * unit);
      ctx.fillStyle = '#ffdda2';
      ctx.fillRect(x - 2 * unit, y - 2 * unit, 4 * unit, 4 * unit);
    }
    if (!job) continue;
    if (job.from === line.to) points.reverse();
    const lengths = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y));
    let distance = lengths.reduce((a, b) => a + b, 0) * (1 - (job.arrival - state.dayCount) / line.days);
    for (const [i, length] of lengths.entries()) {
      if (distance > length) { distance -= length; continue; }
      const a = points[i], b = points[i + 1];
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
