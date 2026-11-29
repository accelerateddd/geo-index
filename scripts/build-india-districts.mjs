import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const OUT_GEOJSON = path.join(ROOT, 'public', 'data', 'extra', 'ind-districts.geojson');
const OUT_QUIZ_JSON = path.join(ROOT, 'src', 'data', 'indiaDistrictsQuiz.json');
const IND_ADM1_PATH = path.join(ROOT, 'public', 'data', 'adm1', 'ind.geojson');

fs.mkdirSync(path.dirname(OUT_GEOJSON), { recursive: true });

const UA = 'GeoQuizDataBuilder/1.0 (https://github.com/geoquiz; contact@geoquiz.local)';

// Map each Indian State / UT -> { lang: Wikidata lang code, script: script key }
const STATE_SCRIPT = {
  'Uttar Pradesh': { lang: 'hi', script: 'deva' },
  'Madhya Pradesh': { lang: 'hi', script: 'deva' },
  'Bihar': { lang: 'hi', script: 'deva' },
  'Rajasthan': { lang: 'hi', script: 'deva' },
  'Haryana': { lang: 'hi', script: 'deva' },
  'Himachal Pradesh': { lang: 'hi', script: 'deva' },
  'Uttarakhand': { lang: 'hi', script: 'deva' },
  'Jharkhand': { lang: 'hi', script: 'deva' },
  'Chhattisgarh': { lang: 'hi', script: 'deva' },
  'Delhi': { lang: 'hi', script: 'deva' },
  'Andaman and Nicobar Islands': { lang: 'hi', script: 'deva' },
  'Sikkim': { lang: 'hi', script: 'deva' },
  'Arunachal Pradesh': { lang: 'hi', script: 'deva' },
  'Meghalaya': { lang: 'hi', script: 'deva' },
  'Mizoram': { lang: 'hi', script: 'deva' },
  'Nagaland': { lang: 'hi', script: 'deva' },
  'Manipur': { lang: 'bn', script: 'beng' },
  'Maharashtra': { lang: 'mr', script: 'deva' },
  'Goa': { lang: 'mr', script: 'deva' },
  'Tamil Nadu': { lang: 'ta', script: 'taml' },
  'Puducherry': { lang: 'ta', script: 'taml' },
  'Andhra Pradesh': { lang: 'te', script: 'telu' },
  'Telangana': { lang: 'te', script: 'telu' },
  'Karnataka': { lang: 'kn', script: 'knda' },
  'Kerala': { lang: 'ml', script: 'mlym' },
  'Lakshadweep': { lang: 'ml', script: 'mlym' },
  'West Bengal': { lang: 'bn', script: 'beng' },
  'Tripura': { lang: 'bn', script: 'beng' },
  'Gujarat': { lang: 'gu', script: 'gujr' },
  'Dadra and Nagar Haveli and Daman and Diu': { lang: 'gu', script: 'gujr' },
  'Punjab': { lang: 'pa', script: 'guru' },
  'Chandigarh': { lang: 'pa', script: 'guru' },
  'Odisha': { lang: 'or', script: 'orya' },
  'Assam': { lang: 'as', script: 'as' },
  'Jammu and Kashmir': { lang: 'ur', script: 'ur' },
  'Ladakh': { lang: 'hi', script: 'deva' },
};

// Unicode script validators to ensure Wikidata labels are actually in the expected script
const SCRIPT_REGEX = {
  deva: /[\u0900-\u097F]/,
  taml: /[\u0B80-\u0BFF]/,
  telu: /[\u0C00-\u0C7F]/,
  knda: /[\u0C80-\u0CFF]/,
  mlym: /[\u0D00-\u0D7F]/,
  beng: /[\u0980-\u09FF]/,
  as: /[\u0980-\u09FF]/,
  gujr: /[\u0A80-\u0AFF]/,
  guru: /[\u0A00-\u0A7F]/,
  orya: /[\u0B00-\u0B7F]/,
  ur: /[\u0600-\u06FF]/,
};

// --- Geometry Helpers ---
function sqDist(p1, p2) {
  const dx = p1[0] - p2[0];
  const dy = p1[1] - p2[1];
  return dx * dx + dy * dy;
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
  if (points.length <= 4) return points;
  const markers = new Uint8Array(points.length);
  markers[0] = 1;
  markers[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length > 0) {
    const [first, last] = stack.pop();
    let maxSqDist = 0;
    let index = 0;
    for (let i = first + 1; i < last; i++) {
      const d = sqSegDist(points[i], points[first], points[last]);
      if (d > maxSqDist) {
        index = i;
        maxSqDist = d;
      }
    }
    if (maxSqDist > sqTol) {
      markers[index] = 1;
      if (index - first > 1) stack.push([first, index]);
      if (last - index > 1) stack.push([index, last]);
    }
  }
  const out = [];
  for (let i = 0; i < points.length; i++) {
    if (markers[i]) out.push(points[i]);
  }
  return out;
}

function roundRing(ring, decimals = 4, tol = 0.008) {
  const simp = simplifyDP(ring, tol * tol);
  const out = [];
  for (const pt of simp) {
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

function cleanGeometry(geom, decimals = 4, tol = 0.008, minSecondaryArea = 0.0002) {
  if (!geom) return null;
  const cleanPoly = (coords) => {
    const rings = [];
    for (let i = 0; i < coords.length; i++) {
      const rr = roundRing(coords[i], decimals, tol);
      if (rr.length >= 4 && (i === 0 || ringAbsArea(rr) >= minSecondaryArea)) {
        rings.push(rr);
      }
    }
    return rings;
  };
  if (geom.type === 'Polygon') {
    const rings = cleanPoly(geom.coordinates);
    if (rings.length > 0) return { type: 'Polygon', coordinates: rings };
    // fallback without simplification
    return { type: 'Polygon', coordinates: [roundRing(geom.coordinates[0], decimals, 0)] };
  }
  if (geom.type === 'MultiPolygon') {
    const polys = [];
    for (const poly of geom.coordinates) {
      const rings = cleanPoly(poly);
      if (rings.length > 0) polys.push(rings);
    }
    if (polys.length === 0) {
      const largest = [...geom.coordinates].sort((a, b) => ringAbsArea(b[0]) - ringAbsArea(a[0]))[0];
      return { type: 'Polygon', coordinates: [roundRing(largest[0], decimals, 0)] };
    }
    if (polys.length > 1) {
      polys.sort((a, b) => ringAbsArea(b[0]) - ringAbsArea(a[0]));
      const filtered = [
        polys[0],
        ...polys.slice(1).filter((p) => ringAbsArea(p[0]) >= minSecondaryArea),
      ];
      if (filtered.length === 1) return { type: 'Polygon', coordinates: filtered[0] };
      return { type: 'MultiPolygon', coordinates: filtered };
    }
    return { type: 'Polygon', coordinates: polys[0] };
  }
  return geom;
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

function getCentroid(geom) {
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  let bestRing = polys[0][0];
  let bestArea = 0;
  for (const poly of polys) {
    const a = ringAbsArea(poly[0]);
    if (a > bestArea) {
      bestArea = a;
      bestRing = poly[0];
    }
  }
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, j = bestRing.length - 1; i < bestRing.length; j = i++) {
    const cross = bestRing[j][0] * bestRing[i][1] - bestRing[i][0] * bestRing[j][1];
    a += cross;
    cx += (bestRing[j][0] + bestRing[i][0]) * cross;
    cy += (bestRing[j][1] + bestRing[i][1]) * cross;
  }
  a *= 0.5;
  if (Math.abs(a) < 1e-10) {
    const n = bestRing.length;
    return [
      bestRing.reduce((s, p) => s + p[0], 0) / n,
      bestRing.reduce((s, p) => s + p[1], 0) / n,
    ];
  }
  return [cx / (6 * a), cy / (6 * a)];
}

function getBBox(geom) {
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

// --- Phonetic Roman-to-Indic & Urdu Transliterator (Fallback for unmatched districts) ---
// Step 1: Romanize English spelling into canonical Devanagari, then map Devanagari codepoints
// cleanly to any target Brahmic script (or map directly to Urdu Perso-Arabic).
const DEVA_VOWELS_INDEP = {
  aa: 'आ', a: 'अ', ii: 'ई', ee: 'ई', i: 'इ', uu: 'ऊ', oo: 'ऊ', u: 'उ',
  ai: 'ऐ', au: 'औ', e: 'ए', o: 'ओ',
};
const DEVA_VOWELS_MATRA = {
  aa: 'ा', a: '', ii: 'ी', ee: 'ी', i: 'ि', uu: 'ू', oo: 'ू', u: 'ु',
  ai: 'ै', au: 'ौ', e: 'े', o: 'ो',
};
const DEVA_CONSONANTS = [
  ['ksh', 'क्ष'], ['gya', 'ज्ञ'], ['chh', 'छ'], ['kh', 'ख'], ['gh', 'घ'], ['ch', 'च'],
  ['jh', 'झ'], ['th', 'थ'], ['dh', 'ध'], ['ph', 'फ'], ['bh', 'भ'], ['sh', 'श'],
  ['ng', 'ंग'], ['ny', 'ञ'],
  ['k', 'क'], ['g', 'ग'], ['c', 'क'], ['j', 'ज'], ['t', 'त'], ['d', 'द'],
  ['n', 'न'], ['p', 'प'], ['f', 'फ'], ['b', 'ब'], ['m', 'म'], ['y', 'य'],
  ['r', 'र'], ['l', 'ल'], ['v', 'व'], ['w', 'व'], ['s', 'स'], ['h', 'ह'],
  ['z', 'ज़'], ['q', 'क'], ['x', 'क्स'],
];

function romanWordToDevanagari(word) {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return word;
  let out = '';
  let i = 0;
  const isVowelAt = (idx) => /[aeiou]/.test(w[idx] || '');

  const matchVowel = (idx) => {
    for (const v of ['aa', 'ii', 'ee', 'uu', 'oo', 'ai', 'au', 'a', 'i', 'u', 'e', 'o']) {
      if (w.startsWith(v, idx)) return v;
    }
    return null;
  };

  const matchCons = (idx) => {
    for (const [k, v] of DEVA_CONSONANTS) {
      if (w.startsWith(k, idx)) return [k, v];
    }
    return null;
  };

  while (i < w.length) {
    if (isVowelAt(i)) {
      const v = matchVowel(i);
      out += DEVA_VOWELS_INDEP[v] || '';
      i += v.length;
    } else {
      const c = matchCons(i);
      if (!c) { i++; continue; }
      const [ck, cv] = c;
      i += ck.length;
      if (i < w.length && isVowelAt(i)) {
        const v = matchVowel(i);
        // Word-final 'a' after consonant is silent in Hindi/most modern Indic, keep inherent 'a' only if single 'a'
        out += cv + (DEVA_VOWELS_MATRA[v] ?? '');
        i += v.length;
      } else if (i < w.length) {
        // Consonant cluster -> virama (unless nasal 'n'/'m' before consonant -> anusvara)
        if ((ck === 'n' || ck === 'm') && out.length > 0) {
          out += 'ं';
        } else {
          out += cv + '्';
        }
      } else {
        out += cv;
      }
    }
  }
  return out;
}

// Offset-based Brahmic script converter from Devanagari (U+0900..U+097F)
const SCRIPT_OFFSETS = {
  deva: 0x0900,
  beng: 0x0980,
  as: 0x0980,
  guru: 0x0A00,
  gujr: 0x0A80,
  orya: 0x0B00,
  taml: 0x0B80,
  telu: 0x0C00,
  knda: 0x0C80,
  mlym: 0x0D00,
};

// Tamil lacks aspirated/voiced stops, so map them to Tamil's base stops
const DEVA_TO_TAMIL_REMAP = {
  'ख': 'क', 'ग': 'क', 'घ': 'क',
  'छ': 'च', 'झ': 'ज',
  'ठ': 'ट', 'ड': 'ट', 'ढ': 'ट',
  'थ': 'त', 'द': 'त', 'ध': 'त',
  'फ': 'प', 'ब': 'प', 'भ': 'प',
  'श': 'स', 'ष': 'स',
  'ं': 'म' + '्',
};

function convertDevaToScript(deva, script) {
  if (script === 'deva') return deva;
  let src = deva.replace(/ज़/g, 'ज');
  if (script === 'taml') {
    let remapped = '';
    for (const ch of src) remapped += DEVA_TO_TAMIL_REMAP[ch] || ch;
    src = remapped;
  }
  const base = SCRIPT_OFFSETS[script];
  if (!base) return deva;
  let out = '';
  for (const ch of src) {
    const cp = ch.codePointAt(0);
    if (cp >= 0x0900 && cp <= 0x097F) {
      // Assamese uses ৰ (U+09F0) for र and ৱ (U+09F1) for व
      if (script === 'as' && ch === 'र') { out += 'ৰ'; continue; }
      if (script === 'as' && ch === 'व') { out += 'ৱ'; continue; }
      if ((script === 'beng' || script === 'as') && ch === 'व') { out += 'ব'; continue; }
      out += String.fromCodePoint(base + (cp - 0x0900));
    } else {
      out += ch;
    }
  }
  return out;
}

function romanWordToUrdu(word) {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return word;
  const pairs = [
    ['sh', 'ش'], ['ch', 'چ'], ['kh', 'خ'], ['gh', 'غ'], ['th', 'تھ'],
    ['dh', 'دھ'], ['ph', 'پھ'], ['bh', 'بھ'], ['jh', 'جھ'], ['aa', 'ا'],
    ['ee', 'ی'], ['ii', 'ی'], ['oo', 'و'], ['uu', 'و'], ['ai', 'ے'], ['au', 'و'],
  ];
  const singles = {
    a: 'ا', b: 'ب', c: 'ک', d: 'د', e: 'ے', f: 'ف', g: 'گ', h: 'ہ',
    i: 'ی', j: 'ج', k: 'ک', l: 'ل', m: 'م', n: 'ن', o: 'و', p: 'پ',
    q: 'ق', r: 'ر', s: 'س', t: 'ت', u: 'و', v: 'و', w: 'و', x: 'کس',
    y: 'ی', z: 'ز',
  };
  let out = '';
  for (let i = 0; i < w.length; ) {
    let matched = false;
    for (const [k, v] of pairs) {
      if (w.startsWith(k, i)) {
        out += v;
        i += k.length;
        matched = true;
        break;
      }
    }
    if (!matched) {
      const ch = w[i];
      // Omit medial short 'a' in Urdu unless at start or end
      if (ch === 'a' && i > 0 && i < w.length - 1) {
        i++;
        continue;
      }
      out += singles[ch] || '';
      i++;
    }
  }
  return out;
}

function transliterateToScript(englishName, script) {
  const words = englishName.split(/(\s+|-)/);
  return words.map((tok) => {
    if (/^\s+$|^-$/.test(tok)) return tok;
    if (script === 'ur') return romanWordToUrdu(tok);
    const deva = romanWordToDevanagari(tok);
    return convertDevaToScript(deva, script);
  }).join('');
}

function normalizeName(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/\bdistrict\b/g, '')
    .replace(/[^a-z0-9]/g, '');
}

async function fetchWikidataIndianDistricts() {
  // Fetch all districts of India (Q1149652) + their state (P131) + labels in target Indic languages
  const langs = ['hi', 'mr', 'ta', 'te', 'kn', 'ml', 'bn', 'gu', 'pa', 'or', 'as', 'ur'];
  const langSelects = langs.map((l) => `?l_${l}`).join(' ');
  const langOptionals = langs
    .map((l) => `OPTIONAL { ?item rdfs:label ?l_${l} . FILTER(LANG(?l_${l}) = "${l}") }`)
    .join('\n  ');

  const query = `
SELECT ?enLabel ?stateLabel ${langSelects} WHERE {
  ?item wdt:P31/wdt:P279* wd:Q1149652 .
  ?item rdfs:label ?enLabel . FILTER(LANG(?enLabel) = "en")
  OPTIONAL {
    ?item wdt:P131 ?state .
    ?state rdfs:label ?stateLabel . FILTER(LANG(?stateLabel) = "en")
  }
  ${langOptionals}
}
`;
  const url = `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(query)}`;
  console.log('Querying Wikidata SPARQL for Indian districts native labels...');
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: 'application/sparql-results+json' },
  });
  if (!res.ok) throw new Error(`Wikidata SPARQL HTTP ${res.status}`);
  const data = await res.json();
  const rows = data?.results?.bindings || [];
  console.log(`Received ${rows.length} Wikidata rows for Indian districts.`);

  // Index by (normName + normState) and fallback by normName
  const byNameState = new Map();
  const byName = new Map();

  for (const r of rows) {
    const en = r.enLabel?.value;
    if (!en) continue;
    const norm = normalizeName(en);
    const st = normalizeName(r.stateLabel?.value || '');
    const labels = {};
    for (const l of langs) {
      if (r[`l_${l}`]?.value) {
        // Strip common native suffix for "district" only if desired? Keep authentic official name!
        labels[l] = r[`l_${l}`].value.trim();
      }
    }
    if (st) {
      const key = `${norm}::${st}`;
      byNameState.set(key, { ...(byNameState.get(key) || {}), ...labels });
    }
    byName.set(norm, { ...(byName.get(norm) || {}), ...labels });
  }
  return { byNameState, byName };
}

async function main() {
  // 1. Load India ADM1 states for widerRegion spatial join
  const indAdm1 = JSON.parse(fs.readFileSync(IND_ADM1_PATH, 'utf8'));
  const states = indAdm1.features.map((f) => ({
    name: f.properties.name,
    geom: f.geometry,
    bbox: getBBox(f.geometry),
    centroid: getCentroid(f.geometry),
  }));

  // 2. Fetch geoBoundaries IND ADM2 simplified
  console.log('Fetching geoBoundaries IND ADM2...');
  const apiRes = await fetch('https://www.geoboundaries.org/api/current/gbOpen/IND/ADM2/', { headers: { 'User-Agent': UA } });
  const apiJson = await apiRes.json();
  const gjUrl = apiJson.simplifiedGeometryGeoJSON || apiJson.gjDownloadURL;
  const gjRes = await fetch(gjUrl, { headers: { 'User-Agent': UA } });
  const rawGj = await gjRes.json();
  console.log(`Loaded ${rawGj.features.length} raw IND ADM2 features.`);

  // 3. Fetch Wikidata labels
  let wd = { byNameState: new Map(), byName: new Map() };
  try {
    wd = await fetchWikidataIndianDistricts();
  } catch (e) {
    console.warn('Wikidata fetch failed, will rely on phonetic transliterator:', e.message);
  }

  // 4. Process features: simplify, assign widerRegion, assign nativeName
  const outFeatures = [];
  let wdMatched = 0;
  let translitFallback = 0;

  for (const feat of rawGj.features) {
    const rawName = (feat.properties?.shapeName || feat.properties?.name || '').replace(/\s+/g, ' ').trim();
    if (!rawName || /^data not available$/i.test(rawName)) continue;

    const cleanedGeom = cleanGeometry(feat.geometry, 4, 0.008, 0.0002);
    const centroid = getCentroid(cleanedGeom);

    // Find containing state
    let widerRegion = null;
    for (const st of states) {
      const [minX, minY, maxX, maxY] = st.bbox;
      if (centroid[0] >= minX && centroid[0] <= maxX && centroid[1] >= minY && centroid[1] <= maxY) {
        if (ptInGeom(centroid, st.geom)) {
          widerRegion = st.name;
          break;
        }
      }
    }
    if (!widerRegion) {
      // Nearest state centroid fallback
      let bestDist = Infinity;
      for (const st of states) {
        const d = sqDist(centroid, st.centroid);
        if (d < bestDist) {
          bestDist = d;
          widerRegion = st.name;
        }
      }
    }

    const scriptInfo = STATE_SCRIPT[widerRegion] || { lang: 'hi', script: 'deva' };
    const normD = normalizeName(rawName);
    const normS = normalizeName(widerRegion);
    const wdRow = wd.byNameState.get(`${normD}::${normS}`) || wd.byName.get(normD);

    let nativeName = null;
    if (wdRow) {
      const candidate = wdRow[scriptInfo.lang] || (scriptInfo.lang === 'mr' ? wdRow.hi : null) || (scriptInfo.lang === 'as' ? wdRow.bn : null);
      if (candidate && SCRIPT_REGEX[scriptInfo.script]?.test(candidate)) {
        nativeName = candidate;
        wdMatched++;
      }
    }

    if (!nativeName) {
      nativeName = transliterateToScript(rawName, scriptInfo.script);
      translitFallback++;
    }

    outFeatures.push({
      type: 'Feature',
      properties: {
        name: rawName,
        widerRegion,
        nativeName,
      },
      geometry: cleanedGeom,
    });
  }

  const outFc = {
    type: 'FeatureCollection',
    features: outFeatures,
  };

  const outStr = JSON.stringify(outFc);
  const sizeMB = outStr.length / 1024 / 1024;
  console.log(`Output GeoJSON: ${outFeatures.length} features, ${sizeMB.toFixed(2)} MB`);
  console.log(`Native names: ${wdMatched} from Wikidata, ${translitFallback} via phonetic transliteration`);

  // If > 2.4 MB, re-simplify slightly tighter
  if (sizeMB > 2.4) {
    console.log('Re-simplifying slightly to keep under 2.4 MB...');
    for (const f of outFeatures) {
      f.geometry = cleanGeometry(f.geometry, 3, 0.014, 0.0004);
    }
  }

  const finalStr = JSON.stringify({ type: 'FeatureCollection', features: outFeatures });
  fs.writeFileSync(OUT_GEOJSON, finalStr, 'utf8');
  console.log(`Saved ${OUT_GEOJSON} (${(finalStr.length / 1024 / 1024).toFixed(2)} MB)`);

  // 5. Write src/data/indiaDistrictsQuiz.json
  const quizConfig = {
    id: 'ind-districts',
    title: 'India Districts',
    category: 'niche-subdivisions',
    format: 'map-polygon',
    countryOrRegion: 'India',
    geoJsonUrl: '/data/extra/ind-districts.geojson',
    backgroundGeoJsonUrl: '/data/adm1/ind.geojson',
    iconFlagUrl: '/data/flags/world/in.svg',
    nameProperty: 'name',
    widerRegionProperty: 'widerRegion',
    defaultCenter: [22.5, 80.5],
    defaultZoom: 5,
    totalItems: outFeatures.length,
    tags: ['2nd-level-divisions', 'native-script'],
  };

  fs.writeFileSync(OUT_QUIZ_JSON, JSON.stringify(quizConfig, null, 2) + '\n', 'utf8');
  console.log(`Saved ${OUT_QUIZ_JSON}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
