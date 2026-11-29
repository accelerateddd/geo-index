import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const ADM1_DIR = path.join(ROOT, 'public', 'data', 'adm1');
const UA = 'GeoQuizDataBuilder/1.0 (https://github.com/geoquiz; contact@geoquiz.local)';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Exact curated native names for Indian States/UTs in each state's primary official native script
const INDIA_STATES_NATIVE = {
  'Andhra Pradesh': 'ఆంధ్రప్రదేశ్',
  'Arunachal Pradesh': 'अरुणाचल प्रदेश',
  'Assam': 'অসম',
  'Bihar': 'बिहार',
  'Chhattisgarh': 'छत्तीसगढ़',
  'Goa': 'गोवा',
  'Gujarat': 'ગુજરાત',
  'Haryana': 'हरियाणा',
  'Himachal Pradesh': 'हिमाचल प्रदेश',
  'Jharkhand': 'झारखंड',
  'Karnataka': 'ಕರ್ನಾಟಕ',
  'Kerala': 'കേരളം',
  'Madhya Pradesh': 'मध्य प्रदेश',
  'Maharashtra': 'महाराष्ट्र',
  'Manipur': 'মণিপুর',
  'Meghalaya': 'मेघालय',
  'Mizoram': 'मिज़ोरम',
  'Nagaland': 'नागालैंड',
  'Odisha': 'ଓଡ଼ିଶା',
  'Punjab': 'ਪੰਜਾਬ',
  'Rajasthan': 'राजस्थान',
  'Sikkim': 'सिक्किम',
  'Tamil Nadu': 'தமிழ்நாடு',
  'Telangana': 'తెలంగాణ',
  'Tripura': 'ত্রিপুরা',
  'Uttar Pradesh': 'उत्तर प्रदेश',
  'Uttarakhand': 'उत्तराखंड',
  'West Bengal': 'পশ্চিমবঙ্গ',
  'Andaman and Nicobar Islands': 'अंडमान और निकोबार द्वीपसमूह',
  'Chandigarh': 'ਚੰਡੀਗੜ੍ਹ',
  'Dadra and Nagar Haveli and Daman and Diu': 'દાદરા અને નગર હવેલી અને દમણ અને દીવ',
  'Delhi': 'दिल्ली',
  'Jammu and Kashmir': 'جموں و کشمیر',
  'Ladakh': 'लद्दाख',
  'Lakshadweep': 'ലക്ഷദ്വീപ്',
  'Puducherry': 'புதுச்சேரி',
};

// Exact curated native names for North Macedonia's 8 statistical regions
const MKD_REGIONS_NATIVE = {
  'Eastern': 'Источен регион',
  'Northeastern': 'Североисточен регион',
  'Pelagonia': 'Пелагониски регион',
  'Polog': 'Полошки регион',
  'Skopje': 'Скопски регион',
  'Southeastern': 'Југоисточен регион',
  'Southwestern': 'Југозападен регион',
  'Vardar': 'Вардарски регион',
};

const MANUAL_OVERRIDES = {
  'ukr.geojson': {
    'Zaporizhia Oblast': 'Запорізька область',
  },
  'grc.geojson': {
    'West Macedonia': 'Δυτική Μακεδονία',
    'Centre Macedonia': 'Κεντρική Μακεδονία',
    'East Macedonia and Thrace': 'Ανατολική Μακεδονία και Θράκη',
    'Mount Athos': 'Άγιον Όρος',
  },
  'srb.geojson': {
    'North Bačka': 'Севернобачки округ',
    'West Bačka': 'Западнобачки округ',
    'North Banat': 'Севернобанатски округ',
    'Pčinja': 'Пчињски округ',
    'Bor': 'Борски округ',
    'Zaječar': 'Зајечарски округ',
    'Pirot': 'Пиротски округ',
    'Jablanica': 'Јабланички округ',
    'Raška': 'Рашки округ',
    'Rasina': 'Расински округ',
    'Toplica': 'Топлички округ',
    'Zlatibor': 'Златиборски округ',
    'Srem': 'Сремски округ',
    'Mačva': 'Мачвански округ',
    'South Bačka': 'Јужнобачки округ',
    'Central Banat': 'Средњобанатски округ',
    'South Banat': 'Јужнобанатски округ',
    'Braničevo': 'Браничевски округ',
    'Podunavlje': 'Подунавски округ',
    'Nišava': 'Нишавски округ',
    'Pomoravski': 'Поморавски округ',
    'Šumadija': 'Шумадијски округ',
    'Moravica': 'Моравички округ',
    'Kolubara': 'Колубарски округ',
  },
  'twn.geojson': {
    'Matsu Islands': '連江縣',
  },
  'mar.geojson': {
    'Fez-Meknes': 'فاس مكناس',
  },
  'tun.geojson': {
    'El Kef': 'ولاية الكاف',
  },
  'dza.geojson': {
    'Timimoune': 'ولاية تيميمون',
    'Bordj Badji Mokhtar': 'ولاية برج باجي مختار',
    'El Menia': 'ولاية المنيعة',
  },
  'mng.geojson': {
    'Ömnögovi': 'Өмнөговь аймаг',
  },
};

const TARGETS = [
  { file: 'rus.geojson', qid: 'Q159', langs: ['ru'], scriptRe: /[\u0400-\u04FF]/ },
  { file: 'mkd-adm1-clean.geojson', qid: 'Q221', langs: ['mk'], scriptRe: /[\u0400-\u04FF]/, staticMap: MKD_REGIONS_NATIVE },
  { file: 'jpn.geojson', qid: 'Q17', langs: ['ja'], scriptRe: /[\u3040-\u30FF\u4E00-\u9FFF]/ },
  { file: 'ukr.geojson', qid: 'Q212', langs: ['uk'], scriptRe: /[\u0400-\u04FF]/ },
  { file: 'grc.geojson', qid: 'Q41', langs: ['el'], scriptRe: /[\u0370-\u03FF\u1F00-\u1FFF]/ },
  { file: 'bgr.geojson', qid: 'Q219', langs: ['bg'], scriptRe: /[\u0400-\u04FF]/ },
  { file: 'srb.geojson', qid: 'Q403', langs: ['sr'], scriptRe: /[\u0400-\u04FF]/ },
  { file: 'kor.geojson', qid: 'Q884', langs: ['ko'], scriptRe: /[\uAC00-\uD7AF\u1100-\u11FF]/ },
  { file: 'tha.geojson', qid: 'Q869', langs: ['th'], scriptRe: /[\u0E00-\u0E7F]/ },
  { file: 'chn.geojson', qid: 'Q148', langs: ['zh-hans', 'zh-cn', 'zh'], scriptRe: /[\u4E00-\u9FFF]/ },
  { file: 'twn.geojson', qid: 'Q865', langs: ['zh-hant', 'zh-tw', 'zh'], scriptRe: /[\u4E00-\u9FFF]/ },
  { file: 'ind.geojson', qid: 'Q668', langs: ['hi'], scriptRe: /[^\u0000-\u024F]/, staticMap: INDIA_STATES_NATIVE },
  { file: 'isr.geojson', qid: 'Q801', langs: ['he'], scriptRe: /[\u0590-\u05FF]/ },
  { file: 'egy.geojson', qid: 'Q79', langs: ['ar'], scriptRe: /[\u0600-\u06FF]/ },
  { file: 'mar.geojson', qid: 'Q1028', langs: ['ar'], scriptRe: /[\u0600-\u06FF]/ },
  { file: 'tun.geojson', qid: 'Q948', langs: ['ar'], scriptRe: /[\u0600-\u06FF]/ },
  { file: 'dza.geojson', qid: 'Q262', langs: ['ar'], scriptRe: /[\u0600-\u06FF]/ },
  { file: 'sau.geojson', qid: 'Q851', langs: ['ar'], scriptRe: /[\u0600-\u06FF]/ },
  { file: 'jor.geojson', qid: 'Q810', langs: ['ar'], scriptRe: /[\u0600-\u06FF]/ },
  { file: 'arm.geojson', qid: 'Q399', langs: ['hy'], scriptRe: /[\u0530-\u058F]/ },
  { file: 'geo.geojson', qid: 'Q230', langs: ['ka'], scriptRe: /[\u10A0-\u10FF]/ },
  { file: 'kaz.geojson', qid: 'Q232', langs: ['kk', 'ru'], scriptRe: /[\u0400-\u04FF]/ },
  { file: 'kgz.geojson', qid: 'Q813', langs: ['ky', 'ru'], scriptRe: /[\u0400-\u04FF]/ },
  { file: 'mng.geojson', qid: 'Q711', langs: ['mn'], scriptRe: /[\u0400-\u04FF]/ },
  { file: 'blr.geojson', qid: 'Q184', langs: ['be', 'ru'], scriptRe: /[\u0400-\u04FF]/ },
];

function stripDiacritics(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đð]/gi, 'd')
    .replace(/[ł]/gi, 'l')
    .replace(/[øö]/gi, 'o')
    .replace(/[ü]/gi, 'u')
    .replace(/['’`ʻʼ-]/g, ' ');
}

function normKey(s) {
  return stripDiacritics(s)
    .toLowerCase()
    .replace(/\b(oblast|prefecture|province|region|governorate|district|county|municipality|state|republic|krai|kray|autonomous okrug|autonomous oblast|autonomous region|city|wilaya|emirate|marz|aimag|voblast|special self governing|metropolitan|special|federal city|decentralized administration|periphery|of)\b/g, ' ')
    .replace(/[^a-z0-9]/g, '');
}

async function fetchWikidataADM1(qid, langs) {
  const langSelects = langs.map((_, i) => `?n${i}`).join(' ');
  const langOptionals = langs
    .map((l, i) => `OPTIONAL { ?sub rdfs:label ?n${i} . FILTER(LANG(?n${i}) = "${l}") }`)
    .join('\n  ');

  const query = `
SELECT DISTINCT ?enLabel ?altLabel ${langSelects} WHERE {
  { wd:${qid} wdt:P150 ?sub . }
  UNION
  { ?sub wdt:P17 wd:${qid} . ?sub wdt:P31/wdt:P279* wd:Q10864048 . }
  ?sub rdfs:label ?enLabel . FILTER(LANG(?enLabel) = "en")
  OPTIONAL { ?sub skos:altLabel ?altLabel . FILTER(LANG(?altLabel) = "en") }
  ${langOptionals}
}
`;
  const url = `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(query)}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: 'application/sparql-results+json' },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  const rows = data?.results?.bindings || [];

  const exactMap = new Map();
  const normMap = new Map();

  for (const r of rows) {
    let native = null;
    for (let i = 0; i < langs.length; i++) {
      if (r[`n${i}`]?.value) {
        native = r[`n${i}`].value.trim();
        break;
      }
    }
    if (!native) continue;
    const en = r.enLabel?.value?.trim();
    const alt = r.altLabel?.value?.trim();
    if (en) {
      if (!exactMap.has(en.toLowerCase())) exactMap.set(en.toLowerCase(), native);
      const nk = normKey(en);
      if (nk && !normMap.has(nk)) normMap.set(nk, native);
    }
    if (alt) {
      if (!exactMap.has(alt.toLowerCase())) exactMap.set(alt.toLowerCase(), native);
      const nk = normKey(alt);
      if (nk && !normMap.has(nk)) normMap.set(nk, native);
    }
  }
  return { exactMap, normMap };
}

async function main() {
  let totalFiles = 0;
  let totalFeatures = 0;
  let totalMatched = 0;
  const unmatchedReport = {};

  for (const target of TARGETS) {
    const filePath = path.join(ADM1_DIR, target.file);
    if (!fs.existsSync(filePath)) {
      console.warn(`SKIP missing: ${target.file}`);
      continue;
    }

    const gj = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const manual = MANUAL_OVERRIDES[target.file] || {};
    const needsWikidata =
      !target.staticMap &&
      gj.features.some((f) => {
        const p = f.properties || {};
        const n = String(p.name || '').trim();
        return !(p.nativeName && target.scriptRe.test(p.nativeName)) && !manual[n];
      });

    let wd = { exactMap: new Map(), normMap: new Map() };
    if (needsWikidata) {
      try {
        wd = await fetchWikidataADM1(target.qid, target.langs);
      } catch (e) {
        console.warn(`  [warn] Wikidata failed for ${target.file}: ${e.message}`);
      }
      await sleep(300);
    }

    let matched = 0;
    const missing = [];

    for (const feat of gj.features) {
      const p = feat.properties || {};
      const name = String(p.name || '').trim();
      let nativeName = null;

      if (target.staticMap && target.staticMap[name]) {
        nativeName = target.staticMap[name];
      } else if (manual[name]) {
        nativeName = manual[name];
      } else if (p.nativeName && target.scriptRe.test(p.nativeName)) {
        nativeName = p.nativeName;
      } else {
        const candidates = [
          name,
          p.name_local,
          ...(String(p.name_alt || '').split('|').map((s) => s.trim())),
        ].filter(Boolean);

        for (const c of candidates) {
          const hit = wd.exactMap.get(c.toLowerCase()) || wd.normMap.get(normKey(c));
          if (hit && target.scriptRe.test(hit)) {
            nativeName = hit;
            break;
          }
        }
      }

      if (nativeName) {
        p.nativeName = nativeName;
        matched++;
      } else {
        missing.push(name);
      }
    }

    fs.writeFileSync(filePath, JSON.stringify(gj), 'utf8');
    totalFiles++;
    totalFeatures += gj.features.length;
    totalMatched += matched;
    if (missing.length > 0) unmatchedReport[target.file] = missing;
    console.log(`${target.file.padEnd(24)} ${matched}/${gj.features.length} enriched${missing.length ? ` | missing: ${missing.join(', ')}` : ' [100%]'}`);
  }

  console.log(`\nSummary: ${totalMatched}/${totalFeatures} features enriched across ${totalFiles} files.`);
  if (Object.keys(unmatchedReport).length > 0) {
    console.log('\nUnmatched items to fill with manual dictionary:');
    console.log(JSON.stringify(unmatchedReport, null, 2));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
