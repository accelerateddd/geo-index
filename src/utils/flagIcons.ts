import type { QuizConfig } from '../types/quiz';
import { resolveAssetUrl } from './assetUrl';

const COUNTRY_NAME_TO_ISO2: Record<string, string> = {
  australia: 'au',
  'new zealand': 'nz',
  'papua new guinea': 'pg',
  fiji: 'fj',
  'solomon islands': 'sb',
  vanuatu: 'vu',
  samoa: 'ws',
  kiribati: 'ki',
  tonga: 'to',
  micronesia: 'fm',
  palau: 'pw',
  'marshall islands': 'mh',
  tuvalu: 'tv',
  nauru: 'nr',
  albania: 'al',
  andorra: 'ad',
  austria: 'at',
  belarus: 'by',
  belgium: 'be',
  'bosnia and herzegovina': 'ba',
  bulgaria: 'bg',
  croatia: 'hr',
  cyprus: 'cy',
  czechia: 'cz',
  'czech republic': 'cz',
  denmark: 'dk',
  estonia: 'ee',
  finland: 'fi',
  france: 'fr',
  germany: 'de',
  greece: 'gr',
  hungary: 'hu',
  iceland: 'is',
  ireland: 'ie',
  italy: 'it',
  kosovo: 'xk',
  latvia: 'lv',
  liechtenstein: 'li',
  lithuania: 'lt',
  luxembourg: 'lu',
  malta: 'mt',
  moldova: 'md',
  monaco: 'mc',
  montenegro: 'me',
  netherlands: 'nl',
  'north macedonia': 'mk',
  norway: 'no',
  poland: 'pl',
  portugal: 'pt',
  romania: 'ro',
  russia: 'ru',
  'san marino': 'sm',
  serbia: 'rs',
  slovakia: 'sk',
  slovenia: 'si',
  spain: 'es',
  sweden: 'se',
  switzerland: 'ch',
  ukraine: 'ua',
  'united kingdom': 'gb',
  'vatican city': 'va',
  afghanistan: 'af',
  armenia: 'am',
  azerbaijan: 'az',
  bahrain: 'bh',
  bangladesh: 'bd',
  bhutan: 'bt',
  brunei: 'bn',
  cambodia: 'kh',
  china: 'cn',
  georgia: 'ge',
  india: 'in',
  indonesia: 'id',
  iran: 'ir',
  iraq: 'iq',
  israel: 'il',
  japan: 'jp',
  jordan: 'jo',
  kazakhstan: 'kz',
  kuwait: 'kw',
  kyrgyzstan: 'kg',
  laos: 'la',
  lebanon: 'lb',
  malaysia: 'my',
  maldives: 'mv',
  mongolia: 'mn',
  myanmar: 'mm',
  nepal: 'np',
  'north korea': 'kp',
  oman: 'om',
  pakistan: 'pk',
  palestine: 'ps',
  philippines: 'ph',
  qatar: 'qa',
  'saudi arabia': 'sa',
  singapore: 'sg',
  'south korea': 'kr',
  'sri lanka': 'lk',
  syria: 'sy',
  taiwan: 'tw',
  tajikistan: 'tj',
  thailand: 'th',
  'timor-leste': 'tl',
  'east timor': 'tl',
  turkey: 'tr',
  turkmenistan: 'tm',
  'united arab emirates': 'ae',
  uzbekistan: 'uz',
  vietnam: 'vn',
  yemen: 'ye',
  algeria: 'dz',
  angola: 'ao',
  benin: 'bj',
  botswana: 'bw',
  'burkina faso': 'bf',
  burundi: 'bi',
  'cabo verde': 'cv',
  'cape verde': 'cv',
  cameroon: 'cm',
  'central african republic': 'cf',
  chad: 'td',
  comoros: 'km',
  'democratic republic of the congo': 'cd',
  'republic of the congo': 'cg',
  'ivory coast': 'ci',
  "cote d'ivoire": 'ci',
  djibouti: 'dj',
  egypt: 'eg',
  'equatorial guinea': 'gq',
  eritrea: 'er',
  eswatini: 'sz',
  ethiopia: 'et',
  gabon: 'ga',
  gambia: 'gm',
  ghana: 'gh',
  guinea: 'gn',
  'guinea-bissau': 'gw',
  kenya: 'ke',
  lesotho: 'ls',
  liberia: 'lr',
  libya: 'ly',
  madagascar: 'mg',
  malawi: 'mw',
  mali: 'ml',
  mauritania: 'mr',
  mauritius: 'mu',
  morocco: 'ma',
  mozambique: 'mz',
  namibia: 'na',
  niger: 'ne',
  nigeria: 'ng',
  rwanda: 'rw',
  'sao tome and principe': 'st',
  senegal: 'sn',
  seychelles: 'sc',
  'sierra leone': 'sl',
  somalia: 'so',
  'south africa': 'za',
  'south sudan': 'ss',
  sudan: 'sd',
  tanzania: 'tz',
  togo: 'tg',
  tunisia: 'tn',
  uganda: 'ug',
  zambia: 'zm',
  zimbabwe: 'zw',
  'antigua and barbuda': 'ag',
  argentina: 'ar',
  bahamas: 'bs',
  barbados: 'bb',
  belize: 'bz',
  bolivia: 'bo',
  brazil: 'br',
  canada: 'ca',
  chile: 'cl',
  colombia: 'co',
  'costa rica': 'cr',
  cuba: 'cu',
  dominica: 'dm',
  'dominican republic': 'do',
  ecuador: 'ec',
  'el salvador': 'sv',
  grenada: 'gd',
  guatemala: 'gt',
  guyana: 'gy',
  haiti: 'ht',
  honduras: 'hn',
  jamaica: 'jm',
  mexico: 'mx',
  nicaragua: 'ni',
  panama: 'pa',
  paraguay: 'py',
  peru: 'pe',
  'saint kitts and nevis': 'kn',
  'saint lucia': 'lc',
  'saint vincent and the grenadines': 'vc',
  suriname: 'sr',
  'trinidad and tobago': 'tt',
  'united states': 'us',
  'united states of america': 'us',
  uruguay: 'uy',
  venezuela: 've',
};

export function getCountryFlagIconByName(countryName: string): string | null {
  const key = (countryName || '').trim().toLowerCase();
  const iso2 = COUNTRY_NAME_TO_ISO2[key];
  return iso2 ? resolveAssetUrl(`/data/flags/world/${iso2}.svg`) : null;
}

export function getQuizFlagIconUrl(quiz: QuizConfig): string | null {
  if (quiz.iconFlagUrl) return resolveAssetUrl(quiz.iconFlagUrl);

  // 1. Check Australian state tag (e.g. AU-NSW, AU-VIC, etc.)
  const ausStateTag = quiz.tags.find((t) => /^AU-(NSW|VIC|QLD|WA|SA|TAS|NT|ACT)$/.test(t));
  if (ausStateTag) {
    const code = ausStateTag.slice(3).toLowerCase();
    return resolveAssetUrl(`/data/flags/aus/${code}.svg`);
  }

  // 2. Check US state tag (e.g. US-CA, US-TX, etc.)
  const usStateTag = quiz.tags.find((t) => /^US-[A-Z]{2}$/.test(t));
  if (usStateTag) {
    const code = usStateTag.slice(3).toLowerCase();
    return resolveAssetUrl(`/data/flags/usa/${code}.svg`);
  }

  // 3. Check Brazil state tag (e.g. BR-SP)
  const brStateTag = quiz.tags.find((t) => /^BR-[A-Z]{2}$/.test(t));
  if (brStateTag) {
    const code = brStateTag.slice(3).toLowerCase();
    return resolveAssetUrl(`/data/flags/bra/${code}.svg`);
  }

  // 4. Check UK constituent nations (Scotland, Wales, Northern Ireland, England)
  if (quiz.tags.includes('UK-SCT') || quiz.tags.includes('scotland')) {
    return resolveAssetUrl('/data/flags/world/gb-sct.svg');
  }
  if (quiz.tags.includes('UK-WLS') || quiz.tags.includes('wales')) {
    return resolveAssetUrl('/data/flags/world/gb-wls.svg');
  }
  if (quiz.tags.includes('UK-NIR') || quiz.tags.includes('northern-ireland')) {
    return resolveAssetUrl('/data/flags/world/gb-nir.svg');
  }
  if (quiz.tags.includes('UK-ENG') || quiz.tags.includes('england')) {
    return resolveAssetUrl('/data/flags/world/gb-eng.svg');
  }

  // 5. Check country name
  return getCountryFlagIconByName(quiz.countryOrRegion);
}
