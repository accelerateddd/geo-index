import fs from 'node:fs';
import path from 'node:path';
import polygonClipping from 'polygon-clipping';

const ROOT = process.cwd();
const ADM1_DIR = path.join(ROOT, 'public', 'data', 'adm1');
const QUIZZES_PATH = path.join(ROOT, 'src', 'data', 'generatedAdm1Quizzes.json');

function roundCoords(coords) {
  if (!Array.isArray(coords)) return coords;
  if (typeof coords[0] === 'number') {
    return [Number(coords[0].toFixed(4)), Number(coords[1].toFixed(4))];
  }
  return coords.map(roundCoords);
}

function stripDiacritics(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/ł/g, 'l')
    .replace(/Ł/g, 'L')
    .replace(/ø/g, 'o')
    .replace(/Ø/g, 'O')
    .replace(/æ/g, 'ae')
    .replace(/Æ/g, 'Ae')
    .replace(/ß/g, 'ss');
}

function computeRingBBox(ring) {
  let minLon = 180, maxLon = -180, minLat = 90, maxLat = -90;
  for (const pt of ring) {
    if (pt[0] < minLon) minLon = pt[0];
    if (pt[0] > maxLon) maxLon = pt[0];
    if (pt[1] < minLat) minLat = pt[1];
    if (pt[1] > maxLat) maxLat = pt[1];
  }
  return { minLon, maxLon, minLat, maxLat };
}

function computeFeatureBBox(f) {
  let minLon = 180, maxLon = -180, minLat = 90, maxLat = -90;
  function walk(c) {
    if (!Array.isArray(c) || c.length === 0) return;
    if (typeof c[0] === 'number') {
      if (c[0] < minLon) minLon = c[0];
      if (c[0] > maxLon) maxLon = c[0];
      if (c[1] < minLat) minLat = c[1];
      if (c[1] > maxLat) maxLat = c[1];
      return;
    }
    for (const x of c) walk(x);
  }
  if (f.geometry && f.geometry.coordinates) walk(f.geometry.coordinates);
  return { minLon, maxLon, minLat, maxLat };
}

function bboxesIntersect(a, b, margin = 0.01) {
  return !(
    b.minLon > a.maxLon + margin ||
    b.maxLon < a.minLon - margin ||
    b.minLat > a.maxLat + margin ||
    b.maxLat < a.minLat - margin
  );
}

function isPointInRing(lon, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function isRingStrictlyInsideLake(candRing, lakeGeom) {
  if (!candRing || candRing.length < 3) return false;
  const idxs = [
    0,
    Math.floor(candRing.length / 4),
    Math.floor(candRing.length / 2),
    Math.floor((candRing.length * 3) / 4),
  ];
  const outerRings = [];
  if (lakeGeom.type === 'Polygon' && lakeGeom.coordinates[0]) {
    outerRings.push(lakeGeom.coordinates[0]);
  } else if (lakeGeom.type === 'MultiPolygon') {
    for (const poly of lakeGeom.coordinates) {
      if (poly[0]) outerRings.push(poly[0]);
    }
  }
  if (outerRings.length === 0) return false;

  for (const idx of idxs) {
    const pt = candRing[idx];
    if (!pt) continue;
    const insideAny = outerRings.some((extRing) => isPointInRing(pt[0], pt[1], extRing));
    if (!insideAny) return false;
  }
  return true;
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

function simplifyGeometry(geom, tol) {
  if (!geom) return geom;
  if (geom.type === 'Polygon') {
    return {
      type: 'Polygon',
      coordinates: geom.coordinates.map((r) => simplifyRing(r, tol)),
    };
  }
  if (geom.type === 'MultiPolygon') {
    return {
      type: 'MultiPolygon',
      coordinates: geom.coordinates.map((p) => p.map((r) => simplifyRing(r, tol))),
    };
  }
  return geom;
}

/**
 * Slightly insets a lake ring by ~0.00015 deg (~15m) toward its local window average
 * so that when we subtract the lake from ADM1 polygons, the lake water is 99.9% cut out
 * while leaving a microscopic 15m shoreline overlap so runtime `filterLakesIntersectingTerritory`
 * (`polygonClipping.intersection`) still detects the lake!
 */
function insetRingSlightly(ring, insetDeg = 0.00015) {
  if (!ring || ring.length < 4) return ring;
  const b = computeRingBBox(ring);
  const cx = (b.minLon + b.maxLon) / 2;
  const cy = (b.minLat + b.maxLat) / 2;
  return ring.map((pt) => {
    const dx = cx - pt[0];
    const dy = cy - pt[1];
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) return pt;
    const shift = Math.min(insetDeg, len * 0.02);
    return [
      Number((pt[0] + (dx / len) * shift).toFixed(4)),
      Number((pt[1] + (dy / len) * shift).toFixed(4)),
    ];
  });
}

function prepareLakeCutoutPolys(lakesFc, subdivisionsFc) {
  // Collect candidate island rings from subdivisions
  const candidateIslandRings = [];
  for (const f of subdivisionsFc.features) {
    const geom = f.geometry;
    if (!geom) continue;
    const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.type === 'MultiPolygon' ? geom.coordinates : [];
    for (const poly of polys) {
      if (poly && poly[0]) {
        const ring = poly[0];
        const bbox = computeRingBBox(ring);
        const area = Math.max(1e-8, (bbox.maxLon - bbox.minLon) * (bbox.maxLat - bbox.minLat));
        candidateIslandRings.push({ ring, bbox, area });
      }
    }
  }

  const lakePolys = [];
  for (const lf of lakesFc.features) {
    const geom = lf.geometry;
    if (!geom) continue;
    const lakeBBox = computeFeatureBBox(lf);
    const lakeArea = Math.max(1e-6, (lakeBBox.maxLon - lakeBBox.minLon) * (lakeBBox.maxLat - lakeBBox.minLat));

    const matchingIslands = candidateIslandRings.filter((cand) => {
      if (cand.area > lakeArea * 0.35) return false;
      const tol = 0.01;
      const inBBox =
        cand.bbox.minLon >= lakeBBox.minLon - tol &&
        cand.bbox.maxLon <= lakeBBox.maxLon + tol &&
        cand.bbox.minLat >= lakeBBox.minLat - tol &&
        cand.bbox.maxLat <= lakeBBox.maxLat + tol;
      if (!inBBox) return false;
      return isRingStrictlyInsideLake(cand.ring, geom);
    });

    const islandRings = matchingIslands.map((m) => m.ring);
    if (geom.type === 'Polygon') {
      const extInset = insetRingSlightly(geom.coordinates[0]);
      lakePolys.push({
        name: lf.properties?.name || 'Lake',
        bbox: lakeBBox,
        area: lakeArea,
        rawGeom: geom,
        coords: [[extInset, ...geom.coordinates.slice(1), ...islandRings]],
      });
    } else if (geom.type === 'MultiPolygon') {
      const coords = geom.coordinates.map((poly, idx) => {
        const extInset = insetRingSlightly(poly[0]);
        return idx === 0
          ? [extInset, ...poly.slice(1), ...islandRings]
          : [extInset, ...poly.slice(1)];
      });
      lakePolys.push({
        name: lf.properties?.name || 'Lake',
        bbox: lakeBBox,
        area: lakeArea,
        rawGeom: geom,
        coords,
      });
    }
  }
  return lakePolys;
}

function clipFeatureCollectionAgainstLakes(subdivisionsFc, lakesFc) {
  const overallBBox = { minLon: 180, maxLon: -180, minLat: 90, maxLat: -90 };
  for (const f of subdivisionsFc.features) {
    const b = computeFeatureBBox(f);
    if (b.minLon < overallBBox.minLon) overallBBox.minLon = b.minLon;
    if (b.maxLon > overallBBox.maxLon) overallBBox.maxLon = b.maxLon;
    if (b.minLat < overallBBox.minLat) overallBBox.minLat = b.minLat;
    if (b.maxLat > overallBBox.maxLat) overallBBox.maxLat = b.maxLat;
  }

  const localLakesFeatures = lakesFc.features.filter((lf) =>
    bboxesIntersect(overallBBox, computeFeatureBBox(lf), 0.1)
  );
  if (localLakesFeatures.length === 0) return { fc: subdivisionsFc, clippedCount: 0 };

  const lakePolys = prepareLakeCutoutPolys({ type: 'FeatureCollection', features: localLakesFeatures }, subdivisionsFc);
  let clippedCount = 0;

  const updatedFeatures = subdivisionsFc.features.map((f) => {
    const geom = f.geometry;
    if (!geom || (geom.type !== 'Polygon' && geom.type !== 'MultiPolygon')) return f;

    const fBBox = computeFeatureBBox(f);
    const overlappingLakes = lakePolys.filter((lp) => bboxesIntersect(fBBox, lp.bbox, 0.005));
    if (overlappingLakes.length === 0) return f;

    const inputPolys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
    const outputPolys = [];
    let modified = false;

    for (const singlePoly of inputPolys) {
      if (!singlePoly || !singlePoly[0]) continue;
      const ringBBox = computeRingBBox(singlePoly[0]);
      const ringArea = Math.max(1e-8, (ringBBox.maxLon - ringBBox.minLon) * (ringBBox.maxLat - ringBBox.minLat));

      // Check if this individual polygon component is an island strictly inside any overlapping lake
      const isIsland = overlappingLakes.some(
        (lp) => ringArea < lp.area * 0.35 && isRingStrictlyInsideLake(singlePoly[0], lp.rawGeom)
      );
      if (isIsland) {
        outputPolys.push(singlePoly);
        continue;
      }

      const relevantLakes = overlappingLakes.filter((lp) => bboxesIntersect(ringBBox, lp.bbox, 0.002));
      if (relevantLakes.length === 0) {
        outputPolys.push(singlePoly);
        continue;
      }

      try {
        const clips = relevantLakes.map((lp) => lp.coords);
        const diff = polygonClipping.difference([singlePoly], ...clips);
        if (!diff || diff.length === 0) {
          // Never delete a polygon component completely if it lies inside a lake
          outputPolys.push(singlePoly);
        } else {
          // Filter out tiny degenerate sliver artifacts (< 1e-7 deg^2) created along shared coastlines
          const validPieces = diff.filter((p) => {
            if (!p || !p[0] || p[0].length < 4) return false;
            const pb = computeRingBBox(p[0]);
            return (pb.maxLon - pb.minLon) * (pb.maxLat - pb.minLat) >= 1e-7;
          });
          if (validPieces.length > 0) {
            outputPolys.push(...validPieces.map(roundCoords));
            modified = true;
          } else {
            outputPolys.push(singlePoly);
          }
        }
      } catch {
        outputPolys.push(singlePoly);
      }
    }

    if (modified) clippedCount++;
    if (outputPolys.length === 0) return f;
    if (outputPolys.length === 1) {
      return {
        ...f,
        geometry: {
          type: 'Polygon',
          coordinates: outputPolys[0],
        },
      };
    }
    return {
      ...f,
      geometry: {
        type: 'MultiPolygon',
        coordinates: outputPolys,
      },
    };
  });

  return {
    fc: {
      type: 'FeatureCollection',
      features: updatedFeatures,
    },
    clippedCount,
  };
}

// ============================================================================
// TASK 1: Fix North Macedonia (80 post-2013 municipalities + 8 statistical regions)
// ============================================================================
const MKD_REGION_BY_MUNICIPALITY = {
  // Skopje (17)
  'Aerodrom': 'Skopje',
  'Aračinovo': 'Skopje',
  'Butel': 'Skopje',
  'Čair': 'Skopje',
  'Centar': 'Skopje',
  'Čučer-Sandevo': 'Skopje',
  'Gazi Baba': 'Skopje',
  'Gjorče Petrov': 'Skopje',
  'Ilinden': 'Skopje',
  'Karpoš': 'Skopje',
  'Kisela Voda': 'Skopje',
  'Petrovec': 'Skopje',
  'Saraj': 'Skopje',
  'Sopište': 'Skopje',
  'Studeničani': 'Skopje',
  'Šuto Orizari': 'Skopje',
  'Zelenikovo': 'Skopje',
  // Eastern (11)
  'Berovo': 'Eastern',
  'Češinovo-Obleševo': 'Eastern',
  'Delčevo': 'Eastern',
  'Karbinci': 'Eastern',
  'Kočani': 'Eastern',
  'Makedonska Kamenica': 'Eastern',
  'Pehčevo': 'Eastern',
  'Probištip': 'Eastern',
  'Štip': 'Eastern',
  'Vinica': 'Eastern',
  'Zrnovci': 'Eastern',
  // Northeastern (6)
  'Kratovo': 'Northeastern',
  'Kriva Palanka': 'Northeastern',
  'Kumanovo': 'Northeastern',
  'Lipkovo': 'Northeastern',
  'Rankovce': 'Northeastern',
  'Staro Nagoričane': 'Northeastern',
  // Pelagonia (9)
  'Bitola': 'Pelagonia',
  'Demir Hisar': 'Pelagonia',
  'Dolneni': 'Pelagonia',
  'Krivogaštani': 'Pelagonia',
  'Kruševo': 'Pelagonia',
  'Mogila': 'Pelagonia',
  'Novaci': 'Pelagonia',
  'Prilep': 'Pelagonia',
  'Resen': 'Pelagonia',
  // Polog (9)
  'Bogovinje': 'Polog',
  'Brvenica': 'Polog',
  'Gostivar': 'Polog',
  'Jegunovce': 'Polog',
  'Mavrovo and Rostuša': 'Polog',
  'Tearce': 'Polog',
  'Tetovo': 'Polog',
  'Vrapčište': 'Polog',
  'Želino': 'Polog',
  // Southeastern (10)
  'Bogdanci': 'Southeastern',
  'Bosilovo': 'Southeastern',
  'Dojran': 'Southeastern',
  'Gevgelija': 'Southeastern',
  'Konče': 'Southeastern',
  'Novo Selo': 'Southeastern',
  'Radoviš': 'Southeastern',
  'Strumica': 'Southeastern',
  'Valandovo': 'Southeastern',
  'Vasilevo': 'Southeastern',
  // Southwestern (9)
  'Centar Župa': 'Southwestern',
  'Debar': 'Southwestern',
  'Debarca': 'Southwestern',
  'Kičevo': 'Southwestern',
  'Makedonski Brod': 'Southwestern',
  'Ohrid': 'Southwestern',
  'Plasnica': 'Southwestern',
  'Struga': 'Southwestern',
  'Vevčani': 'Southwestern',
  // Vardar (9)
  'Čaška': 'Vardar',
  'Demir Kapija': 'Vardar',
  'Gradsko': 'Vardar',
  'Kavadarci': 'Vardar',
  'Lozovo': 'Vardar',
  'Negotino': 'Vardar',
  'Rosoman': 'Vardar',
  'Sveti Nikole': 'Vardar',
  'Veles': 'Vardar',
};

function fixNorthMacedonia(lakesFc, quizzes) {
  console.log('Fixing North Macedonia (mkd.geojson & mkd-adm1-clean.geojson)...');
  const mkdPath = path.join(ADM1_DIR, 'mkd.geojson');
  const rawMkd = JSON.parse(fs.readFileSync(mkdPath, 'utf8'));

  const kicevoParts = ['Kičevo', 'Drugovo', 'Oslomej', 'Vraneštica', 'Zajas'];
  const kicevoFeats = rawMkd.features.filter((f) => kicevoParts.includes(f.properties.name));
  const otherFeats = rawMkd.features.filter((f) => !kicevoParts.includes(f.properties.name));

  let kicevoFeature;
  if (kicevoFeats.length > 1) {
    const geoms = kicevoFeats.map((f) =>
      f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
    );
    const merged = polygonClipping.union(...geoms);
    kicevoFeature = {
      type: 'Feature',
      properties: {
        name: 'Kičevo',
        name_local: 'Kičevo',
        name_alt: 'Kicevo',
        postal: 'KH',
        type_en: 'Municipality',
        region: 'Southwestern',
        region_sub: '',
        geonunit: 'North Macedonia',
      },
      geometry: {
        type: merged.length === 1 ? 'Polygon' : 'MultiPolygon',
        coordinates: roundCoords(merged.length === 1 ? merged[0] : merged),
      },
    };
  } else {
    kicevoFeature = kicevoFeats[0];
  }

  const all80 = [...otherFeats, kicevoFeature].map((f) => {
    let name = f.properties.name;
    if (name === 'Skopje') name = 'Petrovec';
    const region = MKD_REGION_BY_MUNICIPALITY[name] || f.properties.region || 'Skopje';
    return {
      type: 'Feature',
      properties: {
        ...f.properties,
        name,
        name_local: name,
        type_en: 'Municipality',
        region,
        geonunit: 'North Macedonia',
      },
      geometry: f.geometry,
    };
  });

  all80.sort((a, b) => a.properties.name.localeCompare(b.properties.name));

  const clippedMkd = clipFeatureCollectionAgainstLakes(
    { type: 'FeatureCollection', features: all80 },
    lakesFc
  ).fc;

  fs.writeFileSync(mkdPath, JSON.stringify(clippedMkd));
  console.log(`  -> Wrote mkd.geojson with ${clippedMkd.features.length} municipalities`);

  // Also rebuild mkd-adm1-clean.geojson (8 Statistical Regions) from the 80 clipped municipalities
  const byRegion = new Map();
  for (const f of clippedMkd.features) {
    const reg = f.properties.region;
    if (!byRegion.has(reg)) byRegion.set(reg, []);
    byRegion.get(reg).push(
      f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
    );
  }
  const regionFeatures = [];
  for (const [regName, geoms] of byRegion.entries()) {
    const u = polygonClipping.union(...geoms);
    regionFeatures.push({
      type: 'Feature',
      properties: { name: regName },
      geometry: {
        type: u.length === 1 ? 'Polygon' : 'MultiPolygon',
        coordinates: roundCoords(u.length === 1 ? u[0] : u),
      },
    });
  }
  regionFeatures.sort((a, b) => a.properties.name.localeCompare(b.properties.name));
  fs.writeFileSync(
    path.join(ADM1_DIR, 'mkd-adm1-clean.geojson'),
    JSON.stringify({ type: 'FeatureCollection', features: regionFeatures })
  );

  // Build clean aliases for North Macedonia
  const mkdAliases = {};
  for (const f of clippedMkd.features) {
    const n = f.properties.name;
    const set = new Set();
    const ascii = stripDiacritics(n);
    if (ascii !== n) set.add(ascii);
    if (n.includes('-')) {
      set.add(n.replace(/-/g, ' '));
      set.add(ascii.replace(/-/g, ' '));
    }
    if (n === 'Mavrovo and Rostuša') {
      set.add('Mavrovo and Rostusa');
      set.add('Mavrovo i Rostuša');
      set.add('Mavrovo i Rostusa');
      set.add('Mavrovo-Rostuša');
      set.add('Mavrovo-Rostusa');
      set.add('Mavrovo');
    }
    if (n === 'Makedonski Brod') set.add('Brod');
    if (n === 'Makedonska Kamenica') set.add('Kamenica');
    if (n === 'Gjorče Petrov') set.add('Gorce Petrov');
    if (n === 'Čučer-Sandevo') set.add('Cucer-Sandevo');
    if (n === 'Češinovo-Obleševo') set.add('Cesinovo-Oblesevo');
    if (set.size > 0) mkdAliases[n] = Array.from(set);
  }

  const qMkd2 = quizzes.find((q) => q.id === 'mkd-adm2-names');
  if (qMkd2) {
    qMkd2.title = 'North Macedonia: Municipalities (80)';
    qMkd2.countryOrRegion = 'North Macedonia';
    qMkd2.totalItems = 80;
    qMkd2.aliases = mkdAliases;
  }
  const qMkd1 = quizzes.find((q) => q.id === 'mkd-adm1-regions');
  if (qMkd1) {
    qMkd1.title = 'North Macedonia: Statistical Regions (8)';
    qMkd1.countryOrRegion = 'North Macedonia';
    qMkd1.totalItems = 8;
    qMkd1.aliases = {
      'Eastern': ['East'],
      'Northeastern': ['Northeast', 'North-Eastern'],
      'Southeastern': ['Southeast', 'South-Eastern'],
      'Southwestern': ['Southwest', 'South-Western'],
    };
  }
}

// ============================================================================
// TASK 4: Upgrade Coarse / Outdated ADM1 & ADM2 Datasets via geoBoundaries & Fixes
// ============================================================================
async function fetchGeoBoundaries(iso3, level = 'ADM1', useFull = false) {
  const apiUrl = `https://www.geoboundaries.org/api/current/gbOpen/${iso3}/${level}/`;
  const metaRes = await fetch(apiUrl);
  if (!metaRes.ok) throw new Error(`geoBoundaries API failed for ${iso3} ${level}: ${metaRes.status}`);
  const meta = await metaRes.json();
  const gjUrl = useFull ? meta.gjDownloadURL : (meta.simplifiedGeometryGeoJSON || meta.gjDownloadURL);
  const gjRes = await fetch(gjUrl);
  if (!gjRes.ok) throw new Error(`geoBoundaries GeoJSON failed for ${iso3} ${level}: ${gjRes.status}`);
  return await gjRes.json();
}

function buildAutoAliases(names, extraAliases = {}) {
  const out = {};
  for (const name of names) {
    const set = new Set(extraAliases[name] || []);
    const ascii = stripDiacritics(name);
    if (ascii !== name) set.add(ascii);
    if (name.includes('-')) {
      set.add(name.replace(/-/g, ' '));
      set.add(ascii.replace(/-/g, ' '));
    }
    set.delete(name);
    if (set.size > 0) out[name] = Array.from(set);
  }
  return out;
}

async function upgradeAdm1Datasets(lakesFc, quizzes) {
  // 1. CROATIA (hrv.geojson -> 21 counties including Zagreb City)
  console.log('Upgrading Croatia (hrv.geojson -> 21 counties)...');
  const hrvGb = await fetchGeoBoundaries('HRV', 'ADM1', false);
  const HRV_NAME_MAP = {
    'City of Zagreb': 'Zagreb City',
    'Zadar County': 'Zadar',
  };
  const hrvExtraAliases = {
    'Zagreb City': ['City of Zagreb', 'Grad Zagreb'],
    'Zagreb County': ['Zagrebačka', 'Zagreb'],
    'Primorje-Gorski Kotar': ['Primorje-Gorski', 'Primorsko-goranska'],
    'Istria': ['Istra', 'Istarska'],
    'Split-Dalmatia': ['Splitsko-dalmatinska'],
    'Dubrovnik-Neretva': ['Dubrovačko-neretvanska'],
    'Šibenik-Knin': ['Sibenik-Knin', 'Šibensko-kninska'],
    'Zadar': ['Zadar County', 'Zadarska'],
    'Lika-Senj': ['Ličko-senjska'],
    'Karlovac': ['Karlovačka'],
    'Sisak-Moslavina': ['Sisačko-moslavačka'],
    'Krapina-Zagorje': ['Krapinsko-zagorska'],
    'Varaždin': ['Varazdin', 'Varaždinska'],
    'Međimurje': ['Medjimurje', 'Medimurje', 'Međimurska'],
    'Koprivnica-Križevci': ['Koprivnica-Krizevci', 'Koprivničko-križevačka'],
    'Bjelovar-Bilogora': ['Bjelovarsko-bilogorska'],
    'Virovitica-Podravina': ['Virovitičko-podravska'],
    'Požega-Slavonia': ['Pozega-Slavonia', 'Požeško-slavonska'],
    'Brod-Posavina': ['Brodsko-posavska'],
    'Osijek-Baranja': ['Osječko-baranjska'],
    'Vukovar-Syrmia': ['Vukovar-Srijem', 'Vukovarsko-srijemska'],
  };
  const hrvFeatures = hrvGb.features.map((f) => {
    const raw = f.properties.shapeName;
    const name = HRV_NAME_MAP[raw] || raw;
    return {
      type: 'Feature',
      properties: { name, type_en: name === 'Zagreb City' ? 'City' : 'County', geonunit: 'Croatia' },
      geometry: simplifyGeometry(f.geometry, 0.0005),
    };
  });
  hrvFeatures.sort((a, b) => a.properties.name.localeCompare(b.properties.name));
  fs.writeFileSync(path.join(ADM1_DIR, 'hrv.geojson'), JSON.stringify({ type: 'FeatureCollection', features: hrvFeatures }));
  const qHrv = quizzes.find((q) => q.id === 'hrv-adm1');
  if (qHrv) {
    qHrv.title = 'Croatia: Counties (21)';
    qHrv.totalItems = 21;
    qHrv.aliases = buildAutoAliases(hrvFeatures.map((f) => f.properties.name), hrvExtraAliases);
  }

  // 2. AUSTRIA (aut.geojson -> 9 states with crisp borders)
  console.log('Upgrading Austria (aut.geojson -> 9 states)...');
  const autGb = await fetchGeoBoundaries('AUT', 'ADM1', false);
  const AUT_NAME_MAP = {
    'Burgenland': 'Burgenland',
    'Kärnten': 'Carinthia',
    'Niederösterreich': 'Lower Austria',
    'Oberösterreich': 'Upper Austria',
    'Salzburg': 'Salzburg',
    'Steiermark': 'Styria',
    'Tirol': 'Tyrol',
    'Vorarlberg': 'Vorarlberg',
    'Wien': 'Vienna',
  };
  const autExtraAliases = {
    'Carinthia': ['Kärnten', 'Karnten'],
    'Lower Austria': ['Niederösterreich', 'Niederoesterreich', 'Niederosterreich'],
    'Upper Austria': ['Oberösterreich', 'Oberoesterreich', 'Oberosterreich'],
    'Styria': ['Steiermark'],
    'Tyrol': ['Tirol'],
    'Vienna': ['Wien'],
  };
  const autFeatures = autGb.features.map((f) => {
    const raw = f.properties.shapeName;
    const name = AUT_NAME_MAP[raw] || raw;
    return {
      type: 'Feature',
      properties: { name, name_local: raw, type_en: 'State', geonunit: 'Austria' },
      geometry: simplifyGeometry(f.geometry, 0.0005),
    };
  });
  autFeatures.sort((a, b) => a.properties.name.localeCompare(b.properties.name));
  fs.writeFileSync(path.join(ADM1_DIR, 'aut.geojson'), JSON.stringify({ type: 'FeatureCollection', features: autFeatures }));
  const qAut = quizzes.find((q) => q.id === 'aut-adm1');
  if (qAut) {
    qAut.title = 'Austria: States (9)';
    qAut.totalItems = 9;
    qAut.aliases = buildAutoAliases(autFeatures.map((f) => f.properties.name), autExtraAliases);
  }

  // 3. HUNGARY (hun-adm1-clean.geojson -> 19 counties + Budapest = 20)
  console.log('Upgrading Hungary (hun-adm1-clean.geojson -> 20 counties & capital)...');
  const hunFull = JSON.parse(fs.readFileSync(path.join(ADM1_DIR, 'hun.geojson'), 'utf8'));
  const hunClean = JSON.parse(fs.readFileSync(path.join(ADM1_DIR, 'hun-adm1-clean.geojson'), 'utf8'));
  const budapestFeat = hunFull.features.find((f) => f.properties.name === 'Budapest');
  if (budapestFeat && !hunClean.features.some((f) => f.properties.name === 'Budapest')) {
    const budMp =
      budapestFeat.geometry.type === 'Polygon'
        ? [budapestFeat.geometry.coordinates]
        : budapestFeat.geometry.coordinates;
    const updatedHunFeatures = hunClean.features.map((f) => {
      if (f.properties.name !== 'Pest') return f;
      const pestMp =
        f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
      const diff = polygonClipping.difference(pestMp, budMp);
      return {
        ...f,
        geometry: {
          type: diff.length === 1 ? 'Polygon' : 'MultiPolygon',
          coordinates: roundCoords(diff.length === 1 ? diff[0] : diff),
        },
      };
    });
    updatedHunFeatures.push({
      type: 'Feature',
      properties: { name: 'Budapest' },
      geometry: {
        type: budapestFeat.geometry.type,
        coordinates: roundCoords(budapestFeat.geometry.coordinates),
      },
    });
    updatedHunFeatures.sort((a, b) => a.properties.name.localeCompare(b.properties.name));
    fs.writeFileSync(
      path.join(ADM1_DIR, 'hun-adm1-clean.geojson'),
      JSON.stringify({ type: 'FeatureCollection', features: updatedHunFeatures })
    );
    const qHun = quizzes.find((q) => q.id === 'hun-counties');
    if (qHun) {
      qHun.title = 'Hungary: Counties & Capital (20)';
      qHun.totalItems = 20;
      qHun.aliases = buildAutoAliases(
        updatedHunFeatures.map((f) => f.properties.name),
        qHun.aliases || {}
      );
    }
  }

  // 4. MONTENEGRO (mne.geojson -> 23 high-res municipalities)
  console.log('Upgrading Montenegro (mne.geojson -> 23 municipalities)...');
  const mneGb = await fetchGeoBoundaries('MNE', 'ADM1', true);
  const mneFeatures = mneGb.features.map((f) => {
    const name = String(f.properties.shapeName || '').replace(/\s+Municipality$/i, '').trim();
    return {
      type: 'Feature',
      properties: { name, type_en: 'Municipality', geonunit: 'Montenegro' },
      geometry: simplifyGeometry(f.geometry, 0.0007),
    };
  });
  mneFeatures.sort((a, b) => a.properties.name.localeCompare(b.properties.name));
  fs.writeFileSync(path.join(ADM1_DIR, 'mne.geojson'), JSON.stringify({ type: 'FeatureCollection', features: mneFeatures }));
  const qMne = quizzes.find((q) => q.id === 'mne-adm1');
  if (qMne) {
    qMne.title = 'Montenegro: Municipalities (23)';
    qMne.totalItems = 23;
    qMne.aliases = buildAutoAliases(mneFeatures.map((f) => f.properties.name), qMne.aliases || {});
  }

  // 5. BULGARIA (bgr.geojson -> 28 provinces including Sofia City)
  console.log('Upgrading Bulgaria (bgr.geojson -> 28 provinces)...');
  const bgrGb = await fetchGeoBoundaries('BGR', 'ADM1', false);
  const bgrExtraAliases = {
    'Sofia City': ['Sofia-Grad', 'Grad Sofiya', 'Sofiya-Grad', 'Stolichna'],
    'Sofia': ['Sofia Province', 'Sofiyska', 'Sofiyska oblast'],
    'Veliko Tarnovo': ['Veliko Turnovo'],
    'Kardzhali': ['Kurdzhali', 'Kardjali'],
    'Targovishte': ['Turgovishte'],
    'Pazardzhik': ['Pazardjik'],
    'Dobrich': ['Tolbukhin'],
    'Montana': ['Mikhaylovgrad'],
  };
  const bgrFeatures = bgrGb.features.map((f) => {
    const name = String(f.properties.shapeName || '').trim();
    return {
      type: 'Feature',
      properties: { name, type_en: 'Province', geonunit: 'Bulgaria' },
      geometry: simplifyGeometry(f.geometry, 0.0005),
    };
  });
  bgrFeatures.sort((a, b) => a.properties.name.localeCompare(b.properties.name));
  fs.writeFileSync(path.join(ADM1_DIR, 'bgr.geojson'), JSON.stringify({ type: 'FeatureCollection', features: bgrFeatures }));
  const qBgr = quizzes.find((q) => q.id === 'bgr-adm1');
  if (qBgr) {
    qBgr.title = 'Bulgaria: Provinces (28)';
    qBgr.totalItems = 28;
    qBgr.aliases = buildAutoAliases(bgrFeatures.map((f) => f.properties.name), { ...(qBgr.aliases || {}), ...bgrExtraAliases });
  }

  // 6. KOSOVO (kos.geojson -> 38 municipalities, removing Plužine error)
  console.log('Upgrading Kosovo (kos.geojson -> 38 municipalities)...');
  const xkxGb = await fetchGeoBoundaries('XKX', 'ADM2', false);
  const XKX_NAME_MAP = {
    'Gracanica': 'Graçanica',
    'Han i Elezit': 'Hani i Elezit',
  };
  const xkxExtraAliases = {
    'Deçan': ['Decan', 'Dečani', 'Decani'],
    'Dragash': ['Dragaš'],
    'Drenas': ['Glogovac', 'Gllogoc'],
    'Ferizaj': ['Uroševac', 'Urosevac'],
    'Fushë Kosovë': ['Fushe Kosove', 'Kosovo Polje'],
    'Gjakova': ['Gjakovë', 'Đakovica', 'Djakovica'],
    'Gjilan': ['Gnjilane'],
    'Graçanica': ['Gracanica', 'Gračanica'],
    'Hani i Elezit': ['Han i Elezit', 'Elez Han', 'Đeneral Janković', 'Djeneral Jankovic'],
    'Istog': ['Istok', 'Burim'],
    'Kaçanik': ['Kacanik', 'Kačanik'],
    'Kamenica': ['Kamenicë', 'Kosovska Kamenica', 'Dardana'],
    'Klina': ['Klinë'],
    'Kllokot': ['Klokot'],
    'Leposaviq': ['Leposavić', 'Leposavic'],
    'Lipjan': ['Lipljan'],
    'Malisheva': ['Malishevë', 'Mališevo', 'Malisevo'],
    'Mamusha': ['Mamushë', 'Mamuša'],
    'Mitrovica': ['Mitrovicë', 'Kosovska Mitrovica', 'South Mitrovica'],
    'North Mitrovica': ['Severna Kosovska Mitrovica', 'Mitrovica Veriore'],
    'Novobërdë': ['Novoberde', 'Novo Brdo', 'Artana'],
    'Obiliq': ['Obilić', 'Obilic', 'Kastriot'],
    'Partesh': ['Parteš'],
    'Peja': ['Pejë', 'Peć', 'Pec'],
    'Podujeva': ['Podujevë', 'Podujevo', 'Besiana'],
    'Pristina': ['Prishtina', 'Prishtinë', 'Priština'],
    'Rahovec': ['Orahovac'],
    'Ranillug': ['Ranilug'],
    'Shtërpcë': ['Shterpce', 'Štrpce', 'Strpce'],
    'Shtime': ['Štimlje', 'Stimlje'],
    'Skenderaj': ['Srbica'],
    'Suhareka': ['Suharekë', 'Suva Reka', 'Theranda'],
    'Viti': ['Vitia', 'Vitina'],
    'Vushtrri': ['Vučitrn', 'Vucitrn'],
  };
  const xkxFeatures = xkxGb.features.map((f) => {
    const raw = String(f.properties.shapeName || '').replace(/^Municipality of\s+/i, '').trim();
    const name = XKX_NAME_MAP[raw] || raw;
    return {
      type: 'Feature',
      properties: { name, type_en: 'Municipality', geonunit: 'Kosovo' },
      geometry: simplifyGeometry(f.geometry, 0.0005),
    };
  });
  xkxFeatures.sort((a, b) => a.properties.name.localeCompare(b.properties.name));
  fs.writeFileSync(path.join(ADM1_DIR, 'kos.geojson'), JSON.stringify({ type: 'FeatureCollection', features: xkxFeatures }));
  const qKos = quizzes.find((q) => q.id === 'kos-adm1');
  if (qKos) {
    qKos.title = 'Kosovo: Municipalities (38)';
    qKos.totalItems = 38;
    qKos.aliases = buildAutoAliases(xkxFeatures.map((f) => f.properties.name), xkxExtraAliases);
  }

  // 7. BELGIUM (bel.geojson -> 11 provinces & Brussels with crisp borders)
  console.log('Upgrading Belgium (bel.geojson -> 11 provinces & Brussels)...');
  const belGb = await fetchGeoBoundaries('BEL', 'ADM2', false);
  const BEL_NAME_MAP = {
    'Antwerpen': 'Antwerp',
    'Brussels': 'Brussels',
    'Henegouwen': 'Hainaut',
    'Limburg': 'Limburg',
    'Luik': 'Liège',
    'Luxemburg': 'Luxembourg',
    'Namen': 'Namur',
    'Oost-Vlaanderen': 'East Flanders',
    'Vlaams-Brabant': 'Flemish Brabant',
    'Waals-Brabant': 'Walloon Brabant',
    'West-Vlaanderen': 'West Flanders',
  };
  const belExtraAliases = {
    'Antwerp': ['Antwerpen', 'Anvers'],
    'Brussels': ['Bruxelles', 'Brussel', 'Brussels-Capital Region'],
    'East Flanders': ['Oost-Vlaanderen', 'Flandre-Orientale'],
    'West Flanders': ['West-Vlaanderen', 'Flandre-Occidentale'],
    'Flemish Brabant': ['Vlaams-Brabant', 'Brabant flamand'],
    'Walloon Brabant': ['Waals-Brabant', 'Brabant wallon'],
    'Hainaut': ['Henegouwen'],
    'Liège': ['Liege', 'Luik', 'Lüttich'],
    'Limburg': ['Limbourg'],
    'Luxembourg': ['Luxemburg'],
    'Namur': ['Namen'],
  };
  const belFeatures = belGb.features.map((f) => {
    const raw = f.properties.shapeName;
    const name = BEL_NAME_MAP[raw] || raw;
    return {
      type: 'Feature',
      properties: { name, type_en: 'Province', geonunit: 'Belgium' },
      geometry: simplifyGeometry(f.geometry, 0.0005),
    };
  });
  belFeatures.sort((a, b) => a.properties.name.localeCompare(b.properties.name));
  fs.writeFileSync(path.join(ADM1_DIR, 'bel.geojson'), JSON.stringify({ type: 'FeatureCollection', features: belFeatures }));
  const qBel = quizzes.find((q) => q.id === 'bel-adm1');
  if (qBel) {
    qBel.title = 'Belgium: Provinces & Brussels (11)';
    qBel.totalItems = 11;
    qBel.aliases = buildAutoAliases(belFeatures.map((f) => f.properties.name), belExtraAliases);
  }

  // 8. SWITZERLAND (che.geojson -> 26 cantons with crisp borders)
  console.log('Upgrading Switzerland (che.geojson -> 26 cantons)...');
  const cheGb = await fetchGeoBoundaries('CHE', 'ADM1', false);
  const CHE_NAME_MAP = {
    'Genève': 'Geneva',
    'Graubünden': 'Grisons',
    'Luzern': 'Lucerne',
  };
  const cheExtraAliases = {
    'Geneva': ['Genève', 'Geneve', 'Genf'],
    'Grisons': ['Graubünden', 'Graubunden', 'Grigioni'],
    'Lucerne': ['Luzern'],
    'Zürich': ['Zurich'],
    'Bern': ['Berne'],
    'Fribourg': ['Freiburg'],
    'Neuchâtel': ['Neuchatel'],
    'St. Gallen': ['Saint Gallen', 'St Gallen', 'Sankt Gallen'],
    'Valais': ['Wallis'],
    'Ticino': ['Tessin'],
    'Vaud': ['Waadt'],
    'Basel-Stadt': ['Basel City', 'Bâle-Ville'],
    'Basel-Landschaft': ['Basel Country', 'Basel-Land', 'Bâle-Campagne'],
    'Appenzell Ausserrhoden': ['Appenzell Outer Rhodes'],
    'Appenzell Innerrhoden': ['Appenzell Inner Rhodes'],
  };
  const cheFeatures = cheGb.features.map((f) => {
    const raw = f.properties.shapeName;
    const name = CHE_NAME_MAP[raw] || raw;
    return {
      type: 'Feature',
      properties: { name, name_local: raw, type_en: 'Canton', geonunit: 'Switzerland' },
      geometry: simplifyGeometry(f.geometry, 0.0005),
    };
  });
  cheFeatures.sort((a, b) => a.properties.name.localeCompare(b.properties.name));
  fs.writeFileSync(path.join(ADM1_DIR, 'che.geojson'), JSON.stringify({ type: 'FeatureCollection', features: cheFeatures }));
  const qChe = quizzes.find((q) => q.id === 'che-adm1');
  if (qChe) {
    qChe.title = 'Switzerland: Cantons (26)';
    qChe.totalItems = 26;
    qChe.aliases = buildAutoAliases(cheFeatures.map((f) => f.properties.name), { ...(qChe.aliases || {}), ...cheExtraAliases });
  }

  // 9. POLAND (pol.geojson -> 16 voivodeships with crisp borders)
  console.log('Upgrading Poland (pol.geojson -> 16 voivodeships)...');
  const polGb = await fetchGeoBoundaries('POL', 'ADM1', false);
  const POL_NAME_MAP = {
    'Subcarpathian Voivodeship': 'Podkarpackie Voivodeship',
  };
  const polExtraAliases = {
    'Greater Poland Voivodeship': ['Greater Poland', 'Wielkopolskie', 'Wielkopolska'],
    'Kuyavian-Pomeranian Voivodeship': ['Kuyavian-Pomeranian', 'Kujawsko-Pomorskie', 'Kuyavia-Pomerania'],
    'Lesser Poland Voivodeship': ['Lesser Poland', 'Małopolskie', 'Malopolskie', 'Malopolska'],
    'Lower Silesian Voivodeship': ['Lower Silesia', 'Lower Silesian', 'Dolnośląskie', 'Dolnoslaskie'],
    'Lublin Voivodeship': ['Lublin', 'Lubelskie'],
    'Lubusz Voivodeship': ['Lubusz', 'Lubuskie'],
    'Masovian Voivodeship': ['Masovia', 'Masovian', 'Mazowieckie', 'Mazovia'],
    'Opole Voivodeship': ['Opole', 'Opolskie'],
    'Podkarpackie Voivodeship': ['Podkarpackie', 'Subcarpathia', 'Subcarpathian', 'Subcarpathian Voivodeship'],
    'Podlaskie Voivodeship': ['Podlaskie', 'Podlachia', 'Podlasie'],
    'Pomeranian Voivodeship': ['Pomerania', 'Pomeranian', 'Pomorskie'],
    'Silesian Voivodeship': ['Silesia', 'Silesian', 'Śląskie', 'Slaskie'],
    'Warmian-Masurian Voivodeship': ['Warmia-Masuria', 'Warmian-Masurian', 'Warmińsko-Mazurskie', 'Warminsko-Mazurskie'],
    'West Pomeranian Voivodeship': ['West Pomerania', 'West Pomeranian', 'Zachodniopomorskie'],
    'Łódź Voivodeship': ['Lodz Voivodeship', 'Łódź', 'Lodz', 'Łódzkie', 'Lodzkie'],
    'Świętokrzyskie Voivodeship': ['Swietokrzyskie Voivodeship', 'Świętokrzyskie', 'Swietokrzyskie', 'Holy Cross'],
  };
  const polFeatures = polGb.features.map((f) => {
    const raw = f.properties.shapeName;
    const name = POL_NAME_MAP[raw] || raw;
    return {
      type: 'Feature',
      properties: { name, type_en: 'Voivodeship', geonunit: 'Poland' },
      geometry: simplifyGeometry(f.geometry, 0.0006),
    };
  });
  polFeatures.sort((a, b) => a.properties.name.localeCompare(b.properties.name));
  fs.writeFileSync(path.join(ADM1_DIR, 'pol.geojson'), JSON.stringify({ type: 'FeatureCollection', features: polFeatures }));
  const qPol = quizzes.find((q) => q.id === 'pol-adm1');
  if (qPol) {
    qPol.title = 'Poland: Voivodeships (16)';
    qPol.totalItems = 16;
    qPol.aliases = buildAutoAliases(polFeatures.map((f) => f.properties.name), { ...(qPol.aliases || {}), ...polExtraAliases });
  }

  // 10. CZECHIA (cze.geojson -> 14 regions with crisp borders)
  console.log('Upgrading Czechia (cze.geojson -> 14 regions)...');
  const czeGb = await fetchGeoBoundaries('CZE', 'ADM1', false);
  const CZE_NAME_MAP = {
    'Hlavní město Praha': 'Prague',
    'Středočeský kraj': 'Central Bohemian',
    'Jihočeský kraj': 'South Bohemian',
    'Plzeňský kraj': 'Plzeň',
    'Karlovarský kraj': 'Karlovy Vary',
    'Ústecký kraj': 'Ústí nad Labem',
    'Liberecký kraj': 'Liberec',
    'Královéhradecký kraj': 'Hradec Králové',
    'Pardubický kraj': 'Pardubice',
    'Kraj Vysočina': 'Vysočina',
    'Jihomoravský kraj': 'South Moravian',
    'Olomoucký kraj': 'Olomouc',
    'Zlínský kraj': 'Zlín',
    'Moravskoslezský kraj': 'Moravian-Silesian',
  };
  const czeExtraAliases = {
    'Prague': ['Praha', 'Hlavní město Praha'],
    'Central Bohemian': ['Central Bohemia', 'Středočeský', 'Stredocesky', 'Středočeský kraj'],
    'South Bohemian': ['South Bohemia', 'Jihočeský', 'Jihocesky', 'Jihočeský kraj', 'České Budějovice'],
    'Plzeň': ['Plzen', 'Pilsen', 'Plzeňský', 'Plzensky', 'Plzeňský kraj'],
    'Karlovy Vary': ['Karlovarský', 'Karlovarsky', 'Karlovarský kraj', 'Carlsbad'],
    'Ústí nad Labem': ['Usti nad Labem', 'Ústecký', 'Ustecky', 'Ústecký kraj', 'Usti'],
    'Liberec': ['Liberecký', 'Liberecky', 'Liberecký kraj'],
    'Hradec Králové': ['Hradec Kralove', 'Královéhradecký', 'Kralovehradecky', 'Královéhradecký kraj'],
    'Pardubice': ['Pardubický', 'Pardubicky', 'Pardubický kraj'],
    'Vysočina': ['Vysocina', 'Kraj Vysočina', 'Jihlava'],
    'South Moravian': ['South Moravia', 'Jihomoravský', 'Jihomoravsky', 'Jihomoravský kraj', 'Brno'],
    'Olomouc': ['Olomoucký', 'Olomoucky', 'Olomoucký kraj'],
    'Zlín': ['Zlin', 'Zlínský', 'Zlinsky', 'Zlínský kraj'],
    'Moravian-Silesian': ['Moravia-Silesia', 'Moravskoslezský', 'Moravskoslezsky', 'Moravskoslezský kraj', 'Ostrava'],
  };
  const czeFeatures = czeGb.features.map((f) => {
    const raw = f.properties.shapeName;
    const name = CZE_NAME_MAP[raw] || raw;
    return {
      type: 'Feature',
      properties: { name, name_local: raw, type_en: 'Region', geonunit: 'Czech Republic' },
      geometry: simplifyGeometry(f.geometry, 0.0005),
    };
  });
  czeFeatures.sort((a, b) => a.properties.name.localeCompare(b.properties.name));
  fs.writeFileSync(path.join(ADM1_DIR, 'cze.geojson'), JSON.stringify({ type: 'FeatureCollection', features: czeFeatures }));
  const qCze = quizzes.find((q) => q.id === 'cze-adm1');
  if (qCze) {
    qCze.title = 'Czech Republic: Regions (14)';
    qCze.totalItems = 14;
    qCze.aliases = buildAutoAliases(czeFeatures.map((f) => f.properties.name), { ...(qCze.aliases || {}), ...czeExtraAliases });
  }

  // 11. SLOVAKIA (svk.geojson -> 8 regions with crisp borders + promote to 1st-level-divisions)
  console.log('Upgrading Slovakia (svk.geojson -> 8 regions)...');
  const svkGb = await fetchGeoBoundaries('SVK', 'ADM1', false);
  const svkFeatures = svkGb.features.map((f) => {
    const name = String(f.properties.shapeName || '').replace(/^Region of\s+/i, '').trim();
    return {
      type: 'Feature',
      properties: { name, type_en: 'Region', geonunit: 'Slovakia' },
      geometry: simplifyGeometry(f.geometry, 0.0005),
    };
  });
  svkFeatures.sort((a, b) => a.properties.name.localeCompare(b.properties.name));
  fs.writeFileSync(path.join(ADM1_DIR, 'svk.geojson'), JSON.stringify({ type: 'FeatureCollection', features: svkFeatures }));
  const qSvk = quizzes.find((q) => q.id === 'svk-adm2-names');
  if (qSvk) {
    qSvk.title = 'Slovakia: Regions (8)';
    qSvk.category = 'subdivisions';
    qSvk.tags = ['SVK', '1st-level-divisions'];
    qSvk.totalItems = 8;
    qSvk.aliases = buildAutoAliases(svkFeatures.map((f) => f.properties.name), qSvk.aliases || {});
  }

  // 12. ESTONIA (est.geojson -> 15 counties with crisp borders)
  console.log('Upgrading Estonia (est.geojson -> 15 counties)...');
  const estGb = await fetchGeoBoundaries('EST', 'ADM1', false);
  const estFeatures = estGb.features.map((f) => {
    const name = String(f.properties.shapeName || '').replace(/\s+maakond$/i, '').trim();
    return {
      type: 'Feature',
      properties: { name, type_en: 'County', geonunit: 'Estonia' },
      geometry: simplifyGeometry(f.geometry, 0.0006),
    };
  });
  estFeatures.sort((a, b) => a.properties.name.localeCompare(b.properties.name));
  fs.writeFileSync(path.join(ADM1_DIR, 'est.geojson'), JSON.stringify({ type: 'FeatureCollection', features: estFeatures }));
  const qEst = quizzes.find((q) => q.id === 'est-adm1');
  if (qEst) {
    qEst.title = 'Estonia: Counties (15)';
    qEst.totalItems = 15;
    qEst.aliases = buildAutoAliases(estFeatures.map((f) => f.properties.name), qEst.aliases || {});
  }

  // 13. LITHUANIA (ltu.geojson -> 10 counties with crisp borders)
  console.log('Upgrading Lithuania (ltu.geojson -> 10 counties)...');
  const ltuGb = await fetchGeoBoundaries('LTU', 'ADM1', false);
  const LTU_NAME_MAP = {
    'Alytus County': 'Alytus',
    'Kaunas County': 'Kaunas',
    'Klaipeda County': 'Klaipėda',
    'Marijampole County': 'Marijampolė',
    'Panevezys County': 'Panevėžys',
    'Siauliai County': 'Šiauliai',
    'Taurage County': 'Tauragė',
    'Telsiai County': 'Telšiai',
    'Utena County': 'Utena',
    'Vilnius County': 'Vilnius',
  };
  const ltuFeatures = ltuGb.features.map((f) => {
    const raw = f.properties.shapeName;
    const name = LTU_NAME_MAP[raw] || raw.replace(/\s+County$/i, '');
    return {
      type: 'Feature',
      properties: { name, type_en: 'County', geonunit: 'Lithuania' },
      geometry: simplifyGeometry(f.geometry, 0.0005),
    };
  });
  ltuFeatures.sort((a, b) => a.properties.name.localeCompare(b.properties.name));
  fs.writeFileSync(path.join(ADM1_DIR, 'ltu.geojson'), JSON.stringify({ type: 'FeatureCollection', features: ltuFeatures }));
  const qLtu = quizzes.find((q) => q.id === 'ltu-adm1');
  if (qLtu) {
    qLtu.title = 'Lithuania: Counties (10)';
    qLtu.totalItems = 10;
    qLtu.aliases = buildAutoAliases(ltuFeatures.map((f) => f.properties.name), qLtu.aliases || {});
  }

  // 14. LATVIA (lva.geojson -> 43 post-2021 municipalities)
  console.log('Upgrading Latvia (lva.geojson -> 43 post-2021 municipalities)...');
  const lvaGb = await fetchGeoBoundaries('LVA', 'ADM1', false);
  const LVA_CITY_FIX = {
    'Jelgavas': 'Jelgava',
    'Jūrmalas': 'Jūrmala',
    'Liepājas': 'Liepāja',
    'Rēzeknes': 'Rēzekne',
  };
  const lvaFeatures = lvaGb.features.map((f) => {
    const raw = String(f.properties.shapeName || '').trim();
    const name = LVA_CITY_FIX[raw] || raw;
    return {
      type: 'Feature',
      properties: { name, type_en: name.endsWith('novads') ? 'Municipality' : 'State City', geonunit: 'Latvia' },
      geometry: simplifyGeometry(f.geometry, 0.0006),
    };
  });
  lvaFeatures.sort((a, b) => a.properties.name.localeCompare(b.properties.name));
  fs.writeFileSync(path.join(ADM1_DIR, 'lva.geojson'), JSON.stringify({ type: 'FeatureCollection', features: lvaFeatures }));
  const lvaExtraAliases = {};
  for (const f of lvaFeatures) {
    const n = f.properties.name;
    if (n.endsWith(' novads')) {
      const base = n.replace(/\s+novads$/i, '');
      lvaExtraAliases[n] = [base, stripDiacritics(base), `${base} Municipality`, `${stripDiacritics(base)} Municipality`];
    }
  }
  const qLva = quizzes.find((q) => q.id === 'lva-adm2-names');
  if (qLva) {
    qLva.title = 'Latvia: Municipalities (43)';
    qLva.totalItems = 43;
    qLva.aliases = buildAutoAliases(lvaFeatures.map((f) => f.properties.name), lvaExtraAliases);
  }

  // 15. MALAWI DISTRICTS (mwi-adm2.geojson -> 28 districts including Karonga & Likoma)
  console.log('Upgrading Malawi Districts (mwi-adm2.geojson -> 28 districts)...');
  const mwiGb = await fetchGeoBoundaries('MWI', 'ADM2', false);
  const mwiFeatures = mwiGb.features.map((f) => {
    const name = String(f.properties.shapeName || '').trim();
    return {
      type: 'Feature',
      properties: { name, type_en: 'District', geonunit: 'Malawi' },
      geometry: simplifyGeometry(f.geometry, 0.0005),
    };
  });
  mwiFeatures.sort((a, b) => a.properties.name.localeCompare(b.properties.name));
  fs.writeFileSync(path.join(ADM1_DIR, 'mwi-adm2.geojson'), JSON.stringify({ type: 'FeatureCollection', features: mwiFeatures }));
  const qMwi2 = quizzes.find((q) => q.id === 'mwi-adm2-districts');
  if (qMwi2) {
    qMwi2.title = 'Malawi: Districts (28)';
    qMwi2.totalItems = 28;
    qMwi2.aliases = buildAutoAliases(mwiFeatures.map((f) => f.properties.name), {
      'Likoma': ['Likoma Island'],
      'Nkhata Bay': ['Nkhata'],
    });
  }

  // 16. Fix mislabeled features discovered in Global Audit (Denmark, Ireland, Italy, Mexico, Vietnam, China, Venezuela)
  console.log('Fixing mislabeled features in dnk, irl-counties, ita, mex, vnm, chn, ven...');

  // Denmark: "Denmark" -> "Capital Region of Denmark"
  const dnkPath = path.join(ADM1_DIR, 'dnk.geojson');
  const dnkFc = JSON.parse(fs.readFileSync(dnkPath, 'utf8'));
  for (const f of dnkFc.features) {
    if (f.properties.name === 'Denmark') {
      f.properties.name = 'Capital Region of Denmark';
    }
  }
  fs.writeFileSync(dnkPath, JSON.stringify(dnkFc));
  const qDnk = quizzes.find((q) => q.id === 'dnk-adm1');
  if (qDnk) {
    qDnk.aliases = {
      ...(qDnk.aliases || {}),
      'Capital Region of Denmark': ['Hovedstaden', 'Capital Region', 'Copenhagen', 'Denmark'],
      'Central Denmark': ['Midtjylland', 'Central Jutland'],
      'North Denmark': ['Nordjylland', 'North Jutland'],
      'Southern Denmark': ['Syddanmark', 'South Denmark'],
      'Zealand': ['Sjælland', 'Sjaelland'],
    };
  }

  // Ireland Counties: "Ulster" -> "Monaghan", "Laoighis" -> "Laois"
  const irlPath = path.join(ADM1_DIR, 'irl-counties.geojson');
  const irlFc = JSON.parse(fs.readFileSync(irlPath, 'utf8'));
  for (const f of irlFc.features) {
    if (f.properties.name === 'Ulster') f.properties.name = 'Monaghan';
    if (f.properties.name === 'Laoighis') f.properties.name = 'Laois';
  }
  fs.writeFileSync(irlPath, JSON.stringify(irlFc));
  const qIrl = quizzes.find((q) => q.id === 'irl-counties');
  if (qIrl) {
    qIrl.aliases = {
      ...(qIrl.aliases || {}),
      'Laois': ['Laoighis', 'Leix'],
      'Monaghan': ['County Monaghan'],
    };
  }

  // Italy Provinces: "Liguria" (postal GE) -> "Genoa"
  const itaPath = path.join(ADM1_DIR, 'ita.geojson');
  const itaFc = JSON.parse(fs.readFileSync(itaPath, 'utf8'));
  for (const f of itaFc.features) {
    if (f.properties.name === 'Liguria' && f.properties.postal === 'GE') {
      f.properties.name = 'Genoa';
    }
  }
  fs.writeFileSync(itaPath, JSON.stringify(itaFc));
  const qIta = quizzes.find((q) => q.id === 'ita-adm2-names');
  if (qIta) {
    qIta.aliases = {
      ...(qIta.aliases || {}),
      'Genoa': ['Genova'],
    };
  }

  // Mexico: "Mexico" (postal DF) -> "Mexico City"
  const mexPath = path.join(ADM1_DIR, 'mex.geojson');
  const mexFc = JSON.parse(fs.readFileSync(mexPath, 'utf8'));
  for (const f of mexFc.features) {
    if (f.properties.name === 'Mexico' && f.properties.postal === 'DF') {
      f.properties.name = 'Mexico City';
    }
  }
  fs.writeFileSync(mexPath, JSON.stringify(mexFc));
  const qMex = quizzes.find((q) => q.id === 'mex-adm1');
  if (qMex) {
    qMex.aliases = {
      ...(qMex.aliases || {}),
      'Mexico City': ['Ciudad de México', 'Ciudad de Mexico', 'CDMX', 'Distrito Federal', 'Federal District', 'DF'],
      'State of Mexico': ['México', 'Mexico', 'Estado de México', 'Estado de Mexico', 'Edomex'],
    };
  }

  // Vietnam: "Đông Nam Bộ" -> "Đồng Nai"
  const vnmPath = path.join(ADM1_DIR, 'vnm.geojson');
  const vnmFc = JSON.parse(fs.readFileSync(vnmPath, 'utf8'));
  for (const f of vnmFc.features) {
    if (f.properties.name === 'Đông Nam Bộ') {
      f.properties.name = 'Đồng Nai';
      f.properties.name_local = 'Đồng Nai';
      f.properties.postal = 'DN';
      f.properties.type_en = 'Province';
      f.properties.region = 'Đông Nam Bộ';
    }
  }
  fs.writeFileSync(vnmPath, JSON.stringify(vnmFc));
  const qVnm = quizzes.find((q) => q.id === 'vnm-adm1');
  if (qVnm) {
    qVnm.aliases = {
      ...(qVnm.aliases || {}),
      'Đồng Nai': ['Dong Nai'],
    };
  }

  // China: Merge "Paracel Islands" into "Hainan" -> 31 mainland provincial divisions
  const chnPath = path.join(ADM1_DIR, 'chn.geojson');
  const chnFc = JSON.parse(fs.readFileSync(chnPath, 'utf8'));
  const paracel = chnFc.features.find((f) => f.properties.name === 'Paracel Islands');
  const hainan = chnFc.features.find((f) => f.properties.name === 'Hainan');
  if (paracel && hainan) {
    const hMp = hainan.geometry.type === 'Polygon' ? [hainan.geometry.coordinates] : hainan.geometry.coordinates;
    const pMp = paracel.geometry.type === 'Polygon' ? [paracel.geometry.coordinates] : paracel.geometry.coordinates;
    const merged = polygonClipping.union(hMp, pMp);
    hainan.geometry = {
      type: merged.length === 1 ? 'Polygon' : 'MultiPolygon',
      coordinates: roundCoords(merged.length === 1 ? merged[0] : merged),
    };
    chnFc.features = chnFc.features.filter((f) => f.properties.name !== 'Paracel Islands');
    fs.writeFileSync(chnPath, JSON.stringify(chnFc));
    const qChn = quizzes.find((q) => q.id === 'chn-adm1');
    if (qChn) {
      qChn.title = 'China: Provinces (31)';
      qChn.totalItems = 31;
    }
  }

  // Venezuela: Clean "Guárico State" -> "Guárico" & "Vargas state" -> "La Guaira"
  const venPath = path.join(ADM1_DIR, 'ven.geojson');
  const venFc = JSON.parse(fs.readFileSync(venPath, 'utf8'));
  for (const f of venFc.features) {
    if (f.properties.name === 'Guárico State') f.properties.name = 'Guárico';
    if (f.properties.name === 'Vargas state') f.properties.name = 'La Guaira';
  }
  fs.writeFileSync(venPath, JSON.stringify(venFc));
  const qVen = quizzes.find((q) => q.id === 'ven-adm1');
  if (qVen) {
    qVen.aliases = {
      ...(qVen.aliases || {}),
      'Guárico': ['Guarico', 'Guárico State', 'Guarico State'],
      'La Guaira': ['Vargas', 'Vargas State', 'Vargas state', 'Estado La Guaira'],
      'Capital': ['Capital District', 'Distrito Capital', 'Caracas'],
    };
  }
}

// ============================================================================
// TASK 3: Standardize Major Boundary Lake Cutouts Across ADM1 Datasets
// ============================================================================
function cutLakesAcrossAdm1Datasets(lakesFc) {
  console.log('Cutting major boundary lakes across ADM1 datasets...');
  const targetAdm1Codes = [
    // East / Central Africa (Victoria, Tanganyika, Malawi, Turkana, Albert, Edward, Kivu, Chad, Kariba, Mweru)
    'ken', 'tza', 'cod', 'bdi', 'rwa', 'zmb', 'mwi', 'mwi-adm2', 'moz', 'eth', 'zwe', 'tcd', 'nga', 'ner', 'cmr',
    // Balkans (Ohrid, Prespa, Dojran, Skadar, Fierza, Kerkini, Vegoritida, Kastoria)
    'mkd', 'mkd-adm1-clean', 'alb', 'grc', 'mne',
    // Central / Western / Northern / Eastern Europe (Geneva, Constance, Maggiore, Como, Lugano, Garda, Balaton, Neusiedl, Peipus, IJsselmeer, Vänern, Vättern, Mälaren, Ladoga, Onega, Saimaa)
    'che', 'fra', 'fra-regions', 'deu', 'aut', 'ita', 'ita-regions', 'hun', 'hun-adm1-clean', 'est', 'rus', 'nld', 'swe', 'fin',
    // Americas (Titicaca, Poopó, Maracaibo, Great Lakes, Winnipeg, Nicaragua)
    'per', 'bol', 'ven', 'can', 'nic',
    // Caspian Sea, Aral Sea, Central & West Asia (Caspian, Aral, Balkhash, Issyk-Kul, Baikal, Dead Sea, Sea of Galilee, Van, Tuz, Urmia, Sevan, Tonlé Sap, Toba, Taupo)
    'kaz', 'aze', 'irn', 'tkm', 'uzb', 'kgz', 'isr', 'jor', 'psx', 'tur', 'arm', 'khm', 'idn', 'nzl',
  ];

  for (const code of targetAdm1Codes) {
    const filePath = path.join(ADM1_DIR, `${code}.geojson`);
    if (!fs.existsSync(filePath)) continue;
    const fc = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const origCount = fc.features.length;
    const { fc: clippedFc, clippedCount } = clipFeatureCollectionAgainstLakes(fc, lakesFc);
    if (clippedFc.features.length !== origCount) {
      throw new Error(`Feature count changed in ${code}: ${origCount} -> ${clippedFc.features.length}`);
    }
    if (clippedCount > 0) {
      fs.writeFileSync(filePath, JSON.stringify(clippedFc));
      console.log(`  -> ${code.padEnd(16)}: clipped ${clippedCount}/${origCount} subdivisions against boundary lakes`);
    }
  }

  // Also check public/data/uganda-districts.geojson and public/data/us-states.geojson
  for (const relPath of ['public/data/uganda-districts.geojson', 'public/data/us-states.geojson']) {
    const fullPath = path.join(ROOT, relPath);
    if (!fs.existsSync(fullPath)) continue;
    const fc = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
    const origCount = fc.features.length;
    const { fc: clippedFc, clippedCount } = clipFeatureCollectionAgainstLakes(fc, lakesFc);
    if (clippedFc.features.length === origCount && clippedCount > 0) {
      fs.writeFileSync(fullPath, JSON.stringify(clippedFc));
      console.log(`  -> ${relPath}: clipped ${clippedCount}/${origCount} subdivisions against boundary lakes`);
    }
  }
}

async function main() {
  const lakesFc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'world-lakes.geojson'), 'utf8'));
  const quizzes = JSON.parse(fs.readFileSync(QUIZZES_PATH, 'utf8'));

  fixNorthMacedonia(lakesFc, quizzes);
  await upgradeAdm1Datasets(lakesFc, quizzes);
  cutLakesAcrossAdm1Datasets(lakesFc);

  fs.writeFileSync(QUIZZES_PATH, JSON.stringify(quizzes, null, 2) + '\n');
  console.log('Successfully updated generatedAdm1Quizzes.json and all target ADM1 GeoJSON files!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
