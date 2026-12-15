import { describe, expect, it } from 'vitest';
import { BASE_TEMPLATES } from './bases';
import { project, WORLD_MAP_H, WORLD_MAP_W } from './landmasses';
import paths from './coasts.json';

describe('Pacific chart', () => {
  it('joins the two sides of the date line and aligns the equator', () => {
    expect(project(-180, 0)).toEqual(project(180, 0));
    expect(project(0, 0)).toEqual({ x: 240, y: 625 });
    expect(project(120, 30).y).toBe(405);
  });

  it('covers every port with a nonempty coast tile', () => {
    expect(paths).toHaveLength((WORLD_MAP_W / 200) * (WORLD_MAP_H / 220));
    for (const { x, y, id } of BASE_TEMPLATES) {
      const index = Math.floor(y / 220) * (WORLD_MAP_W / 200) + Math.floor(x / 200);
      expect(paths[index], id).toMatch(/^M.*Z$/);
    }
  });
});
