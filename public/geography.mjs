// Run from the project root with Node 22+. Regenerates offline map layers.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const natural = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_';
const history = 'https://raw.githubusercontent.com/aourednik/historical-basemaps/master/';
async function features(name, url = natural + name + '.geojson') {
  const cache = 'node_modules/' + name + '.json';
  const data = existsSync(cache) ? readFileSync(cache, 'utf8') : await (await fetch(url)).text();
  return JSON.parse(data).features;
}
function rings({geometry: g}) {
  return g.type === 'MultiPolygon' ? g.coordinates.flat() :
    g.type === 'LineString' ? [g.coordinates] : g.coordinates;
}
function path(points, close = false) {
  let lastX, lastY, result = '';
  for (const [lon, lat] of points) {
    const x = Math.round(((3040 + lon * 2800 / 360) % 2800) * 10);
    const y = Math.round((625 - lat * 22 / 3) * 10);
    if (lastX === x && lastY === y) continue;
    if (lastX == null || Math.abs(x - lastX) > 14000) result += 'M' + x + ',' + y;
    else result += 'l' + (x - lastX) + ',' + (y - lastY);
    lastX = x;
    lastY = y;
  }
  return result + (close ? 'Z' : '');
}
const layers = {};
for (const [key, name, filter] of [
  ['mountains','geography_regions_polys', p => p.FEATURECLA === 'Range/mtn'],
  ['lakes','lakes', p => p.featurecla !== 'Reservoir'],
  ['rivers','rivers_lake_centerlines', p => p.featurecla === 'River'],
]) {
  layers[key] = (await features(name)).filter(f => filter(f.properties)).flatMap(rings)
    .map(points => path(points, key !== 'rivers')).join('');
}
writeFileSync('src/data/physical.json', JSON.stringify(layers, null, 1) + '\n');

// Keep shared land edges only, excluding the historical dataset's coarser shore.
const countries = existsSync('public/world_1938.geojson')
  ? JSON.parse(readFileSync('public/world_1938.geojson', 'utf8')).features
  : await features('world_1938', history + 'geojson/world_1938.geojson');
const edges = new Map();
const borders = [];
for (const region of countries) {
  for (const points of rings(region)) {
    let line = [];
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      const key = [a,b].map(pair => pair.map(n => n.toFixed(4)).join(',')).sort().join('/');
      if (edges.has(key) && edges.get(key) !== region.properties.NAME) {
        if (!line.length) line.push(a);
        line.push(b);
      } else {
        if (line.length) borders.push(path(line));
        line = [];
        edges.set(key, region.properties.NAME);
      }
    }
    if (line.length) borders.push(path(line));
  }
}
writeFileSync('public/borders-1938.txt', borders.join(''));
