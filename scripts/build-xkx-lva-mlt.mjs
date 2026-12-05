import fs from 'node:fs';
import pcMod from 'polygon-clipping';

const pc = pcMod.default || pcMod;

const roundCoord = (c) => [Math.round(c[0] * 1e4) / 1e4, Math.round(c[1] * 1e4) / 1e4];
const roundGeom = (g) => {
  if (g.type === 'Polygon') return { type: 'Polygon', coordinates: g.coordinates.map((r) => r.map(roundCoord)) };
  if (g.type === 'MultiPolygon') return { type: 'MultiPolygon', coordinates: g.coordinates.map((p) => p.map((r) => r.map(roundCoord))) };
  return g;
};
const toMultiPoly = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);
const fromMultiPoly = (mp) => {
  const areaOfRing = (ring) => {
    let a = 0;
    for (let i = 0; i < ring.length - 1; i++) a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
    return Math.abs(a) / 2;
  };
  const filtered = mp.filter((poly) => poly.length > 0 && areaOfRing(poly[0]) > 1e-6);
  const use = filtered.length > 0 ? filtered : mp;
  if (use.length === 1) return roundGeom({ type: 'Polygon', coordinates: use[0] });
  return roundGeom({ type: 'MultiPolygon', coordinates: use });
};

async function main() {
  // 1. KOSOVO: 7 Districts
  {
    const meta = await (await fetch('https://www.geoboundaries.org/api/current/gbOpen/XKX/ADM1/')).json();
    const raw = await (await fetch(meta.simplifiedGeometryGeoJSON)).json();
    const nameMap = {
      'District of Prishtina': 'Pristina',
      'District of Mitrovica': 'Mitrovica',
      'District of Peja': 'Peja',
      'District of Prizren': 'Prizren',
      'District of Ferizaj': 'Ferizaj',
      'District of Gjilan': 'Gjilan',
      'District of Gjakova': 'Gjakova',
    };
    const features = raw.features.map((f) => ({
      type: 'Feature',
      properties: { name: nameMap[f.properties.shapeName] || f.properties.shapeName },
      geometry: roundGeom(f.geometry),
    }));
    fs.writeFileSync('public/data/extra/xkx-districts.geojson', JSON.stringify({ type: 'FeatureCollection', features }));
    console.log('XKX built:', features.length, features.map((f) => f.properties.name).join(' | '));
  }

  // 2. LATVIA: 43 Municipalities & State Cities (post-2021 reform)
  const lvaAliases = {};
  {
    const meta = await (await fetch('https://www.geoboundaries.org/api/current/gbOpen/LVA/ADM1/')).json();
    const raw = await (await fetch(meta.simplifiedGeometryGeoJSON)).json();
    const lvaMap = {
      'Rīga': ['Riga', ['Rīga', 'Riga City']],
      'Daugavpils': ['Daugavpils', ['Daugavpils City']],
      'Jelgavas': ['Jelgava', ['Jelgavas', 'Jelgava City']],
      'Jūrmalas': ['Jūrmala', ['Jurmala', 'Jūrmalas']],
      'Liepājas': ['Liepāja', ['Liepaja', 'Liepājas']],
      'Rēzeknes': ['Rēzekne', ['Rezekne', 'Rēzeknes', 'Rezekne City']],
      'Ventspils': ['Ventspils', ['Ventspils City']],
      'Alūksnes novads': ['Alūksne Municipality', ['Aluksne Municipality', 'Alūksne', 'Aluksne', 'Alūksnes novads', 'Aluksnes novads']],
      'Līvānu novads': ['Līvāni Municipality', ['Livani Municipality', 'Līvāni', 'Livani', 'Līvānu novads', 'Livanu novads']],
      'Gulbenes novads': ['Gulbene Municipality', ['Gulbene', 'Gulbenes novads']],
      'Ventspils novads': ['Ventspils Municipality', ['Ventspils novads']],
      'Valkas novads': ['Valka Municipality', ['Valka', 'Valkas novads']],
      'Salaspils novads': ['Salaspils Municipality', ['Salaspils', 'Salaspils novads']],
      'Dienvidkurzemes novads': ['South Kurzeme Municipality', ['South Kurzeme', 'Dienvidkurzeme', 'Dienvidkurzemes novads']],
      'Kuldīgas novads': ['Kuldīga Municipality', ['Kuldiga Municipality', 'Kuldīga', 'Kuldiga', 'Kuldīgas novads', 'Kuldigas novads']],
      'Saldus novads': ['Saldus Municipality', ['Saldus', 'Saldus novads']],
      'Talsu novads': ['Talsi Municipality', ['Talsi', 'Talsu novads']],
      'Tukuma novads': ['Tukums Municipality', ['Tukums', 'Tukuma novads']],
      'Dobeles novads': ['Dobele Municipality', ['Dobele', 'Dobeles novads']],
      'Jelgavas novads': ['Jelgava Municipality', ['Jelgavas novads']],
      'Mārupes novads': ['Mārupe Municipality', ['Marupe Municipality', 'Mārupe', 'Marupe', 'Mārupes novads', 'Marupes novads']],
      'Bauskas novads': ['Bauska Municipality', ['Bauska', 'Bauskas novads']],
      'Ogres novads': ['Ogre Municipality', ['Ogre', 'Ogres novads']],
      'Aizkraukles novads': ['Aizkraukle Municipality', ['Aizkraukle', 'Aizkraukles novads']],
      'Jēkabpils novads': ['Jēkabpils Municipality', ['Jekabpils Municipality', 'Jēkabpils', 'Jekabpils', 'Jēkabpils novads', 'Jekabpils novads']],
      'Ludzas novads': ['Ludza Municipality', ['Ludza', 'Ludzas novads']],
      'Rēzeknes novads': ['Rēzekne Municipality', ['Rezekne Municipality', 'Rēzeknes novads', 'Rezeknes novads']],
      'Balvu novads': ['Balvi Municipality', ['Balvi', 'Balvu novads']],
      'Madonas novads': ['Madona Municipality', ['Madona', 'Madonas novads']],
      'Smiltenes novads': ['Smiltene Municipality', ['Smiltene', 'Smiltenes novads']],
      'Cēsu novads': ['Cēsis Municipality', ['Cesis Municipality', 'Cēsis', 'Cesis', 'Cēsu novads', 'Cesu novads']],
      'Valmieras novads': ['Valmiera Municipality', ['Valmiera', 'Valmieras novads']],
      'Ādažu novads': ['Ādaži Municipality', ['Adazi Municipality', 'Ādaži', 'Adazi', 'Ādažu novads', 'Adazu novads']],
      'Ropažu novads': ['Ropaži Municipality', ['Ropazi Municipality', 'Ropaži', 'Ropazi', 'Ropažu novads', 'Ropazu novads']],
      'Siguldas novads': ['Sigulda Municipality', ['Sigulda', 'Siguldas novads']],
      'Preiļu novads': ['Preiļi Municipality', ['Preili Municipality', 'Preiļi', 'Preili', 'Preiļu novads', 'Preilu novads']],
      'Krāslavas novads': ['Krāslava Municipality', ['Kraslava Municipality', 'Krāslava', 'Kraslava', 'Krāslavas novads', 'Kraslavas novads']],
      'Ķekavas novads': ['Ķekava Municipality', ['Kekava Municipality', 'Ķekava', 'Kekava', 'Ķekavas novads', 'Kekavas novads']],
      'Olaines novads': ['Olaine Municipality', ['Olaine', 'Olaines novads']],
      'Saulkrastu novads': ['Saulkrasti Municipality', ['Saulkrasti', 'Saulkrastu novads']],
      'Limbažu novads': ['Limbaži Municipality', ['Limbazi Municipality', 'Limbaži', 'Limbazi', 'Limbažu novads', 'Limbazu novads']],
      'Augšdaugavas novads': ['Augšdaugava Municipality', ['Augsdaugava Municipality', 'Augšdaugava', 'Augsdaugava', 'Augšdaugavas novads', 'Augsdaugavas novads']],
      'Varakļānu novads': ['Varakļāni Municipality', ['Varaklani Municipality', 'Varakļāni', 'Varaklani', 'Varakļānu novads', 'Varaklanu novads']],
    };
    const features = raw.features.map((f) => {
      const rawName = f.properties.shapeName;
      const entry = lvaMap[rawName];
      if (!entry) throw new Error('Unmapped LVA feature: ' + rawName);
      const [cleanName, al] = entry;
      if (al && al.length) lvaAliases[cleanName] = al;
      return {
        type: 'Feature',
        properties: { name: cleanName },
        geometry: roundGeom(f.geometry),
      };
    });
    fs.writeFileSync('public/data/extra/lva-municipalities.geojson', JSON.stringify({ type: 'FeatureCollection', features }));
    console.log('LVA built:', features.length, 'unique names:', new Set(features.map((f) => f.properties.name)).size);
  }

  // 3. MALTA: 6 Regions dissolved from 68 local councils
  {
    const meta = await (await fetch('https://www.geoboundaries.org/api/current/gbOpen/MLT/ADM1/')).json();
    const raw = await (await fetch(meta.simplifiedGeometryGeoJSON)).json();
    const regionMap = {
      Gozo: ['Fontana', 'Ghajnsielem', 'Gharb', 'Ghasri', 'Kerċem', 'Munxar', 'Nadur', 'Qala', 'Rabat Gozo', 'Saint Lawerence', 'Sannat', 'Xagħra', 'Xewkija', 'Żebbuġ Gozo'],
      Northern: ['Attard', 'Balzan', 'Mellieħa', 'Mġarr', 'Mosta', 'Mtarfa', 'Naxxar', 'Saint John', "Saint Paul's Bay"],
      Western: ['Dingli', 'Kirkop', 'Mdina', 'Mqabba', 'Qrendi', 'Rabat Malta', 'Safi', 'Siġġiewi', 'Żebbuġ Malta', 'Żurrieq'],
      Eastern: ['Birkirkara', 'Għargħur', 'Gżira', 'Iklin', 'Lija', 'Msida', 'Pembroke', 'Pietà', "Saint Julian's", 'Sliema', 'Swieqi', "Ta' Xbiex"],
      Port: ['Birgu', 'Bormla', 'Fgura', 'Floriana', 'Kalkara', 'Paola', 'Isla', 'Tarxien', 'Valletta', 'Xgħajra', 'Żabbar'],
      Southern: ['Birżebbuġa', 'Għaxaq', 'Gudja', 'Ħamrun', 'Luqa', 'Marsa', 'Marsaskala', 'Marsaxlokk', 'Qormi', "Saint Lucia's", 'Santa Venera', 'Żejtun'],
    };
    const councilToRegion = {};
    for (const [reg, list] of Object.entries(regionMap)) {
      for (const c of list) councilToRegion[c] = reg;
    }
    const grouped = { Gozo: [], Northern: [], Western: [], Eastern: [], Port: [], Southern: [] };
    for (const f of raw.features) {
      const reg = councilToRegion[f.properties.shapeName];
      if (!reg) throw new Error('Unmapped MLT council: ' + f.properties.shapeName);
      grouped[reg].push(toMultiPoly(f.geometry));
    }
    const features = [];
    for (const [reg, mps] of Object.entries(grouped)) {
      const dissolved = pc.union(...mps);
      features.push({
        type: 'Feature',
        properties: { name: reg },
        geometry: fromMultiPoly(dissolved),
      });
    }
    fs.writeFileSync('public/data/extra/mlt-regions.geojson', JSON.stringify({ type: 'FeatureCollection', features }));
    console.log('MLT built:', features.length, features.map((f) => f.properties.name).join(' | '));
  }

  // Update src/data/extraQuizzes.json
  const extraPath = 'src/data/extraQuizzes.json';
  const extra = JSON.parse(fs.readFileSync(extraPath, 'utf8'));
  const newEntries = [
    {
      id: 'xkx-districts',
      title: 'Kosovo: Districts (7)',
      category: 'subdivisions',
      format: 'map-polygon',
      countryOrRegion: 'Kosovo',
      geoJsonUrl: '/data/extra/xkx-districts.geojson',
      nameProperty: 'name',
      aliases: {
        Pristina: ['Prishtina', 'Prishtinë', 'Priština', 'District of Pristina', 'District of Prishtina'],
        Mitrovica: ['Mitrovicë', 'Kosovska Mitrovica', 'District of Mitrovica'],
        Peja: ['Pejë', 'Peć', 'Pec', 'District of Peja'],
        Prizren: ['District of Prizren'],
        Ferizaj: ['Uroševac', 'Urosevac', 'District of Ferizaj'],
        Gjilan: ['Gnjilane', 'District of Gjilan'],
        Gjakova: ['Gjakovë', 'Đakovica', 'Djakovica', 'District of Gjakova'],
      },
      defaultCenter: [42.6, 20.9],
      defaultZoom: 8,
      totalItems: 7,
      tags: ['XKX', '1st-level-divisions', 'districts'],
    },
    {
      id: 'lva-municipalities',
      title: 'Latvia: Municipalities & State Cities (43)',
      category: 'subdivisions',
      format: 'map-polygon',
      countryOrRegion: 'Latvia',
      geoJsonUrl: '/data/extra/lva-municipalities.geojson',
      nameProperty: 'name',
      aliases: lvaAliases,
      defaultCenter: [56.88, 24.6],
      defaultZoom: 7,
      totalItems: 43,
      tags: ['LVA', '1st-level-divisions', 'municipalities'],
    },
    {
      id: 'mlt-regions',
      title: 'Malta: Regions (6)',
      category: 'subdivisions',
      format: 'map-polygon',
      countryOrRegion: 'Malta',
      geoJsonUrl: '/data/extra/mlt-regions.geojson',
      nameProperty: 'name',
      aliases: {
        Gozo: ['Gozo Region', 'Reġjun Għawdex', 'Regjun Ghawdex'],
        Northern: ['Northern Region', 'Reġjun Tramuntana', 'Regjun Tramuntana'],
        Western: ['Western Region', 'Reġjun Punent', 'Regjun Punent'],
        Eastern: ['Eastern Region', 'Reġjun Lvant', 'Regjun Lvant'],
        Port: ['Port Region', 'Reġjun Port', 'Regjun Port'],
        Southern: ['Southern Region', 'Reġjun Nofsinhar', 'Regjun Nofsinhar'],
      },
      defaultCenter: [35.93, 14.38],
      defaultZoom: 10,
      totalItems: 6,
      tags: ['MLT', '1st-level-divisions', 'regions'],
    },
  ];

  const filtered = extra.filter((q) => !['xkx-districts', 'lva-municipalities', 'mlt-regions'].includes(q.id));
  filtered.push(...newEntries);
  fs.writeFileSync(extraPath, JSON.stringify(filtered, null, 2) + '\n');
  console.log('extraQuizzes.json updated, total entries:', filtered.length);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
