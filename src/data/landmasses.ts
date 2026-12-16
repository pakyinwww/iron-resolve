/** Pacific-centred equirectangular chart. The Atlantic wraps at about 31°W. */
export const WORLD_MAP_W = 2800;
export const WORLD_MAP_H = 1100;

/** Average equirectangular world-map scale (~14.31 km/px lon at equator, ~15.15 km/px lat). */
export const MAP_KM_PER_PX = 14.5;

/** Converts a real-world distance in km to map pixels on the 2800x1100 world chart. */
export function kmToMapPx(km: number): number {
  return Math.max(1, Math.round(km / MAP_KM_PER_PX));
}

export function project(lon: number, lat: number) {
  const x = 240 + lon * WORLD_MAP_W / 360;
  return { x: x < 0 ? x + WORLD_MAP_W : x, y: 625 - lat * 22 / 3 };
}
