import fs from 'node:fs';
import path from 'node:path';

const UA = 'GeoQuizBuilder/1.0 (https://localhost; educational geography quiz dataset)';

const CAN_FLAGS = [
  { name: 'Alberta', code: 'AB', file: 'ab.svg', wiki: 'Flag_of_Alberta.svg', subtext: 'Province', aliases: ['AB'] },
  { name: 'British Columbia', code: 'BC', file: 'bc.svg', wiki: 'Flag_of_British_Columbia.svg', subtext: 'Province', aliases: ['BC'] },
  { name: 'Manitoba', code: 'MB', file: 'mb.svg', wiki: 'Flag_of_Manitoba.svg', subtext: 'Province', aliases: ['MB'] },
  { name: 'New Brunswick', code: 'NB', file: 'nb.svg', wiki: 'Flag_of_New_Brunswick.svg', subtext: 'Province', aliases: ['NB'] },
  { name: 'Newfoundland and Labrador', code: 'NL', file: 'nl.svg', wiki: 'Flag_of_Newfoundland_and_Labrador.svg', subtext: 'Province', aliases: ['NL', 'Newfoundland'] },
  { name: 'Nova Scotia', code: 'NS', file: 'ns.svg', wiki: 'Flag_of_Nova_Scotia.svg', subtext: 'Province', aliases: ['NS'] },
  { name: 'Ontario', code: 'ON', file: 'on.svg', wiki: 'Flag_of_Ontario.svg', subtext: 'Province', aliases: ['ON'] },
  { name: 'Prince Edward Island', code: 'PE', file: 'pe.svg', wiki: 'Flag_of_Prince_Edward_Island.svg', subtext: 'Province', aliases: ['PE', 'PEI'] },
  { name: 'Quebec', code: 'QC', file: 'qc.svg', wiki: 'Flag_of_Quebec.svg', subtext: 'Province', aliases: ['QC', 'Québec'] },
  { name: 'Saskatchewan', code: 'SK', file: 'sk.svg', wiki: 'Flag_of_Saskatchewan.svg', subtext: 'Province', aliases: ['SK'] },
  { name: 'Northwest Territories', code: 'NT', file: 'nt.svg', wiki: 'Flag_of_the_Northwest_Territories.svg', subtext: 'Territory', aliases: ['NT', 'NWT'] },
  { name: 'Nunavut', code: 'NU', file: 'nu.svg', wiki: 'Flag_of_Nunavut.svg', subtext: 'Territory', aliases: ['NU'] },
  { name: 'Yukon', code: 'YT', file: 'yt.svg', wiki: 'Flag_of_Yukon.svg', subtext: 'Territory', aliases: ['YT', 'Yukon Territory'] },
];

const MYS_FLAGS = [
  { name: 'Johor', code: 'JHR', file: 'jhr.svg', wiki: 'Flag_of_Johor.svg', subtext: 'State', aliases: ['Johore'] },
  { name: 'Kedah', code: 'KDH', file: 'kdh.svg', wiki: 'Flag_of_Kedah.svg', subtext: 'State', aliases: [] },
  { name: 'Kelantan', code: 'KTN', file: 'ktn.svg', wiki: 'Flag_of_Kelantan.svg', subtext: 'State', aliases: [] },
  { name: 'Malacca', code: 'MLK', file: 'mlk.svg', wiki: 'Flag_of_Malacca.svg', subtext: 'State', aliases: ['Melaka'] },
  { name: 'Negeri Sembilan', code: 'NSN', file: 'nsn.svg', wiki: 'Flag_of_Negeri_Sembilan.svg', subtext: 'State', aliases: [] },
  { name: 'Pahang', code: 'PHG', file: 'phg.svg', wiki: 'Flag_of_Pahang.svg', subtext: 'State', aliases: [] },
  { name: 'Penang', code: 'PNG', file: 'png.svg', wiki: 'Flag_of_Penang_(Malaysia).svg', subtext: 'State', aliases: ['Pulau Pinang'] },
  { name: 'Perak', code: 'PRK', file: 'prk.svg', wiki: 'Flag_of_Perak.svg', subtext: 'State', aliases: [] },
  { name: 'Perlis', code: 'PLS', file: 'pls.svg', wiki: 'Flag_of_Perlis.svg', subtext: 'State', aliases: [] },
  { name: 'Sabah', code: 'SBH', file: 'sbh.svg', wiki: 'Flag_of_Sabah.svg', subtext: 'State', aliases: [] },
  { name: 'Sarawak', code: 'SWK', file: 'swk.svg', wiki: 'Flag_of_Sarawak.svg', subtext: 'State', aliases: [] },
  { name: 'Selangor', code: 'SGR', file: 'sgr.svg', wiki: 'Flag_of_Selangor.svg', subtext: 'State', aliases: [] },
  { name: 'Terengganu', code: 'TRG', file: 'trg.svg', wiki: 'Flag_of_Terengganu.svg', subtext: 'State', aliases: ['Trengganu'] },
  { name: 'Kuala Lumpur', code: 'KUL', file: 'kul.svg', wiki: 'Flag_of_Kuala_Lumpur,_Malaysia.svg', subtext: 'Federal Territory', aliases: ['KL'] },
  { name: 'Labuan', code: 'LBN', file: 'lbn.svg', wiki: 'Flag_of_Labuan.svg', subtext: 'Federal Territory', aliases: [] },
  { name: 'Putrajaya', code: 'PJY', file: 'pjy.svg', wiki: 'Flag_of_Putrajaya.svg', subtext: 'Federal Territory', aliases: [] },
];

async function resolveWikiUrls(wikiFiles) {
  const titles = wikiFiles.map((f) => 'File:' + f).join('|');
  const url = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(titles)}&prop=imageinfo&iiprop=url&redirects=1&format=json`;
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error('Wikimedia API HTTP ' + res.status);
  const data = await res.json();
  const normMap = {};
  for (const n of data.query.normalized || []) normMap[n.from] = n.to;
  const redirMap = {};
  for (const r of data.query.redirects || []) redirMap[r.from] = r.to;

  const titleToUrl = {};
  for (const page of Object.values(data.query.pages || {})) {
    if (page.imageinfo && page.imageinfo[0]?.url) {
      titleToUrl[page.title] = page.imageinfo[0].url;
    }
  }

  const out = {};
  for (const f of wikiFiles) {
    let t = 'File:' + f;
    if (normMap[t]) t = normMap[t];
    if (redirMap[t]) t = redirMap[t];
    out[f] = titleToUrl[t] || null;
  }
  return out;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function downloadGroup(items, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const urls = await resolveWikiUrls(items.map((i) => i.wiki));
  for (const item of items) {
    const u = urls[item.wiki];
    if (!u) throw new Error('Missing Wikimedia URL for ' + item.wiki);
    const dest = path.join(outDir, item.file);
    let ok = false;
    for (let attempt = 1; attempt <= 3; attempt++) {
      const r = await fetch(u, { headers: { 'User-Agent': UA } });
      if (r.ok) {
        const text = await r.text();
        if (text.length > 50 && /<svg/i.test(text)) {
          fs.writeFileSync(dest, text, 'utf8');
          ok = true;
          break;
        }
      }
      await sleep(1000 * attempt);
    }
    if (!ok) throw new Error('Failed to download valid SVG for ' + item.name + ' from ' + u);
    console.log('  OK', dest, fs.statSync(dest).size, 'bytes');
    await sleep(150);
  }
}

async function main() {
  console.log('Downloading Canada flags (13)...');
  await downloadGroup(CAN_FLAGS, 'public/data/flags/can');
  console.log('Downloading Malaysia flags (16)...');
  await downloadGroup(MYS_FLAGS, 'public/data/flags/mys');

  const fqPath = 'src/data/subdivisionFlagQuizzes.json';
  const fq = JSON.parse(fs.readFileSync(fqPath, 'utf8'));

  const canQuiz = {
    id: 'can-province-flags',
    title: 'Canada: Province & Territory Flags (13)',
    category: 'flags',
    format: 'flag',
    countryOrRegion: 'Canada',
    flagItems: CAN_FLAGS.map((f) => ({
      name: f.name,
      imageUrl: `/data/flags/can/${f.file}`,
      code: f.code,
      subtext: f.subtext,
      aliases: f.aliases,
    })),
    totalItems: CAN_FLAGS.length,
    tags: ['CAN', '1st-level-flags', 'flags'],
  };

  const mysQuiz = {
    id: 'mys-state-flags',
    title: 'Malaysia: State & Federal Territory Flags (16)',
    category: 'flags',
    format: 'flag',
    countryOrRegion: 'Malaysia',
    flagItems: MYS_FLAGS.map((f) => ({
      name: f.name,
      imageUrl: `/data/flags/mys/${f.file}`,
      code: f.code,
      subtext: f.subtext,
      ...(f.aliases.length ? { aliases: f.aliases } : {}),
    })),
    totalItems: MYS_FLAGS.length,
    tags: ['MYS', '1st-level-flags', 'flags'],
  };

  const filtered = fq.filter((q) => !['can-province-flags', 'mys-state-flags'].includes(q.id));
  filtered.push(canQuiz, mysQuiz);
  fs.writeFileSync(fqPath, JSON.stringify(filtered, null, 2) + '\n');
  console.log('Updated subdivisionFlagQuizzes.json, total quizzes:', filtered.length);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
