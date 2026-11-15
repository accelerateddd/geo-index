import fs from 'node:fs';
import path from 'node:path';

function computeBBox(geom) {
  let minLon = 180, maxLon = -180, minLat = 90, maxLat = -90;
  function walk(c) {
    if (!Array.isArray(c) || c.length === 0) return;
    if (typeof c[0] === 'number') {
      const lon = c[0], lat = c[1];
      if (lon < minLon) minLon = lon;
      if (lon > maxLon) maxLon = lon;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
      return;
    }
    for (const x of c) walk(x);
  }
  walk(geom.coordinates);
  return {
    minLon,
    maxLon,
    minLat,
    maxLat,
    cx: (minLon + maxLon) / 2,
    cy: (minLat + maxLat) / 2,
    area: Math.max(0, (maxLon - minLon) * (maxLat - minLat)),
  };
}

function ringBBoxArea(ring) {
  let minLon = 180, maxLon = -180, minLat = 90, maxLat = -90;
  for (const pt of ring) {
    if (pt[0] < minLon) minLon = pt[0];
    if (pt[0] > maxLon) maxLon = pt[0];
    if (pt[1] < minLat) minLat = pt[1];
    if (pt[1] > maxLat) maxLat = pt[1];
  }
  return Math.max(0, (maxLon - minLon) * (maxLat - minLat));
}

function simplifyRing(ring, tol) {
  if (!ring || ring.length <= 6) {
    return ring.map((pt) => [Number(pt[0].toFixed(4)), Number(pt[1].toFixed(4))]);
  }
  const n = ring.length;
  const keep = new Uint8Array(n);
  keep[0] = 1;
  keep[n - 1] = 1;
  keep[Math.floor(n / 3)] = 1;
  keep[Math.floor((n * 2) / 3)] = 1;
  const tolSq = tol * tol;
  const stack = [
    [0, Math.floor(n / 3)],
    [Math.floor(n / 3), Math.floor((n * 2) / 3)],
    [Math.floor((n * 2) / 3), n - 1],
  ];
  while (stack.length > 0) {
    const [s, e] = stack.pop();
    if (e - s <= 1) continue;
    const x1 = ring[s][0], y1 = ring[s][1];
    const x2 = ring[e][0], y2 = ring[e][1];
    const dx = x2 - x1, dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    let maxDistSq = -1, maxIdx = -1;
    for (let i = s + 1; i < e; i++) {
      let distSq;
      if (lenSq < 1e-16) {
        distSq = (ring[i][0] - x1) ** 2 + (ring[i][1] - y1) ** 2;
      } else {
        const t = Math.max(0, Math.min(1, ((ring[i][0] - x1) * dx + (ring[i][1] - y1) * dy) / lenSq));
        distSq = (ring[i][0] - (x1 + t * dx)) ** 2 + (ring[i][1] - (y1 + t * dy)) ** 2;
      }
      if (distSq > maxDistSq) {
        maxDistSq = distSq;
        maxIdx = i;
      }
    }
    if (maxDistSq > tolSq && maxIdx !== -1) {
      keep[maxIdx] = 1;
      stack.push([s, maxIdx], [maxIdx, e]);
    }
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    if (keep[i]) {
      const pt = [Number(ring[i][0].toFixed(4)), Number(ring[i][1].toFixed(4))];
      if (out.length === 0 || out[out.length - 1][0] !== pt[0] || out[out.length - 1][1] !== pt[1]) {
        out.push(pt);
      }
    }
  }
  if (out.length >= 3 && (out[0][0] !== out[out.length - 1][0] || out[0][1] !== out[out.length - 1][1])) {
    out.push([out[0][0], out[0][1]]);
  }
  return out.length >= 4 ? out : ring.map((pt) => [Number(pt[0].toFixed(4)), Number(pt[1].toFixed(4))]);
}

function cleanAndSimplifyGeometry(geom, tol, minHoleArea = 0.0005) {
  function processPoly(rings) {
    if (!rings || !rings[0]) return null;
    const ext = simplifyRing(rings[0], tol);
    if (!ext || ext.length < 4) return null;
    const holes = [];
    for (let i = 1; i < rings.length; i++) {
      if (ringBBoxArea(rings[i]) >= minHoleArea) {
        const h = simplifyRing(rings[i], tol);
        if (h && h.length >= 4) holes.push(h);
      }
    }
    return [ext, ...holes];
  }

  if (geom.type === 'Polygon') {
    const p = processPoly(geom.coordinates);
    return p ? { type: 'Polygon', coordinates: p } : null;
  }
  if (geom.type === 'MultiPolygon') {
    const polys = geom.coordinates.map(processPoly).filter(Boolean);
    if (polys.length === 0) return null;
    if (polys.length === 1) return { type: 'Polygon', coordinates: polys[0] };
    return { type: 'MultiPolygon', coordinates: polys };
  }
  return null;
}

async function fetchOsmLake(query, expectedLon, expectedLat) {
  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&polygon_geojson=1&limit=5`;
  const res = await fetch(url, { headers: { 'User-Agent': 'GeoQuizDataUpgrade/1.0' } });
  if (!res.ok) return null;
  const items = await res.json();
  for (const item of items) {
    if (!item.geojson || (item.geojson.type !== 'Polygon' && item.geojson.type !== 'MultiPolygon')) continue;
    const b = computeBBox(item.geojson);
    if (Math.abs(b.cx - expectedLon) < 0.4 && Math.abs(b.cy - expectedLat) < 0.4) {
      return item.geojson;
    }
  }
  return null;
}

async function main() {
  console.log('Fetching Natural Earth 10m lakes + Europe lakes + Marine polys...');
  const [r1, r2, r3] = await Promise.all([
    fetch('https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_lakes.geojson'),
    fetch('https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_lakes_europe.geojson'),
    fetch('https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_geography_marine_polys.geojson'),
  ]);
  const neLakes = await r1.json();
  const neEurope = await r2.json();
  const neMarine = await r3.json();

  console.log('Fetching high-resolution OpenStreetMap geometries for Lake Ohrid, Lake Prespa, Lake Dojran, Lake Skadar...');
  const osmOhrid = await fetchOsmLake('Lake Ohrid', 20.72, 41.04);
  const osmPrespa = await fetchOsmLake('Lake Prespa', 21.01, 40.89);
  const osmDojran = await fetchOsmLake('Dojran Lake', 22.75, 41.21);
  const osmSkadar = await fetchOsmLake('Lake Skadar', 19.28, 42.20);

  const features = [];

  // Process main NE 10m lakes
  for (const f of neLakes.features) {
    if (!f.geometry) continue;
    const b = computeBBox(f.geometry);

    // Skip tiny sandbar artifacts inside Lake Prespa
    if (!f.properties.name && b.cx > 21.0 && b.cx < 21.05 && b.cy > 40.83 && b.cy < 40.85 && b.area < 0.001) {
      continue;
    }

    let name = f.properties.name || f.properties.name_en || null;
    let scalerank = f.properties.scalerank ?? 6;
    let geom = f.geometry;

    if (!name) {
      if (Math.abs(b.cx - 20.726) < 0.06 && Math.abs(b.cy - 41.043) < 0.06) {
        name = 'Lake Ohrid';
        scalerank = 4;
        if (osmOhrid) geom = osmOhrid;
      } else if (Math.abs(b.cx - 21.013) < 0.06 && Math.abs(b.cy - 40.889) < 0.06 && b.area > 0.01) {
        name = 'Lake Prespa';
        scalerank = 4;
        if (osmPrespa) geom = osmPrespa;
      } else if (Math.abs(b.cx - 21.063) < 0.06 && Math.abs(b.cy - 40.746) < 0.06 && b.area > 0.005) {
        name = 'Small Prespa Lake';
        scalerank = 5;
      } else if (Math.abs(b.cx - 20.286) < 0.06 && Math.abs(b.cy - 42.117) < 0.06) {
        name = 'Lake Fierza';
        scalerank = 6;
      }
    } else if (name === 'Lake Skadar' && osmSkadar) {
      geom = osmSkadar;
      scalerank = 4;
    } else if (name === 'Lago di Como' && b.cx < 9.0) {
      name = 'Lake Maggiore';
    } else if (name === 'Bodensee') {
      name = 'Lake Constance';
    }

    // Keep all scalerank <= 6 lakes AND all named lakes
    if (scalerank > 6 && !name) continue;

    // Use tighter simplification on smaller/boundary lakes and keep significant island holes
    const isMajorWithIslands = ['Lake Victoria', 'Lake Malawi', 'Lake Tanganyika', 'Lake Huron', 'Lake Superior', 'Lake Michigan', 'Lake Erie', 'Lake Ontario', 'Lake Ohrid', 'Lake Prespa', 'Lake Skadar', 'Lake Peipus', 'Lake Titicaca', 'Lake Kivu', 'Lake Vänern', 'Vänern', 'Vättern', 'Mälaren', 'Lake Saimaa', 'Lake Ladoga', 'Lake Onega', 'Lake Baikal', 'Tonlé Sap', 'Danau Toba'].includes(name);
    const tol = isMajorWithIslands ? 0.0007 : (b.area > 2.0 ? 0.0025 : 0.0012);
    const minHole = isMajorWithIslands ? 0.0001 : (name === 'Smallwood Reservoir' ? 0.02 : 0.002);

    const cleanedGeom = cleanAndSimplifyGeometry(geom, tol, minHole);
    if (!cleanedGeom) continue;

    features.push({
      type: 'Feature',
      properties: {
        name: name || 'Lake',
        featurecla: f.properties.featurecla || 'Lake',
        scalerank,
      },
      geometry: cleanedGeom,
    });
  }

  // Process NE 10m Europe supplement lakes (Dojran, Neusiedl, Como, Lugano, Kerkini, Kastoria, Vegoritida, etc.)
  const existingNames = new Set(features.map((f) => f.properties.name));
  for (const f of neEurope.features) {
    if (!f.geometry) continue;
    const rawName = f.properties.name || f.properties.name_en;
    if (!rawName) continue;
    const rank = f.properties.scalerank ?? 12;
    if (rank > 11 && !rawName.includes('Kastor')) continue;

    let name = rawName;
    let geom = f.geometry;
    if (rawName === 'Dojran Lake') {
      name = 'Lake Dojran';
      if (osmDojran) geom = osmDojran;
    } else if (rawName === 'Neusiedlersee') {
      name = 'Lake Neusiedl';
    } else if (rawName === 'Lago di Como') {
      name = 'Lake Como';
    }

    if (existingNames.has(name)) continue;
    const cleanedGeom = cleanAndSimplifyGeometry(geom, 0.0007, 0.0001);
    if (!cleanedGeom) continue;

    existingNames.add(name);
    features.push({
      type: 'Feature',
      properties: {
        name,
        featurecla: f.properties.featurecla || 'Lake',
        scalerank: Math.min(rank, 6),
      },
      geometry: cleanedGeom,
    });
  }

  // Process Caspian Sea, Garabogaz Bay, and Lake Maracaibo from NE 10m marine polys
  for (const f of neMarine.features) {
    if (!f.geometry) continue;
    const rawName = f.properties.name;
    if (!['Caspian Sea', 'Garabogaz Bay', 'Lago de Maracaibo'].includes(rawName)) continue;
    const name = rawName === 'Lago de Maracaibo' ? 'Lake Maracaibo' : rawName;
    const cleanedGeom = cleanAndSimplifyGeometry(f.geometry, 0.0012, 0.0005);
    if (!cleanedGeom) continue;
    features.push({
      type: 'Feature',
      properties: {
        name,
        featurecla: 'Lake',
        scalerank: f.properties.scalerank ?? 1,
      },
      geometry: cleanedGeom,
    });
  }

  const outFc = {
    type: 'FeatureCollection',
    features,
  };

  const outPath = path.join(process.cwd(), 'public', 'data', 'world-lakes.geojson');
  const jsonStr = JSON.stringify(outFc);
  fs.writeFileSync(outPath, jsonStr);
  console.log(`Wrote ${features.length} lakes to public/data/world-lakes.geojson (${(jsonStr.length / 1024).toFixed(1)} KB)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
