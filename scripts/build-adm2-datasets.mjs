import fs from 'node:fs';
import path from 'node:path';
import polygonClipping from 'polygon-clipping';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'public', 'data', 'adm2');
fs.mkdirSync(OUT_DIR, { recursive: true });

function stripDiacritics(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i')
    .replace(/İ/g, 'I')
    .replace(/ß/g, 'ss');
}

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

function cleanGeometry(geom, decimals = 4, minSecondaryPolyArea = 0.00008) {
  if (!geom) return null;
  const cleanPoly = (coords) => {
    const rings = [];
    for (const r of coords) {
      const rr = roundRing(r, decimals);
      if (rr.length >= 4) rings.push(rr);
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

function assignWiderRegion(featGeom, adm1Features, propKey = 'shapeName') {
  const c = getCentroid(featGeom);
  let match = adm1Features.find((pf) => ptInGeom(c, pf.geometry));
  if (!match) {
    const ring = featGeom.type === 'Polygon' ? featGeom.coordinates[0] : featGeom.coordinates[0][0];
    const counts = new Map();
    const step = Math.max(1, Math.floor(ring.length / 24));
    for (let i = 0; i < ring.length; i += step) {
      const pf = adm1Features.find((p) => ptInGeom(ring[i], p.geometry));
      if (pf) counts.set(pf, (counts.get(pf) || 0) + 1);
    }
    if (counts.size > 0) {
      match = Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0][0];
    }
  }
  if (!match) {
    let bestD = Infinity;
    for (const pf of adm1Features) {
      const pc = getCentroid(pf.geometry);
      const d = (pc[0] - c[0]) ** 2 + (pc[1] - c[1]) ** 2;
      if (d < bestD) {
        bestD = d;
        match = pf;
      }
    }
  }
  return String(match?.properties?.[propKey] || match?.properties?.name || '').trim();
}

// ============================================================================
// 1. TURKEY DISTRICTS (tur-districts.geojson)
// ============================================================================
const TUR_PLAKA_CODES = {
  'Adana': '01', 'Adıyaman': '02', 'Afyonkarahisar': '03', 'Ağrı': '04', 'Amasya': '05',
  'Ankara': '06', 'Antalya': '07', 'Artvin': '08', 'Aydın': '09', 'Balıkesir': '10',
  'Bilecik': '11', 'Bingöl': '12', 'Bitlis': '13', 'Bolu': '14', 'Burdur': '15',
  'Bursa': '16', 'Çanakkale': '17', 'Çankırı': '18', 'Çorum': '19', 'Denizli': '20',
  'Diyarbakır': '21', 'Edirne': '22', 'Elazığ': '23', 'Erzincan': '24', 'Erzurum': '25',
  'Eskişehir': '26', 'Gaziantep': '27', 'Giresun': '28', 'Gümüşhane': '29', 'Hakkari': '30',
  'Hatay': '31', 'Isparta': '32', 'Mersin': '33', 'İstanbul': '34', 'İzmir': '35',
  'Kars': '36', 'Kastamonu': '37', 'Kayseri': '38', 'Kırklareli': '39', 'Kırşehir': '40',
  'Kocaeli': '41', 'Konya': '42', 'Kütahya': '43', 'Malatya': '44', 'Manisa': '45',
  'Kahramanmaraş': '46', 'Mardin': '47', 'Muğla': '48', 'Muş': '49', 'Nevşehir': '50',
  'Niğde': '51', 'Ordu': '52', 'Rize': '53', 'Sakarya': '54', 'Samsun': '55',
  'Siirt': '56', 'Sinop': '57', 'Sivas': '58', 'Tekirdağ': '59', 'Tokat': '60',
  'Trabzon': '61', 'Tunceli': '62', 'Şanlıurfa': '63', 'Uşak': '64', 'Van': '65',
  'Yozgat': '66', 'Zonguldak': '67', 'Aksaray': '68', 'Bayburt': '69', 'Karaman': '70',
  'Kırıkkale': '71', 'Batman': '72', 'Şırnak': '73', 'Bartın': '74', 'Ardahan': '75',
  'Iğdır': '76', 'Yalova': '77', 'Karabük': '78', 'Kilis': '79', 'Osmaniye': '80',
  'Düzce': '81',
};

function normalizeTurProvinceName(raw) {
  const s = String(raw || '').trim();
  if (s === 'Afyon') return 'Afyonkarahisar';
  if (s === 'Hakkâri') return 'Hakkari';
  if (s === 'Istanbul') return 'İstanbul';
  if (s === 'Izmir') return 'İzmir';
  if (s === 'Elâzığ') return 'Elazığ';
  return s;
}

async function buildTurkeyDistricts() {
  console.log('Building Turkey Districts (tur-districts.geojson)...');
  const [gbAdm1Meta, gbAdm2Meta] = await Promise.all([
    fetch('https://www.geoboundaries.org/api/current/gbOpen/TUR/ADM1/').then((r) => r.json()),
    fetch('https://www.geoboundaries.org/api/current/gbOpen/TUR/ADM2/').then((r) => r.json()),
  ]);
  const [turAdm1, turAdm2] = await Promise.all([
    fetch(gbAdm1Meta.simplifiedGeometryGeoJSON).then((r) => r.json()),
    fetch(gbAdm2Meta.simplifiedGeometryGeoJSON).then((r) => r.json()),
  ]);

  // First pass: determine raw base district name & province for each feature
  const rawItems = turAdm2.features.map((f) => {
    const rawShapeName = String(f.properties.shapeName || '').trim();
    const provRaw = assignWiderRegion(f.geometry, turAdm1.features, 'shapeName');
    const prov = normalizeTurProvinceName(provRaw);

    let baseName = rawShapeName;
    let isCentral = false;
    if (/^Merkezefendi$/i.test(rawShapeName)) {
      baseName = 'Merkezefendi';
    } else if (/^Gediz\s+Merkez$/i.test(rawShapeName)) {
      baseName = 'Gediz';
    } else if (/merkez/i.test(rawShapeName)) {
      isCentral = true;
      baseName = `${prov} Merkez`;
    }

    return {
      rawShapeName,
      baseName,
      isCentral,
      prov,
      geometry: cleanGeometry(f.geometry, 4),
    };
  });

  // Count baseName occurrences across all features
  const baseCounts = {};
  for (const item of rawItems) {
    baseCounts[item.baseName] = (baseCounts[item.baseName] || 0) + 1;
  }

  const aliases = {};
  const features = [];
  const seenNames = new Set();

  for (const item of rawItems) {
    let canonicalName = item.baseName;
    if (baseCounts[item.baseName] > 1) {
      canonicalName = `${item.baseName} (${item.prov})`;
    }
    if (seenNames.has(canonicalName)) {
      // Just in case two features in the same province share a name
      let idx = 2;
      while (seenNames.has(`${canonicalName} ${idx}`)) idx++;
      canonicalName = `${canonicalName} ${idx}`;
    }
    seenNames.add(canonicalName);

    const itemAliases = new Set();
    if (item.rawShapeName !== canonicalName && baseCounts[item.rawShapeName] === 1) {
      itemAliases.add(item.rawShapeName);
    }
    if (item.isCentral) {
      itemAliases.add(`${item.prov} (Merkez)`);
      itemAliases.add(`Merkez (${item.prov})`);
      itemAliases.add(`Merkez, ${item.prov}`);
    } else if (baseCounts[item.baseName] > 1) {
      itemAliases.add(`${item.baseName}, ${item.prov}`);
      itemAliases.add(`${item.prov} ${item.baseName}`);
    }

    const ascii = stripDiacritics(canonicalName);
    if (ascii !== canonicalName) itemAliases.add(ascii);
    for (const a of Array.from(itemAliases)) {
      const aAscii = stripDiacritics(a);
      if (aAscii !== a) itemAliases.add(aAscii);
    }
    itemAliases.delete(canonicalName);
    if (itemAliases.size > 0) {
      aliases[canonicalName] = Array.from(itemAliases);
    }

    const plaka = TUR_PLAKA_CODES[item.prov] || '00';
    features.push({
      type: 'Feature',
      properties: {
        name: canonicalName,
        widerRegion: item.prov,
        code1: plaka[0],
        code2: plaka,
      },
      geometry: item.geometry,
    });
  }

  features.sort((a, b) => a.properties.name.localeCompare(b.properties.name, 'tr'));

  const outPath = path.join(OUT_DIR, 'tur-districts.geojson');
  const jsonStr = JSON.stringify({ type: 'FeatureCollection', features });
  fs.writeFileSync(outPath, jsonStr, 'utf8');
  console.log(`Saved ${outPath}: ${features.length} features (${(Buffer.byteLength(jsonStr) / 1024 / 1024).toFixed(2)} MB)`);

  return {
    id: 'tur-districts',
    title: `Turkey: All Districts / İlçeler (${features.length})`,
    category: 'niche-subdivisions',
    format: 'map-polygon',
    countryOrRegion: 'Turkey',
    geoJsonUrl: '/data/adm2/tur-districts.geojson',
    nameProperty: 'name',
    aliases,
    defaultCenter: [39.0, 35.2],
    defaultZoom: 6,
    totalItems: features.length,
    tags: ['TUR', '2nd-level-divisions', 'tur-districts'],
  };
}

// ============================================================================
// 2. INDONESIAN REGENCIES & CITIES (idn-kabupaten.geojson)
// ============================================================================
async function buildIndonesiaKabupaten() {
  console.log('Building Indonesian Regencies & Cities (idn-kabupaten.geojson)...');
  const adm1Local = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'public', 'data', 'adm1', 'idn.geojson'), 'utf8')
  );
  const gbAdm2Meta = await fetch('https://www.geoboundaries.org/api/current/gbOpen/IDN/ADM2/').then((r) => r.json());
  const idnAdm2 = await fetch(gbAdm2Meta.simplifiedGeometryGeoJSON).then((r) => r.json());

  // Filter out non-administrative water/lake/forest pseudo-features
  const validFeatures = idnAdm2.features.filter((f) => {
    const n = String(f.properties.shapeName || '').trim();
    return !/^(Danau|Danau Toba|Hutan|Waduk Cirata|Wadung Kedungombo)$/i.test(n);
  });

  // Collect all Regency base names vs Kota names
  // Note: "Kota Baru" in South Kalimantan is actually Kabupaten Kotabaru (a Regency, not a Kota)
  const regencyBaseSet = new Set();
  for (const f of validFeatures) {
    const raw = String(f.properties.shapeName || '').trim();
    if (!raw.startsWith('Kota ') || raw === 'Kota Baru') {
      regencyBaseSet.add(raw === 'Kota Baru' ? 'Kotabaru' : raw);
    }
  }

  const aliases = {};
  const features = [];

  for (const f of validFeatures) {
    const raw = String(f.properties.shapeName || '').trim();
    const prov = assignWiderRegion(f.geometry, adm1Local.features, 'name');
    const isKota = raw.startsWith('Kota ') && raw !== 'Kota Baru';

    let canonicalName = raw;
    if (raw === 'Kota Baru') {
      canonicalName = 'Kotabaru';
    }

    const itemAliases = new Set();
    if (isKota) {
      const cityBase = raw.replace(/^Kota\s+/i, '').trim();
      itemAliases.add(`${cityBase} (Kota)`);
      itemAliases.add(`${cityBase} City`);
      itemAliases.add(`City of ${cityBase}`);
      // If no Regency shares this base name, also accept the bare city name!
      if (!regencyBaseSet.has(cityBase)) {
        itemAliases.add(cityBase);
      }
      if (cityBase === 'Surakarta') itemAliases.add('Solo');
      if (cityBase === 'Pangkal Pinang') itemAliases.add('Pangkalpinang');
      if (cityBase === 'Lubuklinggau') itemAliases.add('Lubuk Linggau');
      if (cityBase === 'Pematang Siantar') itemAliases.add('Pematangsiantar');
      if (cityBase === 'Tanjung Balai') itemAliases.add('Tanjungbalai');
      if (cityBase === 'Tanjung Pinang') itemAliases.add('Tanjungpinang');
      if (cityBase === 'Sawah Lunto') itemAliases.add('Sawahlunto');
      if (cityBase === 'Banjar Baru') itemAliases.add('Banjarbaru');
      if (cityBase === 'Baubau') itemAliases.add('Bau-Bau');
      if (cityBase === 'Padangsidimpuan') itemAliases.add('Padang Sidempuan');
    } else {
      itemAliases.add(`Kabupaten ${canonicalName}`);
      itemAliases.add(`Kab. ${canonicalName}`);
      itemAliases.add(`Kab ${canonicalName}`);
      itemAliases.add(`${canonicalName} Regency`);
      itemAliases.add(`${canonicalName} (Kabupaten)`);
      if (raw === 'Kota Baru') {
        itemAliases.add('Kota Baru');
        itemAliases.add('Kabupaten Kota Baru');
      }
      if (canonicalName === 'Toba Samosir') itemAliases.add('Toba');
      if (canonicalName === 'Mamuju Utara') itemAliases.add('Pasangkayu');
      if (canonicalName === 'Maluku Tenggara Barat') itemAliases.add('Kepulauan Tanimbar');
    }

    itemAliases.delete(canonicalName);
    if (itemAliases.size > 0) {
      aliases[canonicalName] = Array.from(itemAliases);
    }

    features.push({
      type: 'Feature',
      properties: {
        name: canonicalName,
        widerRegion: prov,
      },
      geometry: cleanGeometry(f.geometry, 4),
    });
  }

  features.sort((a, b) => a.properties.name.localeCompare(b.properties.name));

  const outPath = path.join(OUT_DIR, 'idn-kabupaten.geojson');
  const jsonStr = JSON.stringify({ type: 'FeatureCollection', features });
  fs.writeFileSync(outPath, jsonStr, 'utf8');
  console.log(`Saved ${outPath}: ${features.length} features (${(Buffer.byteLength(jsonStr) / 1024 / 1024).toFixed(2)} MB)`);

  return {
    id: 'idn-kabupaten',
    title: `Indonesia: Regencies & Cities / Kabupaten & Kota (${features.length})`,
    category: 'niche-subdivisions',
    format: 'map-polygon',
    countryOrRegion: 'Indonesia',
    geoJsonUrl: '/data/adm2/idn-kabupaten.geojson',
    nameProperty: 'name',
    aliases,
    defaultCenter: [-2.5, 118.0],
    defaultZoom: 5,
    totalItems: features.length,
    tags: ['IDN', '2nd-level-divisions', 'idn-kabupaten'],
  };
}

// ============================================================================
// 3. GERMAN DISTRICTS (deu-landkreise.geojson)
// ============================================================================
async function buildGermanyLandkreise() {
  console.log('Building German Districts (deu-landkreise.geojson)...');
  const [gbAdm1Meta, gbAdm3Meta] = await Promise.all([
    fetch('https://www.geoboundaries.org/api/current/gbOpen/DEU/ADM1/').then((r) => r.json()),
    fetch('https://www.geoboundaries.org/api/current/gbOpen/DEU/ADM3/').then((r) => r.json()),
  ]);
  const [deuAdm1, deuAdm3] = await Promise.all([
    fetch(gbAdm1Meta.simplifiedGeometryGeoJSON).then((r) => r.json()),
    fetch(gbAdm3Meta.simplifiedGeometryGeoJSON).then((r) => r.json()),
  ]);

  // Group features by raw shapeName (since 27 coastal/island districts have 2 parts in geoBoundaries DEU ADM3)
  // Also merge "Eisenach, Kreisfreie Stadt" into "Wartburgkreis" if desired, OR keep 401/400.
  // Wait: in July 2021 Eisenach merged into Wartburgkreis so Germany has exactly 400 Kreise today!
  // Let's check: if we merge "Eisenach, Kreisfreie Stadt" into "Wartburgkreis" using polygonClipping.union, Germany has the exact modern 400 Kreise!
  const groupedByRawName = new Map();
  for (const f of deuAdm3.features) {
    let rawName = String(f.properties.shapeName || '').trim();
    if (rawName === 'Eisenach, Kreisfreie Stadt') {
      rawName = 'Wartburgkreis';
    }
    if (!groupedByRawName.has(rawName)) {
      groupedByRawName.set(rawName, []);
    }
    groupedByRawName.get(rawName).push(f);
  }

  // Extract baseName and urban/rural type for each of the 400 Kreise
  const parsedKreise = [];
  const baseCount = {};

  for (const [rawName, featList] of groupedByRawName.entries()) {
    let isUrban = /,\s*(Kreisfreie Stadt|Stadtkreis|Landeshauptstadt)$/i.test(rawName) || rawName === 'Berlin' || rawName === 'Hamburg';
    let isRuralExplicit = /,\s*Landkreis$/i.test(rawName) || /^Landkreis\s+/i.test(rawName) || /kreis/i.test(rawName);

    let baseName = rawName
      .replace(/,\s*(Kreisfreie Stadt|Stadtkreis|Landkreis|Landeshauptstadt)$/i, '')
      .replace(/^Landkreis\s+/i, '')
      .replace(/\s*\(Oldenburg\)$/i, '')
      .replace(/\s*\(DE\)$/i, '')
      .trim();

    // Special case: Offenbach am Main (Stadt) vs Offenbach (Landkreis)
    if (rawName === 'Offenbach am Main, Kreisfreie Stadt') {
      baseName = 'Offenbach';
      isUrban = true;
    }

    baseCount[baseName] = (baseCount[baseName] || 0) + 1;
    parsedKreise.push({ rawName, baseName, isUrban, isRuralExplicit, featList });
  }

  const aliases = {};
  const features = [];

  for (const item of parsedKreise) {
    // Dissolve geometry if multiple features share this Kreis
    let geom = item.featList[0].geometry;
    if (item.featList.length > 1) {
      try {
        const inputs = item.featList.map((f) =>
          f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
        );
        const unioned = polygonClipping.union(...inputs);
        geom = unioned.length === 1
          ? { type: 'Polygon', coordinates: unioned[0] }
          : { type: 'MultiPolygon', coordinates: unioned };
      } catch {
        // Fallback: combine into MultiPolygon
        const allPolys = [];
        for (const f of item.featList) {
          if (f.geometry.type === 'Polygon') allPolys.push(f.geometry.coordinates);
          else if (f.geometry.type === 'MultiPolygon') allPolys.push(...f.geometry.coordinates);
        }
        geom = { type: 'MultiPolygon', coordinates: allPolys };
      }
    }

    const bundesland = assignWiderRegion(geom, deuAdm1.features, 'shapeName');

    let canonicalName = item.baseName;
    const hasCollision = baseCount[item.baseName] > 1;
    if (hasCollision) {
      canonicalName = item.isUrban ? `${item.baseName} (Stadt)` : `${item.baseName} (Landkreis)`;
    }

    const itemAliases = new Set();
    itemAliases.add(item.rawName);
    if (hasCollision) {
      if (item.isUrban) {
        itemAliases.add(`Stadt ${item.baseName}`);
        itemAliases.add(`Kreisfreie Stadt ${item.baseName}`);
        itemAliases.add(`Stadtkreis ${item.baseName}`);
        itemAliases.add(`${item.baseName} Stadt`);
        itemAliases.add(`${item.baseName} City`);
        if (item.baseName === 'Offenbach') itemAliases.add('Offenbach am Main');
        if (item.baseName === 'Oldenburg') itemAliases.add('Oldenburg (Oldenburg)');
      } else {
        itemAliases.add(`Landkreis ${item.baseName}`);
        itemAliases.add(`Kreis ${item.baseName}`);
        itemAliases.add(`${item.baseName} Landkreis`);
        itemAliases.add(`LK ${item.baseName}`);
      }
    } else {
      if (item.isUrban) {
        itemAliases.add(`Stadt ${item.baseName}`);
        itemAliases.add(`Kreisfreie Stadt ${item.baseName}`);
        itemAliases.add(`${item.baseName} (Stadt)`);
      } else {
        itemAliases.add(`Landkreis ${item.baseName}`);
        itemAliases.add(`Kreis ${item.baseName}`);
        itemAliases.add(`${item.baseName} (Landkreis)`);
      }
    }

    if (canonicalName === 'Region Hannover') itemAliases.add('Hannover');
    if (canonicalName === 'Städteregion Aachen') itemAliases.add('Aachen');
    if (canonicalName === 'Regionalverband Saarbrücken') itemAliases.add('Saarbrücken');
    if (canonicalName === 'Frankfurt am Main') itemAliases.add('Frankfurt');
    if (canonicalName === 'Freiburg im Breisgau') itemAliases.add('Freiburg');
    if (canonicalName === 'Kempten (Allgäu)') itemAliases.add('Kempten');
    if (canonicalName === 'Halle (Saale)') itemAliases.add('Halle');
    if (canonicalName === 'Brandenburg an der Havel') itemAliases.add('Brandenburg');
    if (canonicalName === 'Ludwigshafen am Rhein') itemAliases.add('Ludwigshafen');
    if (canonicalName === 'Landau in der Pfalz') itemAliases.add('Landau');
    if (canonicalName === 'Frankenthal (Pfalz)') itemAliases.add('Frankenthal');
    if (canonicalName === 'Neustadt an der Weinstraße') itemAliases.add('Neustadt');
    if (canonicalName === 'Weiden in der Oberpfalz') itemAliases.add('Weiden');
    if (canonicalName === 'Mülheim an der Ruhr') itemAliases.add('Mülheim');
    if (canonicalName === 'Wartburgkreis') itemAliases.add('Eisenach');

    // Add ASCII / umlaut-expanded variants
    for (const a of [canonicalName, ...Array.from(itemAliases)]) {
      const ascii = stripDiacritics(a);
      if (ascii !== a) itemAliases.add(ascii);
      const umlautExp = a
        .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue')
        .replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue')
        .replace(/ß/g, 'ss');
      if (umlautExp !== a) itemAliases.add(umlautExp);
    }

    itemAliases.delete(canonicalName);
    if (itemAliases.size > 0) {
      aliases[canonicalName] = Array.from(itemAliases);
    }

    features.push({
      type: 'Feature',
      properties: {
        name: canonicalName,
        widerRegion: bundesland,
      },
      geometry: cleanGeometry(geom, 4),
    });
  }

  features.sort((a, b) => a.properties.name.localeCompare(b.properties.name, 'de'));

  const outPath = path.join(OUT_DIR, 'deu-landkreise.geojson');
  const jsonStr = JSON.stringify({ type: 'FeatureCollection', features });
  fs.writeFileSync(outPath, jsonStr, 'utf8');
  console.log(`Saved ${outPath}: ${features.length} features (${(Buffer.byteLength(jsonStr) / 1024 / 1024).toFixed(2)} MB)`);

  return {
    id: 'deu-landkreise',
    title: `Germany: Districts & Independent Cities / Landkreise & Kreisfreie Städte (${features.length})`,
    category: 'niche-subdivisions',
    format: 'map-polygon',
    countryOrRegion: 'Germany',
    geoJsonUrl: '/data/adm2/deu-landkreise.geojson',
    nameProperty: 'name',
    aliases,
    defaultCenter: [51.16, 10.45],
    defaultZoom: 6,
    totalItems: features.length,
    tags: ['DEU', '2nd-level-divisions', 'deu-landkreise'],
  };
}

async function main() {
  const q1 = await buildTurkeyDistricts();
  const q2 = await buildIndonesiaKabupaten();
  const q3 = await buildGermanyLandkreise();
  fs.writeFileSync(
    path.join(ROOT, 'src', 'data', 'adm2TempQuizzes.json'),
    JSON.stringify([q1, q2, q3], null, 2)
  );
  console.log('Successfully built all 3 ADM2 datasets!');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
