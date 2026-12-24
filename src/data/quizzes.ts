import type {
  CityPointItem,
  FlagQuizItem,
  MegaSynthesisSlot,
  QuizConfig,
} from '../types/quiz';
import generatedAdm1 from './generatedAdm1Quizzes.json';
import subdivisionFlagQuizzes from './subdivisionFlagQuizzes.json';
import worldCapitalsQuiz from './worldCapitalsQuiz.json';
import riverQuizzes from './riverQuizzes.json';
import usaCountyQuizzes from './usaCountyQuizzes.json';
import usaCountySeatQuizzes from './usaCountySeatQuizzes.json';
import ausLgaQuizzes from './ausLgaQuizzes.json';
import sydneySuburbQuizzes from './sydneySuburbQuizzes.json';
import generatedNewQuizzes from './generatedNewQuizzes.json';
import extraQuizzes from './extraQuizzes.json';
import braMuniQuizzes from './braMuniQuizzes.json';
import mexMuniQuizzes from './mexMuniQuizzes.json';
import argLocalidadesQuizzes from './argLocalidadesQuizzes.json';
import usPlatesQuiz from './usPlatesQuiz.json';
import indiaDistrictsQuiz from './indiaDistrictsQuiz.json';

const UGANDA_ALIASES: Record<string, string[]> = {
  'Kampala': ['Kampala City'],
  'Kassanda': ['Kasanda'],
  'Luwero': ['Luweero'],
  'Masaka': ['Masaka City'],
  'Ssembabule': ['Sembabule'],
  'Kibaale': ['Kibale'],
  'Madi-Okollo': ['Madi Okollo'],
  'Kabarole': ['Fort Portal', 'Fort Portal City'],
  'Arua': ['Arua City'],
  'Gulu': ['Gulu City'],
  'Jinja': ['Jinja City'],
  'Lira': ['Lira City'],
  'Mbale': ['Mbale City'],
  'Mbarara': ['Mbarara City'],
  'Soroti': ['Soroti City'],
  'Hoima': ['Hoima City'],
};

export const AUSTRALIAN_CITIES_100K: CityPointItem[] = [
  { name: 'Sydney', lat: -33.8688, lng: 151.2093, stateOrRegion: 'NSW', population: 5312000 },
  { name: 'Melbourne', lat: -37.8136, lng: 144.9631, stateOrRegion: 'VIC', population: 5078000 },
  { name: 'Brisbane', lat: -27.4705, lng: 153.026, stateOrRegion: 'QLD', population: 2514000 },
  { name: 'Perth', lat: -31.9523, lng: 115.8613, stateOrRegion: 'WA', population: 2125000 },
  { name: 'Adelaide', lat: -34.9285, lng: 138.6007, stateOrRegion: 'SA', population: 1376000 },
  { name: 'Gold Coast', lat: -28.0167, lng: 153.4, stateOrRegion: 'QLD', population: 709000 },
  { name: 'Newcastle', lat: -32.9283, lng: 151.7817, stateOrRegion: 'NSW', population: 505000 },
  { name: 'Canberra', lat: -35.2809, lng: 149.13, stateOrRegion: 'ACT', population: 462000 },
  { name: 'Sunshine Coast', lat: -26.65, lng: 153.0667, stateOrRegion: 'QLD', population: 348000 },
  { name: 'Central Coast', lat: -33.425, lng: 151.3414, stateOrRegion: 'NSW', population: 346000, aliases: ['Gosford'] },
  { name: 'Wollongong', lat: -34.4278, lng: 150.8931, stateOrRegion: 'NSW', population: 309000 },
  { name: 'Geelong', lat: -38.1499, lng: 144.3617, stateOrRegion: 'VIC', population: 282000 },
  { name: 'Hobart', lat: -42.8821, lng: 147.3272, stateOrRegion: 'TAS', population: 247000 },
  { name: 'Townsville', lat: -19.259, lng: 146.8169, stateOrRegion: 'QLD', population: 183000 },
  { name: 'Cairns', lat: -16.9186, lng: 145.7781, stateOrRegion: 'QLD', population: 155000 },
  { name: 'Toowoomba', lat: -27.5598, lng: 151.9507, stateOrRegion: 'QLD', population: 142000 },
  { name: 'Darwin', lat: -12.4634, lng: 130.8456, stateOrRegion: 'NT', population: 148000 },
  { name: 'Ballarat', lat: -37.5622, lng: 143.8503, stateOrRegion: 'VIC', population: 111000 },
  { name: 'Bendigo', lat: -36.757, lng: 144.2794, stateOrRegion: 'VIC', population: 103000 },
];

export const US_TOP_CITIES_SAMPLE: CityPointItem[] = [
  { name: 'New York', lat: 40.7128, lng: -74.006, stateOrRegion: 'NY', aliases: ['New York City', 'NYC'] },
  { name: 'Los Angeles', lat: 34.0522, lng: -118.2437, stateOrRegion: 'CA', aliases: ['LA'] },
  { name: 'Chicago', lat: 41.8781, lng: -87.6298, stateOrRegion: 'IL' },
  { name: 'Houston', lat: 29.7604, lng: -95.3698, stateOrRegion: 'TX' },
  { name: 'Phoenix', lat: 33.4484, lng: -112.074, stateOrRegion: 'AZ' },
  { name: 'Philadelphia', lat: 39.9526, lng: -75.1652, stateOrRegion: 'PA', aliases: ['Philly'] },
  { name: 'San Antonio', lat: 29.4241, lng: -98.4936, stateOrRegion: 'TX' },
  { name: 'San Diego', lat: 32.7157, lng: -117.1611, stateOrRegion: 'CA' },
  { name: 'Dallas', lat: 32.7767, lng: -96.797, stateOrRegion: 'TX' },
  { name: 'San Jose', lat: 37.3382, lng: -121.8863, stateOrRegion: 'CA' },
  { name: 'Austin', lat: 30.2672, lng: -97.7431, stateOrRegion: 'TX' },
  { name: 'Jacksonville', lat: 30.3322, lng: -81.6557, stateOrRegion: 'FL' },
  { name: 'San Francisco', lat: 37.7749, lng: -122.4194, stateOrRegion: 'CA', aliases: ['SF'] },
  { name: 'Seattle', lat: 47.6062, lng: -122.3321, stateOrRegion: 'WA' },
  { name: 'Denver', lat: 39.7392, lng: -104.9903, stateOrRegion: 'CO' },
  { name: 'Washington', lat: 38.9072, lng: -77.0369, stateOrRegion: 'DC', aliases: ['Washington DC', 'DC'] },
  { name: 'Boston', lat: 42.3601, lng: -71.0589, stateOrRegion: 'MA' },
  { name: 'Miami', lat: 25.7617, lng: -80.1918, stateOrRegion: 'FL' },
  { name: 'Atlanta', lat: 33.749, lng: -84.388, stateOrRegion: 'GA' },
  { name: 'Minneapolis', lat: 44.9778, lng: -93.265, stateOrRegion: 'MN' },
];

export const AUSTRALIAN_STATE_FLAGS: FlagQuizItem[] = [
  { name: 'New South Wales', imageUrl: '/data/flags/aus/nsw.svg', code: 'NSW', aliases: ['NSW'] },
  { name: 'Victoria', imageUrl: '/data/flags/aus/vic.svg', code: 'VIC', aliases: ['VIC'] },
  { name: 'Queensland', imageUrl: '/data/flags/aus/qld.svg', code: 'QLD', aliases: ['QLD'] },
  { name: 'Western Australia', imageUrl: '/data/flags/aus/wa.svg', code: 'WA', aliases: ['WA'] },
  { name: 'South Australia', imageUrl: '/data/flags/aus/sa.svg', code: 'SA', aliases: ['SA'] },
  { name: 'Tasmania', imageUrl: '/data/flags/aus/tas.svg', code: 'TAS', aliases: ['TAS'] },
  {
    name: 'Australian Capital Territory',
    imageUrl: '/data/flags/aus/act.svg',
    code: 'ACT',
    aliases: ['ACT', 'Canberra'],
  },
  { name: 'Northern Territory', imageUrl: '/data/flags/aus/nt.svg', code: 'NT', aliases: ['NT'] },
];

const SOVEREIGN_COUNTRY_FLAGS_LIST: Array<{ code: string; name: string; continent: string; aliases?: string[] }> = [
  // Oceania
  { code: 'au', name: 'Australia', continent: 'Oceania' },
  { code: 'nz', name: 'New Zealand', continent: 'Oceania', aliases: ['NZ'] },
  { code: 'pg', name: 'Papua New Guinea', continent: 'Oceania', aliases: ['PNG'] },
  { code: 'fj', name: 'Fiji', continent: 'Oceania' },
  { code: 'sb', name: 'Solomon Islands', continent: 'Oceania' },
  { code: 'vu', name: 'Vanuatu', continent: 'Oceania' },
  { code: 'ws', name: 'Samoa', continent: 'Oceania' },
  { code: 'ki', name: 'Kiribati', continent: 'Oceania' },
  { code: 'to', name: 'Tonga', continent: 'Oceania' },
  { code: 'fm', name: 'Micronesia', continent: 'Oceania', aliases: ['Federated States of Micronesia', 'FSM'] },
  { code: 'pw', name: 'Palau', continent: 'Oceania' },
  { code: 'mh', name: 'Marshall Islands', continent: 'Oceania' },
  { code: 'TV', name: 'Tuvalu', continent: 'Oceania' },
  { code: 'nr', name: 'Nauru', continent: 'Oceania' },
  // Europe
  { code: 'al', name: 'Albania', continent: 'Europe' },
  { code: 'ad', name: 'Andorra', continent: 'Europe' },
  { code: 'at', name: 'Austria', continent: 'Europe' },
  { code: 'by', name: 'Belarus', continent: 'Europe' },
  { code: 'be', name: 'Belgium', continent: 'Europe' },
  { code: 'ba', name: 'Bosnia and Herzegovina', continent: 'Europe', aliases: ['Bosnia'] },
  { code: 'bg', name: 'Bulgaria', continent: 'Europe' },
  { code: 'hr', name: 'Croatia', continent: 'Europe' },
  { code: 'cy', name: 'Cyprus', continent: 'Europe' },
  { code: 'cz', name: 'Czechia', continent: 'Europe', aliases: ['Czech Republic'] },
  { code: 'dk', name: 'Denmark', continent: 'Europe' },
  { code: 'ee', name: 'Estonia', continent: 'Europe' },
  { code: 'fi', name: 'Finland', continent: 'Europe' },
  { code: 'fr', name: 'France', continent: 'Europe' },
  { code: 'de', name: 'Germany', continent: 'Europe' },
  { code: 'gr', name: 'Greece', continent: 'Europe' },
  { code: 'hu', name: 'Hungary', continent: 'Europe' },
  { code: 'is', name: 'Iceland', continent: 'Europe' },
  { code: 'ie', name: 'Ireland', continent: 'Europe' },
  { code: 'it', name: 'Italy', continent: 'Europe' },
  { code: 'xk', name: 'Kosovo', continent: 'Europe' },
  { code: 'lv', name: 'Latvia', continent: 'Europe' },
  { code: 'li', name: 'Liechtenstein', continent: 'Europe' },
  { code: 'lt', name: 'Lithuania', continent: 'Europe' },
  { code: 'lu', name: 'Luxembourg', continent: 'Europe' },
  { code: 'mt', name: 'Malta', continent: 'Europe' },
  { code: 'md', name: 'Moldova', continent: 'Europe' },
  { code: 'mc', name: 'Monaco', continent: 'Europe' },
  { code: 'me', name: 'Montenegro', continent: 'Europe' },
  { code: 'nl', name: 'Netherlands', continent: 'Europe', aliases: ['Holland'] },
  { code: 'mk', name: 'North Macedonia', continent: 'Europe', aliases: ['Macedonia'] },
  { code: 'no', name: 'Norway', continent: 'Europe' },
  { code: 'pl', name: 'Poland', continent: 'Europe' },
  { code: 'pt', name: 'Portugal', continent: 'Europe' },
  { code: 'ro', name: 'Romania', continent: 'Europe' },
  { code: 'ru', name: 'Russia', continent: 'Europe' },
  { code: 'sm', name: 'San Marino', continent: 'Europe' },
  { code: 'rs', name: 'Serbia', continent: 'Europe' },
  { code: 'sk', name: 'Slovakia', continent: 'Europe' },
  { code: 'si', name: 'Slovenia', continent: 'Europe' },
  { code: 'es', name: 'Spain', continent: 'Europe' },
  { code: 'se', name: 'Sweden', continent: 'Europe' },
  { code: 'ch', name: 'Switzerland', continent: 'Europe' },
  { code: 'ua', name: 'Ukraine', continent: 'Europe' },
  { code: 'gb', name: 'United Kingdom', continent: 'Europe', aliases: ['UK', 'Great Britain'] },
  { code: 'va', name: 'Vatican City', continent: 'Europe', aliases: ['Vatican', 'Holy See'] },
  // Asia
  { code: 'af', name: 'Afghanistan', continent: 'Asia' },
  { code: 'am', name: 'Armenia', continent: 'Asia' },
  { code: 'az', name: 'Azerbaijan', continent: 'Asia' },
  { code: 'bh', name: 'Bahrain', continent: 'Asia' },
  { code: 'bd', name: 'Bangladesh', continent: 'Asia' },
  { code: 'bt', name: 'Bhutan', continent: 'Asia' },
  { code: 'bn', name: 'Brunei', continent: 'Asia' },
  { code: 'kh', name: 'Cambodia', continent: 'Asia' },
  { code: 'cn', name: 'China', continent: 'Asia', aliases: ['PRC'] },
  { code: 'ge', name: 'Georgia', continent: 'Asia' },
  { code: 'in', name: 'India', continent: 'Asia' },
  { code: 'id', name: 'Indonesia', continent: 'Asia' },
  { code: 'ir', name: 'Iran', continent: 'Asia' },
  { code: 'iq', name: 'Iraq', continent: 'Asia' },
  { code: 'il', name: 'Israel', continent: 'Asia' },
  { code: 'jp', name: 'Japan', continent: 'Asia' },
  { code: 'jo', name: 'Jordan', continent: 'Asia' },
  { code: 'kz', name: 'Kazakhstan', continent: 'Asia' },
  { code: 'kw', name: 'Kuwait', continent: 'Asia' },
  { code: 'kg', name: 'Kyrgyzstan', continent: 'Asia' },
  { code: 'la', name: 'Laos', continent: 'Asia' },
  { code: 'lb', name: 'Lebanon', continent: 'Asia' },
  { code: 'my', name: 'Malaysia', continent: 'Asia' },
  { code: 'mv', name: 'Maldives', continent: 'Asia' },
  { code: 'mn', name: 'Mongolia', continent: 'Asia' },
  { code: 'mm', name: 'Myanmar', continent: 'Asia', aliases: ['Burma'] },
  { code: 'np', name: 'Nepal', continent: 'Asia' },
  { code: 'kp', name: 'North Korea', continent: 'Asia', aliases: ['DPRK'] },
  { code: 'om', name: 'Oman', continent: 'Asia' },
  { code: 'pk', name: 'Pakistan', continent: 'Asia' },
  { code: 'ps', name: 'Palestine', continent: 'Asia' },
  { code: 'ph', name: 'Philippines', continent: 'Asia' },
  { code: 'qa', name: 'Qatar', continent: 'Asia' },
  { code: 'sa', name: 'Saudi Arabia', continent: 'Asia' },
  { code: 'sg', name: 'Singapore', continent: 'Asia' },
  { code: 'kr', name: 'South Korea', continent: 'Asia', aliases: ['ROK', 'Korea'] },
  { code: 'lk', name: 'Sri Lanka', continent: 'Asia' },
  { code: 'sy', name: 'Syria', continent: 'Asia' },
  { code: 'tw', name: 'Taiwan', continent: 'Asia', aliases: ['ROC'] },
  { code: 'tj', name: 'Tajikistan', continent: 'Asia' },
  { code: 'th', name: 'Thailand', continent: 'Asia' },
  { code: 'tl', name: 'Timor-Leste', continent: 'Asia', aliases: ['East Timor'] },
  { code: 'tr', name: 'Turkey', continent: 'Asia', aliases: ['Turkiye'] },
  { code: 'tm', name: 'Turkmenistan', continent: 'Asia' },
  { code: 'ae', name: 'United Arab Emirates', continent: 'Asia', aliases: ['UAE'] },
  { code: 'uz', name: 'Uzbekistan', continent: 'Asia' },
  { code: 'vn', name: 'Vietnam', continent: 'Asia' },
  { code: 'ye', name: 'Yemen', continent: 'Asia' },
  // Africa
  { code: 'dz', name: 'Algeria', continent: 'Africa' },
  { code: 'ao', name: 'Angola', continent: 'Africa' },
  { code: 'bj', name: 'Benin', continent: 'Africa' },
  { code: 'bw', name: 'Botswana', continent: 'Africa' },
  { code: 'bf', name: 'Burkina Faso', continent: 'Africa' },
  { code: 'bi', name: 'Burundi', continent: 'Africa' },
  { code: 'cv', name: 'Cabo Verde', continent: 'Africa', aliases: ['Cape Verde'] },
  { code: 'cm', name: 'Cameroon', continent: 'Africa' },
  { code: 'cf', name: 'Central African Republic', continent: 'Africa', aliases: ['CAR'] },
  { code: 'td', name: 'Chad', continent: 'Africa' },
  { code: 'km', name: 'Comoros', continent: 'Africa' },
  { code: 'cd', name: 'Democratic Republic of the Congo', continent: 'Africa', aliases: ['DRC', 'DR Congo'] },
  { code: 'cg', name: 'Republic of the Congo', continent: 'Africa', aliases: ['Congo'] },
  { code: 'ci', name: 'Ivory Coast', continent: 'Africa', aliases: ['Cote d Ivoire'] },
  { code: 'dj', name: 'Djibouti', continent: 'Africa' },
  { code: 'eg', name: 'Egypt', continent: 'Africa' },
  { code: 'gq', name: 'Equatorial Guinea', continent: 'Africa' },
  { code: 'er', name: 'Eritrea', continent: 'Africa' },
  { code: 'sz', name: 'Eswatini', continent: 'Africa', aliases: ['Swaziland'] },
  { code: 'et', name: 'Ethiopia', continent: 'Africa' },
  { code: 'ga', name: 'Gabon', continent: 'Africa' },
  { code: 'gm', name: 'Gambia', continent: 'Africa', aliases: ['The Gambia'] },
  { code: 'gh', name: 'Ghana', continent: 'Africa' },
  { code: 'gn', name: 'Guinea', continent: 'Africa' },
  { code: 'gw', name: 'Guinea-Bissau', continent: 'Africa' },
  { code: 'ke', name: 'Kenya', continent: 'Africa' },
  { code: 'ls', name: 'Lesotho', continent: 'Africa' },
  { code: 'lr', name: 'Liberia', continent: 'Africa' },
  { code: 'ly', name: 'Libya', continent: 'Africa' },
  { code: 'mg', name: 'Madagascar', continent: 'Africa' },
  { code: 'mw', name: 'Malawi', continent: 'Africa' },
  { code: 'ml', name: 'Mali', continent: 'Africa' },
  { code: 'mr', name: 'Mauritania', continent: 'Africa' },
  { code: 'mu', name: 'Mauritius', continent: 'Africa' },
  { code: 'ma', name: 'Morocco', continent: 'Africa' },
  { code: 'mz', name: 'Mozambique', continent: 'Africa' },
  { code: 'na', name: 'Namibia', continent: 'Africa' },
  { code: 'ne', name: 'Niger', continent: 'Africa' },
  { code: 'ng', name: 'Nigeria', continent: 'Africa' },
  { code: 'rw', name: 'Rwanda', continent: 'Africa' },
  { code: 'st', name: 'Sao Tome and Principe', continent: 'Africa' },
  { code: 'sn', name: 'Senegal', continent: 'Africa' },
  { code: 'sc', name: 'Seychelles', continent: 'Africa' },
  { code: 'sl', name: 'Sierra Leone', continent: 'Africa' },
  { code: 'so', name: ' Somalia', continent: 'Africa' },
  { code: 'za', name: 'South Africa', continent: 'Africa', aliases: ['RSA'] },
  { code: 'ss', name: 'South Sudan', continent: 'Africa' },
  { code: 'sd', name: 'Sudan', continent: 'Africa' },
  { code: 'tz', name: 'Tanzania', continent: 'Africa' },
  { code: 'tg', name: 'Togo', continent: 'Africa' },
  { code: 'tn', name: 'Tunisia', continent: 'Africa' },
  { code: 'ug', name: 'Uganda', continent: 'Africa' },
  { code: 'zm', name: 'Zambia', continent: 'Africa' },
  { code: 'zw', name: 'Zimbabwe', continent: 'Africa' },
  // Americas
  { code: 'ag', name: 'Antigua and Barbuda', continent: 'Americas' },
  { code: 'ar', name: 'Argentina', continent: 'Americas' },
  { code: 'bs', name: 'Bahamas', continent: 'Americas', aliases: ['The Bahamas'] },
  { code: 'bb', name: 'Barbados', continent: 'Americas' },
  { code: 'bz', name: 'Belize', continent: 'Americas' },
  { code: 'bo', name: 'Bolivia', continent: 'Americas' },
  { code: 'br', name: 'Brazil', continent: 'Americas' },
  { code: 'ca', name: 'Canada', continent: 'Americas' },
  { code: 'cl', name: 'Chile', continent: 'Americas' },
  { code: 'co', name: 'Colombia', continent: 'Americas' },
  { code: 'cr', name: 'Costa Rica', continent: 'Americas' },
  { code: 'cu', name: 'Cuba', continent: 'Americas' },
  { code: 'dm', name: 'Dominica', continent: 'Americas' },
  { code: 'do', name: 'Dominican Republic', continent: 'Americas' },
  { code: 'ec', name: 'Ecuador', continent: 'Americas' },
  { code: 'sv', name: 'El Salvador', continent: 'Americas' },
  { code: 'gd', name: 'Grenada', continent: 'Americas' },
  { code: 'gt', name: 'Guatemala', continent: 'Americas' },
  { code: 'gy', name: 'Guyana', continent: 'Americas' },
  { code: 'ht', name: 'Haiti', continent: 'Americas' },
  { code: 'hn', name: 'Honduras', continent: 'Americas' },
  { code: 'jm', name: 'Jamaica', continent: 'Americas' },
  { code: 'mx', name: 'Mexico', continent: 'Americas' },
  { code: 'ni', name: 'Nicaragua', continent: 'Americas' },
  { code: 'pa', name: 'Panama', continent: 'Americas' },
  { code: 'py', name: 'Paraguay', continent: 'Americas' },
  { code: 'pe', name: 'Peru', continent: 'Americas' },
  { code: 'kn', name: 'Saint Kitts and Nevis', continent: 'Americas', aliases: ['St Kitts and Nevis'] },
  { code: 'lc', name: 'Saint Lucia', continent: 'Americas', aliases: ['St Lucia'] },
  { code: 'vc', name: 'Saint Vincent and the Grenadines', continent: 'Americas', aliases: ['St Vincent'] },
  { code: 'sr', name: 'Suriname', continent: 'Americas' },
  { code: 'tt', name: 'Trinidad and Tobago', continent: 'Americas' },
  { code: 'us', name: 'United States', continent: 'Americas', aliases: ['USA', 'United States of America'] },
  { code: 'uy', name: 'Uruguay', continent: 'Americas' },
  { code: 've', name: 'Venezuela', continent: 'Americas' },
];

export const WORLD_COUNTRY_FLAG_ITEMS: FlagQuizItem[] = SOVEREIGN_COUNTRY_FLAGS_LIST.map((c) => ({
  name: c.name.trim(),
  imageUrl: `/data/flags/world-hd/${c.code.toLowerCase()}.svg`,
  code: c.code.toUpperCase(),
  subtext: c.continent,
  aliases: c.aliases,
}));

const WORLD_COUNTRY_MAP_ALIASES: Record<string, string[]> = {
  'United States': ['USA', 'US', 'United States of America'],
  'United Kingdom': ['UK', 'Great Britain', 'Britain'],
  'United Arab Emirates': ['UAE'],
  'Democratic Republic of the Congo': ['DRC', 'DR Congo', 'Congo-Kinshasa'],
  'Republic of the Congo': ['Congo', 'Congo-Brazzaville'],
  'Central African Republic': ['CAR'],
  'Bosnia and Herzegovina': ['Bosnia'],
  'North Macedonia': ['Macedonia'],
  'Czechia': ['Czech Republic'],
  'Ivory Coast': ["Cote d'Ivoire", 'Cote d Ivoire'],
  'Eswatini': ['Swaziland'],
  'Timor-Leste': ['East Timor'],
  'Myanmar': ['Burma'],
  'Cape Verde': ['Cabo Verde'],
  'Vatican City': ['Vatican', 'Holy See'],
  'Micronesia': ['Federated States of Micronesia', 'FSM'],
  'Saint Kitts and Nevis': ['St Kitts and Nevis', 'St. Kitts and Nevis'],
  'Saint Lucia': ['St Lucia', 'St. Lucia'],
  'Saint Vincent and the Grenadines': ['St Vincent', 'St. Vincent and the Grenadines'],
  'Sao Tome and Principe': ['São Tomé and Príncipe'],
  'South Korea': ['ROK', 'Republic of Korea'],
  'North Korea': ['DPRK'],
  'China': ['PRC'],
  'Taiwan': ['ROC'],
  'Russia': ['Russian Federation'],
  'Turkey': ['Turkiye', 'Türkiye'],
  'Bahamas': ['The Bahamas'],
  'Gambia': ['The Gambia'],
  'Netherlands': ['Holland'],
  'Papua New Guinea': ['PNG'],
  'New Zealand': ['NZ'],
  'South Africa': ['RSA'],
};

const CORE_QUIZZES: QuizConfig[] = [
  // World Sovereign Countries Map Quiz
  {
    id: 'world-countries-map',
    title: 'World: Sovereign Countries (197)',
    category: 'subdivisions',
    format: 'map-polygon',
    countryOrRegion: 'World',
    geoJsonUrl: '/data/world-countries.geojson',
    nameProperty: 'NAME',
    filterProperty: 'is_sovereign',
    filterValue: 'yes',
    aliases: WORLD_COUNTRY_MAP_ALIASES,
    defaultCenter: [20, 10],
    defaultZoom: 2,
    totalItems: 197,
    tags: ['WORLD', 'countries', 'world-map'],
  },

  // Special Quiz: Guess the Country from Top N Cities Relative Positions
  {
    id: 'special-world-top-cities',
    title: 'World: Country by Top N Cities Relative Positions (175)',
    category: 'special',
    format: 'special-country-cities',
    countryOrRegion: 'World',
    specialDataUrl: '/data/special/world-country-top-cities.json',
    totalItems: 175,
    tags: ['WORLD', 'special', 'city-constellations'],
  },

  // World Capitals Quiz
  worldCapitalsQuiz as unknown as QuizConfig,

  // Uganda ADM2 (135 districts + regions)
  {
    id: 'uga-adm2-all',
    title: 'Uganda: All Districts (135)',
    category: 'niche-subdivisions',
    format: 'map-polygon',
    countryOrRegion: 'Uganda',
    geoJsonUrl: '/data/uganda-districts.geojson',
    nameProperty: 'adm2_name',
    aliases: UGANDA_ALIASES,
    defaultCenter: [1.3733, 32.2903],
    defaultZoom: 7,
    totalItems: 135,
    tags: ['UGA', '2nd-level-divisions'],
  },
  {
    id: 'uga-adm2-central',
    title: 'Uganda: Central Region Districts (26)',
    category: 'niche-subdivisions',
    format: 'map-polygon',
    countryOrRegion: 'Uganda',
    geoJsonUrl: '/data/uganda-districts.geojson',
    nameProperty: 'adm2_name',
    filterProperty: 'adm1_name',
    filterValue: 'Central',
    aliases: UGANDA_ALIASES,
    defaultCenter: [0.35, 32.1],
    defaultZoom: 8,
    totalItems: 26,
    tags: ['UGA', '2nd-level-divisions', 'Central'],
  },
  {
    id: 'uga-adm2-eastern',
    title: 'Uganda: Eastern Region Districts (37)',
    category: 'niche-subdivisions',
    format: 'map-polygon',
    countryOrRegion: 'Uganda',
    geoJsonUrl: '/data/uganda-districts.geojson',
    nameProperty: 'adm2_name',
    filterProperty: 'adm1_name',
    filterValue: 'Eastern',
    aliases: UGANDA_ALIASES,
    defaultCenter: [1.2, 33.8],
    defaultZoom: 8,
    totalItems: 37,
    tags: ['UGA', '2nd-level-divisions', 'Eastern'],
  },
  {
    id: 'uga-adm2-northern',
    title: 'Uganda: Northern Region Districts (37)',
    category: 'niche-subdivisions',
    format: 'map-polygon',
    countryOrRegion: 'Uganda',
    geoJsonUrl: '/data/uganda-districts.geojson',
    nameProperty: 'adm2_name',
    filterProperty: 'adm1_name',
    filterValue: 'Northern',
    aliases: UGANDA_ALIASES,
    defaultCenter: [2.8, 32.7],
    defaultZoom: 7,
    totalItems: 37,
    tags: ['UGA', '2nd-level-divisions', 'Northern'],
  },
  {
    id: 'uga-adm2-western',
    title: 'Uganda: Western Region Districts (35)',
    category: 'niche-subdivisions',
    format: 'map-polygon',
    countryOrRegion: 'Uganda',
    geoJsonUrl: '/data/uganda-districts.geojson',
    nameProperty: 'adm2_name',
    filterProperty: 'adm1_name',
    filterValue: 'Western',
    aliases: UGANDA_ALIASES,
    defaultCenter: [0.2, 30.6],
    defaultZoom: 7,
    totalItems: 35,
    tags: ['UGA', '2nd-level-divisions', 'Western'],
  },

  // High-res Australia & USA ADM1
  {
    id: 'aus-adm1',
    title: 'Australia: States & Territories (8)',
    category: 'subdivisions',
    format: 'map-polygon',
    countryOrRegion: 'Australia',
    geoJsonUrl: '/data/australia-states.geojson',
    nameProperty: 'STATE_NAME',
    aliases: {
      'New South Wales': ['NSW'],
      'Victoria': ['VIC'],
      'Queensland': ['QLD'],
      'Western Australia': ['WA'],
      'South Australia': ['SA'],
      'Tasmania': ['TAS'],
      'Australian Capital Territory': ['ACT', 'Canberra'],
      'Northern Territory': ['NT'],
    },
    defaultCenter: [-25.2744, 133.7751],
    defaultZoom: 4,
    totalItems: 8,
    tags: ['AUS', '1st-level-divisions'],
  },
  {
    id: 'usa-adm1',
    title: 'United States: States & Territories (52)',
    category: 'subdivisions',
    format: 'map-polygon',
    countryOrRegion: 'United States',
    geoJsonUrl: '/data/us-states.geojson',
    nameProperty: 'name',
    aliases: {
      'District of Columbia': ['DC', 'Washington DC', 'Washington D.C.'],
      'Puerto Rico': ['PR'],
    },
    defaultCenter: [39.8283, -98.5795],
    defaultZoom: 4,
    totalItems: 52,
    tags: ['USA', '1st-level-divisions'],
  },

  // City Point Quizzes
  {
    id: 'aus-cities-100k',
    title: 'Australia: Major Cities >100k (19)',
    category: 'cities',
    format: 'map-point',
    countryOrRegion: 'Australia',
    backgroundGeoJsonUrl: '/data/australia-states.geojson',
    cityItems: AUSTRALIAN_CITIES_100K,
    defaultCenter: [-27.0, 134.0],
    defaultZoom: 4,
    totalItems: AUSTRALIAN_CITIES_100K.length,
    tags: ['AUS', 'cities'],
  },
  {
    id: 'usa-major-cities-20',
    title: 'United States: 20 Major Cities',
    category: 'cities',
    format: 'map-point',
    countryOrRegion: 'United States',
    backgroundGeoJsonUrl: '/data/us-states.geojson',
    cityItems: US_TOP_CITIES_SAMPLE,
    defaultCenter: [38.5, -97.0],
    defaultZoom: 4,
    totalItems: US_TOP_CITIES_SAMPLE.length,
    tags: ['USA', 'cities'],
  },

  // Flag Quizzes
  {
    id: 'aus-state-flags',
    title: 'Australia: State & Territory Flags (8)',
    category: 'flags',
    format: 'flag',
    countryOrRegion: 'Australia',
    flagItems: AUSTRALIAN_STATE_FLAGS,
    totalItems: AUSTRALIAN_STATE_FLAGS.length,
    tags: ['AUS', '1st-level-flags'],
  },
  ...(subdivisionFlagQuizzes as unknown as QuizConfig[]),
  {
    id: 'world-country-flags-all',
    title: `World: Sovereign Country Flags (${WORLD_COUNTRY_FLAG_ITEMS.length})`,
    category: 'flags',
    format: 'flag',
    countryOrRegion: 'World',
    flagItems: WORLD_COUNTRY_FLAG_ITEMS,
    totalItems: WORLD_COUNTRY_FLAG_ITEMS.length,
    tags: ['WORLD', 'country-flags'],
  },
  {
    id: 'oceania-country-flags',
    title: `Oceania: Country Flags (${WORLD_COUNTRY_FLAG_ITEMS.filter((f) => f.subtext === 'Oceania').length})`,
    category: 'flags',
    format: 'flag',
    countryOrRegion: 'Oceania',
    flagItems: WORLD_COUNTRY_FLAG_ITEMS.filter((f) => f.subtext === 'Oceania'),
    totalItems: WORLD_COUNTRY_FLAG_ITEMS.filter((f) => f.subtext === 'Oceania').length,
    tags: ['OCEANIA', 'country-flags'],
  },
  {
    id: 'europe-country-flags',
    title: `Europe: Country Flags (${WORLD_COUNTRY_FLAG_ITEMS.filter((f) => f.subtext === 'Europe').length})`,
    category: 'flags',
    format: 'flag',
    countryOrRegion: 'Europe',
    flagItems: WORLD_COUNTRY_FLAG_ITEMS.filter((f) => f.subtext === 'Europe'),
    totalItems: WORLD_COUNTRY_FLAG_ITEMS.filter((f) => f.subtext === 'Europe').length,
    tags: ['EUROPE', 'country-flags'],
  },
  {
    id: 'asia-country-flags',
    title: `Asia: Country Flags (${WORLD_COUNTRY_FLAG_ITEMS.filter((f) => f.subtext === 'Asia').length})`,
    category: 'flags',
    format: 'flag',
    countryOrRegion: 'Asia',
    flagItems: WORLD_COUNTRY_FLAG_ITEMS.filter((f) => f.subtext === 'Asia'),
    totalItems: WORLD_COUNTRY_FLAG_ITEMS.filter((f) => f.subtext === 'Asia').length,
    tags: ['ASIA', 'country-flags'],
  },
  {
    id: 'africa-country-flags',
    title: `Africa: Country Flags (${WORLD_COUNTRY_FLAG_ITEMS.filter((f) => f.subtext === 'Africa').length})`,
    category: 'flags',
    format: 'flag',
    countryOrRegion: 'Africa',
    flagItems: WORLD_COUNTRY_FLAG_ITEMS.filter((f) => f.subtext === 'Africa'),
    totalItems: WORLD_COUNTRY_FLAG_ITEMS.filter((f) => f.subtext === 'Africa').length,
    tags: ['AFRICA', 'country-flags'],
  },
  {
    id: 'americas-country-flags',
    title: `Americas: Country Flags (${WORLD_COUNTRY_FLAG_ITEMS.filter((f) => f.subtext === 'Americas').length})`,
    category: 'flags',
    format: 'flag',
    countryOrRegion: 'Americas',
    flagItems: WORLD_COUNTRY_FLAG_ITEMS.filter((f) => f.subtext === 'Americas'),
    totalItems: WORLD_COUNTRY_FLAG_ITEMS.filter((f) => f.subtext === 'Americas').length,
    tags: ['AMERICAS', 'country-flags'],
  },
];

const PERIODIC_TABLE_QUIZ: QuizConfig = {
  id: 'periodic-table-118',
  title: 'Periodic Table of Elements (118)',
  category: 'leisure',
  format: 'periodic-table',
  countryOrRegion: 'World',
  totalItems: 118,
  tags: ['periodic-table', 'special', 'science'],
};

const NORTHERN_IRELAND_COUNTIES_QUIZ: QuizConfig = {
  id: 'gbr-northern-ireland-counties',
  title: 'Northern Ireland: Counties (6)',
  category: 'subdivisions',
  format: 'map-polygon',
  countryOrRegion: 'United Kingdom',
  geoJsonUrl: '/data/adm1/nir-counties.geojson',
  nameProperty: 'name',
  aliases: {
    Londonderry: ['Derry', 'County Londonderry', 'County Derry'],
    Antrim: ['County Antrim'],
    Armagh: ['County Armagh'],
    Down: ['County Down'],
    Fermanagh: ['County Fermanagh'],
    Tyrone: ['County Tyrone'],
  },
  defaultCenter: [54.65, -6.7],
  defaultZoom: 8,
  totalItems: 6,
  tags: ['GBR', 'UK-NIR', '1st-level-divisions', 'northern-ireland'],
};

const braMuniAll = braMuniQuizzes as unknown as QuizConfig[];
const braMuniStateQuizzes = braMuniAll.filter((q) => !q.isMegaQuiz);
const braMuniMegaQuizzes = braMuniAll.filter((q) => q.isMegaQuiz);

const mexMuniAll = mexMuniQuizzes as unknown as QuizConfig[];
const mexMuniStateQuizzes = mexMuniAll.filter((q) => !q.isMegaQuiz);
const mexMuniMegaQuizzes = mexMuniAll.filter((q) => q.isMegaQuiz);

const argLocAll = argLocalidadesQuizzes as unknown as QuizConfig[];
const argLocProvQuizzes = argLocAll.filter((q) => !q.isMegaQuiz);
const argLocMegaQuizzes = argLocAll.filter((q) => q.isMegaQuiz);

const indiaDistrictsList = (
  Array.isArray(indiaDistrictsQuiz) ? indiaDistrictsQuiz : [indiaDistrictsQuiz]
) as unknown as QuizConfig[];

const SCRIPT_AND_LANGUAGE_QUIZZES: QuizConfig[] = [
  // Script Reading & Transliteration Trainers (Learn Chart + Character Drill + Random Pseudo-Words & Real Words)
  {
    id: 'script-cyrillic',
    title: 'Script Reading: Cyrillic (Standard & Regional Variants)',
    category: 'special',
    format: 'script-reading',
    countryOrRegion: 'World',
    scriptDatasetId: 'cyrillic',
    totalItems: 50,
    tags: ['scripts', 'cyrillic', 'transliteration', 'special'],
  },
  {
    id: 'script-greek',
    title: 'Script Reading: Greek Alphabet & Digraphs',
    category: 'special',
    format: 'script-reading',
    countryOrRegion: 'Greece',
    scriptDatasetId: 'greek',
    totalItems: 32,
    tags: ['scripts', 'greek', 'transliteration', 'special'],
  },
  {
    id: 'script-thai',
    title: 'Script Reading: Thai Consonants, Vowels & Syllables',
    category: 'special',
    format: 'script-reading',
    countryOrRegion: 'Thailand',
    scriptDatasetId: 'thai',
    totalItems: 37,
    tags: ['scripts', 'thai', 'transliteration', 'special'],
  },
  {
    id: 'script-devanagari',
    title: 'Script Reading: Devanagari (Hindi / Marathi / Nepali)',
    category: 'special',
    format: 'script-reading',
    countryOrRegion: 'India',
    scriptDatasetId: 'devanagari',
    totalItems: 50,
    tags: ['scripts', 'devanagari', 'indic', 'transliteration', 'special'],
  },
  {
    id: 'script-bengali',
    title: 'Script Reading: Bengali (Bangladesh & West Bengal)',
    category: 'special',
    format: 'script-reading',
    countryOrRegion: 'Bangladesh',
    scriptDatasetId: 'bengali',
    totalItems: 36,
    tags: ['scripts', 'bengali', 'indic', 'transliteration', 'special'],
  },
  {
    id: 'script-tamil',
    title: 'Script Reading: Tamil (Tamil Nadu & Sri Lanka)',
    category: 'special',
    format: 'script-reading',
    countryOrRegion: 'India',
    scriptDatasetId: 'tamil',
    totalItems: 34,
    tags: ['scripts', 'tamil', 'indic', 'transliteration', 'special'],
  },
  {
    id: 'script-sinhala',
    title: 'Script Reading: Sinhala (Sri Lanka)',
    category: 'special',
    format: 'script-reading',
    countryOrRegion: 'Sri Lanka',
    scriptDatasetId: 'sinhala',
    totalItems: 34,
    tags: ['scripts', 'sinhala', 'indic', 'transliteration', 'special'],
  },
  {
    id: 'script-georgian',
    title: 'Script Reading: Georgian (Mkhedruli)',
    category: 'special',
    format: 'script-reading',
    countryOrRegion: 'Georgia',
    scriptDatasetId: 'georgian',
    totalItems: 33,
    tags: ['scripts', 'georgian', 'transliteration', 'special'],
  },
  {
    id: 'es-road-prefixes',
    title: 'Spain: Province Road Prefixes (50)',
    category: 'special',
    format: 'spanish-road-prefixes',
    countryOrRegion: 'Spain',
    geoJsonUrl: '/data/adm1/esp.geojson',
    totalItems: 50,
    tags: ['ESP', 'EUROPE', 'road-prefixes', 'special'],
  },
  // Same-Script Language Disambiguation (Official Street View Coverage Only, Infinite Non-Repeating Sentences)
  {
    id: 'lang-id-cyrillic-sv',
    title: 'Language ID: Cyrillic Languages (Street View) (8)',
    category: 'special',
    format: 'language-id',
    countryOrRegion: 'World',
    languagePresetId: 'cyrillic-sv',
    totalItems: 8,
    tags: ['language-id', 'scripts', 'cyrillic', 'special'],
  },
  {
    id: 'lang-id-east-europe-latin',
    title: 'Language ID: Central & Eastern Europe Latin (9)',
    category: 'special',
    format: 'language-id',
    countryOrRegion: 'Europe',
    languagePresetId: 'east-europe-latin',
    totalItems: 9,
    tags: ['language-id', 'scripts', 'latin', 'EUROPE', 'special'],
  },
  {
    id: 'lang-id-nordic-baltic',
    title: 'Language ID: Nordic & Baltic Latin (8)',
    category: 'special',
    format: 'language-id',
    countryOrRegion: 'Europe',
    languagePresetId: 'nordic-baltic',
    totalItems: 8,
    tags: ['language-id', 'scripts', 'latin', 'EUROPE', 'special'],
  },
  {
    id: 'lang-id-west-europe-latin',
    title: 'Language ID: Western & Southern Europe Latin (9)',
    category: 'special',
    format: 'language-id',
    countryOrRegion: 'Europe',
    languagePresetId: 'west-europe-latin',
    totalItems: 9,
    tags: ['language-id', 'scripts', 'latin', 'EUROPE', 'special'],
  },
  {
    id: 'lang-id-all-latin-sv',
    title: 'Language ID: All Latin-Script Street View Languages (26)',
    category: 'special',
    format: 'language-id',
    countryOrRegion: 'World',
    languagePresetId: 'all-latin-sv',
    totalItems: 26,
    tags: ['language-id', 'scripts', 'latin', 'WORLD', 'special'],
  },
];

const CHILE_SUBDIVISION_QUIZZES: QuizConfig[] = [
  {
    id: 'cl-provinces',
    title: 'Chile: Provinces (56)',
    category: 'niche-subdivisions',
    format: 'map-polygon',
    countryOrRegion: 'Chile',
    geoJsonUrl: '/data/cl-provinces.geojson',
    backgroundGeoJsonUrl: '/data/adm1/chl.geojson',
    nameProperty: 'name',
    defaultCenter: [-35.7, -71.5],
    defaultZoom: 4,
    totalItems: 56,
    tags: ['CHL', 'SOUTH_AMERICA', '2nd-level-divisions'],
  },
  {
    id: 'cl-communes',
    title: 'Chile: Communes / Municipalities (345)',
    category: 'niche-subdivisions',
    format: 'map-polygon',
    countryOrRegion: 'Chile',
    geoJsonUrl: '/data/cl-communes.geojson',
    backgroundGeoJsonUrl: '/data/adm1/chl.geojson',
    nameProperty: 'name',
    defaultCenter: [-35.7, -71.5],
    defaultZoom: 4,
    totalItems: 345,
    tags: ['CHL', 'SOUTH_AMERICA', '3rd-level-divisions'],
  },
];

const usaCountySeatAll = usaCountySeatQuizzes as unknown as QuizConfig[];
const usaCountySeatStateQuizzes = usaCountySeatAll.filter((q) => !q.isMegaQuiz);
const usaCountySeatMegaQuizzes = usaCountySeatAll.filter((q) => q.isMegaQuiz);

const BASE_QUIZZES: QuizConfig[] = [
  ...CORE_QUIZZES,
  ...SCRIPT_AND_LANGUAGE_QUIZZES,
  ...CHILE_SUBDIVISION_QUIZZES,
  PERIODIC_TABLE_QUIZ,
  NORTHERN_IRELAND_COUNTIES_QUIZ,
  ...(usPlatesQuiz as unknown as QuizConfig[]),
  ...(extraQuizzes as unknown as QuizConfig[]),
  ...indiaDistrictsList,
  ...(riverQuizzes as unknown as QuizConfig[]),
  ...(generatedAdm1 as unknown as QuizConfig[]).map((q) => ({
    ...q,
    format: q.format || ('map-polygon' as const),
  })),
  ...(ausLgaQuizzes as unknown as QuizConfig[]),
  ...(sydneySuburbQuizzes as unknown as QuizConfig[]),
  ...(usaCountyQuizzes as unknown as QuizConfig[]),
  ...usaCountySeatStateQuizzes,
  ...braMuniStateQuizzes,
  ...mexMuniStateQuizzes,
  ...argLocProvQuizzes,
  ...(generatedNewQuizzes as unknown as QuizConfig[]),
];

const SOUTH_AMERICA_COUNTRIES = new Set([
  'Argentina',
  'Bolivia',
  'Brazil',
  'Chile',
  'Colombia',
  'Ecuador',
  'Guyana',
  'Paraguay',
  'Peru',
  'Suriname',
  'Uruguay',
  'Venezuela',
  'French Guiana',
]);

const COUNTRY_TO_CONTINENT_MAP: Record<string, string> = (() => {
  const m: Record<string, string> = {};
  for (const c of SOVEREIGN_COUNTRY_FLAGS_LIST) {
    const cleanName = c.name.trim();
    const cont =
      c.continent === 'Americas'
        ? SOUTH_AMERICA_COUNTRIES.has(cleanName)
          ? 'South America'
          : 'North America'
        : c.continent;
    m[cleanName.toLowerCase()] = cont;
    for (const al of c.aliases || []) {
      m[al.trim().toLowerCase()] = cont;
    }
  }
  // Additional countryOrRegion naming variants in generatedAdm1Quizzes
  m['czech republic'] = 'Europe';
  m['macedonia'] = 'Europe';
  m['bosnia & herzegovina'] = 'Europe';
  m['faroe islands'] = 'Europe';
  m['greenland'] = 'North America';
  m['puerto rico'] = 'North America';
  m['trinidad & tobago'] = 'North America';
  m['st. kitts & nevis'] = 'North America';
  m['st. lucia'] = 'North America';
  m['st. vincent & the grenadines'] = 'North America';
  m['antigua & barbuda'] = 'North America';
  m['sao tome & principe'] = 'Africa';
  m['cape verde'] = 'Africa';
  m['congo'] = 'Africa';
  m['dr congo'] = 'Africa';
  m['congo-brazzaville'] = 'Africa';
  m['congo-kinshasa'] = 'Africa';
  m["côte d'ivoire"] = 'Africa';
  m['cote d\'ivoire'] = 'Africa';
  m['western sahara'] = 'Africa';
  m['somaliland'] = 'Africa';
  m['taiwan'] = 'Asia';
  m['hong kong'] = 'Asia';
  m['macau'] = 'Asia';
  m['new caledonia'] = 'Oceania';
  m['french polynesia'] = 'Oceania';
  return m;
})();

function getContinentForCountry(countryName: string): string | null {
  return COUNTRY_TO_CONTINENT_MAP[(countryName || '').trim().toLowerCase()] || null;
}

function buildSubdivisionSlotsByCountry(allBase: QuizConfig[]): {
  slots: MegaSynthesisSlot[];
  defaultTotal: number;
  slotTotals: Record<string, number>;
} {
  const byCountry = new Map<string, QuizConfig[]>();

  for (const q of allBase) {
    if (q.format !== 'map-polygon' || q.id === 'world-countries-map') continue;
    if (q.category !== 'subdivisions' && q.category !== 'niche-subdivisions') continue;
    if (q.filterProperty && q.filterValue) continue;
    if (
      q.tags.includes('usa-counties') ||
      q.tags.includes('aus-lga') ||
      q.tags.includes('sydney-suburbs') ||
      q.tags.includes('area-codes') ||
      q.tags.includes('bra-municipalities') ||
      q.tags.includes('mex-municipalities') ||
      q.tags.includes('localidades') ||
      q.tags.includes('arg-localidades') ||
      q.tags.includes('ALA') ||
      q.countryOrRegion.toLowerCase().includes('aland') ||
      q.countryOrRegion.toLowerCase().includes('åland')
    ) {
      continue;
    }

    const country = q.countryOrRegion;
    if (!byCountry.has(country)) byCountry.set(country, []);
    byCountry.get(country)!.push(q);
  }

  const slots: MegaSynthesisSlot[] = [];
  const slotTotals: Record<string, number> = {};
  let defaultTotal = 0;

  const sortedCountries = Array.from(byCountry.keys()).sort((a, b) => a.localeCompare(b));
  for (const country of sortedCountries) {
    const candidates = byCountry.get(country)!;
    const preferred =
      candidates.find((c) => c.id === 'aus-adm1' || c.id === 'usa-adm1') ||
      candidates.find((c) => c.id.includes('adm1-regions')) ||
      candidates.find((c) => c.tags.includes('1st-level-divisions') && !c.tags.includes('scotland') && !c.tags.includes('wales') && !c.tags.includes('england') && !c.tags.includes('northern-ireland')) ||
      candidates.find((c) => c.tags.includes('1st-level-divisions')) ||
      candidates[0];

    const uniqueCandidates: QuizConfig[] = [];
    const seenTitles = new Set<string>();
    for (const c of [preferred, ...candidates]) {
      const key = `${c.title}-${c.totalItems}`;
      if (!seenTitles.has(key)) {
        seenTitles.add(key);
        uniqueCandidates.push(c);
      }
    }

    slots.push({
      slotKey: country,
      slotLabel: country,
      defaultQuizId: preferred.id,
      candidateQuizIds: uniqueCandidates.map((c) => c.id),
    });
    slotTotals[country] = preferred.totalItems;
    defaultTotal += preferred.totalItems;
  }

  return { slots, defaultTotal, slotTotals };
}

function buildWorldSubdivisionsMegaQuiz(allBase: QuizConfig[]): QuizConfig {
  const { slots, defaultTotal } = buildSubdivisionSlotsByCountry(allBase);

  return {
    id: 'mega-world-subdivisions',
    title: `Mega Quiz: All World 1st-Level Subdivisions (${defaultTotal})`,
    category: 'mega',
    format: 'map-polygon',
    countryOrRegion: 'World',
    backgroundGeoJsonUrl: '/data/world-countries.geojson',
    defaultCenter: [20, 10],
    defaultZoom: 2,
    totalItems: defaultTotal,
    tags: ['WORLD', '1st-level-divisions', 'mega-quiz'],
    isMegaQuiz: true,
    megaSynthesisSlots: slots,
  };
}

function buildContinentSubdivisionsMegaQuizzes(allBase: QuizConfig[]): QuizConfig[] {
  const { slots, slotTotals } = buildSubdivisionSlotsByCountry(allBase);

  const CONTINENT_META: Array<{
    continent: string;
    id: string;
    tag: string;
    center: [number, number];
    zoom: number;
  }> = [
    { continent: 'Europe', id: 'mega-europe-subdivisions', tag: 'EUROPE', center: [54, 15], zoom: 4 },
    { continent: 'Asia', id: 'mega-asia-subdivisions', tag: 'ASIA', center: [32, 95], zoom: 3 },
    { continent: 'Africa', id: 'mega-africa-subdivisions', tag: 'AFRICA', center: [2, 20], zoom: 3 },
    { continent: 'North America', id: 'mega-north-america-subdivisions', tag: 'NORTH-AMERICA', center: [42, -98], zoom: 3 },
    { continent: 'South America', id: 'mega-south-america-subdivisions', tag: 'SOUTH-AMERICA', center: [-18, -60], zoom: 3 },
    { continent: 'Oceania', id: 'mega-oceania-subdivisions', tag: 'OCEANIA', center: [-22, 145], zoom: 4 },
  ];

  const quizzes: QuizConfig[] = [];
  for (const meta of CONTINENT_META) {
    const continentSlots = slots.filter(
      (s) => getContinentForCountry(s.slotKey) === meta.continent
    );
    if (continentSlots.length === 0) continue;
    const total = continentSlots.reduce((acc, s) => acc + (slotTotals[s.slotKey] || 0), 0);
    quizzes.push({
      id: meta.id,
      title: `Mega Quiz: All ${meta.continent} 1st-Level Subdivisions (${total})`,
      category: 'mega',
      format: 'map-polygon',
      countryOrRegion: meta.continent,
      backgroundGeoJsonUrl: '/data/world-countries.geojson',
      defaultCenter: meta.center,
      defaultZoom: meta.zoom,
      totalItems: total,
      tags: [meta.tag, '1st-level-divisions', 'mega-quiz'],
      isMegaQuiz: true,
      megaSynthesisSlots: continentSlots,
    });
  }
  return quizzes;
}

function buildBritishIslesSubdivisionsMegaQuiz(allBase: QuizConfig[]): QuizConfig {
  const byId = new Map(allBase.map((q) => [q.id, q]));
  const slotDefs: Array<{ key: string; label: string; defaultId: string; candidates: string[] }> = [
    {
      key: 'England',
      label: 'England',
      defaultId: 'gbr-england-ceremonial',
      candidates: ['gbr-england-ceremonial', 'gbr-england-historic'],
    },
    {
      key: 'Scotland',
      label: 'Scotland',
      defaultId: 'gbr-scotland-councils',
      candidates: ['gbr-scotland-councils'],
    },
    {
      key: 'Wales',
      label: 'Wales',
      defaultId: 'gbr-wales-principal',
      candidates: ['gbr-wales-principal'],
    },
    {
      key: 'Northern Ireland',
      label: 'Northern Ireland',
      defaultId: 'gbr-northern-ireland-counties',
      candidates: ['gbr-northern-ireland-counties'],
    },
    {
      key: 'Ireland',
      label: 'Ireland',
      defaultId: 'irl-counties',
      candidates: ['irl-counties'],
    },
  ];

  const slots: MegaSynthesisSlot[] = [];
  let total = 0;
  for (const def of slotDefs) {
    const defQuiz = byId.get(def.defaultId);
    if (!defQuiz) continue;
    slots.push({
      slotKey: def.key,
      slotLabel: def.label,
      defaultQuizId: def.defaultId,
      candidateQuizIds: def.candidates.filter((id) => byId.has(id)),
    });
    total += defQuiz.totalItems;
  }

  return {
    id: 'mega-british-isles-subdivisions',
    title: `British Isles: All Subdivisions (${total})`,
    category: 'mega',
    format: 'map-polygon',
    countryOrRegion: 'United Kingdom',
    backgroundGeoJsonUrl: '/data/world-countries.geojson',
    defaultCenter: [54.6, -4.0],
    defaultZoom: 6,
    totalItems: total,
    tags: ['GBR', 'IRL', 'british-isles', '1st-level-divisions', 'mega-quiz'],
    isMegaQuiz: true,
    megaSynthesisSlots: slots,
  };
}

function buildUsaCountiesMegaQuiz(): QuizConfig {
  const countyQuizzes = usaCountyQuizzes as unknown as QuizConfig[];
  const slots: MegaSynthesisSlot[] = countyQuizzes.map((q) => {
    const stateName = q.title.replace(/^USA\s*\((.+?)\):.*$/, '$1').trim() || q.countryOrRegion;
    return {
      slotKey: stateName,
      slotLabel: stateName,
      defaultQuizId: q.id,
      candidateQuizIds: [q.id],
    };
  });
  const total = countyQuizzes.reduce((acc, q) => acc + q.totalItems, 0);

  return {
    id: 'mega-usa-counties',
    title: `Mega Quiz: All United States Counties (${total})`,
    category: 'mega',
    format: 'map-polygon',
    countryOrRegion: 'United States',
    backgroundGeoJsonUrl: '/data/us-states.geojson',
    defaultCenter: [39.0, -96.0],
    defaultZoom: 4,
    totalItems: total,
    tags: ['USA', 'usa-counties', 'mega-quiz'],
    isMegaQuiz: true,
    megaSynthesisSlots: slots,
  };
}

function buildAusLgaMegaQuiz(): QuizConfig {
  const lgaQuizzes = ausLgaQuizzes as unknown as QuizConfig[];
  const slots: MegaSynthesisSlot[] = lgaQuizzes.map((q) => {
    const stateName =
      q.title.replace(/^Australia\s*\((.+?)\):.*$/, '$1').trim() || q.id;
    return {
      slotKey: stateName,
      slotLabel: stateName,
      defaultQuizId: q.id,
      candidateQuizIds: [q.id],
    };
  });
  const total = lgaQuizzes.reduce((acc, q) => acc + q.totalItems, 0);

  return {
    id: 'mega-aus-lga',
    title: `Mega Quiz: All Australian LGAs (${total})`,
    category: 'mega',
    format: 'map-polygon',
    countryOrRegion: 'Australia',
    backgroundGeoJsonUrl: '/data/aus-states.geojson',
    defaultCenter: [-25.5, 134.0],
    defaultZoom: 4,
    totalItems: total,
    tags: ['AUS', 'aus-lga', 'mega-quiz'],
    isMegaQuiz: true,
    megaSynthesisSlots: slots,
  };
}

function buildSydneySuburbsMegaQuiz(): QuizConfig {
  const suburbQuizzes = sydneySuburbQuizzes as unknown as QuizConfig[];
  const slots: MegaSynthesisSlot[] = suburbQuizzes.map((q) => {
    const lgaName = q.title.replace(/^Sydney\s*\((.+?)\):.*$/, '$1').trim() || q.id;
    return {
      slotKey: lgaName,
      slotLabel: lgaName,
      defaultQuizId: q.id,
      candidateQuizIds: [q.id],
    };
  });
  const total = suburbQuizzes.reduce((acc, q) => acc + q.totalItems, 0);

  return {
    id: 'mega-sydney-suburbs',
    title: `Mega Quiz: All Sydney Suburbs (${total})`,
    category: 'mega',
    format: 'map-polygon',
    countryOrRegion: 'Australia',
    backgroundGeoJsonUrl: '/data/aus-lga/NSW.geojson',
    defaultCenter: [-33.8688, 151.05],
    defaultZoom: 10,
    totalItems: total,
    tags: ['AUS', 'sydney-suburbs', 'mega-quiz'],
    isMegaQuiz: true,
    megaSynthesisSlots: slots,
  };
}

export const MEGA_QUIZZES: QuizConfig[] = [
  buildWorldSubdivisionsMegaQuiz(BASE_QUIZZES),
  ...buildContinentSubdivisionsMegaQuizzes(BASE_QUIZZES),
  buildBritishIslesSubdivisionsMegaQuiz(BASE_QUIZZES),
  buildUsaCountiesMegaQuiz(),
  ...usaCountySeatMegaQuizzes,
  ...braMuniMegaQuizzes,
  ...mexMuniMegaQuizzes,
  ...argLocMegaQuizzes,
  buildAusLgaMegaQuiz(),
  buildSydneySuburbsMegaQuiz(),
];

function standardizeQuizTitle(q: QuizConfig): QuizConfig {
  // Remove redundant trailing "(count)" since the UI already displays [totalItems]
  let title = q.title.replace(/\s*\(\d+\)\s*$/, '').trim();
  const isMega = Boolean(q.isMegaQuiz || q.category === 'mega');
  if (isMega) {
    // Standardize all Mega Quiz titles to start with "Mega Quiz: "
    if (!/^Mega Quiz:\s*/i.test(title)) {
      title = `Mega Quiz: ${title}`;
    } else {
      title = title.replace(/^Mega Quiz:\s*/i, 'Mega Quiz: ');
    }
  }
  return title === q.title ? q : { ...q, title };
}

export const BUILT_IN_QUIZZES: QuizConfig[] = [
  ...MEGA_QUIZZES,
  ...BASE_QUIZZES,
].map(standardizeQuizTitle);
