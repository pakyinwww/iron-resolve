import paths from '../../data/coasts.json';
import physical from '../../data/physical.json';
import { WORLD_MAP_H, WORLD_MAP_W } from '../../data/landmasses';

const width = 200;
const height = 220;
const columns = WORLD_MAP_W / width;
const tiles = new Map<number, Path2D>();
let rivers: Path2D | undefined;
let lakes: Path2D | undefined;

function coast(index: number) {
  let path = tiles.get(index);
  if (!path) {
    path = new Path2D();
    path.addPath(new Path2D(paths[index]), new DOMMatrix().scale(0.1));
    tiles.set(index, path);
  }
  return path;
}

export function isPointOnLand(ctx: CanvasRenderingContext2D, x: number, y: number) {
  const index = Math.floor(y / height) * columns + Math.floor(x / width);
  return !!paths[index] && ctx.isPointInPath(coast(index), x, y, 'evenodd');
}

let paper: CanvasPattern | null = null;
function grain(ctx: CanvasRenderingContext2D) {
  if (paper) return paper;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 80;
  const brush = canvas.getContext('2d')!;
  const pixels = brush.createImageData(80, 80);
  let seed = 1941;
  for (let i = 0; i < pixels.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    pixels.data.fill(seed > 0x80000000 ? 255 : 0, i, i + 3);
    pixels.data[i + 3] = (seed >>> 16) & 15;
  }
  brush.putImageData(pixels, 0, 0);
  paper = ctx.createPattern(canvas, 'repeat');
  return paper ?? 'transparent';
}

function paintTile(index: number, scale: number, terrain: HTMLCanvasElement) {
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.translate(-(index % columns) * width, -Math.floor(index / columns) * height);
  const path = coast(index);
  ctx.lineJoin = 'round';
  for (const [size, color] of [
    [6, '#37a9ae66'], [3, '#78d4c88a'], [1, '#e3f8dbbf'],
  ] as const) {
    ctx.lineWidth = size / Math.sqrt(scale);
    ctx.strokeStyle = color;
    ctx.stroke(path);
  }
  ctx.save();
  ctx.clip(path, 'evenodd');
  ctx.drawImage(terrain, 0, 0, WORLD_MAP_W, WORLD_MAP_H);
  if (scale > 1) {
    // Fine stippling stays at device resolution even when the relief is enlarged.
    ctx.save();
    ctx.resetTransform();
    ctx.fillStyle = grain(ctx);
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  }
  ctx.strokeStyle = '#f5dca6aa';
  ctx.lineWidth = 2.5 / Math.sqrt(scale);
  ctx.stroke(path);
  ctx.scale(0.1, 0.1);
  ctx.strokeStyle = '#336477ad';
  ctx.lineWidth = 7 / Math.sqrt(scale);
  ctx.stroke(rivers ??= new Path2D(physical.rivers));
  ctx.fillStyle = '#23506a';
  ctx.fill(lakes ??= new Path2D(physical.lakes), 'evenodd');
  ctx.restore();
  ctx.strokeStyle = '#494730';
  ctx.lineWidth = 0.75 / scale;
  ctx.stroke(path);
  return canvas;
}

// Cache the overview and only rasterize visible detail tiles at higher zoom.
export function createChart(
  ocean: HTMLCanvasElement,
  terrain: HTMLCanvasElement,
  frame: (ctx: CanvasRenderingContext2D) => void
) {
  const detail = new Map<number, HTMLCanvasElement>();
  let scale = 0;
  const overview = document.createElement('canvas');
  overview.width = WORLD_MAP_W;
  overview.height = WORLD_MAP_H;
  const base = overview.getContext('2d')!;
  base.drawImage(ocean, 0, 0);
  paths.forEach((path, i) => {
    if (path) base.drawImage(paintTile(i, 1, terrain), (i % columns) * width, Math.floor(i / columns) * height);
  });
  frame(base);

  return (ctx: CanvasRenderingContext2D) => {
    const { a: zoom, e: tx, f: ty } = ctx.getTransform();
    if (zoom <= 1) {
      ctx.drawImage(overview, 0, 0);
      return;
    }
    const next = zoom <= 2 ? 2 : zoom <= 4 ? 4 : 6;
    if (next !== scale) {
      detail.clear();
      scale = next;
    }
    ctx.drawImage(ocean, 0, 0);
    ctx.save();
    ctx.resetTransform();
    let visible = 0;
    // Snap both sides to the same device pixel to avoid hairlines between tiles.
    for (let i = 0; i < paths.length; i++) {
      if (!paths[i]) continue;
      const x = (i % columns) * width;
      const y = Math.floor(i / columns) * height;
      const left = Math.round(x * zoom + tx);
      const top = Math.round(y * zoom + ty);
      const right = Math.round((x + width) * zoom + tx);
      const bottom = Math.round((y + height) * zoom + ty);
      if (right <= 0 || bottom <= 0 || left >= ctx.canvas.width || top >= ctx.canvas.height) continue;
      visible++;
      const tile = detail.get(i) ?? paintTile(i, scale, terrain);
      detail.delete(i);
      detail.set(i, tile);
      ctx.drawImage(tile, left, top, right - left, bottom - top);
    }
    ctx.restore();
    frame(ctx);
    // Keep about 96 MiB, or the visible set when larger.
    const limit = Math.ceil(24e6 / (width * height * scale * scale));
    while (detail.size > Math.max(visible, limit)) detail.delete(detail.keys().next().value!);
  };
}
