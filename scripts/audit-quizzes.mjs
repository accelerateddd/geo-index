import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

function auditQuizFile(relPath) {
  const fullPath = path.join(ROOT, relPath);
  const quizzes = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  const issues = [];
  let checked = 0;

  for (const q of quizzes) {
    if (!q.geoJsonUrl) continue;
    checked++;
    const gjPath = path.join(ROOT, 'public', q.geoJsonUrl.replace(/^\//, ''));
    if (!fs.existsSync(gjPath)) {
      issues.push({ id: q.id, type: 'MISSING_FILE', detail: q.geoJsonUrl });
      continue;
    }
    let gj;
    try {
      gj = JSON.parse(fs.readFileSync(gjPath, 'utf8'));
    } catch (e) {
      issues.push({ id: q.id, type: 'INVALID_JSON', detail: e.message });
      continue;
    }
    if (!gj || !Array.isArray(gj.features) || gj.features.length === 0) {
      issues.push({ id: q.id, type: 'EMPTY_FEATURES', detail: q.geoJsonUrl });
      continue;
    }

    const prop = q.nameProperty || 'name';
    let features = gj.features;
    if (q.filterProperty && q.filterValue !== undefined) {
      features = features.filter((f) => f.properties?.[q.filterProperty] === q.filterValue);
    }

    const names = [];
    let emptyCount = 0;
    let badGeomCount = 0;
    const dupMap = new Map();

    for (const f of features) {
      if (!f.geometry || !f.geometry.type || !f.geometry.coordinates) {
        badGeomCount++;
      }
      const raw = f.properties?.[prop];
      const name = raw != null ? String(raw).trim() : '';
      if (!name || name === 'undefined' || name === 'null' || name === 'Unknown') {
        emptyCount++;
      } else {
        names.push(name);
        dupMap.set(name, (dupMap.get(name) || 0) + 1);
      }
    }

    const uniqueCount = new Set(names).size;
    const dups = [...dupMap.entries()].filter(([, c]) => c > 1);

    if (emptyCount > 0) {
      issues.push({ id: q.id, type: 'EMPTY_NAMES', detail: `${emptyCount} empty/null names in ${q.geoJsonUrl}` });
    }
    if (badGeomCount > 0) {
      issues.push({ id: q.id, type: 'BAD_GEOMETRY', detail: `${badGeomCount} invalid geometries in ${q.geoJsonUrl}` });
    }
    if (q.totalItems !== uniqueCount) {
      issues.push({
        id: q.id,
        type: 'COUNT_MISMATCH',
        detail: `totalItems=${q.totalItems}, uniqueFeatures=${uniqueCount}, totalFeatures=${features.length} (${q.geoJsonUrl})`,
      });
    }
    if (dups.length > 0 && dups.length <= 10) {
      issues.push({
        id: q.id,
        type: 'DUPLICATE_NAMES',
        detail: `${dups.length} duplicate names: ${dups.map(([k, c]) => `${k}(${c})`).join(', ')}`,
      });
    } else if (dups.length > 10) {
      issues.push({
        id: q.id,
        type: 'DUPLICATE_NAMES',
        detail: `${dups.length} duplicate names (first 5: ${dups.slice(0, 5).map(([k, c]) => `${k}(${c})`).join(', ')})`,
      });
    }
  }

  console.log(`\n=== Audit: ${relPath} (${checked} map quizzes checked) ===`);
  if (issues.length === 0) {
    console.log('No issues found!');
  } else {
    for (const iss of issues) {
      console.log(`  [${iss.type}] ${iss.id}: ${iss.detail}`);
    }
  }
  return issues;
}

auditQuizFile('src/data/generatedAdm1Quizzes.json');
auditQuizFile('src/data/generatedNewQuizzes.json');
auditQuizFile('src/data/extraQuizzes.json');
auditQuizFile('src/data/braMuniQuizzes.json');
