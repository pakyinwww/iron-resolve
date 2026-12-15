import { WORLD_MAP_H, WORLD_MAP_W } from '../../data/landmasses';
import physical from '../../data/physical.json';

// Fixed seed keeps the chart identical across language changes.
function chartRandom() {
  let seed = 1941;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// Blend coarse and fine noise into one field. The sea uses its low-contrast
// tint, while land also gets directional lighting from the local slope.
export function chartTerrain() {
  const width = WORLD_MAP_W / 2;
  const height = WORLD_MAP_H / 2;
  const random = chartRandom();
  const field = new Float32Array(width * height);
  for (const size of [64, 32, 16, 8, 4, 2, 1]) {
    const stride = Math.ceil(width / size) + 1;
    const grid = Float32Array.from(
      { length: stride * (Math.ceil(height / size) + 1) },
      () => (random() - 0.5) * Math.sqrt(size)
    );
    for (let y = 0; y < height; y++) {
      const fy = (y % size) / size;
      const row = Math.floor(y / size) * stride;
      for (let x = 0; x < width; x++) {
        const fx = (x % size) / size;
        const i = row + Math.floor(x / size);
        const top = grid[i] * (1 - fx) + grid[i + 1] * fx;
        const bottom = grid[i + stride] * (1 - fx) + grid[i + stride + 1] * fx;
        field[y * width + x] += top * (1 - fy) + bottom * fy;
      }
    }
  }

  function surface() {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas.getContext('2d')!;
  }
  const land = surface();
  const sea = surface();
  // Soft mask for the named mountain ranges.
  land.fillStyle = 'white';
  land.shadowColor = 'white';
  land.shadowBlur = 13;
  land.scale(0.05, 0.05);
  land.fill(new Path2D(physical.mountains));
  const relief = land.getImageData(0, 0, width, height);
  const water = sea.createImageData(width, height);
  for (let i = 0; i < field.length; i++) {
    const p = i * 4;
    const ridge = relief.data[p + 3] / 255;
    const level = field[i];
    const slope = level - (field[i - width - 1] ?? level);
    const light = slope * (13 + 32 * ridge) + ridge * 14;
    const tint = Math.min(1, Math.max(0, 0.5 + level / 10));
    relief.data[p] = 139 + tint * 90 + light;
    relief.data[p + 1] = 151 + tint * 54 + light;
    relief.data[p + 2] = 111 + tint * 46 + light;
    relief.data[p + 3] = 255;
    water.data[p] = 43;
    water.data[p + 1] = 148;
    water.data[p + 2] = 158;
    water.data[p + 3] = 23 + level * 5;
  }
  land.putImageData(relief, 0, 0);
  sea.putImageData(water, 0, 0);
  return { land: land.canvas, sea: sea.canvas };
}
