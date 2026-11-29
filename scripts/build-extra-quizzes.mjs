import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import polygonClipping from 'polygon-clipping';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'public', 'data', 'extra');
fs.mkdirSync(OUT_DIR, { recursive: true });

// ── Shared Geometry Utilities ──────────────────────────────────────────────

function stripDiacritics(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/ø/g, 'o')
    .replace(/Ø/g, 'O')
    .replace(/æ/g, 'ae')
    .replace(/Æ/g, 'Ae')
    .replace(/å/g, 'a')
    .replace(/Å/g, 'A')
    .replace(/ō/g, 'o')
    .replace(/Ō/g, 'O')
    .replace(/ū/g, 'u')
    .replace(/Ū/g, 'U');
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

function ringAbsArea(ring) {
  if (!ring || ring.length < 4) return 0;
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    sum += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  }
  return Math.abs(sum) * 0.5;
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
    if (polys.length > 1 && minSecondaryArea > 0) {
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
    return { type: 'MultiPolygon', coordinates: polys };
  }
  return geom;
}

function toMultiPolyCoords(geom) {
  if (geom.type === 'Polygon') return [geom.coordinates];
  if (geom.type === 'MultiPolygon') return geom.coordinates;
  return [];
}

function dissolveGeometries(geoms, decimals = 4, minHoleArea = 0.0002) {
  const inputs = [];
  for (const g of geoms) {
    const mp = toMultiPolyCoords(g);
    if (mp.length) inputs.push(mp);
  }
  if (inputs.length === 0) return null;
  let result;
  if (inputs.length === 1) {
    result = inputs[0];
  } else {
    result = polygonClipping.union(inputs[0], ...inputs.slice(1));
  }
  // Remove tiny sliver holes created by adjacent polygon union
  const cleaned = [];
  for (const poly of result) {
    const rings = [];
    for (let i = 0; i < poly.length; i++) {
      const r = simplifyRing(poly[i], 0, decimals);
      if (r.length >= 4) {
        if (i === 0 || ringAbsArea(r) >= minHoleArea) {
          rings.push(r);
        }
      }
    }
    if (rings.length > 0 && ringAbsArea(rings[0]) >= 0.00001) {
      cleaned.push(rings);
    }
  }
  if (cleaned.length === 1) return { type: 'Polygon', coordinates: cleaned[0] };
  return { type: 'MultiPolygon', coordinates: cleaned };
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
    for (const p of poly[0]) {
      const dx = pt[0] - p[0];
      const dy = pt[1] - p[1];
      const d = dx * dx + dy * dy;
      if (d < best) best = d;
    }
  }
  return best;
}

function assignWiderRegion(geom, regions) {
  const pt = getCentroid(geom);
  let match = regions.find((r) => ptInGeom(pt, r.geom, r.bbox));
  if (!match) {
    const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
    const sample = polys[0]?.[0]?.[0];
    if (sample) match = regions.find((r) => ptInGeom(sample, r.geom, r.bbox));
  }
  if (!match) {
    let bestD = Infinity;
    for (const r of regions) {
      const d = minDistSqToGeom(pt, r.geom);
      if (d < bestD) { bestD = d; match = r; }
    }
  }
  return match ? match.name : '';
}

function saveGeoJson(filename, features) {
  const outPath = path.join(OUT_DIR, filename);
  const json = JSON.stringify({ type: 'FeatureCollection', features });
  fs.writeFileSync(outPath, json);
  console.log(`  Wrote ${filename}: ${features.length} features, ${(json.length / 1024).toFixed(1)} KB`);
  return outPath;
}

// ── 1. Japanese Regions (8) ────────────────────────────────────────────────

function buildJapanRegions() {
  console.log('\n[1/7] Building Japanese Regions...');
  const jpn = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/adm1/jpn.geojson'), 'utf8'));
  const regionDefs = [
    {
      name: 'Hokkaido',
      nativeName: '北海道',
      aliases: ['Hokkaidō'],
      members: ['Hokkaidō'],
    },
    {
      name: 'Tohoku',
      nativeName: '東北',
      aliases: ['Tōhoku'],
      members: ['Aomori Prefecture', 'Iwate Prefecture', 'Miyagi Prefecture', 'Akita Prefecture', 'Yamagata Prefecture', 'Fukushima Prefecture'],
    },
    {
      name: 'Kanto',
      nativeName: '関東',
      aliases: ['Kantō'],
      members: ['Ibaraki Prefecture', 'Tochigi Prefecture', 'Gunma Prefecture', 'Saitama Prefecture', 'Chiba Prefecture', 'Tokyo', 'Kanagawa Prefecture'],
    },
    {
      name: 'Chubu',
      nativeName: '中部',
      aliases: ['Chūbu'],
      members: ['Niigata Prefecture', 'Toyama Prefecture', 'Ishikawa Prefecture', 'Fukui Prefecture', 'Yamanashi Prefecture', 'Nagano Prefecture', 'Gifu Prefecture', 'Shizuoka Prefecture', 'Aichi Prefecture'],
    },
    {
      name: 'Kansai',
      nativeName: '関西',
      aliases: ['Kinki'],
      members: ['Mie Prefecture', 'Shiga Prefecture', 'Kyōto Prefecture', 'Ōsaka Prefecture', 'Hyōgo Prefecture', 'Nara Prefecture', 'Wakayama Prefecture'],
    },
    {
      name: 'Chugoku',
      nativeName: '中国',
      aliases: ['Chūgoku'],
      members: ['Tottori Prefecture', 'Shimane Prefecture', 'Okayama Prefecture', 'Hiroshima Prefecture', 'Yamaguchi Prefecture'],
    },
    {
      name: 'Shikoku',
      nativeName: '四国',
      aliases: [],
      members: ['Tokushima Prefecture', 'Kagawa Prefecture', 'Ehime Prefecture', 'Kōchi Prefecture'],
    },
    {
      name: 'Kyushu',
      nativeName: '九州',
      aliases: ['Kyūshū', 'Kyushu-Okinawa', 'Kyushu and Okinawa'],
      members: ['Fukuoka Prefecture', 'Saga Prefecture', 'Nagasaki Prefecture', 'Kumamoto Prefecture', 'Ōita Prefecture', 'Miyazaki Prefecture', 'Kagoshima Prefecture', 'Okinawa Prefecture'],
    },
  ];

  const byName = new Map(jpn.features.map((f) => [f.properties.name, f.geometry]));
  const used = new Set();
  const features = [];
  const aliases = {};

  for (const def of regionDefs) {
    const geoms = [];
    for (const m of def.members) {
      const g = byName.get(m);
      if (!g) throw new Error(`Missing Japan prefecture: ${m}`);
      geoms.push(g);
      used.add(m);
    }
    const dissolved = dissolveGeometries(geoms, 4, 0.0005);
    features.push({
      type: 'Feature',
      properties: {
        name: def.name,
        nativeName: def.nativeName,
        aliases: def.aliases,
      },
      geometry: dissolved,
    });
    if (def.aliases.length > 0) {
      aliases[def.name] = def.aliases;
    }
  }
  if (used.size !== 47) throw new Error(`Expected 47 Japanese prefectures used, got ${used.size}`);

  saveGeoJson('jpn-regions.geojson', features);

  return {
    id: 'jpn-regions',
    title: 'Japan: Regions (8)',
    category: 'subdivisions',
    format: 'map-polygon',
    countryOrRegion: 'Japan',
    geoJsonUrl: '/data/extra/jpn-regions.geojson',
    nameProperty: 'name',
    aliases,
    defaultCenter: [36.5, 138.0],
    defaultZoom: 5,
    totalItems: features.length,
    tags: ['JPN', 'regions', 'macro-regions'],
    verified: true,
  };
}

// ── 2. Vietnam Provinces — Post-2025 Merger (34) ───────────────────────────

function buildVietnam2025() {
  console.log('\n[2/7] Building Vietnam Provinces (Post-2025 Merger, 34)...');
  const vnm = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/adm1/vnm.geojson'), 'utf8'));

  const mergerDefs = [
    // 11 Unchanged
    { name: 'Hà Nội', nativeName: 'Thành phố Hà Nội', aliases: ['Hanoi', 'Ha Noi'], members: ['Hanoi'] },
    { name: 'Huế', nativeName: 'Thành phố Huế', aliases: ['Hue', 'Thua Thien Hue', 'Thừa Thiên Huế'], members: ['Thừa Thiên Huế'] },
    { name: 'Lai Châu', nativeName: 'Tỉnh Lai Châu', aliases: ['Lai Chau'], members: ['Lai Châu'] },
    { name: 'Điện Biên', nativeName: 'Tỉnh Điện Biên', aliases: ['Dien Bien'], members: ['Điện Biên'] },
    { name: 'Sơn La', nativeName: 'Tỉnh Sơn La', aliases: ['Son La'], members: ['Sơn La'] },
    { name: 'Lạng Sơn', nativeName: 'Tỉnh Lạng Sơn', aliases: ['Lang Son'], members: ['Lạng Sơn'] },
    { name: 'Quảng Ninh', nativeName: 'Tỉnh Quảng Ninh', aliases: ['Quang Ninh'], members: ['Quảng Ninh'] },
    { name: 'Thanh Hóa', nativeName: 'Tỉnh Thanh Hóa', aliases: ['Thanh Hoa'], members: ['Thanh Hóa'] },
    { name: 'Nghệ An', nativeName: 'Tỉnh Nghệ An', aliases: ['Nghe An'], members: ['Nghệ An'] },
    { name: 'Hà Tĩnh', nativeName: 'Tỉnh Hà Tĩnh', aliases: ['Ha Tinh'], members: ['Hà Tĩnh'] },
    { name: 'Cao Bằng', nativeName: 'Tỉnh Cao Bằng', aliases: ['Cao Bang'], members: ['Cao Bằng'] },
    // 23 Merged Units
    { name: 'Tuyên Quang', nativeName: 'Tỉnh Tuyên Quang', aliases: ['Tuyen Quang'], members: ['Hà Giang', 'Tuyên Quang'] },
    { name: 'Lào Cai', nativeName: 'Tỉnh Lào Cai', aliases: ['Lao Cai'], members: ['Lào Cai', 'Yên Bái'] },
    { name: 'Thái Nguyên', nativeName: 'Tỉnh Thái Nguyên', aliases: ['Thai Nguyen'], members: ['Thái Nguyên', 'Northeast Vietnam'] },
    { name: 'Phú Thọ', nativeName: 'Tỉnh Phú Thọ', aliases: ['Phu Tho'], members: ['Hòa Bình', 'Vĩnh Phúc', 'Phú Thọ'] },
    { name: 'Bắc Ninh', nativeName: 'Tỉnh Bắc Ninh', aliases: ['Bac Ninh'], members: ['Bắc Ninh', 'Bắc Giang'] },
    { name: 'Hưng Yên', nativeName: 'Tỉnh Hưng Yên', aliases: ['Hung Yen'], members: ['Red River Delta', 'Thái Bình'] },
    { name: 'Hải Phòng', nativeName: 'Thành phố Hải Phòng', aliases: ['Haiphong', 'Hai Phong'], members: ['Haiphong', 'Hải Dương'] },
    { name: 'Ninh Bình', nativeName: 'Tỉnh Ninh Bình', aliases: ['Ninh Binh'], members: ['Hà Nam', 'Nam Định', 'Ninh Bình'] },
    { name: 'Quảng Trị', nativeName: 'Tỉnh Quảng Trị', aliases: ['Quang Tri'], members: ['Quảng Bình', 'Quảng Trị'] },
    { name: 'Đà Nẵng', nativeName: 'Thành phố Đà Nẵng', aliases: ['Da Nang', 'Danang'], members: ['Da Nang', 'Quảng Nam'] },
    { name: 'Quảng Ngãi', nativeName: 'Tỉnh Quảng Ngãi', aliases: ['Quang Ngai'], members: ['Kon Tum', 'Quảng Ngãi'] },
    { name: 'Gia Lai', nativeName: 'Tỉnh Gia Lai', aliases: [], members: ['Gia Lai', 'Bình Định'] },
    { name: 'Đắk Lắk', nativeName: 'Tỉnh Đắk Lắk', aliases: ['Dak Lak', 'Dac Lac'], members: ['Đắk Lắk', 'Phú Yên'] },
    { name: 'Khánh Hòa', nativeName: 'Tỉnh Khánh Hòa', aliases: ['Khanh Hoa'], members: ['Ninh Thuận', 'Khánh Hòa'] },
    { name: 'Lâm Đồng', nativeName: 'Tỉnh Lâm Đồng', aliases: ['Lam Dong'], members: ['Lâm Đồng', 'Đắk Nông', 'Bình Thuận'] },
    { name: 'TP. Hồ Chí Minh', nativeName: 'Thành phố Hồ Chí Minh', aliases: ['Ho Chi Minh City', 'Ho Chi Minh', 'HCMC', 'Saigon', 'Hồ Chí Minh'], members: ['Ho Chi Minh', 'Bình Dương', 'Bà Rịa-Vũng Tàu'] },
    { name: 'Đồng Nai', nativeName: 'Tỉnh Đồng Nai', aliases: ['Dong Nai'], members: ['Đồng Nai', 'Bình Phước'] },
    { name: 'Tây Ninh', nativeName: 'Tỉnh Tây Ninh', aliases: ['Tay Ninh'], members: ['Tây Ninh', 'Long An'] },
    { name: 'Đồng Tháp', nativeName: 'Tỉnh Đồng Tháp', aliases: ['Dong Thap'], members: ['Đồng Tháp', 'Tiền Giang'] },
    { name: 'Vĩnh Long', nativeName: 'Tỉnh Vĩnh Long', aliases: ['Vinh Long'], members: ['Vĩnh Long', 'Bến Tre', 'Trà Vinh'] },
    { name: 'Cần Thơ', nativeName: 'Thành phố Cần Thơ', aliases: ['Can Tho'], members: ['Cần Thơ', 'Sóc Trăng', 'Hậu Giang'] },
    { name: 'An Giang', nativeName: 'Tỉnh An Giang', aliases: [], members: ['An Giang', 'Kiên Giang'] },
    { name: 'Cà Mau', nativeName: 'Tỉnh Cà Mau', aliases: ['Ca Mau'], members: ['Cà Mau', 'Bạc Liêu'] },
  ];

  const byName = new Map(vnm.features.map((f) => [f.properties.name, f.geometry]));
  const used = new Set();
  const features = [];
  const aliases = {};

  for (const def of mergerDefs) {
    const geoms = [];
    for (const m of def.members) {
      const g = byName.get(m);
      if (!g) throw new Error(`Missing Vietnam old province: ${m}`);
      geoms.push(g);
      used.add(m);
    }
    const dissolved = dissolveGeometries(geoms, 4, 0.0004);
    features.push({
      type: 'Feature',
      properties: {
        name: def.name,
        nativeName: def.nativeName,
      },
      geometry: dissolved,
    });
    if (def.aliases.length > 0) {
      aliases[def.name] = def.aliases;
    }
  }
  if (used.size !== 63) throw new Error(`Expected 63 Vietnam old provinces used, got ${used.size}`);
  if (features.length !== 34) throw new Error(`Expected 34 merged Vietnam units, got ${features.length}`);

  saveGeoJson('vnm-provinces-2025.geojson', features);

  return {
    id: 'vnm-provinces-2025',
    title: 'Vietnam: Provinces — Post-2025 Merger (34)',
    category: 'subdivisions',
    format: 'map-polygon',
    countryOrRegion: 'Vietnam',
    geoJsonUrl: '/data/extra/vnm-provinces-2025.geojson',
    nameProperty: 'name',
    aliases,
    defaultCenter: [16.0, 106.5],
    defaultZoom: 5,
    totalItems: features.length,
    tags: ['VNM', '1st-level-divisions', '2025-merger'],
    verified: true,
  };
}

// ── 3. Denmark Municipalities (98) ─────────────────────────────────────────

async function buildDenmarkMunicipalities() {
  console.log('\n[3/7] Building Denmark Municipalities (98)...');
  const url =
    'https://www.geoboundaries.org/data/snapshots/1c423398df24ddf6e730b116567d2181c9782778d0459c3f3b76ca2f9f12b6bc/gbOpen/DNK/ADM2/geoBoundaries-DNK-ADM2_simplified.geojson';
  const res = await fetch(url);
  if (!res.ok) throw new Error(`DNK ADM2 HTTP ${res.status}`);
  const adm2 = await res.json();

  const dnkAdm1 = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/adm1/dnk.geojson'), 'utf8'));
  const regions = dnkAdm1.features.map((f) => ({
    name: f.properties.name,
    geom: f.geometry,
    bbox: getBbox(f.geometry),
  }));

  const features = [];
  const aliases = {};
  for (const f of adm2.features) {
    const name = String(f.properties.shapeName || '').trim();
    const simp = simplifyGeometry(f.geometry, 0.002, 4, 0.00008);
    const widerRegion = assignWiderRegion(f.geometry, regions);
    features.push({
      type: 'Feature',
      properties: {
        name,
        widerRegion,
      },
      geometry: simp,
    });
    const al = new Set();
    const ascii = stripDiacritics(name);
    if (ascii !== name) al.add(ascii);
    if (name === 'Copenhagen') { al.add('København'); al.add('Kobenhavn'); }
    if (name === 'Aarhus') { al.add('Århus'); }
    if (name === 'Aalborg') { al.add('Ålborg'); }
    if (name === 'Aabenraa') { al.add('Åbenrå'); }
    if (al.size > 0) aliases[name] = [...al];
  }
  features.sort((a, b) => a.properties.name.localeCompare(b.properties.name, 'da'));
  if (features.length !== 98) throw new Error(`Expected 98 Danish municipalities, got ${features.length}`);

  saveGeoJson('dnk-municipalities.geojson', features);

  return {
    id: 'dnk-municipalities',
    title: 'Denmark: Municipalities / Kommuner (98)',
    category: 'niche-subdivisions',
    format: 'map-polygon',
    countryOrRegion: 'Denmark',
    geoJsonUrl: '/data/extra/dnk-municipalities.geojson',
    backgroundGeoJsonUrl: '/data/adm1/dnk.geojson',
    nameProperty: 'name',
    aliases,
    defaultCenter: [56.15, 10.4],
    defaultZoom: 7,
    totalItems: features.length,
    tags: ['DNK', '2nd-level-divisions', 'municipalities'],
    verified: true,
  };
}

// ── 4. Ivory Coast Regions & Autonomous Districts (33) ─────────────────────

async function buildIvoryCoastRegions() {
  console.log('\n[4/7] Building Ivory Coast Regions (33)...');
  const url =
    'https://www.geoboundaries.org/data/snapshots/1c423398df24ddf6e730b116567d2181c9782778d0459c3f3b76ca2f9f12b6bc/gbOpen/CIV/ADM2/geoBoundaries-CIV-ADM2_simplified.geojson';
  const res = await fetch(url);
  if (!res.ok) throw new Error(`CIV ADM2 HTTP ${res.status}`);
  const adm2 = await res.json();

  const civAdm1 = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/adm1/civ.geojson'), 'utf8'));
  const districts = civAdm1.features.map((f) => ({
    name: f.properties.name,
    geom: f.geometry,
    bbox: getBbox(f.geometry),
  }));

  const NAME_MAP = {
    'Agneby-Tiassa': ['Agnéby-Tiassa', ['Agneby-Tiassa']],
    'Bafing': ['Bafing', []],
    'Bagoue': ['Bagoué', ['Bagoue']],
    'Belier': ['Bélier', ['Belier']],
    'Bere': ['Béré', ['Bere']],
    'Bounkani': ['Bounkani', []],
    'Cavally': ['Cavally', []],
    "District Autonome D'Abidjan": ['Abidjan', ["District Autonome d'Abidjan", 'Abidjan Autonomous District']],
    'District Autonome De Yamoussoukro': ['Yamoussoukro', ['District Autonome de Yamoussoukro', 'Yamoussoukro Autonomous District']],
    'Folon': ['Folon', []],
    'Gbeke': ['Gbêkê', ['Gbeke']],
    'Gbokle': ['Gbôklé', ['Gbokle']],
    'Goh': ['Gôh', ['Goh']],
    'Gontougo': ['Gontougo', []],
    'Grands Ponts': ['Grands-Ponts', ['Grands Ponts']],
    'Guemon': ['Guémon', ['Guemon']],
    'Hambol': ['Hambol', []],
    'Haut-Sassandra': ['Haut-Sassandra', []],
    'Iffou': ['Iffou', []],
    'Indenie-Djuablin': ['Indénié-Djuablin', ['Indenie-Djuablin']],
    'Kabadougou': ['Kabadougou', []],
    'Loh-Djiboua': ['Lôh-Djiboua', ['Loh-Djiboua']],
    'Marahoue': ['Marahoué', ['Marahoue']],
    'Me': ['Mé', ['Me', 'La Mé']],
    'Nawa': ['Nawa', []],
    'Poro': ['Poro', []],
    'San Pedro': ['San-Pédro', ['San Pedro']],
    'Sud-Comoe': ['Sud-Comoé', ['Sud-Comoe']],
    'Tchologo': ['Tchologo', []],
    'Tonkpi': ['Tonkpi', []],
    'Worodougou': ['Worodougou', []],
    "N'Zi": ["N'Zi", ['Nzi']],
    'Moronou': ['Moronou', []],
  };

  const features = [];
  const aliases = {};
  for (const f of adm2.features) {
    const raw = String(f.properties.shapeName || '').trim();
    const mapped = NAME_MAP[raw];
    const name = mapped ? mapped[0] : raw;
    const al = mapped ? mapped[1] : [];
    const simp = simplifyGeometry(f.geometry, 0.004, 4, 0.0001);
    const widerRegion = assignWiderRegion(f.geometry, districts);
    features.push({
      type: 'Feature',
      properties: {
        name,
        widerRegion,
      },
      geometry: simp,
    });
    if (al.length > 0) aliases[name] = al;
  }
  features.sort((a, b) => a.properties.name.localeCompare(b.properties.name, 'fr'));
  if (features.length !== 33) throw new Error(`Expected 33 Ivory Coast units, got ${features.length}`);

  saveGeoJson('civ-regions.geojson', features);

  return {
    id: 'civ-regions',
    title: 'Ivory Coast: Regions & Autonomous Districts (33)',
    category: 'niche-subdivisions',
    format: 'map-polygon',
    countryOrRegion: 'Ivory Coast',
    geoJsonUrl: '/data/extra/civ-regions.geojson',
    backgroundGeoJsonUrl: '/data/adm1/civ.geojson',
    nameProperty: 'name',
    aliases,
    defaultCenter: [7.54, -5.55],
    defaultZoom: 6,
    totalItems: features.length,
    tags: ['CIV', '2nd-level-divisions', 'regions'],
    verified: true,
  };
}

// ── 5 & 6. Scotland Council Areas (32) & Wales Principal Areas (22) ────────

function buildScotlandAndWales() {
  console.log('\n[5-6/7] Building Scotland Council Areas (32) and Wales Principal Areas (22)...');
  const gbr = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/adm1/gbr.geojson'), 'utf8'));

  const scotFeats = gbr.features
    .filter((f) => f.properties.geonunit === 'Scotland')
    .map((f) => ({
      type: 'Feature',
      properties: { name: f.properties.name, country: 'Scotland' },
      geometry: f.geometry,
    }))
    .sort((a, b) => a.properties.name.localeCompare(b.properties.name, 'en'));

  if (scotFeats.length !== 32) throw new Error(`Expected 32 Scotland council areas, got ${scotFeats.length}`);
  saveGeoJson('gbr-scotland-councils.geojson', scotFeats);

  const scotAliases = {
    Edinburgh: ['City of Edinburgh'],
    Glasgow: ['Glasgow City'],
    Aberdeen: ['Aberdeen City'],
    Dundee: ['Dundee City'],
    'Outer Hebrides': ['Na h-Eileanan Siar', 'Eilean Siar', 'Western Isles'],
    'Orkney Islands': ['Orkney'],
    'Shetland Islands': ['Shetland'],
    'Argyll and Bute': ['Argyll & Bute'],
    'Dumfries and Galloway': ['Dumfries & Galloway'],
    'Perth and Kinross': ['Perth & Kinross'],
  };

  const scotQuiz = {
    id: 'gbr-scotland-councils',
    title: 'Scotland: Council Areas (32)',
    category: 'subdivisions',
    format: 'map-polygon',
    countryOrRegion: 'United Kingdom',
    geoJsonUrl: '/data/extra/gbr-scotland-councils.geojson',
    nameProperty: 'name',
    aliases: scotAliases,
    defaultCenter: [56.8, -4.2],
    defaultZoom: 6,
    totalItems: scotFeats.length,
    tags: ['GBR', 'UK-SCT', '1st-level-divisions', 'scotland'],
    verified: true,
  };

  const walesFeats = gbr.features
    .filter((f) => f.properties.geonunit === 'Wales')
    .map((f) => ({
      type: 'Feature',
      properties: { name: f.properties.name, country: 'Wales' },
      geometry: f.geometry,
    }))
    .sort((a, b) => a.properties.name.localeCompare(b.properties.name, 'en'));

  if (walesFeats.length !== 22) throw new Error(`Expected 22 Wales principal areas, got ${walesFeats.length}`);
  saveGeoJson('gbr-wales-principal.geojson', walesFeats);

  const walesAliases = {
    Anglesey: ['Isle of Anglesey', 'Ynys Môn', 'Ynys Mon'],
    Cardiff: ['Caerdydd'],
    Swansea: ['Abertawe'],
    Newport: ['Casnewydd'],
    Carmarthenshire: ['Sir Gaerfyrddin'],
    Pembrokeshire: ['Sir Benfro'],
    'Rhondda Cynon Taf': ['Rhondda Cynon Taff', 'RCT'],
    'Neath Port Talbot': ['Castell-nedd Port Talbot'],
    'Vale of Glamorgan': ['Bro Morgannwg'],
  };

  const walesQuiz = {
    id: 'gbr-wales-principal',
    title: 'Wales: Principal Areas (22)',
    category: 'subdivisions',
    format: 'map-polygon',
    countryOrRegion: 'United Kingdom',
    geoJsonUrl: '/data/extra/gbr-wales-principal.geojson',
    nameProperty: 'name',
    aliases: walesAliases,
    defaultCenter: [52.4, -3.7],
    defaultZoom: 7,
    totalItems: walesFeats.length,
    tags: ['GBR', 'UK-WLS', '1st-level-divisions', 'wales'],
    verified: true,
  };

  return [scotQuiz, walesQuiz];
}

// ── 7. England Historic Counties (39) from Historic Counties Trust KML ─────

function parseKmlCoordinates(coordStr) {
  const pts = [];
  const tokens = coordStr.trim().split(/\s+/);
  for (const tok of tokens) {
    const parts = tok.split(',');
    if (parts.length >= 2) {
      const lng = parseFloat(parts[0]);
      const lat = parseFloat(parts[1]);
      if (Number.isFinite(lng) && Number.isFinite(lat)) {
        pts.push([lng, lat]);
      }
    }
  }
  if (pts.length >= 3 && (pts[0][0] !== pts[pts.length - 1][0] || pts[0][1] !== pts[pts.length - 1][1])) {
    pts.push([pts[0][0], pts[0][1]]);
  }
  return pts;
}

function parseKmlPolygons(placemarkXml) {
  const polys = [];
  const polyRegex = /<Polygon\b[^>]*>([\s\S]*?)<\/Polygon>/gi;
  let pm;
  while ((pm = polyRegex.exec(placemarkXml)) !== null) {
    const polyXml = pm[1];
    const rings = [];
    const outerMatch = /<outerBoundaryIs>[\s\S]*?<coordinates>([\s\S]*?)<\/coordinates>[\s\S]*?<\/outerBoundaryIs>/i.exec(polyXml);
    if (outerMatch) {
      const outer = parseKmlCoordinates(outerMatch[1]);
      if (outer.length >= 4) rings.push(outer);
    }
    const innerRegex = /<innerBoundaryIs>[\s\S]*?<coordinates>([\s\S]*?)<\/coordinates>[\s\S]*?<\/innerBoundaryIs>/gi;
    let im;
    while ((im = innerRegex.exec(polyXml)) !== null) {
      const inner = parseKmlCoordinates(im[1]);
      if (inner.length >= 4) rings.push(inner);
    }
    if (rings.length > 0) polys.push(rings);
  }
  if (polys.length === 0) return null;
  if (polys.length === 1) return { type: 'Polygon', coordinates: polys[0] };
  return { type: 'MultiPolygon', coordinates: polys };
}

function buildEnglandHistoric() {
  console.log('\n[7/7] Building England Historic Counties (39)...');
  const kmlPath = path.join(os.tmpdir(), 'uk-hist', 'UKDefinitionA', 'UKDefinitionA.kml');
  if (!fs.existsSync(kmlPath)) {
    throw new Error(`Missing KML file at ${kmlPath}`);
  }
  const kml = fs.readFileSync(kmlPath, 'utf8');

  const ENGLAND_39 = [
    'Bedfordshire', 'Berkshire', 'Buckinghamshire', 'Cambridgeshire', 'Cheshire',
    'Cornwall', 'Cumberland', 'Derbyshire', 'Devon', 'Dorset',
    'County Durham', 'Essex', 'Gloucestershire', 'Hampshire', 'Herefordshire',
    'Hertfordshire', 'Huntingdonshire', 'Kent', 'Lancashire', 'Leicestershire',
    'Lincolnshire', 'Middlesex', 'Norfolk', 'Northamptonshire', 'Northumberland',
    'Nottinghamshire', 'Oxfordshire', 'Rutland', 'Shropshire', 'Somerset',
    'Staffordshire', 'Suffolk', 'Surrey', 'Sussex', 'Warwickshire',
    'Westmorland', 'Wiltshire', 'Worcestershire', 'Yorkshire',
  ];

  // KML uses "Durham" for County Durham
  const kmlToCanonical = new Map(ENGLAND_39.map((n) => [n, n]));
  kmlToCanonical.set('Durham', 'County Durham');

  const placemarkRegex = /<Placemark\b[^>]*>([\s\S]*?)<\/Placemark>/gi;
  const found = new Map();
  let m;
  while ((m = placemarkRegex.exec(kml)) !== null) {
    const pmXml = m[1];
    const nameMatch = /<name>([^<]+)<\/name>/i.exec(pmXml);
    if (!nameMatch) continue;
    const rawName = nameMatch[1].trim();
    const canonical = kmlToCanonical.get(rawName);
    if (!canonical) continue;
    const geom = parseKmlPolygons(pmXml);
    if (!geom) continue;
    const simp = simplifyGeometry(geom, 0.003, 4, 0.0001);
    found.set(canonical, simp);
  }

  const missing = ENGLAND_39.filter((n) => !found.has(n));
  if (missing.length > 0) {
    throw new Error(`Missing England historic counties from KML: ${missing.join(', ')}`);
  }

  const features = ENGLAND_39.map((name) => ({
    type: 'Feature',
    properties: { name, country: 'England' },
    geometry: found.get(name),
  }));

  saveGeoJson('gbr-england-historic.geojson', features);

  return {
    id: 'gbr-england-historic',
    title: 'England: Historic Counties (39)',
    category: 'niche-subdivisions',
    format: 'map-polygon',
    countryOrRegion: 'United Kingdom',
    geoJsonUrl: '/data/extra/gbr-england-historic.geojson',
    nameProperty: 'name',
    aliases: {
      'County Durham': ['Durham'],
      'Shropshire': ['Salop'],
      'Hampshire': ['Southamptonshire'],
      'Devon': ['Devonshire'],
      'Dorset': ['Dorsetshire'],
      'Somerset': ['Somersetshire'],
      'Rutland': ['Rutlandshire'],
    },
    defaultCenter: [52.8, -1.6],
    defaultZoom: 6,
    totalItems: features.length,
    tags: ['GBR', 'UK-ENG', 'historic-counties', 'england'],
    verified: true,
  };
}

// ── Main ───────────────────────────────────────────────────────────────────

async function main() {
  const quizzes = [];
  quizzes.push(buildJapanRegions());
  quizzes.push(buildVietnam2025());
  quizzes.push(await buildDenmarkMunicipalities());
  quizzes.push(await buildIvoryCoastRegions());
  quizzes.push(...buildScotlandAndWales());
  quizzes.push(buildEnglandHistoric());

  const outPath = path.join(ROOT, 'src', 'data', 'extraQuizzes.json');
  fs.writeFileSync(outPath, JSON.stringify(quizzes, null, 2));
  console.log(`\nWrote ${outPath} with ${quizzes.length} quizzes.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
