import fs from 'node:fs';
import path from 'node:path';
import polygonClipping from 'polygon-clipping';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'public', 'data', 'area-codes');
fs.mkdirSync(OUT_DIR, { recursive: true });

function roundRing(ring, decimals = 4) {
  const out = [];
  for (const pt of ring) {
    if (!pt || pt.length < 2) continue;
    const x = Number(pt[0].toFixed(decimals));
    const y = Number(pt[1].toFixed(decimals));
    if (out.length === 0 || out[out.length - 1][0] !== x || out[out.length - 1][1] !== y) {
      out.push([x, y]);
    }
  }
  if (out.length >= 3 && (out[0][0] !== out[out.length - 1][0] || out[0][1] !== out[out.length - 1][1])) {
    out.push([out[0][0], out[0][1]]);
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

function cleanGeometry(geom, decimals = 4, minSecondaryPolyArea = 0) {
  if (!geom) return null;
  const cleanPoly = (coords) => {
    const rings = [];
    for (let i = 0; i < coords.length; i++) {
      const rr = roundRing(coords[i], decimals);
      if (rr.length >= 4) {
        // Drop tiny interior hole artifacts from polygon union (< 0.00002 sq deg)
        if (i > 0 && ringAbsArea(rr) < 0.00002) continue;
        rings.push(rr);
      }
    }
    return rings;
  };
  if (geom.type === 'Polygon') {
    const rings = cleanPoly(geom.coordinates);
    if (rings.length > 0) return { type: 'Polygon', coordinates: rings };
    return geom;
  }
  if (geom.type === 'MultiPolygon') {
    const polys = [];
    for (const poly of geom.coordinates) {
      const rings = cleanPoly(poly);
      if (rings.length > 0) polys.push(rings);
    }
    if (polys.length > 1 && minSecondaryPolyArea > 0) {
      polys.sort((a, b) => ringAbsArea(b[0]) - ringAbsArea(a[0]));
      const filtered = [
        polys[0],
        ...polys.slice(1).filter((p) => ringAbsArea(p[0]) >= minSecondaryPolyArea),
      ];
      if (filtered.length === 1) return { type: 'Polygon', coordinates: filtered[0] };
      return { type: 'MultiPolygon', coordinates: filtered };
    }
    if (polys.length === 1) return { type: 'Polygon', coordinates: polys[0] };
    if (polys.length > 1) return { type: 'MultiPolygon', coordinates: polys };
    return geom;
  }
  return geom;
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
    if (Math.abs(a) > 1e-11) {
      const absA = Math.abs(a);
      totalArea += absA;
      sx += (cx / (6 * a)) * absA;
      sy += (cy / (6 * a)) * absA;
    }
  }
  if (totalArea > 0) return [sx / totalArea, sy / totalArea];
  return polys[0][0][0];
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

function ptInGeom(pt, geom) {
  if (!geom) return false;
  if (geom.type === 'Polygon') return ptInPoly(pt, geom.coordinates);
  if (geom.type === 'MultiPolygon') return geom.coordinates.some((p) => ptInPoly(pt, p));
  return false;
}

function dissolveMultiPolygons(multiPolyList) {
  if (multiPolyList.length === 0) return null;
  if (multiPolyList.length === 1) {
    const mp = multiPolyList[0];
    return mp.length === 1
      ? { type: 'Polygon', coordinates: mp[0] }
      : { type: 'MultiPolygon', coordinates: mp };
  }
  let current = multiPolyList;
  while (current.length > 1) {
    const next = [];
    for (let i = 0; i < current.length; i += 20) {
      const chunk = current.slice(i, i + 20);
      if (chunk.length === 1) {
        next.push(chunk[0]);
      } else {
        try {
          next.push(polygonClipping.union(...chunk));
        } catch {
          // Fallback: concatenate polygons if topological glitch
          next.push(chunk.flat(1));
        }
      }
    }
    current = next;
  }
  const res = current[0];
  if (!res || res.length === 0) return null;
  return res.length === 1
    ? { type: 'Polygon', coordinates: res[0] }
    : { type: 'MultiPolygon', coordinates: res };
}

// ============================================================================
// 4. USA AREA CODES (usa-area-codes.geojson)
// ============================================================================
const US_STATE_NAMES = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California',
  CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia',
  FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois',
  IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana',
  ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota',
  MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada',
  NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York',
  NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon',
  PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota',
  TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia',
  WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
};

// Modern NANPA co-extensive overlays mapped to their primary geographic NPA
const MODERN_US_OVERLAYS = {
  '201': ['551'],
  '202': ['771'],
  '203': ['475'],
  '205': ['659'],
  '206': ['564'],
  '208': ['986'],
  '209': ['350'],
  '210': ['726'],
  '212': ['646', '332', '917'],
  '213': ['738'],
  '214': ['972', '469', '945'],
  '215': ['267', '445'],
  '216': ['436'],
  '217': ['447'],
  '225': ['457'],
  '228': [],
  '234': [],
  '239': ['305'], // wait: 239 is SW FL, no overlay
  '248': ['947'],
  '254': ['325'],
  '256': ['938'],
  '269': [],
  '270': ['364'],
  '281': [],
  '301': ['240'],
  '303': ['720', '983'],
  '304': ['681'],
  '305': ['786', '645'],
  '310': ['424'],
  '312': ['872'],
  '313': ['679'],
  '314': ['557'],
  '315': ['680'],
  '317': ['463'],
  '318': ['457'],
  '321': ['689'],
  '330': ['234'],
  '336': ['743'],
  '352': ['689'],
  '404': ['678', '470', '943'],
  '405': ['572'],
  '407': ['689'],
  '408': ['669'],
  '410': ['443', '667'],
  '412': ['878'],
  '415': ['628'],
  '417': ['975'],
  '419': ['567'],
  '425': ['564'],
  '432': [],
  '434': ['826'],
  '440': ['436'],
  '480': [],
  '501': [],
  '502': [],
  '503': ['971'],
  '505': [],
  '507': ['924'],
  '508': ['774'],
  '510': ['341'],
  '512': ['737'],
  '513': ['283'],
  '516': ['363'],
  '518': ['838'],
  '540': ['826'],
  '541': ['458'],
  '559': ['357'],
  '561': ['728'],
  '570': ['272'],
  '573': ['235'],
  '580': [],
  '601': ['769'],
  '602': [],
  '608': ['353'],
  '609': ['640'],
  '610': ['484', '835'],
  '614': ['380'],
  '615': ['629'],
  '617': ['857'],
  '618': ['730'],
  '619': ['858'],
  '626': ['354'],
  '630': ['331'],
  '631': ['934'],
  '650': [],
  '661': [],
  '702': ['725'],
  '703': ['571'],
  '704': ['980'],
  '706': ['762'],
  '707': ['369'],
  '708': ['464'],
  '713': ['281', '832', '346', '621'],
  '714': ['657'],
  '716': ['624'],
  '717': ['223'],
  '718': ['347', '929'],
  '719': [],
  '724': ['878'],
  '727': [],
  '732': ['848'],
  '740': ['220'],
  '757': ['948'],
  '760': ['442'],
  '770': ['678', '470', '943'],
  '773': ['872'],
  '781': ['339'],
  '801': ['385'],
  '803': ['839'],
  '804': ['686'],
  '805': ['820'],
  '812': ['930'],
  '813': ['656'],
  '814': ['582'],
  '815': ['779'],
  '816': ['975'],
  '817': ['682'],
  '818': ['747'],
  '830': ['210'],
  '843': ['854'],
  '845': ['329'],
  '847': ['224'],
  '850': ['448'],
  '856': [],
  '860': ['959'],
  '863': [],
  '864': ['821'],
  '903': ['430'],
  '904': ['324'],
  '909': ['840'],
  '910': ['472'],
  '913': [],
  '914': [],
  '915': [],
  '916': ['279'],
  '918': ['539'],
  '919': ['984'],
  '920': ['274'],
  '925': [],
  '937': ['326'],
  '940': [],
  '949': [],
  '954': ['754'],
  '973': ['862'],
  '978': ['351'],
  '979': [],
  '985': [],
};

// Fix accidental duplicates in MODERN_US_OVERLAYS so each overlay code maps to a single primary polygon
const PRIMARY_OVERLAYS_CLEAN = {
  '201': ['551'],
  '202': ['771'],
  '203': ['475'],
  '205': ['659'],
  '206': ['564'],
  '208': ['986'],
  '209': ['350'],
  '210': ['726'],
  '212': ['646', '332', '917'],
  '213': ['738'],
  '214': ['972', '469', '945'],
  '215': ['267', '445'],
  '216': ['436'],
  '217': ['447'],
  '248': ['947'],
  '256': ['938'],
  '270': ['364'],
  '301': ['240'],
  '303': ['720', '983'],
  '304': ['681'],
  '305': ['786', '645'],
  '310': ['424'],
  '312': ['872'],
  '313': ['679'],
  '314': ['557'],
  '315': ['680'],
  '317': ['463'],
  '318': ['457'],
  '330': ['234'],
  '336': ['743'],
  '404': ['678', '470', '943'],
  '405': ['572'],
  '407': ['689'],
  '408': ['669'],
  '410': ['443', '667'],
  '412': ['878'],
  '415': ['628'],
  '419': ['567'],
  '503': ['971'],
  '507': ['924'],
  '508': ['774'],
  '510': ['341'],
  '512': ['737'],
  '513': ['283'],
  '516': ['363'],
  '518': ['838'],
  '540': ['826'],
  '541': ['458'],
  '559': ['357'],
  '561': ['728'],
  '570': ['272'],
  '573': ['235'],
  '601': ['769'],
  '608': ['353'],
  '609': ['640'],
  '610': ['484', '835'],
  '614': ['380'],
  '615': ['629'],
  '617': ['857'],
  '618': ['730'],
  '619': ['858'],
  '626': ['354'],
  '630': ['331'],
  '631': ['934'],
  '702': ['725'],
  '703': ['571'],
  '704': ['980'],
  '706': ['762'],
  '707': ['369'],
  '708': ['464'],
  '713': ['281', '832', '346', '621'],
  '714': ['657'],
  '716': ['624'],
  '717': ['223'],
  '718': ['347', '929'],
  '732': ['848'],
  '740': ['220'],
  '757': ['948'],
  '760': ['442'],
  '781': ['339'],
  '801': ['385'],
  '803': ['839'],
  '804': ['686'],
  '805': ['820'],
  '812': ['930'],
  '813': ['656'],
  '814': ['582'],
  '815': ['779'],
  '816': ['975'],
  '817': ['682'],
  '818': ['747'],
  '843': ['854'],
  '845': ['329'],
  '847': ['224'],
  '850': ['448'],
  '860': ['959'],
  '864': ['821'],
  '903': ['430'],
  '904': ['324'],
  '909': ['840'],
  '910': ['472'],
  '916': ['279'],
  '918': ['539'],
  '919': ['984'],
  '920': ['274'],
  '937': ['326'],
  '954': ['754'],
  '973': ['862'],
  '978': ['351'],
};

// NPAs in r0wl/nanp-boundaries that are co-extensive overlays or duplicate polygons
// (already merged into their primary NPA polygon above)
const DROP_OVERLAY_NPAS = new Set([
  '917', // merged into 212
  '947', // merged into 248
  '769', // merged into 601
  '364', // merged into 270
  '430', // merged into 903
  '972', // merged into 214
  '281', // merged into 713
]);

async function buildUsaAreaCodes() {
  console.log('Building USA Area Codes (usa-area-codes.geojson)...');
  const nanp = await fetch(
    'https://raw.githubusercontent.com/r0wl/nanp-boundaries/master/area-codes-simplified.geojson'
  ).then((r) => r.json());

  const rawUs = nanp.features.filter((f) => {
    const p = f.properties;
    if (p.COUNTRY !== 'UNITED STATES') return false;
    if (!US_STATE_NAMES[p.STATE]) return false;
    // Note: in r0wl/nanp-boundaries, 310 (West LA) has TYPE='O' even though 310 is a primary split from 213 and 424 is its overlay!
    if (p.TYPE === 'O' && p.NPA !== '310') return false;
    if (DROP_OVERLAY_NPAS.has(String(p.NPA))) return false;
    return true;
  });

  const aliases = {};
  const features = [];

  const seenNpas = new Set();
  for (const f of rawUs) {
    const primaryCode = String(f.properties.NPA).trim();
    if (seenNpas.has(primaryCode)) continue;
    seenNpas.add(primaryCode);
    const stateCode = String(f.properties.STATE).trim();
    const stateName = US_STATE_NAMES[stateCode] || stateCode;
    const overlays = PRIMARY_OVERLAYS_CLEAN[primaryCode] || [];
    const allCodes = [primaryCode, ...overlays];
    const canonicalName = allCodes.length > 1 ? allCodes.join(' / ') : primaryCode;

    const itemAliases = new Set();
    for (const c of allCodes) {
      itemAliases.add(c);
      itemAliases.add(`Area Code ${c}`);
    }
    if (allCodes.length > 1) {
      itemAliases.add(allCodes.join('/'));
      itemAliases.add(allCodes.join(', '));
      itemAliases.add(allCodes.join(' '));
    }
    itemAliases.delete(canonicalName);
    if (itemAliases.size > 0) {
      aliases[canonicalName] = Array.from(itemAliases);
    }

    // Dissolve any internal sub-polygons within the same feature so there are never self-overlapping tint borders
    const rawMp = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    let unifiedGeom = f.geometry;
    if (rawMp.length > 1) {
      try {
        const u = polygonClipping.union(...rawMp.map((p) => [p]));
        unifiedGeom = u.length === 1 ? { type: 'Polygon', coordinates: u[0] } : { type: 'MultiPolygon', coordinates: u };
      } catch {
        unifiedGeom = f.geometry;
      }
    }

    features.push({
      type: 'Feature',
      properties: {
        name: canonicalName,
        code1: primaryCode[0],
        code2: primaryCode.slice(0, 2),
        code3: primaryCode,
        widerRegion: stateName,
      },
      geometry: cleanGeometry(unifiedGeom, 4, 0.00005),
    });
  }

  // Remove any parent/child or boundary polygon overlaps between distinct USA area codes
  const getMp = (geom) => (geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates);
  const getGeomArea = (geom) => {
    let a = 0;
    for (const poly of getMp(geom)) {
      a += ringAbsArea(poly[0]);
      for (let k = 1; k < poly.length; k++) a -= ringAbsArea(poly[k]);
    }
    return Math.max(0, a);
  };
  const getBbox = (geom) => {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const poly of getMp(geom)) {
      for (const pt of poly[0]) {
        if (pt[0] < minX) minX = pt[0];
        if (pt[0] > maxX) maxX = pt[0];
        if (pt[1] < minY) minY = pt[1];
        if (pt[1] > maxY) maxY = pt[1];
      }
    }
    return [minX, minY, maxX, maxY];
  };

  // Sort features from smallest area to largest area so split-off child area codes are subtracted from larger parent polygons
  const indexed = features.map((f, idx) => ({
    idx,
    area: getGeomArea(f.geometry),
    bbox: getBbox(f.geometry),
  }));
  indexed.sort((a, b) => a.area - b.area);

  let subtractedPairs = 0;
  for (let i = 0; i < indexed.length; i++) {
    for (let j = i + 1; j < indexed.length; j++) {
      const smallIdx = indexed[i].idx;
      const largeIdx = indexed[j].idx;
      const b1 = getBbox(features[smallIdx].geometry);
      const b2 = getBbox(features[largeIdx].geometry);
      if (b1[2] <= b2[0] || b2[2] <= b1[0] || b1[3] <= b2[1] || b2[3] <= b1[1]) continue;

      const mpSmall = getMp(features[smallIdx].geometry);
      const mpLarge = getMp(features[largeIdx].geometry);
      try {
        const inter = polygonClipping.intersection(mpSmall, mpLarge);
        if (inter && inter.length > 0) {
          let interArea = 0;
          for (const poly of inter) interArea += ringAbsArea(poly[0]);
          if (interArea > 0.00001) {
            const diff = polygonClipping.difference(mpLarge, mpSmall);
            if (diff && diff.length > 0) {
              const rawDiffGeom = diff.length === 1
                ? { type: 'Polygon', coordinates: diff[0] }
                : { type: 'MultiPolygon', coordinates: diff };
              features[largeIdx].geometry = cleanGeometry(rawDiffGeom, 4, 0.0001);
              subtractedPairs++;
            }
          }
        }
      } catch {
        // ignore topological edge case
      }
    }
  }
  console.log(`Resolved ${subtractedPairs} overlapping USA area code polygon pairs.`);

  features.sort((a, b) => a.properties.code3.localeCompare(b.properties.code3));

  const outPath = path.join(OUT_DIR, 'usa-area-codes.geojson');
  const jsonStr = JSON.stringify({ type: 'FeatureCollection', features });
  fs.writeFileSync(outPath, jsonStr, 'utf8');
  console.log(
    `Saved ${outPath}: ${features.length} features (${(Buffer.byteLength(jsonStr) / 1024 / 1024).toFixed(2)} MB)`
  );

  return {
    id: 'usa-area-codes',
    title: `United States: Telephone Area Codes (${features.length})`,
    category: 'niche-subdivisions',
    format: 'map-polygon',
    countryOrRegion: 'United States',
    geoJsonUrl: '/data/area-codes/usa-area-codes.geojson',
    backgroundGeoJsonUrl: '/data/us-states.geojson',
    nameProperty: 'name',
    aliases,
    defaultCenter: [39.5, -98.35],
    defaultZoom: 4,
    totalItems: features.length,
    maxDigitLevel: 3,
    tags: ['USA', 'area-codes', 'usa-area-codes'],
  };
}

// ============================================================================
// 5. BRAZILIAN AREA CODES (bra-area-codes.geojson)
// ============================================================================
const BRA_DDD_STATE_MAP = {
  '11': 'São Paulo', '12': 'São Paulo', '13': 'São Paulo', '14': 'São Paulo', '15': 'São Paulo',
  '16': 'São Paulo', '17': 'São Paulo', '18': 'São Paulo', '19': 'São Paulo',
  '21': 'Rio de Janeiro', '22': 'Rio de Janeiro', '24': 'Rio de Janeiro',
  '27': 'Espírito Santo', '28': 'Espírito Santo',
  '31': 'Minas Gerais', '32': 'Minas Gerais', '33': 'Minas Gerais', '34': 'Minas Gerais',
  '35': 'Minas Gerais', '37': 'Minas Gerais', '38': 'Minas Gerais',
  '41': 'Paraná', '42': 'Paraná', '43': 'Paraná', '44': 'Paraná', '45': 'Paraná', '46': 'Paraná',
  '47': 'Santa Catarina', '48': 'Santa Catarina', '49': 'Santa Catarina',
  '51': 'Rio Grande do Sul', '53': 'Rio Grande do Sul', '54': 'Rio Grande do Sul', '55': 'Rio Grande do Sul',
  '61': 'Distrito Federal / Goiás', '62': 'Goiás', '63': 'Tocantins', '64': 'Goiás',
  '65': 'Mato Grosso', '66': 'Mato Grosso', '67': 'Mato Grosso do Sul', '68': 'Acre', '69': 'Rondônia',
  '71': 'Bahia', '73': 'Bahia', '74': 'Bahia', '75': 'Bahia', '77': 'Bahia', '79': 'Sergipe',
  '81': 'Pernambuco', '82': 'Alagoas', '83': 'Paraíba', '84': 'Rio Grande do Norte',
  '85': 'Ceará', '86': 'Piauí', '87': 'Pernambuco', '88': 'Ceará', '89': 'Piauí',
  '91': 'Pará', '92': 'Amazonas', '93': 'Pará', '94': 'Pará',
  '95': 'Roraima', '96': 'Amapá', '97': 'Amazonas', '98': 'Maranhão', '99': 'Maranhão',
};

async function buildBrazilAreaCodes() {
  console.log('Building Brazilian Area Codes (bra-area-codes.geojson)...');
  const [muns, geo] = await Promise.all([
    fetch('https://raw.githubusercontent.com/kelvins/municipios-brasileiros/main/json/municipios.json').then((r) =>
      r.json()
    ),
    fetch('https://raw.githubusercontent.com/tbrugz/geodata-br/master/geojson/geojs-100-mun.json').then((r) =>
      r.json()
    ),
  ]);

  const dddByIbge = new Map();
  for (const m of muns) {
    dddByIbge.set(String(m.codigo_ibge), String(m.ddd));
  }

  const polysByDdd = new Map();
  for (const f of geo.features) {
    const id = String(f.properties.id || '');
    const ddd = dddByIbge.get(id);
    if (!ddd) continue;
    if (!polysByDdd.has(ddd)) polysByDdd.set(ddd, []);
    const g = f.geometry;
    if (g.type === 'Polygon') polysByDdd.get(ddd).push([g.coordinates]);
    else if (g.type === 'MultiPolygon') polysByDdd.get(ddd).push(g.coordinates);
  }

  const aliases = {};
  const features = [];

  for (const [ddd, multiPolyList] of polysByDdd.entries()) {
    const rawGeom = dissolveMultiPolygons(multiPolyList);
    if (!rawGeom) continue;
    const geom = cleanGeometry(rawGeom, 4, 0.0001);
    const code1 = ddd[0];
    const widerRegion = BRA_DDD_STATE_MAP[ddd] || `Region ${code1}`;

    aliases[ddd] = [`DDD ${ddd}`, `0${ddd}`];

    features.push({
      type: 'Feature',
      properties: {
        name: ddd,
        code1,
        code2: ddd,
        widerRegion,
      },
      geometry: geom,
    });
  }

  features.sort((a, b) => Number(a.properties.name) - Number(b.properties.name));

  const outPath = path.join(OUT_DIR, 'bra-area-codes.geojson');
  const jsonStr = JSON.stringify({ type: 'FeatureCollection', features });
  fs.writeFileSync(outPath, jsonStr, 'utf8');
  console.log(
    `Saved ${outPath}: ${features.length} features (${(Buffer.byteLength(jsonStr) / 1024 / 1024).toFixed(2)} MB)`
  );

  return {
    id: 'bra-area-codes',
    title: `Brazil: Telephone Area Codes / DDD (${features.length})`,
    category: 'niche-subdivisions',
    format: 'map-polygon',
    countryOrRegion: 'Brazil',
    geoJsonUrl: '/data/area-codes/bra-area-codes.geojson',
    backgroundGeoJsonUrl: '/data/adm1/bra.geojson',
    nameProperty: 'name',
    aliases,
    defaultCenter: [-14.2, -51.9],
    defaultZoom: 4,
    totalItems: features.length,
    maxDigitLevel: 2,
    tags: ['BRA', 'area-codes', 'bra-area-codes'],
  };
}

// ============================================================================
// 6. MEXICAN AREA CODES (mex-area-codes.geojson)
// ============================================================================
function normMex(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normMexState(s) {
  const n = normMex(s);
  if (n.includes('distrito federal') || n.includes('ciudad de mexico') || n.includes('cdmx') || n.includes('d f'))
    return 'ciudad de mexico';
  if (n.includes('estado de mexico') || n === 'mexico') return 'mexico';
  if (n.includes('coahuila')) return 'coahuila';
  if (n.includes('michoacan')) return 'michoacan';
  if (n.includes('veracruz')) return 'veracruz';
  if (n.includes('queretaro')) return 'queretaro';
  if (n.includes('nuevo leon')) return 'nuevo leon';
  if (n.includes('baja california sur')) return 'baja california sur';
  if (n.includes('baja california')) return 'baja california';
  if (n.includes('san luis potosi')) return 'san luis potosi';
  if (n.includes('quintana roo')) return 'quintana roo';
  if (n.includes('yucatan')) return 'yucatan';
  return n;
}

async function buildMexicoAreaCodes() {
  console.log('Building Mexican Area Codes (mex-area-codes.geojson)...');
  const [ladaCsv, locCsv, gbMex] = await Promise.all([
    fetch(
      'https://gist.githubusercontent.com/charecktowa/9e5e2672b7dc7cd0c6534e6fe8f9e2e4/raw/db374dc5cdc5701f1b70b301c2890d1d8edcaa8d/ladas_mexico.csv'
    ).then((r) => r.text()),
    fetch(
      'https://raw.githubusercontent.com/eduardoarandah/coordenadas-estados-municipios-localidades-de-mexico-json/master/data.csv'
    ).then((r) => r.text()),
    fetch('https://www.geoboundaries.org/api/current/gbOpen/MEX/ADM2/').then((r) => r.json()),
  ]);
  const mexAdm2 = await fetch(gbMex.simplifiedGeometryGeoJSON).then((r) => r.json());
  const mexAdm1 = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'public', 'data', 'adm1', 'mex.geojson'), 'utf8')
  );

  // Parse ladas_mexico.csv
  const ladaEntries = [];
  for (const line of ladaCsv.trim().split(/\r?\n/).slice(1)) {
    const idx1 = line.indexOf(',');
    const idx2 = line.lastIndexOf(',');
    if (idx1 <= 0 || idx2 <= idx1) continue;
    const lada = line.slice(0, idx1).trim();
    const rawCiudad = line.slice(idx1 + 1, idx2).replace(/^"|"$/g, '').trim();
    const rawEstado = line.slice(idx2 + 1).replace(/^"|"$/g, '').trim();
    const st = normMexState(rawEstado);
    const cityNorm = normMex(rawCiudad);
    ladaEntries.push({ lada, rawCiudad, st, cityNorm });
  }

  // Index localities and municipalities from INEGI data.csv
  const locByStateAndName = new Map();
  const munCoordsByStateAndMun = new Map();
  const lines = locCsv.split(/\r?\n/);
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split('","');
    if (cols.length < 10) continue;
    const st = normMexState(cols[1]);
    const nomMun = normMex(cols[4]);
    const cveLoc = cols[5];
    const nomLoc = normMex(cols[6]);
    const lat = parseFloat(cols[8]);
    const lon = parseFloat(cols[9]);
    if (isNaN(lat) || isNaN(lon)) continue;

    if (cveLoc === '0001' || !munCoordsByStateAndMun.has(`${st}|${nomMun}`)) {
      munCoordsByStateAndMun.set(`${st}|${nomMun}`, { lat, lon, nomMun, st });
    }
    const key = `${st}|${nomLoc}`;
    if (!locByStateAndName.has(key) || cveLoc === '0001') {
      locByStateAndName.set(key, { lat, lon, nomMun, st, isSeat: cveLoc === '0001' });
    }
  }

  // Build LADA reference points + direct (st|nomMun) -> lada map
  const ladaPoints = [
    // Explicit fallback points for the 2 LADAs whose locality names had spelling variants
    { lada: '627', lat: 26.9317, lon: -105.6664, st: 'chihuahua', nomMun: 'hidalgo del parral', isPrimary: true },
    { lada: '651', lat: 31.8617, lon: -112.8522, st: 'sonora', nomMun: 'general plutarco elias calles', isPrimary: true },
  ];
  const directMunToLada = new Map([
    ['chihuahua|hidalgo del parral', '627'],
    ['sonora|general plutarco elias calles', '651'],
  ]);
  const primaryPointByLada = new Map();
  primaryPointByLada.set('627', ladaPoints[0]);
  primaryPointByLada.set('651', ladaPoints[1]);

  for (const e of ladaEntries) {
    const m = locByStateAndName.get(`${e.st}|${e.cityNorm}`) || munCoordsByStateAndMun.get(`${e.st}|${e.cityNorm}`);
    if (m) {
      const pt = { lada: e.lada, lat: m.lat, lon: m.lon, st: e.st, nomMun: m.nomMun, isSeat: Boolean(m.isSeat) };
      ladaPoints.push(pt);
      if (!primaryPointByLada.has(e.lada) || (pt.isSeat && !primaryPointByLada.get(e.lada).isSeat)) {
        primaryPointByLada.set(e.lada, pt);
      }
      if (e.cityNorm === m.nomMun || m.isSeat) {
        if (!directMunToLada.has(`${e.st}|${m.nomMun}`)) {
          directMunToLada.set(`${e.st}|${m.nomMun}`, e.lada);
        }
      }
    }
  }

  // Compute centroid & state for each of the 2,457 municipalities in mexAdm2
  const munItems = mexAdm2.features.map((f, idx) => {
    const c = getCentroid(f.geometry);
    let stFeat = mexAdm1.features.find((pf) => ptInGeom(c, pf.geometry));
    if (!stFeat) {
      let bestD = Infinity;
      for (const pf of mexAdm1.features) {
        const pc = getCentroid(pf.geometry);
        const d = (pc[0] - c[0]) ** 2 + (pc[1] - c[1]) ** 2;
        if (d < bestD) {
          bestD = d;
          stFeat = pf;
        }
      }
    }
    const st = normMexState(stFeat?.properties?.name || '');
    const stDisplayName = String(stFeat?.properties?.name || 'Ciudad de México').trim();
    const munNorm = normMex(f.properties.shapeName || '');
    return {
      idx,
      feature: f,
      centroid: c, // [lon, lat]
      st,
      stDisplayName,
      munNorm,
      assignedLada: null,
    };
  });

  // Step 1: Ensure every LADA code claims the municipality containing its primary point (if not already claimed)
  const claimedMunIdxs = new Set();
  for (const [lada, pt] of primaryPointByLada.entries()) {
    // First look for exact municipality match in that state
    let matchMun = munItems.find(
      (m) => !claimedMunIdxs.has(m.idx) && m.st === pt.st && m.munNorm === pt.nomMun
    );
    if (!matchMun) {
      // Point-in-polygon check
      matchMun = munItems.find(
        (m) => !claimedMunIdxs.has(m.idx) && ptInGeom([pt.lon, pt.lat], m.feature.geometry)
      );
    }
    if (!matchMun) {
      // Nearest unclaimed municipality in same state (or any state if border town)
      let bestD = Infinity;
      for (const m of munItems) {
        if (claimedMunIdxs.has(m.idx)) continue;
        const penalty = m.st === pt.st ? 1.0 : 2.5;
        const d = ((m.centroid[0] - pt.lon) ** 2 + (m.centroid[1] - pt.lat) ** 2) * penalty;
        if (d < bestD) {
          bestD = d;
          matchMun = m;
        }
      }
    }
    if (matchMun) {
      matchMun.assignedLada = lada;
      claimedMunIdxs.add(matchMun.idx);
    }
  }

  // Step 2: Assign all remaining municipalities via directMunToLada or nearest LADA locality point
  for (const m of munItems) {
    if (m.assignedLada) continue;
    const direct = directMunToLada.get(`${m.st}|${m.munNorm}`);
    if (direct) {
      m.assignedLada = direct;
      continue;
    }
    // Nearest LADA point (prefer same state if within reasonable distance)
    let bestLada = null;
    let bestD = Infinity;
    for (const pt of ladaPoints) {
      const statePenalty = pt.st === m.st ? 1.0 : 2.5;
      const d = ((m.centroid[0] - pt.lon) ** 2 + (m.centroid[1] - pt.lat) ** 2) * statePenalty;
      if (d < bestD) {
        bestD = d;
        bestLada = pt.lada;
      }
    }
    m.assignedLada = bestLada || '55';
  }

  // Group municipality geometries and track dominant state by assignedLada
  const polysByLada = new Map();
  const stateCountByLada = new Map();
  for (const m of munItems) {
    const lada = m.assignedLada;
    if (!polysByLada.has(lada)) polysByLada.set(lada, []);
    const g = m.feature.geometry;
    if (g.type === 'Polygon') polysByLada.get(lada).push([g.coordinates]);
    else if (g.type === 'MultiPolygon') polysByLada.get(lada).push(g.coordinates);

    if (!stateCountByLada.has(lada)) stateCountByLada.set(lada, new Map());
    const sc = stateCountByLada.get(lada);
    sc.set(m.stDisplayName, (sc.get(m.stDisplayName) || 0) + 1);
  }

  const aliases = {};
  const features = [];

  for (const [lada, multiPolyList] of polysByLada.entries()) {
    const rawGeom = dissolveMultiPolygons(multiPolyList);
    if (!rawGeom) continue;
    const geom = cleanGeometry(rawGeom, 4, 0.00008);
    const code1 = lada[0];
    const code2 = lada.slice(0, 2);
    const code3 = lada;

    let bestState = `Zone ${code1}xx`;
    const sc = stateCountByLada.get(lada);
    if (sc && sc.size > 0) {
      let maxCnt = -1;
      for (const [stName, cnt] of sc.entries()) {
        if (cnt > maxCnt) {
          maxCnt = cnt;
          bestState = stName;
        }
      }
    }
    const widerRegion = bestState;

    aliases[lada] = [`LADA ${lada}`, `NIR ${lada}`];

    features.push({
      type: 'Feature',
      properties: {
        name: lada,
        code1,
        code2,
        code3,
        widerRegion,
      },
      geometry: geom,
    });
  }

  features.sort((a, b) => Number(a.properties.name) - Number(b.properties.name));

  const outPath = path.join(OUT_DIR, 'mex-area-codes.geojson');
  const jsonStr = JSON.stringify({ type: 'FeatureCollection', features });
  fs.writeFileSync(outPath, jsonStr, 'utf8');
  console.log(
    `Saved ${outPath}: ${features.length} features (${(Buffer.byteLength(jsonStr) / 1024 / 1024).toFixed(2)} MB)`
  );

  return {
    id: 'mex-area-codes',
    title: `Mexico: Telephone Area Codes / Claves LADA (${features.length})`,
    category: 'niche-subdivisions',
    format: 'map-polygon',
    countryOrRegion: 'Mexico',
    geoJsonUrl: '/data/area-codes/mex-area-codes.geojson',
    backgroundGeoJsonUrl: '/data/adm1/mex.geojson',
    nameProperty: 'name',
    aliases,
    defaultCenter: [23.6, -102.5],
    defaultZoom: 5,
    totalItems: features.length,
    maxDigitLevel: 3,
    tags: ['MEX', 'area-codes', 'mex-area-codes'],
  };
}

async function main() {
  const q4 = await buildUsaAreaCodes();
  const q5 = await buildBrazilAreaCodes();
  const q6 = await buildMexicoAreaCodes();

  const tempPath = path.join(ROOT, 'src', 'data', 'adm2TempQuizzes.json');
  const outQuizFile = path.join(ROOT, 'src', 'data', 'generatedNewQuizzes.json');
  let adm2Quizzes = [];
  if (fs.existsSync(tempPath)) {
    adm2Quizzes = JSON.parse(fs.readFileSync(tempPath, 'utf8'));
    fs.unlinkSync(tempPath);
  } else if (fs.existsSync(outQuizFile)) {
    adm2Quizzes = JSON.parse(fs.readFileSync(outQuizFile, 'utf8')).slice(0, 3);
  }
  const adm2BgMap = {
    'tur-districts': '/data/adm1/tur.geojson',
    'idn-kabupaten': '/data/adm1/idn.geojson',
    'deu-landkreise': '/data/adm1/deu.geojson',
  };
  for (const q of adm2Quizzes) {
    if (adm2BgMap[q.id]) q.backgroundGeoJsonUrl = adm2BgMap[q.id];
  }
  const allNewQuizzes = [...adm2Quizzes, q4, q5, q6];
  fs.writeFileSync(outQuizFile, JSON.stringify(allNewQuizzes, null, 2) + '\n', 'utf8');
  console.log(`Saved ${outQuizFile} with ${allNewQuizzes.length} quizzes!`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
