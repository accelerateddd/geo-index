import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'public', 'plates', 'us');
const OUT_JSON = path.join(ROOT, 'src', 'data', 'usPlatesQuiz.json');
fs.mkdirSync(OUT_DIR, { recursive: true });

const UA = 'GeoQuizDataBuilder/1.0 (https://github.com/geoquiz; contact@geoquiz.local)';

/**
 * Curated catalog of USA license plates (50 states + DC).
 * Each state has 1 to 4 entries representing common Street View / active / iconic plate designs.
 * - `file`: target filename in `public/plates/us/` (existing files are kept as-is)
 * - `variant`: label appended as "<State> — <variant>" when a state has 2+ plates
 * - `subtext`: motto or design subtitle shown in quiz UI
 * - `commons`: Wikimedia Commons File: title to download if `file` is not yet on disk
 */
const STATES = [
  {
    code: 'AL', name: 'Alabama', aliases: ['AL'],
    plates: [
      { file: 'al.jpg', variant: 'Heart of Dixie', subtext: 'Heart of Dixie' },
      { file: 'al-classic.jpg', variant: 'Stars Fell on Alabama', subtext: 'Stars Fell on Alabama', commons: 'AL 1997.jpg' },
    ],
  },
  {
    code: 'AK', name: 'Alaska', aliases: ['AK'],
    plates: [
      { file: 'ak.jpg', variant: 'The Last Frontier', subtext: 'The Last Frontier' },
      { file: 'ak-gold-rush.jpg', variant: 'Gold Rush', subtext: 'Gold Rush Centennial', commons: '2007 Alaska License Plate.jpg' },
    ],
  },
  {
    code: 'AZ', name: 'Arizona', aliases: ['AZ'],
    plates: [
      { file: 'az.png', variant: 'Desert Sunset', subtext: 'Grand Canyon State', commons: '2005 Arizona License Plate.png' },
      { file: 'az-classic.jpg', variant: 'Grand Canyon Classic', subtext: 'Grand Canyon State', commons: 'Arizona license plate.jpg' },
    ],
  },
  {
    code: 'AR', name: 'Arkansas', aliases: ['AR'],
    plates: [
      { file: 'ar.jpg', variant: 'Diamond', subtext: 'The Natural State' },
      { file: 'ar-natural.png', variant: 'Natural State Classic', subtext: 'The Natural State', commons: '1996–2006 series Arkansas license plate, 1998.png' },
    ],
  },
  {
    code: 'CA', name: 'California', aliases: ['CA'],
    plates: [
      { file: 'ca.jpg', variant: 'DMV Script', subtext: 'Golden State' },
      { file: 'ca-legacy.jpg', variant: '1960s Legacy Black & Yellow', subtext: '1960s Legacy', commons: 'California license plate legacy.jpg' },
    ],
  },
  {
    code: 'CO', name: 'Colorado', aliases: ['CO'],
    plates: [
      { file: 'co.jpg', variant: 'Green Mountains', subtext: 'Centennial State' },
      { file: 'co-white-mountains.jpg', variant: 'White Mountains', subtext: 'Colorful Colorado', commons: 'Colorado 2018 License Plate.jpg' },
      { file: 'co-classic.jpg', variant: 'Classic Green', subtext: 'Centennial State', commons: 'CO License Plate July 1992 - December 1999.jpg' },
    ],
  },
  {
    code: 'CT', name: 'Connecticut', aliases: ['CT'],
    plates: [
      { file: 'ct.jpg', variant: 'Blue Fade', subtext: 'Constitution State' },
    ],
  },
  {
    code: 'DE', name: 'Delaware', aliases: ['DE'],
    plates: [
      { file: 'de.png', variant: 'Blue & Gold', subtext: 'The First State' },
    ],
  },
  {
    code: 'DC', name: 'District of Columbia', aliases: ['DC', 'Washington, D.C.', 'Washington DC', 'Washington D.C.'],
    plates: [
      { file: 'dc.png', variant: 'Taxation Without Representation', subtext: 'Taxation Without Representation' },
    ],
  },
  {
    code: 'FL', name: 'Florida', aliases: ['FL'],
    plates: [
      { file: 'fl.jpg', variant: 'Sunshine State', subtext: 'Sunshine State' },
      { file: 'fl-oranges.jpg', variant: 'MyFlorida Oranges', subtext: 'Sunshine State', commons: '2018 Florida license plate 308 LYU.jpg' },
      { file: 'fl-trust.jpg', variant: 'In God We Trust', subtext: 'In God We Trust', commons: 'Florida license plate In God We Trust.jpg' },
    ],
  },
  {
    code: 'GA', name: 'Georgia', aliases: ['GA'],
    plates: [
      { file: 'ga.jpg', variant: 'Peach', subtext: 'Peach State' },
      { file: 'ga-classic.jpg', variant: 'Classic Peach', subtext: 'Georgia.gov', commons: '2007 Georgia license plate AXT 5757.jpg' },
    ],
  },
  {
    code: 'HI', name: 'Hawaii', aliases: ['HI'],
    plates: [
      { file: 'hi.jpg', variant: 'Rainbow', subtext: 'Aloha State' },
    ],
  },
  {
    code: 'ID', name: 'Idaho', aliases: ['ID'],
    plates: [
      { file: 'id.jpg', variant: 'Scenic Potatoes', subtext: 'Famous Potatoes' },
      { file: 'id-classic.png', variant: 'Famous Potatoes Classic', subtext: 'Famous Potatoes', commons: '1995 Idaho License Plate.png' },
    ],
  },
  {
    code: 'IL', name: 'Illinois', aliases: ['IL'],
    plates: [
      { file: 'il.png', variant: 'Lincoln Fade', subtext: 'Land of Lincoln', commons: '2017 Illinois License Plate.png' },
      { file: 'il-classic.png', variant: 'Land of Lincoln Classic', subtext: 'Land of Lincoln', commons: 'Illinois license plate.png' },
    ],
  },
  {
    code: 'IN', name: 'Indiana', aliases: ['IN'],
    plates: [
      { file: 'in.jpg', variant: 'Hoosier Specialty', subtext: 'Hoosier State' },
      { file: 'in-bridge.jpg', variant: 'Covered Bridge', subtext: 'Hoosier State', commons: 'Indiana license plate.jpg' },
      { file: 'in-trust.jpg', variant: 'In God We Trust', subtext: 'In God We Trust', commons: 'Indiana In God We Trust plate.jpg' },
      { file: 'in-bicentennial.jpg', variant: 'Bicentennial', subtext: 'Indiana Bicentennial', commons: 'Indiana Bicentennial Licence Plate.jpg' },
    ],
  },
  {
    code: 'IA', name: 'Iowa', aliases: ['IA'],
    plates: [
      { file: 'ia.jpg', variant: 'City & Farm Silhouette', subtext: 'Hawkeye State' },
      { file: 'ia-classic.png', variant: 'Classic Blue & White', subtext: 'Hawkeye State', commons: 'Iowa registarion plate (mid2000-jul2011).png' },
    ],
  },
  {
    code: 'KS', name: 'Kansas', aliases: ['KS'],
    plates: [
      { file: 'ks.jpg', variant: 'Ad Astra', subtext: 'Sunflower State' },
      { file: 'ks-future.jpg', variant: 'Powering the Future', subtext: 'Kansas Statehouse', commons: 'Kansas License Plate Base 2007-2018 (045 BKR).jpg' },
    ],
  },
  {
    code: 'KY', name: 'Kentucky', aliases: ['KY'],
    plates: [
      { file: 'ky.jpg', variant: 'Bluegrass', subtext: 'Bluegrass State' },
      { file: 'ky-unbridled.jpg', variant: 'Unbridled Spirit', subtext: 'Unbridled Spirit', commons: 'Kentucky050MDTPlate.jpg' },
    ],
  },
  {
    code: 'LA', name: 'Louisiana', aliases: ['LA'],
    plates: [
      { file: 'la.jpg', variant: 'America 250', subtext: "Sportsman's Paradise" },
      { file: 'la-pelican.jpg', variant: 'Pelican', subtext: "Sportsman's Paradise", commons: 'RWB 376.jpg' },
    ],
  },
  {
    code: 'ME', name: 'Maine', aliases: ['ME'],
    plates: [
      { file: 'me.jpg', variant: 'Ribbon Specialty', subtext: 'Vacationland' },
      { file: 'me-chickadee.jpg', variant: 'Chickadee', subtext: 'Vacationland', commons: 'Maine license plate.jpg' },
    ],
  },
  {
    code: 'MD', name: 'Maryland', aliases: ['MD'],
    plates: [
      { file: 'md.jpg', variant: 'State Flag', subtext: 'Old Line State' },
      { file: 'md-1812.jpg', variant: 'War of 1812', subtext: 'Star-Spangled 200', commons: 'Maryland War of 1812 License Plate.jpg' },
    ],
  },
  {
    code: 'MA', name: 'Massachusetts', aliases: ['MA'],
    plates: [
      { file: 'ma.png', variant: 'Spirit of America', subtext: 'The Spirit of America' },
      { file: 'ma-classic.jpg', variant: 'Classic Red on White', subtext: 'The Spirit of America', commons: 'Mass Plate Red on White V329.jpg' },
    ],
  },
  {
    code: 'MI', name: 'Michigan', aliases: ['MI'],
    plates: [
      { file: 'mi.jpg', variant: 'Pure Michigan', subtext: 'Pure Michigan' },
      { file: 'mi-water-winter.jpg', variant: 'Water-Winter Wonderland', subtext: 'Water-Winter Wonderland', commons: 'Michigan Wonderland Revival License Plate.jpg' },
      { file: 'mi-mackinac.jpg', variant: 'Mackinac Bridge', subtext: 'Spectacular Peninsulas', commons: 'Michigan Spectacular Peninsulas license plate.jpg' },
    ],
  },
  {
    code: 'MN', name: 'Minnesota', aliases: ['MN'],
    plates: [
      { file: 'mn.png', variant: '10,000 Lakes', subtext: '10,000 Lakes' },
      { file: 'mn-classic.jpg', variant: '10,000 Lakes Classic', subtext: 'Explore Minnesota', commons: 'Minnesota 2014 License Plate.jpg' },
    ],
  },
  {
    code: 'MS', name: 'Mississippi', aliases: ['MS'],
    plates: [
      { file: 'ms.jpg', variant: 'Magnolia', subtext: 'Magnolia State' },
      { file: 'ms-guitar.jpg', variant: 'Guitar', subtext: 'Birthplace of America\'s Music', commons: 'Mississippi 2012-2018 license plate.jpg' },
      { file: 'ms-blackout.png', variant: 'Blackout', subtext: 'In God We Trust', commons: '2024 Blackout Passenger Plate 0.png' },
    ],
  },
  {
    code: 'MO', name: 'Missouri', aliases: ['MO'],
    plates: [
      { file: 'mo.png', variant: 'Bicentennial', subtext: 'Show-Me State' },
      { file: 'mo-bluebird.png', variant: 'Bluebird', subtext: 'Show-Me State', commons: 'Missouri Bluebird WL7G7E.png' },
    ],
  },
  {
    code: 'MT', name: 'Montana', aliases: ['MT'],
    plates: [
      { file: 'mt.jpg', variant: 'Big Sky Blue', subtext: 'Big Sky Country' },
      { file: 'mt-classic.jpg', variant: 'Classic Scenic', subtext: 'Big Sky Country', commons: '2004MontanaPlate.jpg' },
    ],
  },
  {
    code: 'NE', name: 'Nebraska', aliases: ['NE'],
    plates: [
      { file: 'ne.jpg', variant: 'Sower 150th', subtext: 'Cornhusker State' },
    ],
  },
  {
    code: 'NV', name: 'Nevada', aliases: ['NV'],
    plates: [
      { file: 'nv.jpg', variant: 'Home Means Nevada', subtext: 'Home Means Nevada' },
      { file: 'nv-sunset.jpg', variant: 'Sunset', subtext: 'Silver State', commons: '2017 Nevada license plate.jpg' },
    ],
  },
  {
    code: 'NH', name: 'New Hampshire', aliases: ['NH'],
    plates: [
      { file: 'nh.jpg', variant: 'Old Man of the Mountain', subtext: 'Live Free or Die' },
    ],
  },
  {
    code: 'NJ', name: 'New Jersey', aliases: ['NJ'],
    plates: [
      { file: 'nj.jpg', variant: 'Pale Yellow Gradient', subtext: 'Garden State' },
      { file: 'nj-classic.jpg', variant: 'Garden State Classic', subtext: 'Garden State', commons: 'New Jersey 2011 license plate.jpg' },
    ],
  },
  {
    code: 'NM', name: 'New Mexico', aliases: ['NM'],
    plates: [
      { file: 'nm.jpg', variant: 'Turquoise Centennial', subtext: 'Land of Enchantment' },
      { file: 'nm-yellow.jpg', variant: 'Yellow Zia', subtext: 'Land of Enchantment', commons: 'NM Cenn 2010.jpg' },
      { file: 'nm-chile.jpg', variant: 'Chile Pepper', subtext: 'Chile Capital of the World', commons: 'NM Chile 2017.jpg' },
    ],
  },
  {
    code: 'NY', name: 'New York', aliases: ['NY'],
    plates: [
      { file: 'ny.jpg', variant: 'Empire Gold State', subtext: 'Empire State' },
      { file: 'ny-gold.jpg', variant: 'Empire Gold', subtext: 'Empire State', commons: 'New York license plate 2010.jpg' },
      { file: 'ny-empire.jpg', variant: 'Empire State Blue & White', subtext: 'The Empire State', commons: 'New York plate 4-2010.jpg' },
    ],
  },
  {
    code: 'NC', name: 'North Carolina', aliases: ['NC'],
    plates: [
      { file: 'nc.png', variant: 'First in Flight', subtext: 'First in Flight' },
      { file: 'nc-freedom.jpg', variant: 'First in Freedom', subtext: 'First in Freedom', commons: '2018 North Carolina license plate PFT-7753.jpg' },
    ],
  },
  {
    code: 'ND', name: 'North Dakota', aliases: ['ND'],
    plates: [
      { file: 'nd.jpg', variant: 'Badlands Sunrise', subtext: 'Peace Garden State' },
      { file: 'nd-peace.png', variant: 'Peace Garden Classic', subtext: 'Peace Garden State', commons: 'North Dakota license plate, 1989–1992 with January 1991 sticker.png' },
    ],
  },
  {
    code: 'OH', name: 'Ohio', aliases: ['OH'],
    plates: [
      { file: 'oh.png', variant: 'Sunrise', subtext: 'Birthplace of Aviation' },
      { file: 'oh-sunburst.jpg', variant: 'Sunburst', subtext: 'Birthplace of Aviation', commons: 'Sunburst Ohio License Plate.jpg' },
      { file: 'oh-pride.jpg', variant: 'Ohio Pride', subtext: 'Discover Ohio', commons: 'Ohio license plate 2013.jpg' },
    ],
  },
  {
    code: 'OK', name: 'Oklahoma', aliases: ['OK'],
    plates: [
      { file: 'ok.png', variant: 'Imagine That', subtext: 'Explore Oklahoma', commons: 'Imagine That.png' },
      { file: 'ok-native.png', variant: 'Native America', subtext: 'Native America', commons: 'Oklahoman license plate, 1989–1994 series with August 1992 sticker.png' },
    ],
  },
  {
    code: 'OR', name: 'Oregon', aliases: ['OR'],
    plates: [
      { file: 'or.jpg', variant: 'Douglas Fir Tree', subtext: 'Beaver State' },
      { file: 'or-crater.jpg', variant: 'Crater Lake', subtext: 'Crater Lake', commons: 'New Crater Lake license plate.jpg' },
      { file: 'or-salmon.jpg', variant: 'Salmon', subtext: 'Oregon Salmon', commons: 'Salmon plate.jpg' },
    ],
  },
  {
    code: 'PA', name: 'Pennsylvania', aliases: ['PA'],
    plates: [
      { file: 'pa.jpg', variant: 'Conserve Wild Resources', subtext: 'Keystone State' },
      { file: 'pa-visitpa.png', variant: 'VisitPA', subtext: 'visitPA.com', commons: '2017 Pennsylvanian license plate.png' },
      { file: 'pa-classic.jpg', variant: 'Classic Blue & Yellow', subtext: 'Keystone State', commons: '2010 Pennsylvania license plate - HJG-7895.jpg' },
    ],
  },
  {
    code: 'RI', name: 'Rhode Island', aliases: ['RI'],
    plates: [
      { file: 'ri.jpg', variant: 'Wave', subtext: 'Ocean State' },
    ],
  },
  {
    code: 'SC', name: 'South Carolina', aliases: ['SC'],
    plates: [
      { file: 'sc.png', variant: 'While I Breathe', subtext: 'While I Breathe, I Hope', commons: '2020 South Carolina passenger car rear license plate.png' },
      { file: 'sc-sunrise.jpg', variant: 'Palmetto Sunrise', subtext: 'Smiling Faces. Beautiful Places.', commons: 'SC Plate 98-08.jpg' },
      { file: 'sc-trust.png', variant: 'In God We Trust', subtext: 'In God We Trust', commons: '2016-present South Carolina license plate In God We Trust.png' },
    ],
  },
  {
    code: 'SD', name: 'South Dakota', aliases: ['SD'],
    plates: [
      { file: 'sd.jpg', variant: 'Mount Rushmore', subtext: 'Great Faces. Great Places.' },
      { file: 'sd-classic.jpg', variant: 'Mount Rushmore Classic', subtext: 'Great Faces. Great Places.', commons: 'South Dakota 2018 License Plate.jpg' },
    ],
  },
  {
    code: 'TN', name: 'Tennessee', aliases: ['TN'],
    plates: [
      { file: 'tn.png', variant: 'Blue Standard', subtext: 'Volunteer State' },
      { file: 'tn-green.jpg', variant: 'Green Mountains Classic', subtext: 'Volunteer State', commons: '2021 Tennessee base plate.jpg' },
    ],
  },
  {
    code: 'TX', name: 'Texas', aliases: ['TX'],
    plates: [
      { file: 'tx.png', variant: 'Classic Black & White', subtext: 'The Lone Star State' },
      { file: 'tx-panoramic.jpg', variant: 'Lone Star Panoramic', subtext: 'The Lone Star State', commons: 'Texas 2009-12 license plate.jpg' },
    ],
  },
  {
    code: 'UT', name: 'Utah', aliases: ['UT'],
    plates: [
      { file: 'ut.png', variant: 'Life Elevated', subtext: 'Life Elevated' },
      { file: 'ut-arch.jpg', variant: 'Delicate Arch', subtext: 'Life Elevated', commons: '2021 Utah Arch License Plate.jpg' },
      { file: 'ut-trust.png', variant: 'In God We Trust', subtext: 'In God We Trust', commons: 'Utah In God We Trust license plate.png' },
    ],
  },
  {
    code: 'VT', name: 'Vermont', aliases: ['VT'],
    plates: [
      { file: 'vt.jpg', variant: 'Green Standard', subtext: 'Green Mountain State' },
    ],
  },
  {
    code: 'VA', name: 'Virginia', aliases: ['VA'],
    plates: [
      { file: 'va.jpg', variant: 'Standard Blue & White', subtext: 'Virginia is for Lovers' },
      { file: 'va-bay.png', variant: 'Chesapeake Bay', subtext: 'Friend of the Chesapeake', commons: 'Virginia 2002 license plate 7537-BAY.png' },
    ],
  },
  {
    code: 'WA', name: 'Washington', aliases: ['WA'],
    plates: [
      { file: 'wa.jpg', variant: 'Mt. Rainier', subtext: 'Evergreen State' },
      { file: 'wa-classic.jpg', variant: 'Evergreen Classic', subtext: 'Evergreen State', commons: '2017 Washington License Plate.jpg' },
    ],
  },
  {
    code: 'WV', name: 'West Virginia', aliases: ['WV'],
    plates: [
      { file: 'wv.png', variant: 'Wild, Wonderful', subtext: 'Wild, Wonderful' },
      { file: 'wv-classic.jpg', variant: 'Classic', subtext: 'Wild, Wonderful', commons: '2008 West Virginia license plate - NAD 434.jpg' },
    ],
  },
  {
    code: 'WI', name: 'Wisconsin', aliases: ['WI'],
    plates: [
      { file: 'wi.jpg', variant: "America's Dairyland", subtext: "America's Dairyland" },
      { file: 'wi-road.jpg', variant: 'Road America Blackout', subtext: 'Road America', commons: 'Wisconsin "Road America" license plate.jpg' },
    ],
  },
  {
    code: 'WY', name: 'Wyoming', aliases: ['WY'],
    plates: [
      { file: 'wy.jpg', variant: 'Bucking Horse', subtext: 'Equality State', commons: '2018 Wyoming License Plate - University of Wyoming.jpg' },
      { file: 'wy-classic.jpg', variant: 'Steamboat Classic', subtext: 'Equality State', commons: 'Wyoming 1983 license plate - 11 751 AS.jpg' },
    ],
  },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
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

function isValidImageFile(filePath) {
  if (!fs.existsSync(filePath)) return false;
  const stat = fs.statSync(filePath);
  if (stat.size < 1500) return false;
  const buf = Buffer.alloc(12);
  const fd = fs.openSync(filePath, 'r');
  fs.readSync(fd, buf, 0, 12, 0);
  fs.closeSync(fd);
  const isJpg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const isWebp = buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP';
  return isJpg || isPng || isWebp;
}

async function main() {
  const flagItems = [];
  let reusedCount = 0;
  let downloadedCount = 0;
  let failedCount = 0;
  let multiVariantStates = 0;

  // Remove old SVG fallbacks once real photos replace them
  const svgFallbacks = ['az.svg', 'il.svg', 'ok.svg', 'sc.svg', 'wy.svg'];

  for (const st of STATES) {
    const validPlates = [];

    for (const plate of st.plates) {
      const dest = path.join(OUT_DIR, plate.file);
      if (isValidImageFile(dest)) {
        reusedCount++;
        validPlates.push(plate);
        continue;
      }

      if (!plate.commons) {
        console.warn(`  [MISSING] ${st.code} ${plate.file} has no commons source!`);
        failedCount++;
        continue;
      }

      try {
        const info = await getCommonsThumbInfo(plate.commons);
        if (!info?.thumburl) {
          console.warn(`  [NOT FOUND] ${st.code} ${plate.file} <- ${plate.commons}`);
          failedCount++;
          continue;
        }
        const bytes = await downloadFile(info.thumburl, dest);
        if (!isValidImageFile(dest)) {
          fs.unlinkSync(dest);
          console.warn(`  [INVALID IMG] ${st.code} ${plate.file}`);
          failedCount++;
          continue;
        }
        downloadedCount++;
        validPlates.push(plate);
        console.log(`  [OK] ${st.code} ${plate.file} <- ${plate.commons} (${Math.round(bytes / 1024)} KB)`);
      } catch (e) {
        console.warn(`  [FAIL] ${st.code} ${plate.file} (${plate.commons}): ${e.message}`);
        failedCount++;
      }
      await sleep(160);
    }

    if (validPlates.length >= 2) multiVariantStates++;

    const isMulti = validPlates.length >= 2;
    for (const plate of validPlates) {
      const itemName = isMulti ? `${st.name} — ${plate.variant}` : st.name;
      const aliases = isMulti ? [st.name, ...st.aliases] : [...st.aliases];
      flagItems.push({
        name: itemName,
        imageUrl: `/plates/us/${plate.file}`,
        code: st.code,
        subtext: plate.subtext,
        aliases,
      });
    }
  }

  // Clean up replaced SVG fallbacks if their real photo counterparts now exist
  for (const svg of svgFallbacks) {
    const code = svg.replace('.svg', '');
    const hasReal = flagItems.some((item) => item.imageUrl.startsWith(`/plates/us/${code}.`) && !item.imageUrl.endsWith('.svg'));
    const svgPath = path.join(OUT_DIR, svg);
    if (hasReal && fs.existsSync(svgPath)) {
      fs.unlinkSync(svgPath);
      console.log(`  [CLEANUP] Removed replaced SVG fallback: ${svg}`);
    }
  }

  // Verify uniqueness of names
  const names = new Set();
  for (const item of flagItems) {
    if (names.has(item.name)) {
      throw new Error(`Duplicate flagItem name detected: ${item.name}`);
    }
    names.add(item.name);
  }

  const quizConfig = [
    {
      id: 'usa-license-plates',
      title: `USA License Plates (${flagItems.length})`,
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
  console.log(`\nDone! Saved ${flagItems.length} US plates across ${STATES.length} jurisdictions (${multiVariantStates} with multiple variants; ${reusedCount} reused, ${downloadedCount} downloaded, ${failedCount} failed) -> ${OUT_JSON}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
