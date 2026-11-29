import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'public', 'data', 'mex-munis');
fs.mkdirSync(OUT_DIR, { recursive: true });

const MEX_ADM2_URL =
  'https://www.geoboundaries.org/data/snapshots/1c423398df24ddf6e730b116567d2181c9782778d0459c3f3b76ca2f9f12b6bc/gbOpen/MEX/ADM2/geoBoundaries-MEX-ADM2_simplified.geojson';
const MEX_ADM1_URL =
  'https://www.geoboundaries.org/data/snapshots/1c423398df24ddf6e730b116567d2181c9782778d0459c3f3b76ca2f9f12b6bc/gbOpen/MEX/ADM1/geoBoundaries-MEX-ADM1_simplified.geojson';

const STATES = [
  { code: 'AGU', name: 'Aguascalientes', adm1Name: 'Aguascalientes', gbAdm1Name: 'Aguascalientes', expected2012: 11 },
  { code: 'BCN', name: 'Baja California', adm1Name: 'Baja California', gbAdm1Name: 'Baja California', expected2012: 5 },
  { code: 'BCS', name: 'Baja California Sur', adm1Name: 'Baja California Sur', gbAdm1Name: 'Baja California Sur', expected2012: 5 },
  { code: 'CAM', name: 'Campeche', adm1Name: 'Campeche', gbAdm1Name: 'Campeche', expected2012: 11 },
  { code: 'CHP', name: 'Chiapas', adm1Name: 'Chiapas', gbAdm1Name: 'Chiapas', expected2012: 118 },
  { code: 'CHH', name: 'Chihuahua', adm1Name: 'Chihuahua', gbAdm1Name: 'Chihuahua', expected2012: 67 },
  { code: 'CMX', name: 'Ciudad de México', adm1Name: 'Mexico City', gbAdm1Name: 'Distrito Federal', expected2012: 16 },
  { code: 'COA', name: 'Coahuila', adm1Name: 'Coahuila', gbAdm1Name: 'Coahuila de Zaragoza', expected2012: 38 },
  { code: 'COL', name: 'Colima', adm1Name: 'Colima', gbAdm1Name: 'Colima', expected2012: 10 },
  { code: 'DUR', name: 'Durango', adm1Name: 'Durango', gbAdm1Name: 'Durango', expected2012: 39 },
  { code: 'GUA', name: 'Guanajuato', adm1Name: 'Guanajuato', gbAdm1Name: 'Guanajuato', expected2012: 46 },
  { code: 'GRO', name: 'Guerrero', adm1Name: 'Guerrero', gbAdm1Name: 'Guerrero', expected2012: 81 },
  { code: 'HID', name: 'Hidalgo', adm1Name: 'Hidalgo', gbAdm1Name: 'Hidalgo', expected2012: 84 },
  { code: 'JAL', name: 'Jalisco', adm1Name: 'Jalisco', gbAdm1Name: 'Jalisco', expected2012: 125 },
  { code: 'MEX', name: 'México', adm1Name: 'State of Mexico', gbAdm1Name: 'Mexico', expected2012: 125 },
  { code: 'MIC', name: 'Michoacán', adm1Name: 'Michoacán', gbAdm1Name: 'Michoacan de Ocampo', expected2012: 113 },
  { code: 'MOR', name: 'Morelos', adm1Name: 'Morelos', gbAdm1Name: 'Morelos', expected2012: 33 },
  { code: 'NAY', name: 'Nayarit', adm1Name: 'Nayarit', gbAdm1Name: 'Nayarit', expected2012: 20 },
  { code: 'NLE', name: 'Nuevo León', adm1Name: 'Nuevo León', gbAdm1Name: 'Nuevo Leon', expected2012: 51 },
  { code: 'OAX', name: 'Oaxaca', adm1Name: 'Oaxaca', gbAdm1Name: 'Oaxaca', expected2012: 570 },
  { code: 'PUE', name: 'Puebla', adm1Name: 'Puebla', gbAdm1Name: 'Puebla', expected2012: 217 },
  { code: 'QUE', name: 'Querétaro', adm1Name: 'Querétaro', gbAdm1Name: 'Queretaro de Arteaga', expected2012: 18 },
  { code: 'ROO', name: 'Quintana Roo', adm1Name: 'Quintana Roo', gbAdm1Name: 'Quintana Roo', expected2012: 10 },
  { code: 'SLP', name: 'San Luis Potosí', adm1Name: 'San Luis Potosí', gbAdm1Name: 'San Luis Potosi', expected2012: 58 },
  { code: 'SIN', name: 'Sinaloa', adm1Name: 'Sinaloa', gbAdm1Name: 'Sinaloa', expected2012: 18 },
  { code: 'SON', name: 'Sonora', adm1Name: 'Sonora', gbAdm1Name: 'Sonora', expected2012: 72 },
  { code: 'TAB', name: 'Tabasco', adm1Name: 'Tabasco', gbAdm1Name: 'Tabasco', expected2012: 17 },
  { code: 'TAM', name: 'Tamaulipas', adm1Name: 'Tamaulipas', gbAdm1Name: 'Tamaulipas', expected2012: 43 },
  { code: 'TLA', name: 'Tlaxcala', adm1Name: 'Tlaxcala', gbAdm1Name: 'Tlaxcala', expected2012: 60 },
  { code: 'VER', name: 'Veracruz', adm1Name: 'Veracruz', gbAdm1Name: 'Veracruz de Ignacio de la Llave', expected2012: 212 },
  { code: 'YUC', name: 'Yucatán', adm1Name: 'Yucatán', gbAdm1Name: 'Yucatan', expected2012: 106 },
  { code: 'ZAC', name: 'Zacatecas', adm1Name: 'Zacatecas', gbAdm1Name: 'Zacatecas', expected2012: 58 },
];

function stripDiacritics(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function sqSegDist(p, p1, p2) {
  let x = p1[0], y = p1[1];
  let dx = p2[0] - x, dy = p2[1] - y;
  if (dx !== 0 || dy !== 0) {
    const t = ((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy);
    if (t > 1) { x = p2[0]; y = p2[1]; }
    else if (t > 0) { x += dx * t; y += dy * t; }
  }
  dx = p[0] - x;
  dy = p[1] - y;
  return dx * dx + dy * dy;
}

function simplifyDP(points, sqTol) {
  const len = points.length;
  if (len <= 4) return points;
  const markers = new Uint8Array(len);
  markers[0] = 1;
  markers[len - 1] = 1;
  const stack = [[0, len - 1]];
  while (stack.length) {
    const [first, last] = stack.pop();
    let maxSqDist = 0;
    let index = 0;
    for (let i = first + 1; i < last; i++) {
      const sqDist = sqSegDist(points[i], points[first], points[last]);
      if (sqDist > maxSqDist) {
        index = i;
        maxSqDist = sqDist;
      }
    }
    if (maxSqDist > sqTol) {
      markers[index] = 1;
      if (index - first > 1) stack.push([first, index]);
      if (last - index > 1) stack.push([index, last]);
    }
  }
  const out = [];
  for (let i = 0; i < len; i++) {
    if (markers[i]) out.push(points[i]);
  }
  return out;
}

function simplifyRing(ring, tol, decimals = 4) {
  if (!ring || ring.length < 4) return [];
  const simplified = tol > 0 ? simplifyDP(ring, tol * tol) : ring;
  const out = [];
  for (const pt of simplified) {
    const x = Number(pt[0].toFixed(decimals));
    const y = Number(pt[1].toFixed(decimals));
    if (out.length === 0 || out[out.length - 1][0] !== x || out[out.length - 1][1] !== y) {
      out.push([x, y]);
    }
  }
  if (out.length >= 3 && (out[0][0] !== out[out.length - 1][0] || out[0][1] !== out[out.length - 1][1])) {
    out.push([out[0][0], out[0][1]]);
  }
  if (out.length < 4) {
    const fb = [];
    for (const pt of ring) {
      const x = Number(pt[0].toFixed(decimals));
      const y = Number(pt[1].toFixed(decimals));
      if (fb.length === 0 || fb[fb.length - 1][0] !== x || fb[fb.length - 1][1] !== y) {
        fb.push([x, y]);
      }
    }
    if (fb.length >= 3 && (fb[0][0] !== fb[fb.length - 1][0] || fb[0][1] !== fb[fb.length - 1][1])) {
      fb.push([fb[0][0], fb[0][1]]);
    }
    return fb.length >= 4 ? fb : ring;
  }
  return out;
}

function ringAbsArea(ring) {
  if (!ring || ring.length < 4) return 0;
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    sum += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  }
  return Math.abs(sum) * 0.5;
}

function simplifyGeometry(geom, tol = 0.002, decimals = 4, minSecondaryArea = 0.00005) {
  if (!geom) return null;
  const cleanPoly = (poly) => {
    const rings = [];
    for (let i = 0; i < poly.length; i++) {
      const r = simplifyRing(poly[i], tol, decimals);
      if (r.length >= 4) {
        if (i === 0 || ringAbsArea(r) >= minSecondaryArea) rings.push(r);
      }
    }
    return rings;
  };
  if (geom.type === 'Polygon') {
    const rings = cleanPoly(geom.coordinates);
    return rings.length ? { type: 'Polygon', coordinates: rings } : geom;
  }
  if (geom.type === 'MultiPolygon') {
    const polys = [];
    for (const p of geom.coordinates) {
      const rings = cleanPoly(p);
      if (rings.length) polys.push(rings);
    }
    if (polys.length > 1) {
      polys.sort((a, b) => ringAbsArea(b[0]) - ringAbsArea(a[0]));
      const filtered = [
        polys[0],
        ...polys.slice(1).filter((p) => ringAbsArea(p[0]) >= minSecondaryArea),
      ];
      return filtered.length === 1
        ? { type: 'Polygon', coordinates: filtered[0] }
        : { type: 'MultiPolygon', coordinates: filtered };
    }
    if (polys.length === 1) return { type: 'Polygon', coordinates: polys[0] };
    return geom;
  }
  return geom;
}

function getBbox(geom) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  for (const poly of polys) {
    for (const pt of poly[0]) {
      if (pt[0] < minX) minX = pt[0];
      if (pt[1] < minY) minY = pt[1];
      if (pt[0] > maxX) maxX = pt[0];
      if (pt[1] > maxY) maxY = pt[1];
    }
  }
  return [minX, minY, maxX, maxY];
}

function getCentroid(geom) {
  let totalArea = 0, sx = 0, sy = 0;
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  for (const poly of polys) {
    const ring = poly[0];
    if (!ring || ring.length < 3) continue;
    let a = 0, cx = 0, cy = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const cross = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
      a += cross;
      cx += (ring[j][0] + ring[i][0]) * cross;
      cy += (ring[j][1] + ring[i][1]) * cross;
    }
    a *= 0.5;
    if (a !== 0) {
      const absA = Math.abs(a);
      totalArea += absA;
      sx += (cx / (6 * a)) * absA;
      sy += (cy / (6 * a)) * absA;
    }
  }
  if (totalArea > 0) return [sx / totalArea, sy / totalArea];
  const [minX, minY, maxX, maxY] = getBbox(geom);
  return [(minX + maxX) / 2, (minY + maxY) / 2];
}

function ptInRing(pt, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi + 1e-12) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function ptInPoly(pt, coords) {
  if (!ptInRing(pt, coords[0])) return false;
  for (let i = 1; i < coords.length; i++) {
    if (ptInRing(pt, coords[i])) return false;
  }
  return true;
}

function ptInGeom(pt, geom, bbox) {
  if (pt[0] < bbox[0] || pt[0] > bbox[2] || pt[1] < bbox[1] || pt[1] > bbox[3]) return false;
  if (geom.type === 'Polygon') return ptInPoly(pt, geom.coordinates);
  if (geom.type === 'MultiPolygon') return geom.coordinates.some((p) => ptInPoly(pt, p));
  return false;
}

function minDistSqToGeom(pt, geom) {
  let best = Infinity;
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  for (const poly of polys) {
    const ring = poly[0];
    for (let i = 0; i < ring.length; i++) {
      const dx = pt[0] - ring[i][0];
      const dy = pt[1] - ring[i][1];
      const d = dx * dx + dy * dy;
      if (d < best) best = d;
    }
  }
  return best;
}

function calcZoom(bbox) {
  const span = Math.max(bbox[2] - bbox[0], (bbox[3] - bbox[1]) * 1.15);
  if (span > 14) return 5;
  if (span > 8) return 6;
  if (span > 4.2) return 7;
  if (span > 2.0) return 8;
  if (span > 1.0) return 9;
  return 10;
}

async function main() {
  const cachePath = path.join(os.tmpdir(), 'geoBoundaries-MEX-ADM2_simplified.geojson');
  let rawText;
  if (fs.existsSync(cachePath) && fs.statSync(cachePath).size > 5_000_000) {
    console.log('Using cached MEX ADM2:', cachePath);
    rawText = fs.readFileSync(cachePath, 'utf8');
  } else {
    console.log('Fetching MEX ADM2 from geoBoundaries...');
    const res = await fetch(MEX_ADM2_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    rawText = await res.text();
    fs.writeFileSync(cachePath, rawText);
    console.log('Downloaded', (rawText.length / 1024 / 1024).toFixed(1), 'MB');
  }

  const adm2 = JSON.parse(rawText);
  console.log('Total MEX ADM2 features:', adm2.features.length);

  // Prefer high-precision INEGI ADM1 from geoBoundaries for border-accurate PIP,
  // falling back to local public/data/adm1/mex.geojson if unavailable.
  let statePolys;
  const adm1CachePath = path.join(os.tmpdir(), 'geoBoundaries-MEX-ADM1_simplified.geojson');
  try {
    let adm1Text;
    if (fs.existsSync(adm1CachePath) && fs.statSync(adm1CachePath).size > 500_000) {
      adm1Text = fs.readFileSync(adm1CachePath, 'utf8');
    } else {
      const r1 = await fetch(MEX_ADM1_URL);
      if (!r1.ok) throw new Error(`HTTP ${r1.status}`);
      adm1Text = await r1.text();
      fs.writeFileSync(adm1CachePath, adm1Text);
    }
    const gbAdm1 = JSON.parse(adm1Text);
    statePolys = STATES.map((s) => {
      const feat = gbAdm1.features.find((f) => f.properties.shapeName === s.gbAdm1Name);
      if (!feat) throw new Error(`State not found in geoBoundaries ADM1: ${s.gbAdm1Name}`);
      return { ...s, geom: feat.geometry, bbox: getBbox(feat.geometry) };
    });
    console.log('Using high-precision geoBoundaries INEGI ADM1 polygons for spatial assignment');
  } catch (e) {
    console.warn('Falling back to local public/data/adm1/mex.geojson:', e.message);
    const mexAdm1 = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/adm1/mex.geojson'), 'utf8'));
    statePolys = STATES.map((s) => {
      const feat = mexAdm1.features.find((f) => f.properties.name === s.adm1Name);
      if (!feat) throw new Error(`State not found in mex.geojson: ${s.adm1Name}`);
      return { ...s, geom: feat.geometry, bbox: getBbox(feat.geometry) };
    });
  }

  const statePolyByCode = new Map(statePolys.map((sp) => [sp.code, sp]));
  // Exact border overrides where simplified ADM1 state border crosses a border municipality's centroid
  const BORDER_OVERRIDES = new Map([
    ['GRO|Coicoyán de las Flores', 'OAX'],
    ['GRO|San Lucas', 'MIC'],
  ]);

  const byCode = new Map(STATES.map((s) => [s.code, []]));
  let fallbackMatches = 0;

  for (const feat of adm2.features) {
    if (!feat.geometry) continue;
    const rawName = String(feat.properties?.shapeName || feat.properties?.name || '').trim();
    if (!rawName) continue;

    const pt = getCentroid(feat.geometry);
    let matched = statePolys.find((sp) => ptInGeom(pt, sp.geom, sp.bbox));

    if (!matched) {
      // Try largest polygon's centroid or sample vertices
      const polys = feat.geometry.type === 'Polygon' ? [feat.geometry.coordinates] : feat.geometry.coordinates;
      let largestRing = polys[0]?.[0];
      let largestArea = 0;
      for (const p of polys) {
        const a = ringAbsArea(p[0]);
        if (a > largestArea) {
          largestArea = a;
          largestRing = p[0];
        }
      }
      if (largestRing && largestRing.length) {
        const step = Math.max(1, Math.floor(largestRing.length / 8));
        for (let i = 0; i < largestRing.length && !matched; i += step) {
          matched = statePolys.find((sp) => ptInGeom(largestRing[i], sp.geom, sp.bbox));
        }
      }
    }

    if (!matched) {
      fallbackMatches++;
      let bestDist = Infinity;
      for (const sp of statePolys) {
        const d = minDistSqToGeom(pt, sp.geom);
        if (d < bestDist) {
          bestDist = d;
          matched = sp;
        }
      }
      console.log(`  [fallback] ${rawName} -> ${matched.code} (${matched.name})`);
    }

    const overrideCode = BORDER_OVERRIDES.get(`${matched.code}|${rawName}`);
    if (overrideCode) {
      matched = statePolyByCode.get(overrideCode);
    }

    byCode.get(matched.code).push({ name: rawName, geometry: feat.geometry });
  }

  console.log('Fallback nearest-state matches:', fallbackMatches);

  const stateQuizzes = [];
  let grandTotal = 0;
  let totalBytes = 0;

  const sortedStates = [...STATES].sort((a, b) => a.name.localeCompare(b.name, 'es'));

  for (const st of sortedStates) {
    const rawList = byCode.get(st.code) || [];
    const dedup = new Map();
    for (const item of rawList) {
      if (!dedup.has(item.name)) {
        dedup.set(item.name, [item.geometry]);
      } else {
        dedup.get(item.name).push(item.geometry);
      }
    }

    const smallState = ['CMX', 'TLA', 'MOR', 'AGU', 'COL', 'QUE', 'HID', 'MEX', 'PUE', 'OAX'].includes(st.code);
    const tol = smallState ? 0.0012 : 0.0022;

    const features = [];
    const aliases = {};
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

    for (const [name, geoms] of dedup.entries()) {
      let combined = geoms[0];
      if (geoms.length > 1) {
        const allPolys = [];
        for (const g of geoms) {
          if (g.type === 'Polygon') allPolys.push(g.coordinates);
          else if (g.type === 'MultiPolygon') allPolys.push(...g.coordinates);
        }
        combined = { type: 'MultiPolygon', coordinates: allPolys };
      }
      const simp = simplifyGeometry(combined, tol, 4, 0.00005);
      const bb = getBbox(simp);
      if (bb[0] < minX) minX = bb[0];
      if (bb[1] < minY) minY = bb[1];
      if (bb[2] > maxX) maxX = bb[2];
      if (bb[3] > maxY) maxY = bb[3];

      features.push({
        type: 'Feature',
        properties: {
          name,
          widerRegion: st.name,
          state: st.name,
          code: st.code,
        },
        geometry: simp,
      });

      const ascii = stripDiacritics(name);
      if (ascii !== name) {
        aliases[name] = [ascii];
      }
    }

    features.sort((a, b) => a.properties.name.localeCompare(b.properties.name, 'es'));

    const codeLower = st.code.toLowerCase();
    const outFile = path.join(OUT_DIR, `mex-${codeLower}.geojson`);
    const fc = { type: 'FeatureCollection', features };
    const jsonStr = JSON.stringify(fc);
    fs.writeFileSync(outFile, jsonStr);
    totalBytes += jsonStr.length;

    const centerLat = Number(((minY + maxY) / 2).toFixed(4));
    const centerLng = Number(((minX + maxX) / 2).toFixed(4));
    const zoom = calcZoom([minX, minY, maxX, maxY]);

    const quizConfig = {
      id: `mex-munis-${codeLower}`,
      title: `Mexico (${st.name}): Municipalities (${features.length})`,
      category: 'niche-subdivisions',
      format: 'map-polygon',
      countryOrRegion: 'Mexico',
      geoJsonUrl: `/data/mex-munis/mex-${codeLower}.geojson`,
      iconFlagUrl: '/data/flags/world/mx.svg',
      nameProperty: 'name',
      ...(Object.keys(aliases).length > 0 ? { aliases } : {}),
      defaultCenter: [centerLat, centerLng],
      defaultZoom: zoom,
      totalItems: features.length,
      tags: ['MEX', `MX-${st.code}`, '2nd-level-divisions', 'mex-municipalities'],
    };

    stateQuizzes.push(quizConfig);
    grandTotal += features.length;
    const diff = features.length - st.expected2012;
    const diffTag = diff === 0 ? 'OK' : `DIFF ${diff > 0 ? '+' : ''}${diff} (expected ${st.expected2012})`;
    console.log(
      `  ${st.code} (${st.name}): ${features.length} munis [${diffTag}], ${(jsonStr.length / 1024).toFixed(1)} KB`
    );
  }

  const megaQuiz = {
    id: 'mega-mex-municipalities',
    title: `Mexico Municipalities (All States) (${grandTotal})`,
    category: 'mega',
    format: 'map-polygon',
    countryOrRegion: 'Mexico',
    backgroundGeoJsonUrl: '/data/adm1/mex.geojson',
    iconFlagUrl: '/data/flags/world/mx.svg',
    defaultCenter: [23.6345, -102.5528],
    defaultZoom: 5,
    totalItems: grandTotal,
    tags: ['MEX', 'mega-quiz', '2nd-level-divisions', 'mex-municipalities'],
    isMegaQuiz: true,
    constituentQuizIds: stateQuizzes.map((q) => q.id),
    megaSynthesisSlots: stateQuizzes.map((q) => {
      const stateName = q.title.replace(/^Mexico\s*\((.+?)\):.*$/, '$1').trim();
      return {
        slotKey: stateName,
        slotLabel: stateName,
        defaultQuizId: q.id,
        candidateQuizIds: [q.id],
      };
    }),
  };

  const outJsonPath = path.join(ROOT, 'src', 'data', 'mexMuniQuizzes.json');
  fs.writeFileSync(outJsonPath, JSON.stringify([...stateQuizzes, megaQuiz], null, 2));
  console.log(`\nDone! 32 state quizzes + 1 mega quiz = ${grandTotal} municipalities.`);
  console.log(`Total GeoJSON size across 32 states: ${(totalBytes / 1024 / 1024).toFixed(2)} MB`);
  console.log(`Wrote ${outJsonPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
