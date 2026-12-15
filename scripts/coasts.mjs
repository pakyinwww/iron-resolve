// Run with the dependencies in scripts/package.json installed.
import { readFileSync, writeFileSync } from 'node:fs';
import { feature } from 'topojson-client';
import { geoProject, geoStitch } from 'd3-geo-projection';
import { geoEquirectangular, geoIdentity, geoPath } from 'd3-geo';

// Natural Earth 1:10m via world-atlas. Move the cut from the Pacific to the Atlantic.
const atlas = JSON.parse(readFileSync(new URL(import.meta.resolve('world-atlas/land-10m.json'))));
const globe = geoStitch(feature(atlas, atlas.objects.land));
const projection = geoEquirectangular().rotate([240 * 360 / 2800 - 180, 0])
  .translate([1400, 625]).scale(2800 / (2 * Math.PI)).precision(0.04);
const land = geoProject(globe, projection);
const chart = geoIdentity().scale(1);
const tiles = [];
// Store relative SVG paths in tenths of a chart unit, with overlap for shore strokes.
for (let y = 0; y < 1100; y += 220) {
  for (let x = 0; x < 2800; x += 200) {
    let path = '', lastX, lastY, ring;
    const context = {
      moveTo(u, v) {
        lastX = Math.round(u * 10);
        lastY = Math.round((625 + (v - 625) * 33 / 35) * 10);
        ring = 'M' + lastX + ',' + lastY;
      },
      lineTo(u, v) {
        const a = Math.round(u * 10);
        const b = Math.round((625 + (v - 625) * 33 / 35) * 10);
        if (a !== lastX || b !== lastY) ring += 'l' + (a - lastX) + ',' + (b - lastY);
        lastX = a;
        lastY = b;
      },
      closePath() {
        if (ring.indexOf('l') !== ring.lastIndexOf('l')) path += ring + 'Z';
      },
    };
    const top = 625 + (y - 625) * 35 / 33;
    const bottom = 625 + (y + 220 - 625) * 35 / 33;
    chart.clipExtent([[x - 4, top - 4], [x + 204, bottom + 4]]);
    geoPath(chart, context)(land);
    tiles.push(path);
  }
}
writeFileSync(new URL('../src/data/coasts.json', import.meta.url), JSON.stringify(tiles, null, 1) + '\n');
