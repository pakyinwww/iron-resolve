/** Pacific-centred equirectangular chart. The Atlantic wraps at about 31°W. */
export const WORLD_MAP_W = 2800;
export const WORLD_MAP_H = 1100;

export function project(lon: number, lat: number) {
  const x = 240 + lon * WORLD_MAP_W / 360;
  return { x: x < 0 ? x + WORLD_MAP_W : x, y: 625 - lat * 22 / 3 };
}
