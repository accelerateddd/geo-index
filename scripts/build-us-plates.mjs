import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'public', 'plates', 'us');
const OUT_JSON = path.join(ROOT, 'src', 'data', 'usPlatesQuiz.json');
fs.mkdirSync(OUT_DIR, { recursive: true });

const UA = 'GeoQuizDataBuilder/1.0 (https://github.com/geoquiz; contact@geoquiz.local)';

const STATES = [
  { code: 'AL', name: 'Alabama', subtext: 'Heart of Dixie', aliases: ['AL'], bg: ['#c8e0f4', '#f7f9fc', '#2e6f9e'], text: '#163a5f', accent: '#c0392b', sample: '1A 23456' },
  { code: 'AK', name: 'Alaska', subtext: 'The Last Frontier', aliases: ['AK'], bg: ['#f5c518', '#f5c518', '#1b365d'], text: '#1b365d', accent: '#1b365d', sample: 'ABC 123' },
  { code: 'AZ', name: 'Arizona', subtext: 'Grand Canyon State', aliases: ['AZ'], bg: ['#e07a5f', '#f4d35e', '#3d2c5e'], text: '#1d1d3b', accent: '#2e7d32', sample: 'ABC 1234' },
  { code: 'AR', name: 'Arkansas', subtext: 'The Natural State', aliases: ['AR'], bg: ['#d6eaf8', '#ffffff', '#2e7d32'], text: '#1a3c6e', accent: '#c0392b', sample: '123 ABC' },
  { code: 'CA', name: 'California', subtext: 'Golden State', aliases: ['CA'], bg: ['#ffffff', '#ffffff', '#ffffff'], text: '#1a3a6c', accent: '#c62828', sample: '7ABC123' },
  { code: 'CO', name: 'Colorado', subtext: 'Centennial State', aliases: ['CO'], bg: ['#1b5e20', '#ffffff', '#ffffff'], text: '#1b5e20', accent: '#2e7d32', sample: 'ABC-123' },
  { code: 'CT', name: 'Connecticut', subtext: 'Constitution State', aliases: ['CT'], bg: ['#7fb3d5', '#eaf2f8', '#ffffff'], text: '#154360', accent: '#1f618d', sample: 'AB·12345' },
  { code: 'DE', name: 'Delaware', subtext: 'The First State', aliases: ['DE'], bg: ['#1c2e4a', '#1c2e4a', '#1c2e4a'], text: '#e8c547', accent: '#e8c547', sample: '123456' },
  { code: 'DC', name: 'District of Columbia', subtext: 'Taxation Without Representation', aliases: ['DC', 'Washington, D.C.', 'Washington DC', 'Washington D.C.'], bg: ['#ffffff', '#ffffff', '#ffffff'], text: '#1b365d', accent: '#c62828', sample: 'AB-1234' },
  { code: 'FL', name: 'Florida', subtext: 'Sunshine State', aliases: ['FL'], bg: ['#ffffff', '#fff8e1', '#e8f5e9'], text: '#2e7d32', accent: '#ef6c00', sample: 'ABC D12' },
  { code: 'GA', name: 'Georgia', subtext: 'Peach State', aliases: ['GA'], bg: ['#fff3e0', '#ffffff', '#f5cba7'], text: '#1b365d', accent: '#e67e22', sample: 'ABC1234' },
  { code: 'HI', name: 'Hawaii', subtext: 'Aloha State', aliases: ['HI'], bg: ['#ffffff', '#ffffff', '#ffffff'], text: '#111111', accent: '#e53935', sample: 'ABC 123' },
  { code: 'ID', name: 'Idaho', subtext: 'Famous Potatoes', aliases: ['ID'], bg: ['#c0392b', '#ffffff', '#1f4e79'], text: '#1f4e79', accent: '#c0392b', sample: '1A 12345' },
  { code: 'IL', name: 'Illinois', subtext: 'Land of Lincoln', aliases: ['IL'], bg: ['#d6eaf8', '#f8f9f9', '#d5dbdb'], text: '#1b365d', accent: '#c0392b', sample: 'AB 12345' },
  { code: 'IN', name: 'Indiana', subtext: 'Hoosier State', aliases: ['IN'], bg: ['#aed6f1', '#f9e79f', '#7d6608'], text: '#1b365d', accent: '#9a7d0a', sample: '123ABC' },
  { code: 'IA', name: 'Iowa', subtext: 'Hawkeye State', aliases: ['IA'], bg: ['#2980b9', '#ffffff', '#27ae60'], text: '#1b365d', accent: '#27ae60', sample: 'ABC 123' },
  { code: 'KS', name: 'Kansas', subtext: 'Sunflower State', aliases: ['KS'], bg: ['#1f4e79', '#d6eaf8', '#f4d03f'], text: '#1b365d', accent: '#d4ac0d', sample: '123 ABC' },
  { code: 'KY', name: 'Kentucky', subtext: 'Bluegrass State', aliases: ['KY'], bg: ['#1a5276', '#d6eaf8', '#ffffff'], text: '#154360', accent: '#1f618d', sample: '123 ABC' },
  { code: 'LA', name: 'Louisiana', subtext: 'Sportsman\'s Paradise', aliases: ['LA'], bg: ['#ffffff', '#ffffff', '#1b365d'], text: '#1b365d', accent: '#c0392b', sample: '123 ABC' },
  { code: 'ME', name: 'Maine', subtext: 'Vacationland', aliases: ['ME'], bg: ['#ffffff', '#fdfefe', '#e8f5e9'], text: '#1b365d', accent: '#2e7d32', sample: '1234 AB' },
  { code: 'MD', name: 'Maryland', subtext: 'Old Line State', aliases: ['MD'], bg: ['#ffffff', '#ffffff', '#f1c40f'], text: '#111111', accent: '#c0392b', sample: '1AB2345' },
  { code: 'MA', name: 'Massachusetts', subtext: 'The Spirit of America', aliases: ['MA'], bg: ['#ffffff', '#ffffff', '#ffffff'], text: '#c0392b', accent: '#1b365d', sample: '1AB 234' },
  { code: 'MI', name: 'Michigan', subtext: 'Pure Michigan', aliases: ['MI'], bg: ['#1b4f72', '#ffffff', '#ffffff'], text: '#1b4f72', accent: '#2e86c1', sample: 'ABC 1234' },
  { code: 'MN', name: 'Minnesota', subtext: '10,000 Lakes', aliases: ['MN'], bg: ['#aed6f1', '#ffffff', '#d6eaf8'], text: '#154360', accent: '#1f618d', sample: 'ABC 123' },
  { code: 'MS', name: 'Mississippi', subtext: 'Magnolia State', aliases: ['MS'], bg: ['#1b365d', '#2471a3', '#1b365d'], text: '#f4d03f', accent: '#f4d03f', sample: 'ABC 1234' },
  { code: 'MO', name: 'Missouri', subtext: 'Show-Me State', aliases: ['MO'], bg: ['#c0392b', '#ffffff', '#1f4e79'], text: '#1f4e79', accent: '#c0392b', sample: 'AB1 C2D' },
  { code: 'MT', name: 'Montana', subtext: 'Big Sky Country', aliases: ['MT'], bg: ['#1f4e79', '#5499c7', '#1b4f72'], text: '#ffffff', accent: '#f4d03f', sample: '1-12345A' },
  { code: 'NE', name: 'Nebraska', subtext: 'Cornhusker State', aliases: ['NE'], bg: ['#d6eaf8', '#ffffff', '#f5cba7'], text: '#1b365d', accent: '#b7950b', sample: 'ABC 123' },
  { code: 'NV', name: 'Nevada', subtext: 'Home Means Nevada', aliases: ['NV'], bg: ['#2980b9', '#d6eaf8', '#d4ac0d'], text: '#1b365d', accent: '#d4ac0d', sample: '123·ABC' },
  { code: 'NH', name: 'New Hampshire', subtext: 'Live Free or Die', aliases: ['NH'], bg: ['#d5f5e3', '#ffffff', '#a9dfbf'], text: '#145a32', accent: '#1e8449', sample: '123 4567' },
  { code: 'NJ', name: 'New Jersey', subtext: 'Garden State', aliases: ['NJ'], bg: ['#f9e79f', '#fcf3cf', '#ffffff'], text: '#111111', accent: '#b7950b', sample: 'A12·BCD' },
  { code: 'NM', name: 'New Mexico', subtext: 'Land of Enchantment', aliases: ['NM'], bg: ['#f4d03f', '#f4d03f', '#f4d03f'], text: '#c0392b', accent: '#c0392b', sample: '123-ABC' },
  { code: 'NY', name: 'New York', subtext: 'Excelsior', aliases: ['NY'], bg: ['#1b365d', '#ffffff', '#f39c12'], text: '#1b365d', accent: '#f39c12', sample: 'ABC-1234' },
  { code: 'NC', name: 'North Carolina', subtext: 'First in Flight', aliases: ['NC'], bg: ['#ffffff', '#eaf2f8', '#ffffff'], text: '#c0392b', accent: '#1f4e79', sample: 'ABC-1234' },
  { code: 'ND', name: 'North Dakota', subtext: 'Peace Garden State', aliases: ['ND'], bg: ['#5dade2', '#f9e79f', '#d35400'], text: '#1b365d', accent: '#b7950b', sample: '123 ABC' },
  { code: 'OH', name: 'Ohio', subtext: 'Birthplace of Aviation', aliases: ['OH'], bg: ['#2471a3', '#ffffff', '#27ae60'], text: '#1b365d', accent: '#c0392b', sample: 'ABC 1234' },
  { code: 'OK', name: 'Oklahoma', subtext: 'Explore Oklahoma', aliases: ['OK'], bg: ['#1a5276', '#2980b9', '#1a5276'], text: '#ffffff', accent: '#c0392b', sample: 'ABC-123' },
  { code: 'OR', name: 'Oregon', subtext: 'Beaver State', aliases: ['OR'], bg: ['#d6eaf8', '#ffffff', '#a9dfbf'], text: '#1b365d', accent: '#1e8449', sample: '123 ABC' },
  { code: 'PA', name: 'Pennsylvania', subtext: 'Keystone State', aliases: ['PA'], bg: ['#1b365d', '#ffffff', '#f1c40f'], text: '#1b365d', accent: '#f1c40f', sample: 'ABC-1234' },
  { code: 'RI', name: 'Rhode Island', subtext: 'Ocean State', aliases: ['RI'], bg: ['#ffffff', '#d6eaf8', '#2980b9'], text: '#1b365d', accent: '#2980b9', sample: '1AB-234' },
  { code: 'SC', name: 'South Carolina', subtext: 'While I Breathe, I Hope', aliases: ['SC'], bg: ['#d6eaf8', '#ffffff', '#2471a3'], text: '#1b365d', accent: '#2471a3', sample: 'ABC 123' },
  { code: 'SD', name: 'South Dakota', subtext: 'Great Faces. Great Places.', aliases: ['SD'], bg: ['#5dade2', '#ffffff', '#d5dbdb'], text: '#1b365d', accent: '#c0392b', sample: '1A 2345' },
  { code: 'TN', name: 'Tennessee', subtext: 'Volunteer State', aliases: ['TN'], bg: ['#1b365d', '#1b365d', '#1b365d'], text: '#ffffff', accent: '#c0392b', sample: '123 ABCD' },
  { code: 'TX', name: 'Texas', subtext: 'The Lone Star State', aliases: ['TX'], bg: ['#ffffff', '#ffffff', '#ffffff'], text: '#111111', accent: '#1b365d', sample: 'ABC-1234' },
  { code: 'UT', name: 'Utah', subtext: 'Life Elevated', aliases: ['UT'], bg: ['#e67e22', '#f5cba7', '#2980b9'], text: '#1b365d', accent: '#d35400', sample: 'A12 3BC' },
  { code: 'VT', name: 'Vermont', subtext: 'Green Mountain State', aliases: ['VT'], bg: ['#196f3d', '#196f3d', '#196f3d'], text: '#ffffff', accent: '#ffffff', sample: 'ABC 123' },
  { code: 'VA', name: 'Virginia', subtext: 'Virginia is for Lovers', aliases: ['VA'], bg: ['#ffffff', '#ffffff', '#ffffff'], text: '#1b365d', accent: '#c0392b', sample: 'ABC-1234' },
  { code: 'WA', name: 'Washington', subtext: 'Evergreen State', aliases: ['WA'], bg: ['#d6eaf8', '#ffffff', '#d5f5e3'], text: '#1b365d', accent: '#c0392b', sample: 'ABC1234' },
  { code: 'WV', name: 'West Virginia', subtext: 'Wild, Wonderful', aliases: ['WV'], bg: ['#1b365d', '#ffffff', '#f4d03f'], text: '#1b365d', accent: '#f4d03f', sample: '1AB 234' },
  { code: 'WI', name: 'Wisconsin', subtext: 'America\'s Dairyland', aliases: ['WI'], bg: ['#ffffff', '#ffffff', '#ffffff'], text: '#111111', accent: '#c0392b', sample: 'ABC-1234' },
  { code: 'WY', name: 'Wyoming', subtext: 'Equality State', aliases: ['WY'], bg: ['#5dade2', '#ffffff', '#a9cce3'], text: '#1b365d', accent: '#c0392b', sample: '1-12345' },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function getWikipediaGalleryFiles() {
  const url = 'https://en.wikipedia.org/w/api.php?action=parse&page=Vehicle_registration_plates_of_the_United_States&redirects=1&prop=wikitext&format=json';
  const data = await fetchJson(url);
  const wt = data.parse.wikitext['*'];
  const map = new Map();

  // Extract gallery block starting near Alabama
  const startIdx = wt.indexOf('{{gallery|');
  const endIdx = wt.indexOf('}}', startIdx + 100);
  const gallery = startIdx >= 0 ? wt.slice(startIdx, endIdx > startIdx ? endIdx : startIdx + 12000) : wt;

  // Only join a caption line that immediately follows a |File:... line (not || blank entries)
  const normalized = gallery.replace(/(\|(?:File|Image):[^\r\n|]+)\r?\n\|(?!\s*\||File:|Image:)/gi, '$1|');
  const lines = normalized.split('\n');
  for (const line of lines) {
    const fileMatch = line.match(/^\s*\|\s*(?:File|Image):([^|]+?)\s*\|/i);
    if (!fileMatch) continue;
    const fileName = fileMatch[1].trim().replace(/\s+/g, ' ');
    for (const st of STATES) {
      const escaped = st.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`\\|${escaped}\\]\\]|of ${escaped}(?: \\(U\\.S\\. state\\))?[|\\]]`, 'i');
      if (re.test(line) && !map.has(st.code)) {
        map.set(st.code, fileName);
      }
    }
  }
  return map;
}

async function searchCommonsForPlate(state) {
  const queries = [
    `"${state.name}" "license plate" 2018 OR 2019 OR 2020 OR 2021 OR 2022 OR 2023 OR 2024`,
    `"${state.name}" "license plate"`,
  ];
  for (const q of queries) {
    const url = `https://commons.wikimedia.org/w/api.php?action=query&list=search&srnamespace=6&srlimit=12&srsearch=${encodeURIComponent(q)}&format=json`;
    try {
      const data = await fetchJson(url);
      const hits = data?.query?.search || [];
      for (const h of hits) {
        const title = h.title.replace(/^File:/i, '');
        if (!/\.(jpg|jpeg|png)$/i.test(title)) continue;
        if (/trailer|motorcycle|truck|van|car|bus|sign|museum|collection|wall|map|flag|seal|quarter|coin|stamp|university|college|veteran|specialty|charity|sports|football|police|fire|diplomat|dealer|temp|temporary|historic|antique|19[0-8]\d/i.test(title)) continue;
        if (!/plate/i.test(title)) continue;
        if (!new RegExp(state.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(title) && !new RegExp(`\\b${state.code}\\b`).test(title)) continue;
        // Verify aspect ratio is roughly rectangular license plate (1.55 to 2.35)
        const info = await getCommonsThumbInfo(title);
        if (info && info.width && info.height) {
          const ratio = info.width / info.height;
          if (ratio >= 1.55 && ratio <= 2.35 && info.thumburl) {
            return { title, info };
          }
        }
      }
    } catch {
      // try next query
    }
    await sleep(150);
  }
  return null;
}

async function getCommonsThumbInfo(fileName) {
  const title = fileName.startsWith('File:') ? fileName : `File:${fileName}`;
  const url = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(title)}&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=360&format=json`;
  const data = await fetchJson(url);
  const pages = data?.query?.pages || {};
  const page = Object.values(pages)[0];
  if (!page || page.missing !== undefined || !page.imageinfo?.[0]) return null;
  return page.imageinfo[0];
}

async function downloadFile(url, destPath) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 1500) throw new Error(`Too small (${buf.length} bytes)`);
  fs.writeFileSync(destPath, buf);
  return buf.length;
}

function generateFallbackSvg(st) {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const [c1, c2, c3] = st.bg;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 180" width="360" height="180">
  <defs>
    <linearGradient id="bg-${st.code}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${c1}"/>
      <stop offset="50%" stop-color="${c2}"/>
      <stop offset="100%" stop-color="${c3}"/>
    </linearGradient>
  </defs>
  <rect x="4" y="4" width="352" height="172" rx="14" ry="14" fill="url(#bg-${st.code})" stroke="#222" stroke-width="4"/>
  <rect x="11" y="11" width="338" height="158" rx="9" ry="9" fill="none" stroke="${st.accent}" stroke-width="2" opacity="0.7"/>
  <!-- Bolt holes -->
  <rect x="64" y="18" width="16" height="7" rx="3.5" fill="#444" opacity="0.5"/>
  <rect x="280" y="18" width="16" height="7" rx="3.5" fill="#444" opacity="0.5"/>
  <rect x="64" y="155" width="16" height="7" rx="3.5" fill="#444" opacity="0.5"/>
  <rect x="280" y="155" width="16" height="7" rx="3.5" fill="#444" opacity="0.5"/>
  <!-- State name -->
  <text x="180" y="44" text-anchor="middle" font-family="Arial Black, Impact, sans-serif" font-size="22" font-weight="900" letter-spacing="1.5" fill="${st.accent}">${esc(st.name.toUpperCase())}</text>
  <!-- Plate number -->
  <text x="180" y="114" text-anchor="middle" font-family="Consolas, Menlo, monospace" font-size="52" font-weight="900" letter-spacing="3" fill="${st.text}">${esc(st.sample)}</text>
  <!-- Slogan -->
  <text x="180" y="152" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" font-weight="700" letter-spacing="0.8" fill="${st.accent}">${esc(st.subtext)}</text>
</svg>`;
}

async function main() {
  console.log('Fetching Wikipedia gallery for US license plates...');
  const galleryMap = await getWikipediaGalleryFiles();
  console.log(`Found ${galleryMap.size} files directly in Wikipedia gallery.`);

  const flagItems = [];
  let downloadedCount = 0;
  let fallbackCount = 0;

  for (const st of STATES) {
    const lower = st.code.toLowerCase();
    let savedFile = null;

    // Check if we already have a downloaded jpg/png from a previous run
    for (const ext of ['jpg', 'png']) {
      const existing = path.join(OUT_DIR, `${lower}.${ext}`);
      if (fs.existsSync(existing) && fs.statSync(existing).size > 2000) {
        savedFile = `${lower}.${ext}`;
        downloadedCount++;
        break;
      }
    }

    if (!savedFile) {
      let fileName = galleryMap.get(st.code);
      let info = null;

      if (fileName) {
        try {
          info = await getCommonsThumbInfo(fileName);
        } catch (e) {
          console.warn(`  [warn] imageinfo failed for ${st.code} (${fileName}): ${e.message}`);
        }
        await sleep(120);
      }

      if (!info?.thumburl) {
        const found = await searchCommonsForPlate(st);
        if (found) {
          fileName = found.title;
          info = found.info;
        }
      }

      if (info?.thumburl) {
        const ext = /\.png$/i.test(info.thumburl) || info.mime === 'image/png' ? 'png' : 'jpg';
        const dest = path.join(OUT_DIR, `${lower}.${ext}`);
        try {
          const bytes = await downloadFile(info.thumburl, dest);
          savedFile = `${lower}.${ext}`;
          downloadedCount++;
          console.log(`  [OK] ${st.code} (${st.name}) <- ${fileName} (${Math.round(bytes / 1024)} KB)`);
        } catch (e) {
          console.warn(`  [FAIL download] ${st.code}: ${e.message}`);
        }
        await sleep(180);
      }
    }

    if (!savedFile) {
      const dest = path.join(OUT_DIR, `${lower}.svg`);
      fs.writeFileSync(dest, generateFallbackSvg(st), 'utf8');
      savedFile = `${lower}.svg`;
      fallbackCount++;
      console.log(`  [SVG fallback] ${st.code} (${st.name})`);
    }

    flagItems.push({
      name: st.name,
      imageUrl: `/plates/us/${savedFile}`,
      code: st.code,
      subtext: st.subtext,
      aliases: st.aliases,
    });
  }

  const quizConfig = [
    {
      id: 'usa-license-plates',
      title: 'USA License Plates',
      category: 'flags',
      format: 'flag',
      countryOrRegion: 'United States',
      countryIso2: 'US',
      iconFlagUrl: '/data/flags/world/us.svg',
      totalItems: flagItems.length,
      tags: ['usa-plates', 'flags', 'license-plates', 'special'],
      flagItems,
    },
  ];

  fs.writeFileSync(OUT_JSON, JSON.stringify(quizConfig, null, 2) + '\n', 'utf8');
  console.log(`\nDone! Saved ${flagItems.length} US plates (${downloadedCount} real photos, ${fallbackCount} SVG fallbacks) -> ${OUT_JSON}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
