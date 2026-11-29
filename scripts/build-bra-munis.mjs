import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'public', 'data', 'bra-munis');
fs.mkdirSync(OUT_DIR, { recursive: true });

const BRA_ADM2_URL =
  'https://www.geoboundaries.org/data/snapshots/1c423398df24ddf6e730b116567d2181c9782778d0459c3f3b76ca2f9f12b6bc/gbOpen/BRA/ADM2/geoBoundaries-BRA-ADM2_simplified.geojson';

const STATES = [
  { uf: 'AC', name: 'Acre', adm1Name: 'Acre' },
  { uf: 'AL', name: 'Alagoas', adm1Name: 'Alagoas' },
  { uf: 'AP', name: 'Amapá', adm1Name: 'Amapá' },
  { uf: 'AM', name: 'Amazonas', adm1Name: 'Amazonas' },
  { uf: 'BA', name: 'Bahia', adm1Name: 'Bahia' },
  { uf: 'CE', name: 'Ceará', adm1Name: 'Ceará' },
  { uf: 'DF', name: 'Distrito Federal', adm1Name: 'Federal' },
  { uf: 'ES', name: 'Espírito Santo', adm1Name: 'Espírito Santo' },
  { uf: 'GO', name: 'Goiás', adm1Name: 'Goiás' },
  { uf: 'MA', name: 'Maranhão', adm1Name: 'Maranhão' },
  { uf: 'MT', name: 'Mato Grosso', adm1Name: 'Mato Grosso' },
  { uf: 'MS', name: 'Mato Grosso do Sul', adm1Name: 'Mato Grosso do Sul' },
  { uf: 'MG', name: 'Minas Gerais', adm1Name: 'Minas Gerais' },
  { uf: 'PA', name: 'Pará', adm1Name: 'Pará' },
  { uf: 'PB', name: 'Paraíba', adm1Name: 'Paraíba' },
  { uf: 'PR', name: 'Paraná', adm1Name: 'Paraná' },
  { uf: 'PE', name: 'Pernambuco', adm1Name: 'Pernambuco' },
  { uf: 'PI', name: 'Piauí', adm1Name: 'Piauí' },
  { uf: 'RJ', name: 'Rio de Janeiro', adm1Name: 'Rio de Janeiro' },
  { uf: 'RN', name: 'Rio Grande do Norte', adm1Name: 'Rio Grande do Norte' },
  { uf: 'RS', name: 'Rio Grande do Sul', adm1Name: 'Rio Grande do Sul' },
  { uf: 'RO', name: 'Rondônia', adm1Name: 'Rondônia' },
  { uf: 'RR', name: 'Roraima', adm1Name: 'Roraima' },
  { uf: 'SC', name: 'Santa Catarina', adm1Name: 'Santa Catarina' },
  { uf: 'SP', name: 'São Paulo', adm1Name: 'São Paulo' },
  { uf: 'SE', name: 'Sergipe', adm1Name: 'Sergipe' },
  { uf: 'TO', name: 'Tocantins', adm1Name: 'Tocantins' },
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
    // Fallback without DP so small municipalities don't vanish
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

function simplifyGeometry(geom, tol = 0.0025, decimals = 4, minSecondaryArea = 0.00005) {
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
  if (span > 16) return 5;
  if (span > 9) return 6;
  if (span > 4.5) return 7;
  if (span > 2.2) return 8;
  return 9;
}

async function main() {
  const cachePath = path.join(os.tmpdir(), 'geoBoundaries-BRA-ADM2_simplified.geojson');
  let rawText;
  if (fs.existsSync(cachePath) && fs.statSync(cachePath).size > 10_000_000) {
    console.log('Using cached BRA ADM2:', cachePath);
    rawText = fs.readFileSync(cachePath, 'utf8');
  } else {
    console.log('Fetching BRA ADM2 from geoBoundaries...');
    const res = await fetch(BRA_ADM2_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    rawText = await res.text();
    fs.writeFileSync(cachePath, rawText);
    console.log('Downloaded', (rawText.length / 1024 / 1024).toFixed(1), 'MB');
  }

  const adm2 = JSON.parse(rawText);
  console.log('Total BRA ADM2 features:', adm2.features.length);
  console.log('Sample props:', adm2.features[0]?.properties);

  const braAdm1 = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/adm1/bra.geojson'), 'utf8'));
  const statePolys = STATES.map((s) => {
    const feat = braAdm1.features.find((f) => f.properties.name === s.adm1Name);
    if (!feat) throw new Error(`State not found in bra.geojson: ${s.adm1Name}`);
    return {
      ...s,
      geom: feat.geometry,
      bbox: getBbox(feat.geometry),
    };
  });
  const statePolyByUf = new Map(statePolys.map((sp) => [sp.uf, sp]));

  // Fetch official IBGE municipality -> UF mapping for 100% accurate border assignment
  const ibgeByNorm = new Map();
  try {
    const ibgeRes = await fetch('https://servicodados.ibge.gov.br/api/v1/localidades/municipios');
    if (ibgeRes.ok) {
      const ibgeList = await ibgeRes.json();
      for (const m of ibgeList) {
        const uf = m.microrregiao?.mesorregiao?.UF?.sigla || m['regiao-imediata']?.['regiao-intermediaria']?.UF?.sigla;
        if (!uf || !m.nome) continue;
        const key = stripDiacritics(m.nome).toLowerCase().replace(/[^a-z0-9]/g, '');
        if (!ibgeByNorm.has(key)) ibgeByNorm.set(key, new Set());
        ibgeByNorm.get(key).add(uf);
      }
      console.log('Loaded IBGE lookup:', ibgeByNorm.size, 'unique normalized names');
    }
  } catch (e) {
    console.warn('IBGE fetch failed, using geometry only:', e.message);
  }

  const byUf = new Map(STATES.map((s) => [s.uf, []]));
  let fallbackMatches = 0;

  for (const feat of adm2.features) {
    if (!feat.geometry) continue;
    const rawName = String(feat.properties?.shapeName || feat.properties?.name || '').trim();
    if (!rawName) continue;

    // Skip water bodies like Lagoa dos Patos / Lagoa Mirim if present in geoBoundaries
    if (/^Lagoa (dos Patos|Mirim)$/i.test(rawName)) {
      console.log('Skipping water body:', rawName);
      continue;
    }

    const normKey = stripDiacritics(rawName).toLowerCase().replace(/[^a-z0-9]/g, '');
    const candidateUfs = ibgeByNorm.get(normKey);
    let matched = null;

    if (candidateUfs && candidateUfs.size === 1) {
      const onlyUf = [...candidateUfs][0];
      matched = statePolyByUf.get(onlyUf) || null;
    }

    if (!matched) {
      const pool = candidateUfs && candidateUfs.size > 1
        ? [...candidateUfs].map((u) => statePolyByUf.get(u)).filter(Boolean)
        : statePolys;
      const pt = getCentroid(feat.geometry);
      matched = pool.find((sp) => ptInGeom(pt, sp.geom, sp.bbox));
      if (!matched) {
        const polys = feat.geometry.type === 'Polygon' ? [feat.geometry.coordinates] : feat.geometry.coordinates;
        const samplePt = polys[0]?.[0]?.[0];
        if (samplePt) {
          matched = pool.find((sp) => ptInGeom(samplePt, sp.geom, sp.bbox));
        }
      }
      if (!matched) {
        fallbackMatches++;
        let bestDist = Infinity;
        for (const sp of pool) {
          const d = minDistSqToGeom(pt, sp.geom);
          if (d < bestDist) {
            bestDist = d;
            matched = sp;
          }
        }
      }
    }
    byUf.get(matched.uf).push({ name: rawName, geometry: feat.geometry });
  }

  console.log('Fallback nearest-state matches:', fallbackMatches);

  const stateQuizzes = [];
  let grandTotal = 0;
  let totalBytes = 0;

  const sortedStates = [...STATES].sort((a, b) => a.name.localeCompare(b.name, 'en'));

  for (const st of sortedStates) {
    const rawList = byUf.get(st.uf) || [];
    // Deduplicate by name if any duplicate polygons exist
    const dedup = new Map();
    for (const item of rawList) {
      if (!dedup.has(item.name)) {
        dedup.set(item.name, [item.geometry]);
      } else {
        dedup.get(item.name).push(item.geometry);
      }
    }

    const smallState = ['DF', 'SE', 'AL', 'RJ', 'ES', 'PB', 'RN', 'PE'].includes(st.uf);
    const tol = smallState ? 0.0015 : 0.003;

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
          state: st.name,
          uf: st.uf,
        },
        geometry: simp,
      });

      const ascii = stripDiacritics(name);
      if (ascii !== name) {
        aliases[name] = [ascii];
      }
    }

    features.sort((a, b) => a.properties.name.localeCompare(b.properties.name, 'pt'));

    const ufLower = st.uf.toLowerCase();
    const outFile = path.join(OUT_DIR, `bra-${ufLower}.geojson`);
    const fc = { type: 'FeatureCollection', features };
    const jsonStr = JSON.stringify(fc);
    fs.writeFileSync(outFile, jsonStr);
    totalBytes += jsonStr.length;

    const centerLat = Number(((minY + maxY) / 2).toFixed(4));
    const centerLng = Number(((minX + maxX) / 2).toFixed(4));
    const zoom = calcZoom([minX, minY, maxX, maxY]);

    const quizConfig = {
      id: `bra-munis-${ufLower}`,
      title: `Brazil (${st.name}): Municipalities (${features.length})`,
      category: 'niche-subdivisions',
      format: 'map-polygon',
      countryOrRegion: 'Brazil',
      geoJsonUrl: `/data/bra-munis/bra-${ufLower}.geojson`,
      nameProperty: 'name',
      ...(Object.keys(aliases).length > 0 ? { aliases } : {}),
      defaultCenter: [centerLat, centerLng],
      defaultZoom: zoom,
      totalItems: features.length,
      tags: ['BRA', `BR-${st.uf}`, '2nd-level-divisions', 'bra-municipalities'],
    };

    stateQuizzes.push(quizConfig);
    grandTotal += features.length;
    console.log(
      `  ${st.uf} (${st.name}): ${features.length} munis, ${(jsonStr.length / 1024).toFixed(1)} KB`
    );
  }

  const megaQuiz = {
    id: 'mega-bra-municipalities',
    title: `Brazil Municipalities (All States) (${grandTotal})`,
    category: 'mega',
    format: 'map-polygon',
    countryOrRegion: 'Brazil',
    backgroundGeoJsonUrl: '/data/adm1/bra.geojson',
    defaultCenter: [-14.235, -51.9253],
    defaultZoom: 4,
    totalItems: grandTotal,
    tags: ['BRA', 'mega-quiz', '2nd-level-divisions', 'bra-municipalities'],
    isMegaQuiz: true,
    constituentQuizIds: stateQuizzes.map((q) => q.id),
    megaSynthesisSlots: stateQuizzes.map((q) => {
      const stateName = q.title.replace(/^Brazil\s*\((.+?)\):.*$/, '$1').trim();
      return {
        slotKey: stateName,
        slotLabel: stateName,
        defaultQuizId: q.id,
        candidateQuizIds: [q.id],
      };
    }),
  };

  const outJsonPath = path.join(ROOT, 'src', 'data', 'braMuniQuizzes.json');
  fs.writeFileSync(outJsonPath, JSON.stringify([...stateQuizzes, megaQuiz], null, 2));
  console.log(`\nDone! 27 state quizzes + 1 mega quiz = ${grandTotal} municipalities.`);
  console.log(`Total GeoJSON size across 27 states: ${(totalBytes / 1024 / 1024).toFixed(2)} MB`);
  console.log(`Wrote ${outJsonPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
